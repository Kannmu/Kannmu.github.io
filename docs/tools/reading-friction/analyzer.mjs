import { markdownLines } from '../shared/document-text.mjs';
import { determiners, pronouns, auxiliaries, adverbs, connectors, people, inanimate, animateVerbs, denominal, tagTokens } from './english.mjs';

const ignored = /`+[^`\n]*`+|(?:https?:\/\/|www\.)[^\s<>]+|\]\((?:[^()\n]|\([^()\n]*\))*\)|\$[^$\n]+\$|<[^<>\n]{1,300}>/gi;
const wordOrSign = /[\p{Script=Latin}\p{M}]+(?:['’][\p{Script=Latin}\p{M}]+)*|[\p{Script=Han}]+|[^\s]/gu;
const han = /\p{Script=Han}/u;
const objectRelators = new Set(['that', 'which', 'whom']);
const intransitive = new Set('arrive arrives arrived appear appears appeared die dies died happen happens happened occur occurs occurred sleep sleeps slept rise rises rose remain remains remained work works worked'.split(' '));
const commonVerbs = new Set('built read wrote saw reviewed picked chose use used hate like approved made met know need sent told found reached'.split(' '));
const finite = t => t && (auxiliaries.has(t.word) || (t.verb && !/ing$/.test(t.word)) || commonVerbs.has(t.word));
const verb = t => t && (t.verb || commonVerbs.has(t.word) || /[a-z]{3,}ed$/.test(t.word));
const objectStart = new Set([...determiners, 'it', 'them', 'him', 'her', 'me', 'us']);
const phrasePrepositions = new Set(['of', 'for', 'by', 'to', 'in', 'on', 'with', 'from', 'between', 'through', 'via']);
// Reviewed same-sense contrasts: a low document count alone cannot nominate a phrase.
const pairAlternatives = new Map([
  ['strong rain', 'heavy rain'], ['powerful rain', 'heavy rain'],
  ['strong rainfall', 'heavy rainfall'], ['hard rainfall', 'heavy rainfall'],
  ['tall speed', 'high speed'], ['tall temperature', 'high temperature'],
  ['tall pressure', 'high pressure'], ['strong accuracy', 'high accuracy'],
  ['do a decision', 'make a decision'], ['do a mistake', 'make a mistake'],
  ['pay an effort', 'make an effort'],
]);

function objectRelative(tokens, head) {
  let i = head + 1;
  const overt = objectRelators.has(tokens[i]?.word);
  if (overt) i++;
  const subject = tokens[i]?.word;
  if (pronouns.has(subject) || tokens[i]?.proper || (people.has(subject) && subject.endsWith('s'))) i++;
  else if (determiners.has(subject)) {
    i++;
    while (i < head + 7 && (tokens[i]?.adjective || tokens[i]?.noun)) {
      if (tokens[i].noun && (tokens[i + 1]?.verb || auxiliaries.has(tokens[i + 1]?.word) || adverbs.has(tokens[i + 1]?.word))) break;
      i++;
    }
    if (!tokens[i]?.noun) return;
    i++;
  } else return;
  while (i < head + 10 && (adverbs.has(tokens[i]?.word) || auxiliaries.has(tokens[i]?.word))) i++;
  if (!verb(tokens[i]) || intransitive.has(tokens[i].word) || objectStart.has(tokens[i + 1]?.word) || (tokens[i + 1]?.noun && !finite(tokens[i + 1]))) return;
  return { last: i, variant: overt ? 'overt' : 'reduced' };
}

function longLink(tokens, head, relative) {
  const next = tokens[head + 1];
  if (!next) return;
  let main;
  if (/^[,(—–]$/.test(next.word)) {
    const closer = next.word === '(' ? ')' : next.word;
    for (let i = head + 2; i < Math.min(tokens.length, head + 55); i++) {
      if (tokens[i].word !== closer) continue;
      let j = i + 1;
      while (adverbs.has(tokens[j]?.word)) j++;
      if (finite(tokens[j])) { main = j; break; }
    }
  } else if (relative || connectors.has(next.word) || /ing$/.test(next.word)) {
    let i = relative ? relative.last + 1 : head + 2;
    if (!relative && ['who', 'which', 'that'].includes(next.word)) {
      while (i < Math.min(tokens.length, head + 15) && !finite(tokens[i])) i++;
      while (i < tokens.length && (auxiliaries.has(tokens[i].word) || adverbs.has(tokens[i].word))) i++;
      if (verb(tokens[i])) i++;
    }
    for (; i < Math.min(tokens.length, head + 48); i++) {
      if (!tokens[i].english) break;
      if (finite(tokens[i]) && !determiners.has(tokens[i - 1]?.word)) { main = i; break; }
    }
  }
  if (main === undefined) return;
  const gap = tokens.slice(head + 1, main).filter(token => token.english).length;
  if (gap >= 7) return { main, gap };
}

const evidenceWord = (reference, word) => reference?.word(word);

function contextualNoun(tokens, index, reference) {
  const token = tokens[index];
  if (!token || token.proper || determiners.has(token.word) || pronouns.has(token.word)) return false;
  const row = evidenceWord(reference, token.word);
  const mask = row?.[0] || 0;
  if (!token.noun) {
    if ((mask & 1) && !(mask & (2 | 4 | 8)) && !token.adjective && !token.verb) {
      token.noun = true;
    } else return false;
  }
  // Compromise labels predicate nouns such as “rose” as nouns. If the
  // evidence also knows a verb reading and the token closes a noun run, use
  // the sentence position to avoid turning a subject and its predicate into a
  // compound.
  if ((mask & 4) && index === tokens.length - 1 && tokens[index - 1]?.noun) return false;
  return true;
}

function nounRuns(tokens, reference) {
  const runs = [];
  let start = -1;
  for (let i = 0; i <= tokens.length; i++) {
    if (i < tokens.length && contextualNoun(tokens, i, reference)) {
      if (start < 0) start = i;
      continue;
    }
    if (start >= 0) {
      const previous = tokens[start - 1];
      const previousWord = previous?.word;
      const startsPhrase = !previous || determiners.has(previousWord) || previous?.adjective || phrasePrepositions.has(previousWord);
      if (startsPhrase) runs.push({ start, end: i });
      start = -1;
    }
  }
  return runs;
}

function minimumUnits(tokens, start, end, reference) {
  const words = tokens.slice(start, end).map(token => token.word);
  const dp = Array(words.length + 1).fill(Infinity);
  dp[0] = 0;
  for (let i = 0; i < words.length; i++) {
    dp[i + 1] = Math.min(dp[i + 1], dp[i] + 1);
    for (const size of [3, 2]) {
      if (i + size > words.length) continue;
      const info = reference?.phrase?.(words.slice(i, i + size));
      if (info && (info.lexical || info.general >= 4 || info.technical >= 4)) {
        dp[i + size] = Math.min(dp[i + size], dp[i] + 1);
      }
    }
  }
  return dp.at(-1);
}

function stackFindings(tokens, reference, add) {
  for (const { start, end } of nounRuns(tokens, reference)) {
    const count = end - start;
    if (count < 6) continue;
    const units = minimumUnits(tokens, start, end, reference);
    if (units < 5) continue;
    add('stack', tokens[start].start, tokens[end - 1].end, 'en', { count, units });
  }
}

const established = row => row && (row.lexical || row.general >= 4 || row.technical >= 4);
const compoundJoin = /^[-\u2010\u2011/]$/u;
const acronym = /^[A-Z][A-Z0-9]{1,14}$/;

function definedTerm(tokens, end) {
  return tokens[end]?.word === '(' && acronym.test(tokens[end + 1]?.raw) && tokens[end + 2]?.word === ')';
}

function pairFinding(tokens, index, reference) {
  const first = tokens[index];
  if (!reference || first.quoted || first.proper || compoundJoin.test(tokens[index - 1]?.word)) return;
  for (const size of [2, 3]) {
    const parts = tokens.slice(index, index + size);
    if (parts.length !== size || parts.some(t => !t.english || t.proper || t.quoted || acronym.test(t.raw))) continue;
    const words = parts.map(t => t.word);
    const replacement = pairAlternatives.get(words.join(' '));
    if (!replacement || !contextualNoun(tokens, index + size - 1, reference)) continue;
    const end = index + size;
    if (definedTerm(tokens, end) || compoundJoin.test(tokens[end]?.word) || contextualNoun(tokens, end, reference)) continue;
    if (size === 2 ? !first.adjective : !first.verb) continue;
    const original = reference.phrase(words);
    const preferred = reference.phrase(replacement.split(' '));
    if (!established(original) && established(preferred)) {
      return { end: parts.at(-1).end, replacement, evidence: { original, preferred } };
    }
  }
}

function scanEnglish(text, tokens, reference, add) {
  tagTokens(text, tokens);
  stackFindings(tokens, reference, add);
  let relativeTail = -1;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i], word = token?.word;
    const next = tokens[i + 1];
    if (!token?.english) continue;
    if (contextualNoun(tokens, i, reference)) {
      const relative = i > relativeTail ? objectRelative(tokens, i) : null;
      if (relative) {
        relativeTail = relative.last;
        add('relative', token.start, tokens[relative.last].end, 'en', { variant: relative.variant, insert: token.end });
      }
      const link = longLink(tokens, i, relative);
      if (link) add('dependency', token.start, tokens[link.main].end, 'en', { left: token.raw, right: tokens[link.main].raw, gap: link.gap });
    }
    if (inanimate.has(word) || (word.endsWith('s') && inanimate.has(word.slice(0, -1)))) {
      let j = i + 1;
      while (j < i + 5 && (auxiliaries.has(tokens[j]?.word) || adverbs.has(tokens[j]?.word))) j++;
      if (animateVerbs.has(tokens[j]?.word)) {
        const passive = /(?:ed|en|stood)$/.test(tokens[j].word) && tokens.slice(i + 1, j).some(t => /^(?:is|are|was|were|be|been|being)$/.test(t.word));
        if (!passive) add('agency', token.start, tokens[j].end, 'en', { left: token.raw, right: tokens[j].raw });
      }
    }
    if (denominal.has(word) && (objectStart.has(next?.word) || next?.noun) && !determiners.has(tokens[i - 1]?.word) &&
        (i === 0 || token.verb || pronouns.has(tokens[i - 1]?.word) || auxiliaries.has(tokens[i - 1]?.word) || ['please', 'to', 'and', 'then'].includes(tokens[i - 1]?.word))) {
      add('verb', token.start, token.end, 'en');
    }
    const pair = pairFinding(tokens, i, reference);
    if (pair) {
      const { end, ...details } = pair;
      add('pair', token.start, end, 'en', details);
    }
  }
}

export function analyze(text, reference = null) {
  const findings = [], languages = new Set();
  function add(family, start, end, lang, details = {}) { findings.push({ family, start, end, lang, ...details }); }
  for (const { line, start, hidden } of markdownLines(text)) {
    if (hidden) continue;
    const visible = line.replace(ignored, match => '|'.repeat(match.length));
    let tokens = [], quoted = false;
    const flush = () => {
      if (tokens.some(t => t.english && t.word.length > 1 && !acronym.test(t.raw))) {
        languages.add('en');
        scanEnglish(text, tokens, reference, add);
      }
      tokens = [];
    };
    for (const match of visible.matchAll(wordOrSign)) {
      const raw = match[0], offset = start + match.index;
      if (raw === '"') quoted = !quoted;
      if (raw === '“') quoted = true;
      if (raw === '”') quoted = false;
      if (han.test(raw) || /^[.!?;:。！？；：|]$/.test(raw)) flush();
      else {
        const word = raw.normalize('NFKC').toLowerCase().replaceAll('’', "'");
        const english = /^[a-z]+(?:'[a-z]+)*$/.test(word);
        tokens.push({ raw, word, english, quoted, start: offset, end: offset + raw.length });
      }
    }
    flush();
  }
  findings.sort((a, b) => a.start - b.start || a.end - b.end || a.family.localeCompare(b.family));
  findings.forEach((item, id) => { item.id = id; });
  return { findings, languages: [...languages] };
}

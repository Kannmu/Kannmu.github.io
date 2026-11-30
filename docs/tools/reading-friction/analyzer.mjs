import { markdownLines } from '../shared/document-text.mjs';
import { determiners, pronouns, auxiliaries, adverbs, connectors, people, inanimate, animateVerbs, denominal, tagTokens } from './english.mjs';

const ignored = /`+[^`\n]*`+|(?:https?:\/\/|www\.)[^\s<>]+|\]\((?:[^()\n]|\([^()\n]*\))*\)|\$[^$\n]+\$|<[^<>\n]{1,300}>/gi;
const wordOrSign = /[\p{Script=Latin}\p{M}]+(?:['’][\p{Script=Latin}\p{M}]+)*|[\p{Script=Han}]+|[^\s]/gu;
const han = /\p{Script=Han}/u;
const objectRelators = new Set(['that', 'which', 'whom']);
const commonVerbs = new Set('built read wrote saw reviewed picked chose use used hate like approved made met know need sent told found reached'.split(' '));
const verb = t => t && (t.verb || commonVerbs.has(t.word) || /[a-z]{3,}ed$/.test(t.word));
const finite = t => t && (auxiliaries.has(t.word) || (verb(t) && !/ing$/.test(t.word)));
const objectStart = new Set([...determiners, 'it', 'them', 'him', 'her', 'me', 'us']);

function objectRelative(tokens, head) {
  let i = head + 1;
  const overt = objectRelators.has(tokens[i]?.word);
  if (overt) i++;
  const subject = tokens[i]?.word;
  if (pronouns.has(subject) || people.has(subject) || tokens[i]?.proper) i++;
  else if (determiners.has(subject) && tokens[i + 1]?.noun) i += 2;
  else return;
  while (i < head + 9 && (adverbs.has(tokens[i]?.word) || auxiliaries.has(tokens[i]?.word))) i++;
  if (verb(tokens[i])) return { last: i, variant: overt ? 'overt' : 'reduced' };
}

function longLink(tokens, head, relative) {
  const next = tokens[head + 1];
  if (!next) return;
  let main;
  // Look for a subject separated from its predicate by a bounded insertion.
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
    // Skip the predicate inside a subject relative, then find the main one.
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

export function makePairIndex({ rows }) {
  const index = new Map(Object.entries(rows).map(([word, next]) => [word, ` ${next} `]));
  return (left, right) => index.has(right) && index.has(left) && !index.get(left).includes(` ${right} `);
}

function scanEnglish(text, tokens, reference, add) {
  tagTokens(text, tokens);
  let stackStart = -1;
  for (let i = 0; i <= tokens.length; i++) {
    const token = tokens[i], word = token?.word;
    const prev = tokens[i - 1], next = tokens[i + 1];
    if (token?.noun) {
      if (stackStart < 0) stackStart = i;
    } else if (stackStart >= 0) {
      if (i - stackStart >= 3) add('stack', tokens[stackStart].start, prev.end, 'en', { count: i - stackStart });
      stackStart = -1;
    }
    if (!token?.english) continue;
    if (token.noun) {
      const relative = objectRelative(tokens, i);
      if (relative) add('relative', token.start, tokens[relative.last].end, 'en', { variant: relative.variant, insert: token.end });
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
    if (denominal.has(word) && (objectStart.has(next?.word) || next?.noun) && !determiners.has(prev?.word) &&
        (i === 0 || token.verb || pronouns.has(prev?.word) || auxiliaries.has(prev?.word) || ['please', 'to', 'and', 'then'].includes(prev?.word))) {
      add('verb', token.start, token.end, 'en');
    }
    if (reference && next?.noun && (token.noun || token.adjective) && !token.proper && !next.proper && reference(word, next.word)) {
      add('pair', token.start, next.end, 'en');
    }
  }
}

const zhNouns = '用户 体验 项目 审批 管理 流程 优化 方案 数据 质量 问题 反馈 处理 机制 需求 平台 系统 客户 服务 工单 知识 内容 生产 效率 评估 指标 模型 训练 成本 控制 安全 风险 团队 绩效 报告 产品 设计 研究 成果 转化 政策 执行 计划 数据库 更新 公交 线路 站点 社区 预算 规则 资源 分配 权限 阅读 理解 能力 应用 场景 信息 采集 工具 文档 版本'.split(' ');
const zhNounPattern = new RegExp(`(?:${[...zhNouns].sort((a, b) => b.length - a.length).join('|')}){3,}`, 'gu');
const zhAgency = /(报告|图表|表格|方案|流程|规则|指标|预算|算法|界面|文档|表单|草稿|段落|系统|政策|模型|日程)(?:本身|似乎|又|也|仍然|总是|试图|正在|竟然){0,2}(希望|渴望|害怕|讨厌|忘记|吞下|吞掉|埋怨|坚信|犹豫|偏爱|误解)/gu;
const zhModifier = /(?:针对|关于|经过|基于|通过|为了|围绕|面向|按照|由|在)([\p{Script=Han}]{12,48}?)的(方案|报告|规则|平台|流程|建议|项目|政策|计划|系统|团队|决策|结论|方法|标准|文件|数据|结果)/gu;
function scanChinese(raw, offset, add) {
  for (const match of raw.matchAll(zhNounPattern)) add('stack', offset + match.index, offset + match.index + match[0].length, 'zh-CN');
  for (const match of raw.matchAll(zhAgency)) add('agency', offset + match.index, offset + match.index + match[0].length, 'zh-CN', { left: match[1], right: match[2] });
  for (const match of raw.matchAll(zhModifier)) add('dependency', offset + match.index, offset + match.index + match[0].length, 'zh-CN', { right: match[2] });
}

export function analyze(text, reference = null) {
  const findings = [], languages = new Set();
  function add(family, start, end, lang, details = {}) { findings.push({ family, start, end, lang, ...details }); }
  for (const { line, start, hidden } of markdownLines(text)) {
    if (hidden) continue;
    // Separators retain the UTF-16 offsets of the original, including around emoji.
    const visible = line.replace(ignored, match => '|'.repeat(match.length));
    let tokens = [];
    const flush = () => {
      if (tokens.some(t => t.english)) scanEnglish(text, tokens, reference, add);
      tokens = [];
    };
    for (const match of visible.matchAll(wordOrSign)) {
      const raw = match[0], offset = start + match.index;
      if (han.test(raw)) {
        flush(); languages.add('zh-CN'); scanChinese(raw, offset, add);
      } else if (/^[.!?;:。！？；：|]$/.test(raw)) flush();
      else {
        const english = /^[a-z]+(?:['’][a-z]+)*$/i.test(raw);
        if (english) languages.add('en');
        tokens.push({ raw, word: raw.toLowerCase().replaceAll('’', "'"), english, start: offset, end: offset + raw.length });
      }
    }
    flush();
  }
  findings.sort((a, b) => a.start - b.start || a.end - b.end || a.family.localeCompare(b.family));
  findings.forEach((item, id) => { item.id = id; });
  return { findings, languages: [...languages] };
}

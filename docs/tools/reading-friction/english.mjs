import nlp from '../shared/compromise/compromise-two.mjs';

const words = list => new Set(list.split(/\s+/));
export const determiners = words('a an the this that these those my your his her its our their every some each another');
export const pronouns = words("i you he she we they it i'd you'd he'd she'd we'd they'd i've you've we've they've");
export const auxiliaries = words("am is are was were be been being can could will would should may might must do does did have has had don't doesn't didn't can't won't wouldn't couldn't isn't aren't");
export const adverbs = words('also always already just quietly often sometimes never still then really recently not now usually ever finally only');
export const connectors = words('who which that with from of for between including containing using sitting built written completed collected submitted designed based prepared');
export const people = words('team staff reviewers readers writers editors teacher teachers students researchers managers people developers users committee contractors colleagues drivers');
export const inanimate = words(`algorithm application asymmetry budget cache chart check code compiler constraint contract conversation database data deadline design document documentation docstring draft equation error evidence example exception file filter framework function graph guide idea interface language logic map message method metric model network objection paragraph patch pattern pipeline plan platform policy process program proposal protocol queue report request requirement result risk roadmap rule schedule script sentence setting signal software song spreadsheet strategy system table template test text timeline tool update website worksheet workflow chaos`);
export const animateVerbs = words('ask asks asked asking believe believes believed bite bites biting care cares cared chew chews chewing demand demands demanded eat eats eating expect expects expected forget forgets forgot forgetting hate hates hope hopes hoped hoping insist insists insisted misunderstand misunderstands misunderstood prefer prefers preferred promise promises promised remember remembers remembered refuse refuses refused swallow swallows swallowed swallowing want wants wanted wish wishes wished');
export const denominal = words('calendar calendars calendared calendaring footnote footnotes footnoted footnoting bucket buckets bucketed bucketing sandbox sandboxes sandboxed sandboxing roadmap roadmaps roadmapped roadmapping spreadsheet spreadsheets spreadsheeted spreadsheeting timebox timeboxes timeboxed timeboxing mirror mirrors mirrored mirroring cushion cushions cushioned cushioning pocket pockets pocketed pocketing mask masks masked masking shelve shelves shelved shelving');

export function tagTokens(text, tokens) {
  const base = tokens[0].start;
  const byOffset = new Map(tokens.map(t => [t.start - base, t]));
  for (const { terms } of nlp(text.slice(base, tokens.at(-1).end)).json({ offset: true })) {
    for (const { offset, tags } of terms) {
      const token = byOffset.get(offset?.start);
      if (!token?.english) continue;
      token.noun = tags.includes('Noun') && !pronouns.has(token.word) && !determiners.has(token.word) && !tags.includes('Pronoun');
      token.verb = tags.includes('Verb') && !tags.includes('Particle');
      token.adjective = tags.includes('Adjective');
      token.proper = tags.includes('ProperNoun') && token.raw !== token.word;
    }
  }
}

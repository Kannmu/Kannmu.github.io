import snapshot from '../../../data/site/web_slop_index.json';
const columns = 'week_start_utc,source,texts,words,marker_matches,word_pairs,unseen_pairs,markers_per_10000_words,marker_index,unseen_pairs_pct,rolling_4w_texts,rolling_4w_words,rolling_4w_markers_per_10000_words,rolling_4w_marker_index,rolling_4w_unseen_pairs_pct';
export function GET() {
  const rows = snapshot.sources.flatMap(source => source.weeks.map(row => [row.week, source.id, row.texts, row.words, row.matches, row.pairs, row.unseen, row.rate, row.index, row.unseen_rate, row.rolling?.texts, row.rolling?.words, row.rolling?.rate, row.rolling?.index, row.rolling?.unseen_rate].join(',')));
  return new Response([columns,...rows,''].join('\n'),{headers:{'Content-Type':'text/csv; charset=utf-8'}});
}

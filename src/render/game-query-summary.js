import values from './game-query-values.js';
import { entriesOf, fallback } from '../lib/format.js';
export default function renderGameQuerySummaryJson({page,site}={}) {
 const {id,game,spec,data,snapshot,date,count,schema,unit}=values({page,site});
 const base=`/games/${id}/`;
 let result={schema_version:1,game_id:id,snapshot_utc:date??null,data_schema_version:schema??null,record_count:count??null,record_unit:unit,data_url:new URL(base+(game?.machine?.data??''),site.url).href,context_url:new URL(base+(game?.machine?.context??''),site.url).href,query:{mode:'local-filter',fields:spec?.filter??null,zero_vs_unknown:spec?.missing??null,...(spec?.browser_actions?{webmcp:spec.browser_actions}:{})}};
 if(snapshot){result.aggregates=snapshot.aggregates??null;result.enums=snapshot.enums??null;result.top_items=snapshot.top_items??null;}
 else if(spec?.source==='research'){result.aggregates=data?.aggregates??null;}
 return JSON.stringify(result,null,2)+'\n';
}

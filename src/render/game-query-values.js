import { entriesOf, sizeOf, fallback } from '../lib/format.js';
export default function gameQueryValues({page,site}={},props={}) {
 const id=props.id ?? page.game_id;
 const game=(site.data?.games?.games??[]).find(item=>item.id===id);
 const spec=site.data?.game_query?.[id];
 let data=site.data?.[spec?.source];
 if(spec?.source_id)data=data?.[spec.source_id];
 const snapshot=site.data?.game_static_overviews?.[id];
 let date=spec?.date ?? snapshot?.snapshot_utc;
 const datePath=String(spec?.date_key??'updated_at').split('.').filter(Boolean);
 if(!date){date=data;for(const key of datePath)date=date?.[key];}
 const rows=data?.[spec?.rows??'rows'];
 let count=spec?.count ?? snapshot?.record_count ?? data?.record_count ?? sizeOf(rows);
 if(spec?.rows==='journal_year_count')count=rows;
 if(spec?.nested){count=0;for(const parent of entriesOf(rows))count+=sizeOf(parent?.[spec.nested])??0;}
 return {id,game,spec,data,snapshot,date,count,schema:spec?.schema??snapshot?.data_schema_version??data?.[spec?.schema_key??'schema_version'],unit:spec?.unit??snapshot?.record_unit??'record'};
}

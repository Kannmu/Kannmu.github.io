import {appearance,BLEND_MODES,MAX_PAINT_LAYERS} from './appearance.mjs';
import {pickerColor} from './appearance-canvas.mjs';
import {btn,esc,field} from './ui.mjs';

const blendLabels=[['Normal','正常'],['Multiply','正片叠底'],['Screen','滤色'],['Overlay','叠加'],['Darken','变暗'],['Lighten','变亮'],['Color dodge','颜色减淡'],['Color burn','颜色加深'],['Hard light','强光'],['Soft light','柔光'],['Difference','差值'],['Exclusion','排除'],['Hue','色相'],['Saturation','饱和度'],['Color','颜色'],['Luminosity','明度']];
const pct=n=>Math.round(n*10000)/100;
export function appearancePanel(t,s,items,g){
  const o=items[0].o,a=appearance(o.style),one=items.length===1;
  const choices=(ar)=>({choices:ar.map(([v,en,zh])=>[v,t(en,zh)])});
  const f=(k,en,zh,v,opt)=>field('appearance:'+k,t(en,zh),v,opt);
  const mixed=(k)=>items.some(i=>appearance(i.o.style)[k]!==a[k]);
  const blendChoices=BLEND_MODES.map((v,i)=>[v,t(...blendLabels[i])]);
  if(mixed('blendMode'))blendChoices.unshift(['',t('Mixed','混合值')]);
  let html=`<h3>${t('Appearance','外观')}</h3><div class="kv-controls">${f('opacity','Opacity %','不透明度 %',mixed('opacity')?'':pct(a.opacity),{min:0,max:100})}${f('blend','Blend mode','混合模式',mixed('blendMode')?'':a.blendMode,{choices:blendChoices})}</div>`;
  if(!one||o.type==='group')return html;
  const canFill=o.type==='text'||(o.type==='network'?s.edit!==o.id&&((o.faces?.length??0)>0||(o.nodes?.length??0)>2&&(o.edges?.length??0)>=(o.nodes?.length??0)):g.contours.some(c=>c.closed||c.nodes.length>=3||c.nodes.some(p=>p.in||p.out)));
  const canArrow=g.hasOpen;
  for(const [kind,ps,section] of [['fill',Array.isArray(o.style?.fills)||o.type!=='network'?a.fills:[],t('Fills','填充')],['stroke',a.strokes,t('Strokes','描边')]]){
    const st=kind==='stroke';
    if(!st&&!canFill)continue;
    html+=`<div class="kv-paint-heading"><h3>${section}</h3>${btn(`appearance-${kind}-add`,st?t('Add stroke','添加描边'):t('Add fill','添加填充'),'plus','',ps.length>=MAX_PAINT_LAYERS?'disabled':'')}</div>`;
    // Show the topmost paint first, matching the separate object-layer panel.
    for(let i=ps.length-1;i>=0;i--){
      const p=ps[i],k=`${kind}:${i}`,mode=p.paint?.type||'solid',target=`${st?t('Stroke','描边'):t('Fill','填充')} ${i+1}`;
      const action=(id,label,icon,extra)=>btn(`appearance-${kind}-${id}:${i}`,`${label} ${target}`,icon,'',extra);
      const color=mode==='solid'?p.paint:p.paint.stops[0].color,def=st?'#342d48':'#f68d69';
      html+=`<fieldset class="kv-paint-card${p.enabled?'':' kv-paint-muted'}"><legend>${esc(target)}</legend><div class="kv-paint-actions">${action('toggle',t('Show or hide','显示或隐藏'),'eye',`aria-pressed="${p.enabled}"`)}${action('up',t('Raise','上移'),'up',i===ps.length-1?'disabled':'')}${action('down',t('Lower','下移'),'down',i===0?'disabled':'')}${action('remove',t('Remove','删除'),'trash','')}</div><div class="kv-controls">`;
      html+=f(k+':paint','Paint','颜色类型',mode,choices([['solid','Solid','纯色'],['linear','Linear','线性渐变'],['radial','Radial','径向渐变']]))+f(k+':opacity','Opacity %','不透明度 %',pct(p.opacity),{min:0,max:100})+f(k+':color',mode==='solid'?'Color':'Start color',mode==='solid'?'颜色':'起始色',pickerColor(color,def),{type:'color'});
      if(mode!=='solid'){
        html+=f(k+':endColor','End color','终点色',pickerColor(p.paint.stops.at(-1).color,def),{type:'color'});
        html+=btn(`appearance-gradient:${k}`,t('Edit gradient','调整渐变')+' '+target,'line',t('Edit gradient','调整渐变'),`class="kv-paint-wide" aria-pressed="${s.gradient===k}"${p.enabled?'':' disabled'}`);
      }
      if(st){
        const caps=[['butt','Flat','平'],['round','Round','圆'],['square','Square','方'],...(canArrow?[['arrow','Arrow ends','双向箭头']]:[])];
        html+=f(k+':width','Width','线宽',p.width,{min:0,max:2048});
        if(g.canAlign)html+=f(k+':align','Position','位置',p.align,choices([['inside','Inside','内部'],['center','Center','居中'],['outside','Outside','外部']]));
        html+=f(k+':lineCap','Line cap','端点',p.lineCap==='arrow'&&!canArrow?'butt':p.lineCap,choices(caps));
        html+=f(k+':lineJoin','Join','转角',p.lineJoin,choices([['miter','Miter','尖角'],['round','Round','圆角'],['bevel','Bevel','斜角']]));
        html+=f(k+':dash','Dash / gap','虚线 / 间隔',p.dash.join(' '),{type:'text'});
      }
      html+='</div></fieldset>';
    }
  }
  return html;
}

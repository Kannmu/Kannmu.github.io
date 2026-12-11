import renderIcon from './ui-icon.js';

/** A physical disclosure key. Native details supplies focus and expansion state. */
export default function panelKey({site}, {icon, label, compact = false, controls}) {
  const tag = controls ? 'button' : 'summary';
  return `<${tag}${controls ? ` type="button" aria-controls="${controls}" aria-expanded="false"` : ''} class="panel-key${compact ? ' panel-key--compact' : ''}">${renderIcon({site}, {name:icon,inline:!!controls})}<span>${label}</span>${renderIcon({site},{name:'chevron-down',inline:!!controls,class:'panel-caret'})}</${tag}>`;
}

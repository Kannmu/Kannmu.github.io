import renderIcon from './ui-icon.js';

/** A physical disclosure key. Native details supplies focus and expansion state. */
export default function panelKey({site}, {icon, label, compact = false}) {
  return `<summary class="panel-key${compact ? ' panel-key--compact' : ''}">${renderIcon({site}, {name:icon})}<span>${label}</span>${renderIcon({site},{name:'chevron-down',class:'panel-caret'})}</summary>`;
}

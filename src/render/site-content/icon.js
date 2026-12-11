import { fallback } from '../../lib/format.js';
export default function renderSiteContentIconHtml({} = {}, props = {}) {
  let editorial_size;
  let output = '';
  editorial_size = fallback(props.size, 18);
  output += `<svg width="${editorial_size ?? ''}" height="${editorial_size ?? ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false" style="flex:none;vertical-align:-.15em">`;
  switch (props.name) {
    case 'home':
      output += `<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>`;
      break;
    case 'tools':
      output += `<path d="M9 6V4h6v2M3 12h18M10 12v2h4v-2"/><rect x="3" y="6" width="18" height="14" rx="2"/>`;
      break;
    case 'person':
      output += `<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2"/>`;
      break;
    case 'notes':
      output += `<path d="M6 2h9l4 4v15H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM14 2v5h5M8 12h7M8 16h7"/>`;
      break;
    case 'search':
      output += `<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>`;
      break;
    case 'email':
    case 'mail':
      output += `<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>`;
      break;
    case 'camera':
      output += `<path d="M4 7h4l2-3h4l2 3h4a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z"/><circle cx="12" cy="14" r="4"/>`;
      break;
    case 'reset':
      output += `<path d="M3 12a9 9 0 1 1 2.5 6.2M3 4v8h8"/>`;
      break;
    case 'orcid':
      output += `<circle cx="12" cy="12" r="10"/><path d="M8 10v6m0-9h.01m4 3h1.5a3 3 0 0 1 0 6H12z"/>`;
      break;
    case 'scholar':
      output += `<path d="m2 10 10-5 10 5-10 5L2 10zm5 3v5c3 2 7 2 10 0v-5m5-3v7"/>`;
      break;
    case 'github':
      output += `<path d="M9 20c-4.3 1.4-4.3-2.5-6-3m12 5v-3.8c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6A4.6 4.6 0 0 0 18.8 7a4.3 4.3 0 0 0-.1-3.4S17.6 3.3 15 4.9a12.6 12.6 0 0 0-6 0C6.4 3.3 5.3 3.6 5.3 3.6A4.3 4.3 0 0 0 5.2 7 4.6 4.6 0 0 0 4 10.2c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.3-.5 2V22"/>`;
      break;
    case 'researchgate':
      output += `<rect x="2.5" y="2.5" width="19" height="19" rx="4"/><path d="M6 17V7h2.5a2.5 2.5 0 0 1 0 5H6m2 0 3 5m7-6h-3a1.5 1.5 0 0 0-1.5 1.5V16a1.5 1.5 0 0 0 1.5 1.5H18v-4h-1.5" stroke-width="1.5"/>`;
      break;
    case 'linkedin':
      output += `<rect x="2.5" y="2.5" width="19" height="19" rx="4"/><path d="M7 10v7m0-10h.01M11 17v-7m0 2.5a3 3 0 0 1 6 0V17"/>`;
      break;
    case 'zhihu':
      output += `<path d="m4 3-2 6m1-3h9M2 12h10M7 6v6q0 5-5 9m5-7 4 4m3-12h7v12h-3.5L15 20v-2h-1z" stroke-width="1.5"/>`;
      break;
    case 'external-link':
      output += `<path d="M14 4h6v6m-1-5-9 9"/><path d="M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6"/>`;
  }
  output += `</svg>
`;
  return output;
}

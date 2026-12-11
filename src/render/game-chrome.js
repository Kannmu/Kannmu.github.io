import renderHeader from './header.js';
export default function renderGameChromeHtml({page,site}={}) { return renderHeader({document_lang:page.lang,page,site},{main_id:'app'}); }

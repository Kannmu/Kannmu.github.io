import { gameStorage } from './game-storage.mjs';
import { copyText, downloadFile } from '../../js/browser-utils.mjs';
import { createCopyFeedback } from '../../js/copy-feedback.mjs';
export { gameStorage, copyText, downloadFile, createCopyFeedback };

export function createGameIcon(sprite, name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  const use = document.createElementNS(ns, 'use');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  use.setAttribute('href', `${sprite}#${name}`);
  svg.append(use);
  return svg;
}

export function syncGameLanguageLinks(stateURL, links = document.querySelectorAll('[data-site-language]')) {
  for (const link of links) {
    const target = new URL(link.href);
    if (target.origin !== stateURL.origin || target.pathname === stateURL.pathname) continue;
    const language = target.searchParams.get('lang');
    target.search = stateURL.search;
    target.searchParams.delete('lang');
    if (language && language === link.hreflang) target.searchParams.set('lang', language);
    target.hash = stateURL.hash;
    link.href = target.href;
  }
}
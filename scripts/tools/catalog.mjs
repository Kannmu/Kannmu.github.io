import { readFileSync } from 'node:fs';

export const readJson = (file) => JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
export const idPattern = /^(?!all$|shared$|con$|prn$|aux$|nul$|(?:com|lpt)[1-9]$)[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const pathPattern = /^\/(?:[A-Za-z0-9][A-Za-z0-9 ._-]*\/)+$/;
const text = (value) => typeof value === 'string' && value.trim() !== '';
export const toolUrl = (tool) => tool.url || `/tools/${tool.id}/`;
export const publishedTools = (catalog) => [...catalog.tools, ...(catalog.unlisted || [])];
export const site = 'https://kannmu.top';

export function validateCatalog(catalog) {
  if (!Array.isArray(catalog.groups) || !catalog.groups.length || !Array.isArray(catalog.tools)
    || (catalog.unlisted !== undefined && !Array.isArray(catalog.unlisted))) {
    throw new Error('Catalog must contain groups and tools arrays; unlisted is an optional array.');
  }
  const groups = new Set();
  const ids = new Set();
  const urls = new Set(['/tools/', '/tools/shared/']);
  for (const { id, name, en, icon } of catalog.groups) {
    if (!idPattern.test(id ?? '') || groups.has(id) || !text(name) || !text(en) || !/^[a-z][a-z0-9-]+$/.test(icon || '')) {
      throw new Error(`Invalid or duplicate group: ${id}`);
    }
    groups.add(id);
  }
  for (const [index, tool] of publishedTools(catalog).entries()) {
    const { id, group, name, category, mark, description, tags, access, url, legacy } = tool;
    const validGroup = index < catalog.tools.length ? groups.has(group) : group === undefined;
    if (!idPattern.test(id ?? '') || ids.has(id) || !validGroup || ![name, category, description, access].every(text)
      || !/^[A-Z0-9]{1,4}$/.test(mark || '') || !Array.isArray(tags) || !tags.every(text)) {
      throw new Error(`Invalid or duplicate tool: ${id}. Check its id, group, name, category, description, mark, tags and access.`);
    }
    if (url !== undefined && (!pathPattern.test(url) || /^\/tools\//i.test(url))) throw new Error(`Invalid linked route: ${url}`);
    if (legacy !== undefined && !Array.isArray(legacy)) throw new Error(`Legacy routes must be an array: ${id}`);
    ids.add(id);
    for (const route of [toolUrl(tool), ...(legacy || [])]) {
      const key = route.toLowerCase();
      if (!pathPattern.test(route) || urls.has(key) || (route !== toolUrl(tool) && key.startsWith('/tools/')) || route.split('/').some((part) => part.endsWith('.') || part.endsWith(' '))) {
        throw new Error(`Invalid or duplicate route: ${route}`);
      }
      urls.add(key);
    }
  }
  return catalog;
}

export const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

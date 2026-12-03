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
  const groups = new Map();
  const ids = new Set();
  const urls = new Set(['/tools/', '/tools/shared/']);
  for (const { id, name, en, icon, subgroups } of catalog.groups) {
    if (!idPattern.test(id ?? '') || id === 'index' || groups.has(id) || !text(name) || !text(en) || !/^[a-z][a-z0-9-]+$/.test(icon || '')) {
      throw new Error(`Invalid or duplicate group: ${id}`);
    }
    if (!Array.isArray(subgroups) || !subgroups.length) throw new Error(`Group requires at least one subgroup: ${id}`);
    const children = new Set();
    for (const subgroup of subgroups) {
      if (!idPattern.test(subgroup.id ?? '') || children.has(subgroup.id) || !text(subgroup.name) || !text(subgroup.en)) {
        throw new Error(`Invalid or duplicate subgroup in ${id}: ${subgroup.id}`);
      }
      children.add(subgroup.id);
    }
    groups.set(id, children);
  }
  for (const [index, tool] of publishedTools(catalog).entries()) {
    const { id, group, subgroup, name, category, mark, description, tags, access, url, legacy, update_paths: updatePaths } = tool;
    const validGroup = index < catalog.tools.length ? groups.get(group)?.has(subgroup) : group === undefined && subgroup === undefined;
    if (!idPattern.test(id ?? '') || ids.has(id) || !validGroup || ![name, category, description, access].every(text)
      || !/^[A-Z0-9]{1,4}$/.test(mark || '') || !Array.isArray(tags) || !tags.every(text)) {
      throw new Error(`Invalid or duplicate tool: ${id}. Check its id, group, subgroup, name, category, description, mark, tags and access.`);
    }
    if (tool.copy !== undefined && ![tool.copy, tool.copy?.zh].every((copy) => copy && text(copy.name) && text(copy.description))) {
      throw new Error(`Tool copy must include an English and Simplified Chinese name and description: ${id}`);
    }
    if (tool.guide !== undefined) {
      const validGuide = ['en', 'zh-CN'].every((lang) => {
        const guide = tool.guide?.[lang];
        return guide && text(guide.intro) && Array.isArray(guide.steps)
          && guide.steps.length >= 1 && guide.steps.length <= 3 && guide.steps.every(text);
      });
      if (!validGuide) throw new Error(`Tool guide must have a short introduction and one to three steps in both languages: ${id}`);
    }
    if (updatePaths !== undefined && (!Array.isArray(updatePaths) || new Set(updatePaths).size !== updatePaths.length
      || !updatePaths.every((path) => typeof path === 'string' && /^docs\/(?:[\w-][\w.-]*\/)+[\w-][\w.-]*\/?$/.test(path)))) {
      throw new Error(`Invalid update_paths: ${id}. Use literal, relative paths under docs/.`);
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

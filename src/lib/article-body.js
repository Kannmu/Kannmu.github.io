import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { getImage } from 'astro:assets';
import { publicDir } from 'astro:config/server';
import { imageMetadata } from 'astro/assets/utils';
import { parseFragment } from 'parse5';
import { escapeHtml } from './format.js';
import { experienceMarker, experienceMarkup } from './article-experience.js';

const images = new URL('img/', publicDir);
const site = 'https://kannmu.com';
const metadata = new Map();
const sizable = new Set(['jpg', 'jpeg', 'png', 'webp']);
const sizes = '(max-width: 720px) calc(100vw - 76px), 700px';
const hasClass = (node, name) => node?.attrs?.some(attr => attr.name === 'class' && attr.value.split(/\s+/).includes(name));

function localImage(source) {
  if (!source?.startsWith('/img/')) return;
  const url = new URL(source, site);
  if (url.origin !== site || !url.pathname.startsWith('/img/')) return;
  const asset = new URL(url.pathname.slice('/img/'.length), images);
  if (!asset.href.startsWith(images.href)) return;
  if (!metadata.has(asset.href)) {
    metadata.set(asset.href, readFile(asset).then(async bytes => {
      const size = await imageMetadata(bytes, source);
      const responsive = bytes.length >= 120 * 1024 && size.width >= 720 && sizable.has(size.format);
      const digest = responsive ? createHash('sha256').update(bytes).digest('hex').slice(0, 16) : '';
      return { ...size, responsive, src: `${url.pathname}?v=${digest}` };
    }).catch(() => undefined));
  }
  return metadata.get(asset.href);
}

async function imageAttributes(attrs, first, customSource) {
  const size = await localImage(attrs.src);
  const attributes = [];
  if (attrs.loading === undefined && !first) attributes.push('loading="lazy"');
  if (attrs.decoding === undefined) attributes.push('decoding="async"');
  if (size && attrs.width === undefined && attrs.height === undefined) {
    attributes.push(`width="${size.width}" height="${size.height}"`);
    if (import.meta.env.PROD && size.responsive && !customSource) {
      const { src, width, height, format, orientation } = size;
      const largest = Math.min(width, 1440);
      // Astro reads the original from the public directory copied to the build output.
      const image = await getImage({
        src: { src, width, height, format, orientation },
        width: largest,
        widths: [360, 720].filter(value => value < largest).concat(largest),
        format: 'webp',
        quality: 85,
      });
      attributes.push(`srcset="${escapeHtml(image.srcSet.attribute)}" sizes="${sizes}"`);
    }
  }
  return attributes.length ? ' ' + attributes.join(' ') : '';
}

// Use source offsets to keep the rest of the rendered Markdown and authored HTML intact.
export async function prepareArticleBody(html, lang, experience) {
  if (!experience && !/<(?:img|table)\b/i.test(html) && !html.includes(experienceMarker)) return html;
  const fragment = parseFragment(html, { sourceCodeLocationInfo: true });
  const edits = [];
  const pending = [];
  const tableLabel = lang === 'zh-CN' ? '可滚动表格' : 'Scrollable table';
  let first = true;
  let markers = 0;
  function visit(node) {
    const location = node.sourceCodeLocation;
    if (node.attrs?.some(attr => attr.name === experienceMarker)) {
      if (!experience || ++markers !== 1 || node.tagName !== 'div' || !location?.endTag ||
          node.parentNode !== fragment || node.childNodes?.length) throw new Error('Invalid article experience marker');
      edits.push({ offset: location.startOffset, end: location.endOffset, value: experienceMarkup(experience) });
    }
    if (node.tagName === 'img' && location?.startTag) {
      const attrs = Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]));
      const offset = location.startTag.startOffset + 4;
      const customSource = attrs.srcset !== undefined || attrs.sizes !== undefined || node.parentNode?.tagName === 'picture';
      pending.push(imageAttributes(attrs, first, customSource).then(value => edits.push({ offset, value })));
      first = false;
    }
    if (node.tagName === 'table' && location?.endTag && !hasClass(node, 'rouge-table') && !hasClass(node.parentNode, 'rd-tablewrap')) {
      edits.push({ offset: location.startOffset, value: `<div class="rd-tablewrap" tabindex="0" role="region" aria-label="${tableLabel}">` });
      edits.push({ offset: location.endOffset, value: '</div>' });
    }
    for (const child of node.childNodes ?? []) visit(child);
  }
  visit(fragment);
  if (experience && !markers) throw new Error(`Missing article experience marker for ${experience.url}`);
  await Promise.all(pending);
  for (const { offset, end = offset, value } of edits.sort((a, b) => b.offset - a.offset)) {
    html = html.slice(0, offset) + value + html.slice(end);
  }
  return html;
}

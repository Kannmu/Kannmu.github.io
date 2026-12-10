export default function renderMathjaxSupportHtml({ content, page, site } = {}) {
  let math_source;
  math_source = '';
  math_source += `${content ?? ''}${page.title ?? ''}${page.subtitle ?? ''}${page.previous?.title ?? ''}${page.next?.title ?? ''}
  ${(page.categories ?? []).join(' ') ?? ''}${(page.tags ?? []).join(' ') ?? ''}${page.author ?? ''}${site.author?.name ?? ''}`;
  return `${
    page.mathjax === true ||
    (math_source ?? []).includes('$') ||
    (math_source ?? []).includes('\\(') ||
    (math_source ?? []).includes('\\[') ||
    (math_source ?? []).includes('&#') ||
    (math_source ?? []).includes('&dollar;') ||
    (math_source ?? []).includes('&bsol;')
      ? `${
          !(page.mathjax === false)
            ? `
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css">
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.js"></script>
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/contrib/auto-render.min.js" onload="renderMathInElement(document.body, {
    delimiters: [
        {left: '$$', right: '$$', display: true},
        {left: '$', right: '$', display: false},
        {left: '\\\\(', right: '\\\\)', display: false},
        {left: '\\\\[', right: '\\\\]', display: true}
    ],
    throwOnError : false
});"></script>`
            : ''
        }`
      : ''
  }`;
}

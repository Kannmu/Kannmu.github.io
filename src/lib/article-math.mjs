import katex from 'katex';

function equation(displayMode) {
  return (node) => {
    const math = katex.renderToString(node.value, { output: 'mathml', displayMode, throwOnError: true });
    const raw = displayMode ? `<div class="katex-display" tabindex="0">${math}</div>` : math;
    // Braces in the MathML annotation are literal TeX, not MDX expressions.
    return { raw, mdxExpressions: false };
  };
}

export function articleMath({ source }) {
  if (!source.includes('$$')) return null;
  return { name: 'article-math', math: equation(true), inlineMath: equation(false) };
}

import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import config from '../../../astro.config.mjs';

const source = [
  '# Formulas', '',
  'Prices are $10 and $20; $$A_{x,y}$$ is math; `$$literal$$` is code.', '',
  '$$', String.raw`\frac{x}{y} \tag{1}`, '$$', '',
  '```js', 'const code = "$$literal$$";', '```',
].join('\n');
const { processor, ...options } = config.markdown;

test('Markdown compiles equations to native MathML without rewriting currency, headings or code', async () => {
  const renderer = await processor.createRenderer(options);
  const { code } = await renderer.render(source);
  assert.match(code, /<h1 id="formulas">Formulas<\/h1>/);
  assert.match(code, /Prices are \$10 and \$20;/);
  assert.match(code, /<math xmlns="http:\/\/www\.w3\.org\/1998\/Math\/MathML"><semantics><mrow><msub>/);
  assert.match(code, /<div class="katex-display" tabindex="0">.*<mfrac>.*<mtext>\(1\)<\/mtext>/);
  assert.match(code, /<code>\$\$literal\$\$<\/code>/);
  assert.match(code, /<pre[^>]+data-language="js">.*\$\$literal\$\$/);
  assert.doesNotMatch(code, /<script/);
});

test('MDX compiles MathML and leaves TeX annotation braces literal', async () => {
  const renderer = await processor.createMdxRenderer(options, {});
  const { code } = await renderer.process(source, resolve('math-fixture.mdx'), {});
  assert.match(code, /"math", \{\s+xmlns: "http:\/\/www\.w3\.org\/1998\/Math\/MathML"/);
  assert.match(code, /encoding: "application\/x-tex"/);
  assert.match(code, /\(1\)/);
  assert.match(code, /Prices are \$10 and \$20;/);
});

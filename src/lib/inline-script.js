import { minifySync } from 'rolldown/utils';

// Trusted, self-contained classic scripts only. Compile at module scope, never per page.
export function inlineScript(source, attributes = '') {
  const { code, errors } = minifySync('inline.js', source, { module: false });
  if (errors.length) throw new SyntaxError(errors.map(error => error.message).join('\n'));
  if (/<\/script|<!--/i.test(code)) throw new SyntaxError('Unsafe inline script delimiter');
  return `<script data-cfasync="false"${attributes}>${code}</script>`;
}

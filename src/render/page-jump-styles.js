export default function renderPageJumpStylesHtml({} = {}) {
  return `
<style>
  .has-page-jumps {
    --page-jump-size: 44px;
    --page-jump-gap: 6px;
    scroll-behavior: auto;
    scroll-padding-bottom: calc(var(--page-jump-size) + 10px + env(safe-area-inset-bottom, 0px));
  }

  .has-page-jumps #main { display: flex; flex-direction: column; }

  .page-jumps {
    order: 1;
    position: sticky;
    inset-block-end: 0;
    z-index: 20;
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: var(--page-jump-gap);
    padding: 4px max(var(--gutter), env(safe-area-inset-right, 0px)) calc(4px + env(safe-area-inset-bottom, 0px));
    border-top: 1px solid var(--line);
    background: var(--paper);
  }

  .page-jump-link {
    inline-size: var(--page-jump-size);
    block-size: var(--page-jump-size);
    border: 1px solid var(--line-2);
    border-radius: var(--radius-lg);
    background: var(--paper-2);
    color: var(--ink);
  }

  .page-jump-link:is(:hover, :focus-visible) {
    border-color: var(--accent);
    color: var(--accent);
  }

  .has-page-jumps .site-footer { padding-block-end: max(88px, calc(74px + env(safe-area-inset-bottom, 0px))); }

  .has-page-jumps .site-footer__bottom {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 4px 12px;
  }

  .has-page-jumps .site-footer__bottom span:nth-child(2) { text-align: end; }
  .site-footer__bottom .page-jump-link { background: transparent; border-color: rgba(255, 255, 255, 0.2); color: var(--on-band); }
  .site-footer__bottom .page-jump-link:is(:hover, :focus-visible) { border-color: currentColor; }

  @media (min-width: 1400px) {
    .has-page-jumps { scroll-padding-bottom: 0; }
    .page-jumps {
      inset-block-end: max(16px, env(safe-area-inset-bottom, 0px));
      align-self: flex-end;
      flex-direction: column;
      margin-inline-end: max(10px, env(safe-area-inset-right, 0px));
      margin-block-start: calc(-2 * var(--page-jump-size) - var(--page-jump-gap));
      padding: 0;
      border: 0;
      background: none;
    }
  }

  @media print { .page-jumps { display: none !important; } }
</style>
`;
}

export default function renderSiteContentAboutCopyHtml({} = {}) {
  return `
<script type="module" async>
  import { copyText } from ${JSON.stringify('/tools/shared/runtime.js') ?? ''};

  const buttons = document.querySelectorAll('button[data-copy]');
  if (buttons.length) {
    const toast = document.createElement('div');
    toast.setAttribute('role', 'status');
    toast.style.cssText = [
      'position:fixed', 'left:50%', 'bottom:28px', 'z-index:10050',
      'transform:translate(-50%,14px)', 'opacity:0', 'pointer-events:none',
      'padding:10px 18px', 'border-radius:999px', 'font-size:13px',
      'font-family:var(--font-mono)', 'letter-spacing:.04em',
      'background:var(--ink)', 'color:var(--paper)',
      'box-shadow:var(--shadow-md)', 'transition:opacity .28s var(--ease),transform .28s var(--ease)'
    ].join(';');
    document.body.append(toast);

    let toastTimer;
    function report(message) {
      toast.textContent = message;
      requestAnimationFrame(() => {
        toast.style.opacity = '1';
        toast.style.transform = 'translate(-50%,0)';
      });
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translate(-50%,14px)';
        toast.textContent = '';
      }, 2200);
    }

    // Keep the legacy fallback local to About. Tools intentionally offer manual copy instead.
    function legacyCopy(text) {
      if (typeof document.execCommand !== 'function') return false;
      const previousFocus = document.activeElement;
      const field = Object.assign(document.createElement('textarea'), { value: text, readOnly: true });
      field.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
      document.body.append(field);
      try {
        field.select();
        return document.execCommand('copy');
      } finally {
        field.remove();
        if (document.activeElement !== previousFocus) previousFocus?.focus({ preventScroll: true });
      }
    }

    for (const button of buttons) {
      let flashTimer;
      button.addEventListener('click', async () => {
        const target = button.dataset.copy;
        const source = target === 'prev' ? button.previousElementSibling : document.querySelector(target);
        if (!source) return;

        try {
          const text = source.textContent.trim();
          // Both paths start in this click, before a network request or asynchronous boundary.
          if (typeof navigator.clipboard?.writeText === 'function') await copyText(text);
          else if (!legacyCopy(text)) throw new Error('Clipboard is unavailable');
        } catch {
          report(document.documentElement.lang === 'zh-CN' ? '复制失败' : 'Could not copy');
          return;
        }

        report(button.dataset.copied || '已复制');
        button.classList.add('pub__copy-flash');
        clearTimeout(flashTimer);
        flashTimer = setTimeout(() => button.classList.remove('pub__copy-flash'), 1400);
      });
      button.disabled = false;
    }
  }
</script>
`;
}

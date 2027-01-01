const enable = document.getElementById('tfm-offline-enable');
const status = document.getElementById('tfm-offline-status');
const install = document.getElementById('tfm-offline-install');

if (!document.documentElement.hasAttribute('data-article-frame') && enable && status && window.isSecureContext && 'serviceWorker' in navigator) {
  bindOfflineControls();
}

function bindOfflineControls() {
  const base = new URL('./', import.meta.url);
  const scriptURL = new URL('./sw.js', base).href;
  const serviceWorker = navigator.serviceWorker;
  const zh = document.documentElement.lang.toLowerCase().startsWith('zh');
  const text = zh ? {
    preparing: '正在准备离线使用…', ready: '可离线使用', failed: '准备失败。联网后重试。',
    waiting: '可离线使用。关闭所有合并器标签页后更新。',
    installFailed: '无法安装应用。',
  } : {
    preparing: 'Preparing offline access…', ready: 'Ready offline', failed: 'Could not prepare offline access. Reconnect and retry.',
    waiting: 'Ready offline. Close all merger tabs to update.',
    installFailed: 'Could not install the app.',
  };
  let registration;
  let ready = false;
  let busy = false;
  let installPrompt;
  let installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  let checkId = 0;

  function controller() {
    const worker = serviceWorker.controller;
    return worker?.scriptURL === scriptURL ? worker : null;
  }

  function renderInstall() {
    if (install) install.hidden = !ready || installed || (!installPrompt && typeof navigator.install !== 'function');
  }

  function render(message = '') {
    enable.hidden = ready;
    if (busy) enable.setAttribute('aria-disabled', 'true');
    else enable.removeAttribute('aria-disabled');
    status.textContent = busy ? text.preparing : ready ? text[registration?.waiting ? 'waiting' : 'ready'] : message;
    renderInstall();
  }

  async function check() {
    if (busy) return;
    const id = ++checkId;
    const current = controller();
    const complete = !!current && await query(current, 'tfm-offline-status', 4000);
    if (id !== checkId || busy) return;
    ready = complete;
    render();
  }

  function observe(candidate) {
    if (candidate?.scope !== base.href || candidate === registration) return;
    registration = candidate;
    const watch = () => registration.installing?.addEventListener('statechange', check);
    candidate.addEventListener('updatefound', watch);
    watch();
  }

  function waitForControl(candidate) {
    if (controller()) return Promise.resolve(controller());
    return new Promise((resolve, reject) => {
      const workers = new Set([candidate.installing, candidate.waiting, candidate.active].filter(Boolean));
      const timeout = setTimeout(() => finish(null), 45000);
      function finish(worker) {
        clearTimeout(timeout);
        serviceWorker.removeEventListener('controllerchange', changed);
        for (const pending of workers) pending.removeEventListener('statechange', changed);
        if (worker) resolve(worker);
        else reject(new Error('Offline worker did not take control'));
      }
      function changed() {
        const worker = controller();
        if (worker || ![...workers].some((pending) => pending.state !== 'redundant')) finish(worker);
      }
      serviceWorker.addEventListener('controllerchange', changed);
      for (const pending of workers) pending.addEventListener('statechange', changed);
      changed();
    });
  }

  enable.addEventListener('click', async () => {
    if (busy || ready) return;
    busy = true;
    render();
    let message;
    try {
      const existing = controller();
      if (existing) {
        // If browser storage evicted an asset, rebuild only when the user retries.
        ready = await query(existing, 'tfm-offline-prepare', 45000);
      } else {
        const candidate = await serviceWorker.register(scriptURL, { scope: base.href, updateViaCache: 'none' });
        observe(candidate);
        ready = await query(await waitForControl(candidate), 'tfm-offline-status', 4000);
      }
      if (!ready) message = text.failed;
    } catch { message = text.failed; }
    finally {
      busy = false;
      render(message);
    }
  });

  if (install) {
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      installPrompt = event;
      renderInstall();
    });
    window.addEventListener('appinstalled', () => {
      installed = true;
      installPrompt = undefined;
      renderInstall();
    });
    install.addEventListener('click', async () => {
      if (!ready || installed || install.getAttribute('aria-disabled') === 'true') return;
      install.setAttribute('aria-disabled', 'true');
      try {
        if (typeof navigator.install === 'function') {
          await navigator.install();
          installed = true;
        } else if (installPrompt) {
          const prompt = installPrompt;
          installPrompt = undefined;
          await prompt.prompt();
          installed = (await prompt.userChoice).outcome === 'accepted';
        }
      } catch (error) {
        if (error?.name !== 'AbortError') status.textContent = text.installFailed;
      } finally {
        install.removeAttribute('aria-disabled');
        renderInstall();
      }
    });
  }

  serviceWorker.addEventListener('controllerchange', check);
  // The registration is the opt-in; returning visitors never register automatically.
  serviceWorker.getRegistration(base.href).then((candidate) => {
    observe(candidate);
    return check();
  }).catch(() => render());
  window.addEventListener('online', () => registration?.update().catch(() => {}));
}

function query(worker, message, timeoutMs) {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    const timeout = setTimeout(() => finish(false), timeoutMs);
    function finish(ready) {
      clearTimeout(timeout);
      port1.close();
      resolve(ready);
    }
    port1.onmessage = ({ data }) => finish(data === true);
    try { worker.postMessage(message, [port2]); }
    catch { finish(false); }
  });
}

const version = new URL(import.meta.url).searchParams.get('v');
const versionedImport = (path) => {
  const url = new URL(path, import.meta.url);
  if (version) url.searchParams.set('v', version);
  return import(url.href);
};

const sound = await versionedImport('./ui-sound.mjs');
const { bindMechanicalClickSounds, bindSoundToggles, soundMuted } = sound;
const lang = document.documentElement.lang === 'zh-CN' ? 'zh-CN' : 'en';
const copy = lang === 'zh-CN' ? {
  label: '音效',
  mute: '关闭音效',
  enable: '开启音效',
} : {
  label: 'Sound',
  mute: 'Mute sounds',
  enable: 'Enable sounds',
};

function updateLabel(button) {
  const muted = soundMuted();
  button.textContent = copy.label;
  button.setAttribute('aria-label', muted ? copy.enable : copy.mute);
  button.title = muted ? copy.enable : copy.mute;
}

function ensureToggle() {
  const existing = document.querySelector('[data-site-sound-toggle]');
  if (existing) return existing;
  const button = document.createElement('button');
  button.className = 'kt-sound-toggle';
  button.type = 'button';
  button.dataset.siteSoundToggle = '';
  button.dataset.toolShellSound = 'true';
  const themeControl = document.querySelector('#themeToggle');
  const slot = document.querySelector('.kt-header-links') || themeControl?.parentElement || document.querySelector('.kt-header nav') || document.querySelector('.kt-header');
  const footer = document.querySelector('.kt-footer');
  if (slot) slot.append(button);
  else if (footer) footer.append(button);
  else {
    button.classList.add('kt-sound-toggle--floating');
    document.body.append(button);
  }
  return button;
}

const toggle = ensureToggle();
if (toggle) {
  updateLabel(toggle);
  bindSoundToggles();
  bindMechanicalClickSounds();
  globalThis.addEventListener('kannmu:ui-sound', () => updateLabel(toggle));
}

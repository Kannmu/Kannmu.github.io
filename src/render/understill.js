export default function understill({ page }) {
  const hint = page.lang === 'zh-CN'
    ? '洄昼。点击开启空间声和鼠标环视。用 WASD 移动，Shift 加速，C 蹲下，空格拍手，Esc 暂停。触屏左侧移动，右侧环视，双击右侧拍手。'
    : 'Understill. Click for spatial audio and mouse look. Move with WASD, hold Shift to run or C to crouch. Space claps, Escape pauses. On touch, move on the left, look on the right and double-tap the right to clap.';
  return `<main><canvas id="understill" tabindex="0" aria-label="${hint}">${hint}</canvas></main>`;
}

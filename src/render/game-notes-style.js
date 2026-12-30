export default `<style>
/* Let reading scroll independently of the gameplay viewport without resizing it. */
html:has(.project-notes--viewport) { overflow-x: hidden; overflow-y: auto; }
body:has(> .project-notes--viewport) { overflow: visible; }

body:has(> .project-notes--viewport) > :is(main, #app) {
  position: relative;
  block-size: 100vh;
  block-size: 100dvh;
}
body:has(> .project-notes--viewport) :is(#understill, #start-screen, #city, #pause-game) {
  position: absolute;
}
body.world-page:has(> .project-notes--viewport) {
  position: relative;
  block-size: 100dvh;
}
.world-page:has(> .project-notes--viewport) :is(.world-site-chrome, #controls, #audio-unlock, .world-controls, .world-touch-controls, .world-touch-direction, .world-touch-height) {
  position: absolute;
}
section.project-notes[data-project-notes] {
  --notes-paper: var(--bg-surface, #f8f7f3);
  --notes-ink: var(--text-primary, #202720);
  box-sizing: border-box;
  position: relative;
  max-inline-size: 70ch;
  margin-inline: auto;
  padding: 1.5rem clamp(1rem, 4vw, 2rem);
  padding-block-end: max(1.5rem, var(--site-dock-clearance, 0px));
  font: 1rem/1.6 system-ui, sans-serif;
  background: var(--notes-paper);
  color: var(--notes-ink);
}
section.project-notes--viewport[data-project-notes] { max-inline-size: none; }
.project-notes--viewport > :is(h2, p) {
  max-inline-size: 66ch;
  margin-inline: auto;
  color: inherit;
}
section.project-notes a[data-companion-article] {
  display: inline;
  color: inherit;
  background: none;
  padding: 0;
  text-decoration: underline;
}
.project-notes > a.project-notes-jump {
  position: absolute;
  z-index: 9;
  inset-block-end: calc(100% + var(--site-dock-clearance, 0px));
  inset-inline-start: 50%;
  transform: translateX(-50%);
  display: grid;
  place-items: center;
  min-block-size: 44px;
  padding: 0 .8rem;
  border-radius: .55rem .55rem 0 0;
  background: var(--notes-paper);
  color: var(--notes-ink);
  font-size: .85rem;
  text-decoration: underline;
}
</style>`;

import renderInfiniteCastleGuideHtml from '../../../../infinite-castle-guide.js';
export default function renderPagesGamesInfiniteCastleGuideIndexHtml({ page, site } = {}) {
  return `${renderInfiniteCastleGuideHtml({
    page,
    site,
  })}

<h2>Debug the castle</h2>
<p>Pause and choose a <strong>Render view</strong>, or press <kbd>B</kbd> / <kbd>Shift</kbd> + <kbd>B</kbd> to cycle forward / backward. Choose <strong>Game lighting</strong> to return to the normal view.</p>
<p>Select the <strong>Debug</strong> icon or press <kbd>G</kbd>. Aim the crosshair, then select <strong>Sample crosshair</strong> or press <kbd>O</kbd>. <strong>Copy report</strong> copies the last sample as JSON.</p>
<p>Choose <strong>Save views</strong> in Debug to export one PNG per view at the same camera pose, with a <code>manifest.json</code> for replay. Select a folder when prompted; browsers without folder access download a ZIP.</p>
<p>Open with <code>?debug=1</code> to show the panel on entry. Use <code>?inspect=parts</code> to select a view from a link; legacy <code>?inspect=1</code> still selects <strong>Flat materials</strong>.</p>
`;
}

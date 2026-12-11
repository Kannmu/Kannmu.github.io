export default function renderGameGuideAssetsHtml({site}={}) {
  const version=site?.asset_versions?.game_guide_css;
  return `<link rel="stylesheet" href="/games/shared/game-guide.css${version ? `?v=${version}` : ''}">\n`;
}

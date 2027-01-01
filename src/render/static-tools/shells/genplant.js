import { projectNotes } from '../../../lib/project-notes.js';
import renderStaticToolsAppHeadHtml from '../app-head.js';
import renderToolGuideAssetsHtml from '../../tool-guide-assets.js';
import renderToolGuideHtml from '../../tool-guide.js';
import renderHeaderHtml from '../../header.js';
import renderToolNoScriptHtml from '../../tool-no-script.js';
import { escapeHtml } from '../../../lib/format.js';
export default function renderStaticToolsShellsGenplantHtml({ app_en, app_zh, page, site } = {}) {
  return `<!DOCTYPE html>
<html lang="${escapeHtml(page.lang)}">
<head>
    <meta charset="UTF-8">
    ${renderStaticToolsAppHeadHtml({
      app_en,
      app_zh,
      page,
      site,
    })}
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#dcebd6">

  <script data-cfasync="false" type="module" crossorigin="anonymous" src="${String(app_en ?? '') + 'assets/index-mcp-5a01bde3.js'}"></script>
  <link rel="stylesheet" crossorigin href="${String(app_en ?? '') + 'assets/index-BIQ45oqp.css'}">
  <link rel="stylesheet" href="${String(app_en ?? '') + 'readability.css'}">
  ${renderToolGuideAssetsHtml({})}
  <link rel="stylesheet" href="/tools/shared/editorial.css">
  <style>
    html { overflow: auto; }
    body[data-mood] { height: auto; overflow: visible; }
    body[data-mood] > #stage { flex: none; block-size: 100dvh; }
    #stage > #three-canvas { position: absolute; }
    @media (scripting: none) { body[data-mood] > #stage { block-size: auto; } }
  </style>

</head>
<body data-mood="morning">
    ${renderHeaderHtml({ document_lang: page.lang, page, site }, { main_id: 'stage' })}
    <main id="stage">
        ${renderToolNoScriptHtml(
          {
            page,
            site,
          },
          {
            heading: 'GenPlant',
            hide: '#three-canvas, #overlay',
          },
        )}
        <canvas id="three-canvas" aria-label="Interactive 3D plant garden" data-zh-aria-label="可交互的三维植物庭院"></canvas>

        <div id="overlay">
            <header id="topbar">
                <button type="button" id="identityBtn" class="brand-lockup surface" aria-label="View the current plant's seed" data-zh-aria-label="查看当前植物种子">
                    <span class="brand-mark" aria-hidden="true"><i data-lucide="flower-2" aria-hidden="true"></i></span>
                    <span class="brand-copy">
                        <strong>GenPlant</strong>
                        <small id="plantNameTop" data-zh="未命名植株">Unnamed plant</small>
                    </span>
                </button>

                <nav id="modeTabs" class="segmented surface" aria-label="Mode" data-zh-aria-label="游玩模式">
                    <button type="button" data-mode="creator" class="tab active" aria-pressed="true">
                        <i data-lucide="wand-sparkles" aria-hidden="true"></i><span data-zh="造物">Create</span>
                    </button>
                    <button type="button" data-mode="garden" class="tab" aria-pressed="false">
                        <i data-lucide="trees" aria-hidden="true"></i><span data-zh="花园">Garden</span>
                    </button>
                </nav>

                <div class="environment-tools surface" aria-label="Environment controls" data-zh-aria-label="环境控制">
                    <button type="button" id="windBtn" class="icon-button" data-tooltip="Wind: Light breeze" data-zh-data-tooltip="风力：微风" aria-label="Change wind" data-zh-aria-label="切换风力">
                        <i data-lucide="wind" aria-hidden="true"></i>
                    </button>
                    <button type="button" id="moodBtn" class="icon-button" data-tooltip="Light: Morning" data-zh-data-tooltip="光线：晨光" aria-label="Change light" data-zh-aria-label="切换光线">
                        <i data-lucide="sun-medium" aria-hidden="true"></i>
                    </button>
                    <button type="button" id="seedBtn" class="icon-button" data-tooltip="Plant seed" data-zh-data-tooltip="植物种子" aria-label="Open plant seed" data-zh-aria-label="打开植物种子">
                        <i data-lucide="binary" aria-hidden="true"></i>
                    </button>
                </div>
            </header>

            <aside id="creatorPanel" class="studio-panel surface">
                <div class="panel-head">
                    <div>
                        <h1 data-zh="植物基因">Plant settings</h1>
                    </div>
                    <button type="button" id="panelToggle" class="icon-button" data-tooltip="Hide plant settings" data-zh-data-tooltip="收起基因面板" aria-label="Hide plant settings" data-zh-aria-label="收起基因面板">
                        <i data-lucide="panel-left-close" aria-hidden="true"></i>
                    </button>
                </div>

                <div class="panel-scroll">
                    ${renderToolGuideHtml(
                      {
                        page,
                        site,
                      },
                      {
                        tool_id: 'genplant',
                      },
                    )}
                    <section class="control-section" aria-labelledby="presetTitle">
                        <div class="section-title">
                            <h2 id="presetTitle" data-zh="形态原型">Plant shapes</h2>
                            <span data-zh="4 原型">4 shapes</span>
                        </div>
                        <div id="presetControls" class="preset-controls" role="group" aria-label="Plant shapes" data-zh-aria-label="形态原型">
                            <button type="button" data-preset="canopy"><i data-lucide="cloud-sun" aria-hidden="true"></i><span data-zh="云冠">Cloud Crown</span></button>
                            <button type="button" data-preset="breeze"><i data-lucide="feather" aria-hidden="true"></i><span data-zh="风迹">Wind Trail</span></button>
                            <button type="button" data-preset="coral"><i data-lucide="git-branch" aria-hidden="true"></i><span data-zh="珊瑚">Coral</span></button>
                            <button type="button" data-preset="blossom"><i data-lucide="sparkles" aria-hidden="true"></i><span data-zh="星芽">Star Bud</span></button>
                        </div>
                    </section>

                    <section class="control-section gene-controls" aria-labelledby="geneTitle">
                        <div class="section-title">
                            <h2 id="geneTitle" data-zh="四个基因">Shape sliders</h2>
                            <span data-zh="实时遗传">Live preview</span>
                        </div>
                        <label class="gene-control" for="genePosture">
                            <span><i data-lucide="move-up" aria-hidden="true"></i><span data-zh="姿态">Posture</span></span><output id="genePostureValue">68</output>
                            <input id="genePosture" type="range" min="0" max="100" value="68">
                        </label>
                        <label class="gene-control" for="geneAbundance">
                            <span><i data-lucide="sprout" aria-hidden="true"></i><span data-zh="繁茂">Leafiness</span></span><output id="geneAbundanceValue">62</output>
                            <input id="geneAbundance" type="range" min="0" max="100" value="62">
                        </label>
                        <label class="gene-control" for="geneRhythm">
                            <span><i data-lucide="waves" aria-hidden="true"></i><span data-zh="律动">Curves</span></span><output id="geneRhythmValue">45</output>
                            <input id="geneRhythm" type="range" min="0" max="100" value="45">
                        </label>
                        <label class="gene-control" for="geneBloom">
                            <span><i data-lucide="flower" aria-hidden="true"></i><span data-zh="花意">Flowers</span></span><output id="geneBloomValue">28</output>
                            <input id="geneBloom" type="range" min="0" max="100" value="28">
                        </label>
                    </section>

                    <section class="control-section" aria-labelledby="paletteTitle">
                        <div class="section-title">
                            <h2 id="paletteTitle" data-zh="叶色">Leaf color</h2>
                            <span data-zh="种子谱系">Color palette</span>
                        </div>
                        <div id="paletteControls" class="palette-controls" role="group" aria-label="Leaf color" data-zh-aria-label="叶色">
                            <button type="button" data-palette="-1" class="active" aria-label="Seed color" data-zh-aria-label="种子原色" data-tooltip="Seed color" data-zh-data-tooltip="种子原色"><span class="swatch seed-swatch"></span></button>
                            <button type="button" data-palette="0" aria-label="Moss green" data-zh-aria-label="苔绿" data-tooltip="Moss green" data-zh-data-tooltip="苔绿"><span class="swatch moss"></span></button>
                            <button type="button" data-palette="1" aria-label="Spring green" data-zh-aria-label="春青" data-tooltip="Spring green" data-zh-data-tooltip="春青"><span class="swatch spring"></span></button>
                            <button type="button" data-palette="2" aria-label="Warm gold" data-zh-aria-label="暖金" data-tooltip="Warm gold" data-zh-data-tooltip="暖金"><span class="swatch amber"></span></button>
                            <button type="button" data-palette="3" aria-label="Scarlet" data-zh-aria-label="绯叶" data-tooltip="Scarlet" data-zh-data-tooltip="绯叶"><span class="swatch coral"></span></button>
                            <button type="button" data-palette="4" aria-label="Moon violet" data-zh-aria-label="月紫" data-tooltip="Moon violet" data-zh-data-tooltip="月紫"><span class="swatch violet"></span></button>
                        </div>
                    </section>

                    <details id="advancedControls" class="advanced-controls">
                        <summary><span class="summary-label" data-zh="精细调节">Fine-tune</span> <span data-zh="17 项">17 controls</span></summary>
                        <div id="sliders" class="sliders"></div>
                    </details>
                </div>
            </aside>

            <aside id="libraryPanel" class="library-panel surface hidden">
                <div class="panel-head">
                    <div>
                        <h1 data-zh="植物库">Plant library</h1>
                    </div>
                    <div class="panel-head-actions">
                        <span id="templateCount" class="template-count">0</span>
                        <button type="button" id="libraryToggle" class="icon-button" data-tooltip="Hide plant library" data-zh-data-tooltip="收起植物库" aria-label="Hide plant library" data-zh-aria-label="收起植物库">
                            <i data-lucide="panel-left-close" aria-hidden="true"></i>
                        </button>
                    </div>
                </div>
                <div id="templateList" class="template-list"></div>
                <div id="emptyLibrary" class="empty-library">
                    <i data-lucide="library" aria-hidden="true"></i>
                    <span data-zh="还没有模板。到「造物」里点「保存模板」，就可以在这里打开。">There are no templates yet. In Create, click Save template to add one here.</span>
                </div>
            </aside>

            <section id="plantCard" class="plant-card" aria-live="polite">
                <span id="specimenIndex">SPECIMEN 001</span>
                <h2 id="plantName" data-zh="未命名植株">Unnamed plant</h2>
                <p id="plantTraits" data-zh="舒展 · 轻盈 · 初花">Spreading · Feathery · Early blooms</p>
                <small id="gardenCount" data-zh="花园尚未种植">Nothing planted yet</small>
            </section>

            <section id="seedPanel" class="seed-panel surface hidden" aria-label="Plant seed" data-zh-aria-label="植物种子">
                <div class="seed-panel-head">
                    <div>
                        <h2 data-zh="专属种子">Share this plant</h2>
                    </div>
                    <button type="button" id="closeSeedBtn" class="icon-button" aria-label="Close seed panel" data-zh-aria-label="关闭种子面板"><i data-lucide="x" aria-hidden="true"></i></button>
                </div>
                <form id="seedForm" class="seed-row">
                    <input type="text" id="seedInput" autocapitalize="off" autocomplete="off" enterkeyhint="go" spellcheck="false" aria-label="Plant seed" data-zh-aria-label="植物种子" placeholder="Paste a plant seed" data-zh-placeholder="粘贴一枚植物种子">
                    <button type="button" id="copySeedBtn" class="command-button"><i data-lucide="copy" aria-hidden="true"></i><span data-zh="复制">Copy</span></button>
                </form>
            </section>

            <footer id="toolbar" class="tool-dock surface">
                <button type="button" id="randomBtn" class="icon-button creator-only" data-tooltip="New seed" data-zh-data-tooltip="全新种子" aria-label="New seed" data-zh-aria-label="全新种子"><i data-lucide="dices" aria-hidden="true"></i></button>
                <button type="button" id="mutateBtn" class="icon-button creator-only" data-tooltip="Make a variation" data-zh-data-tooltip="轻微变异" aria-label="Make a variation" data-zh-aria-label="轻微变异"><i data-lucide="shuffle" aria-hidden="true"></i></button>
                <button type="button" id="generateBtn" class="primary-command garden-only hidden"><i data-lucide="sprout" aria-hidden="true"></i><span data-zh="放置">Plant</span></button>
                <button type="button" id="saveTemplateBtn" class="primary-command creator-only"><i data-lucide="save" aria-hidden="true"></i><span data-zh="保存模板">Save template</span></button>
                <button type="button" id="undoBtn" class="icon-button garden-only hidden" data-tooltip="Undo" data-zh-data-tooltip="撤销" aria-label="Undo" data-zh-aria-label="撤销" disabled><i data-lucide="undo-2" aria-hidden="true"></i></button>
                <button type="button" id="deleteBtn" class="icon-button garden-only hidden" data-tooltip="Delete selected plant" data-zh-data-tooltip="删除选中植物" aria-label="Delete selected plant" data-zh-aria-label="删除选中植物" disabled><i data-lucide="trash-2" aria-hidden="true"></i></button>
                <button type="button" id="shareBtn" class="icon-button" data-tooltip="Share seed" data-zh-data-tooltip="分享种子" aria-label="Share seed" data-zh-aria-label="分享种子"><i data-lucide="share-2" aria-hidden="true"></i></button>
                <button type="button" id="resetCameraBtn" class="icon-button" data-tooltip="Reset view" data-zh-data-tooltip="重置视角" aria-label="Reset view" data-zh-aria-label="重置视角"><i data-lucide="focus" aria-hidden="true"></i></button>
                <button type="button" id="moreBtn" aria-controls="moreMenu" class="icon-button" data-tooltip="More" data-zh-data-tooltip="更多" aria-label="More actions" data-zh-aria-label="更多操作" aria-expanded="false"><i data-lucide="ellipsis" aria-hidden="true"></i></button>
            </footer>

            <div id="moreMenu" class="more-menu surface hidden">
                <button type="button" id="exportBtn"><i data-lucide="download" aria-hidden="true"></i><span data-zh="导出 GLB">Export GLB</span></button>
                <button type="button" id="clearBtn"><i data-lucide="eraser" aria-hidden="true"></i><span data-zh="清空花园">Clear garden</span></button>
                 <a href="https://github.com/Kannmu/GenPlant" target="_blank" rel="noopener"><i data-lucide="code-xml" aria-hidden="true"></i><span data-zh="查看项目">View project</span></a>
            </div>

            <div id="toast" class="toast" role="status" aria-live="polite"></div>
            <div id="webglFallback" class="webgl-fallback hidden" role="alert" data-zh="无法打开 3D 场景。请在浏览器里开启硬件加速，再刷新页面。">The 3D scene could not start. Turn on hardware acceleration in your browser and reload the page.</div>
        </div>
    </main>
    <div class="tool-editorial">${projectNotes({ page, site })}</div>
</body>
</html>
`;
}

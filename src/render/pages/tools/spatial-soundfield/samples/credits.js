import { versioned } from '../../../../../lib/asset-url.js';
import renderAdsHtml from '../../../../ads.js';
export default function renderPagesToolsSpatialSoundfieldSamplesCreditsHtml({ page, site } = {}) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <link rel="stylesheet" href="${versioned('/css/site-transitions.css', site.asset_versions.site_transitions_css)}">
  <title>Recording credits | Spatial Soundfield</title>
  ${renderAdsHtml({
    page,
    site,
  })}
  <style>body{font:1rem/1.5 system-ui,sans-serif;max-width:48rem;margin:2rem auto;padding:0 1rem;overflow-wrap:anywhere}li{margin-block:.45rem}small{display:block;overflow-wrap:anywhere}</style>
</head>
<body>
<main>
  <h1>Recording credits <span lang="zh-Hans">录音来源</span></h1>
  <p>This page lists the recordings used in Spatial Soundfield. The browser generates the five types of noise, binaural beats, musical layers and any other sounds that aren't listed here. Some sources play a recording along with generated sounds.</p>
  <p lang="zh-Hans">这里列出空间声场里用到的录音。五种噪声、双耳节拍、乐音和未列出的其他声音由浏览器合成。有些声源会把合成声和录音一起播放。</p>
  <p>The following recordings are <a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0 1.0 Universal</a>. Excerpts were filtered, level-adjusted and encoded as Opus. Both café recordings retain their original stereo channels; the other excerpts in this list are mono.</p>
  <p lang="zh-Hans">下列录音采用 CC0 1.0。本站截取片段、滤波、调整音量并转为 Opus。两段咖啡馆录音保留原始立体声，列表内其余片段为单声道。</p>
  <ul>
    <li><a href="https://freesound.org/people/SignatureSoundsOrg/sounds/869851/">Rain_Hitting_Window_9</a> by SignatureSoundsOrg<small>loop-drizzle.opus, loop-window-rain.opus</small></li>
    <li><a href="https://freesound.org/people/Anya_Media/sounds/523391/">Forest, light rain.wav</a> by Anya_Media<small>loop-forest-rain.opus</small></li>
    <li><a href="https://freesound.org/people/ratdh9/sounds/512965/">Heavy rain Larnaca</a> by ratdh9<small>loop-downpour.opus</small></li>
    <li><a href="https://freesound.org/people/kyles/sounds/451152/">rain light on tin roof soft.flac</a> by kyles<small>loop-tin-rain.opus</small></li>
    <li><a href="https://freesound.org/people/kkenny101/sounds/852826/">Gentle Ocean Waves Loop</a> by kkenny101<small>loop-ocean.opus, event-wave.opus</small></li>
    <li><a href="https://freesound.org/people/jasonm911/sounds/580797/">At the creek - 4</a> by jasonm911<small>loop-creek.opus, event-bubble.opus</small></li>
    <li><a href="https://freesound.org/people/moreliketrees/sounds/858679/">Outside gentle wind in trees</a> by moreliketrees<small>loop-breeze.opus, event-gust.opus</small></li>
    <li><a href="https://freesound.org/people/Yoyodaman234/sounds/335891/">Bamboo Creaking in Wind</a> by Yoyodaman234<small>loop-bamboo-wind.opus</small></li>
    <li><a href="https://freesound.org/people/shaunhillyard/sounds/610766/">Fireplace Fire</a> by shaunhillyard<small>loop-fireplace.opus, event-crackle.opus</small></li>
    <li><a href="https://freesound.org/people/RyanKingArt/sounds/746366/">Southern Summer Evening Ambience with Crickets 5</a> by RyanKingArt<small>loop-crickets.opus</small></li>
    <li><a href="https://freesound.org/people/felix.blume/sounds/135561/">Toads and frogs are singing at night in the pond, in the center of the small village of Diafarabe, on the Niger river. (Africa, Mali)</a> by felix.blume<small>loop-frogs.opus</small></li>
    <li><a href="https://freesound.org/people/eZZin/sounds/641757/">Book page turning.wav</a> by eZZin<small>event-page.opus</small></li>
    <li><a href="https://freesound.org/people/stu556/sounds/450282/">Mechanical Keyboard Typing (Treble Version)</a> by stu556<small>loop-keyboard.opus: 20.39–49.05 s, Freesound HQ preview. Leopold FC660M, Cherry MX Brown switches.</small></li>
    <li><a href="https://freesound.org/people/kyles/sounds/637786/">record vinyl crackling nearby long loop +needle down.flac</a> by kyles<small>loop-vinyl.opus: 57.40–87.36 s, Freesound HQ preview. Record surface noise after the needle drop.</small></li>
    <li><a href="https://freesound.org/people/janacp/sounds/253997/">Pendulum clock.flac</a> by janacp<small>loop-clock.opus: 5.67–28.81 s, Freesound HQ preview. Ticking of the recordist’s 1913 wall clock.</small></li>
    <li><a href="https://freesound.org/people/xkeril/sounds/611277/">Footsteps on snow (clean)</a> by xkeril<small>loop-snow.opus: 5.61–36.22 s, Freesound HQ preview. Boots walking on snow, recorded with a Zoom H5.</small></li>
    <li><a href="https://freesound.org/people/redsedona/sounds/540567/">Pen and Paper Writing</a> by redsedona<small>loop-writing.opus</small></li>
    <li><a href="https://freesound.org/people/Anya_Media/sounds/437461/">QUIET CAFE, CHATTER, MILK FROTHING MACHINE, atmos atmosphere wildtrack ambience.mp3</a> by Anya_Media<small>loop-cafe.opus: 62.00–93.00 s of the <a href="https://cdn.freesound.org/previews/437/437461_2010973-hq.mp3">Freesound HQ preview</a>. Customer chatter in a quiet café.</small></li>
    <li><a href="https://freesound.org/people/Talitha5/sounds/509950/">Bustling Cafe Ambience</a> by Talitha5<small>loop-cafe-conversation.opus: 0.90–30.20 s of the <a href="https://cdn.freesound.org/previews/509/509950_4458028-hq.mp3">Freesound HQ preview</a>. Overlapping voices and tableware in a busy breakfast café.</small></li>
    <li><a href="https://freesound.org/people/16HPanskaZavadovsky_Igor/sounds/498515/">4-Clinking ceramic cup.wav</a> by 16HPanskaZavadovsky_Igor<small>event-cup.opus</small></li>
    <li><a href="https://freesound.org/people/FillSoko/sounds/456092/">Airplane cabin ambience / atmosphere Airbus A330-300</a> by FillSoko<small>loop-aircraft.opus</small></li>
    <li><a href="https://freesound.org/people/TRP/sounds/576962/">Train, riding, interior, horn, rumble, VIA rail, Ontario, 10.mp3</a> by TRP<small>loop-night-train.opus</small></li>
    <li><a href="https://freesound.org/people/mycompasstv/sounds/474618/">high speed train interior cabin, China</a> by mycompasstv<small>loop-high-speed.opus</small></li>
    <li><a href="https://freesound.org/people/Profispiesser/sounds/520164/">BGSaSc Berlin Main Station Tram Empty Background Atmosphere Interior</a> by Profispiesser<small>loop-tram.opus</small></li>
    <li><a href="https://freesound.org/people/kerouac21/sounds/152584/">London Overground train (interior) approaches Victoria Station.WAV</a> by kerouac21<small>loop-metro.opus</small></li>
    <li><a href="https://freesound.org/people/kyles/sounds/454256/">traffic wet trucks pass on country road in heavy rain short bits.flac</a> by kyles<small>loop-traffic.opus, event-passby.opus</small></li>
    <li><a href="https://freesound.org/people/Buskieboy/sounds/126151/">Purr2a.wav</a> by Buskieboy<small>loop-purr.opus</small></li>
    <li><a href="https://freesound.org/people/sama66/sounds/462137/">forest-bird (1).WAV</a> by sama66<small>loop-forest-birds.opus</small></li>
    <li><a href="https://freesound.org/people/alegemaate/sounds/233255/">Single Bird Chirp</a> by alegemaate<small>event-bird.opus</small></li>
    <li><a href="https://freesound.org/people/nednednerb/sounds/38250/">thunder7.wav</a> by nednednerb<small>event-thunder.opus</small></li>
    <li><a href="https://freesound.org/people/beskhu/sounds/273870/">water drop 1.aif</a> by beskhu<small>event-drop.opus</small></li>
    <li><a href="https://freesound.org/people/seventhsamurai/sounds/327449/">Old Noisy Ceiling Fan + RoomTone</a> by seventhsamurai<small>loop-fan.opus</small></li>
    <li><a href="https://freesound.org/people/Ambient-X/sounds/660298/">Campfire deer camp - adding kindling - med wind - part 4.wav</a> by Ambient-X<small>loop-campfire.opus</small></li>
    <li><a href="https://freesound.org/people/vanoosbree/sounds/267626/">Steaming milk on a consumer-grade latte maker</a> by vanoosbree<small>event-steam.opus</small></li>
    <li><a href="https://freesound.org/people/exuberate/sounds/140898/">Foghorn_GoldenGateBridge_0312.wav</a> by exuberate<small>event-horn.opus</small></li>
  </ul>
  <h2>Room air <span lang="zh-Hans">室内空气底噪</span></h2>
  <p><a href="https://freesound.org/people/kevp888/sounds/530750/">200730_1249_FR_RoomTone.wav</a> by Kevin Luce (kevp888), Freesound, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Quiet corridor near Samoëns, France. Stereo excerpt (3–21 s), gain adjusted and encoded as Opus. <span lang="zh-Hans">法国安静走廊双耳实录，截取、调整音量并转码。</span></p>
</main>
</body>
</html>
`;
}

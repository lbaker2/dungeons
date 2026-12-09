// The illustrated campaign map: a self-contained HTML page written to
// .dungeons/map.html and opened with /dungeon-map. Plain function, no `$`.
// A misty aerial landscape in perspective, drawn in the browser from the data.

import type { CampaignMap, QuestRecord } from '../types'

export type MapPageData = {
  map: CampaignMap
  quest: {
    name: string
    dc: number
    milestone: string
    stage: string
    // The dungeon map: the planned rooms in order, each with every estimate made of it and how it went.
    rooms?: DungeonRoom[]
    retreats?: number
  } | null
  // The campaign's other quests underway, played by other sessions.
  underway?: { name: string; dc: number; milestone: string; stage: string }[]
  history: QuestRecord[]
  level: { level: number; title: string; maxDc: number }
  // The ladder, to say which level a road too hard for the party needs.
  ladder: { level: number; maxDc: number }[]
  updated: number
  // The keyring and the mini bosses, by milestone id.
  keys: { id: string; name: string; finding: string; opens: string[]; bonus: number }[]
  bosses: { id: string; milestone: string; name: string; lore: string; status: 'alive' | 'defeated'; note: string }[]
}

export type DungeonRoom = {
  id: string
  name: string
  dc: number
  odds: number
  // The Fighter's confidence and the ready check's verdict, the crystal ball's chance, in whole percent: null until given.
  fighter: number | null
  verdict: 'ready' | 'needs-buff' | 'replan' | null
  ball: number | null
  // cleared on the first attempt, or needed a retreat; null until played.
  result: 'cleared' | 'retreat' | null
  enchanted: boolean
  // Fighters sent into it (each one fresh), and the Bard's handoff from the rest after it.
  fighters?: number
  handoff?: string | null
}

const jsonForScript = (v: unknown): string =>
  JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')

// The local map: a whole document with the campaign baked in.
export const renderMapHtml = (data: MapPageData): string =>
  TEMPLATE.replace('__TITLE__', `${escapeHtml(data.map.campaign)} · Campaign map`).replace('__DATA__', jsonForScript(data))

// The shared map: the page source for a Claude artifact, which adds its own
// document skeleton. It carries no campaign: it reads the artifact's database
// (campaign/state) and redraws when the DM pushes a new state.
export const renderSharedMapPage = (campaign: string): string => {
  const head = (TEMPLATE.split('<head>')[1] ?? '').split('</head>')[0] ?? ''
  const body = (TEMPLATE.split('<body>')[1] ?? '').split('</body>')[0] ?? ''
  return (
    head
      .replace(/<meta charset[^>]*>\n/, '')
      .replace(/<meta name="viewport"[^>]*>\n/, '')
      .replace('__TITLE__', `${escapeHtml(campaign)} map`) + body.replace('__DATA__', 'null')
  )
}

// The database document the shared map reads, and the rules it publishes with.
export const SHARED_DOC = 'campaign/state'
export const SHARED_CAPABILITIES = { db: { rules: [{ path: '', read: 'view', write: 'admin' }] } }

const escapeHtml = (s: string): string =>
  s.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch)

const TEMPLATE = String.raw`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>__TITLE__</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500;700&family=Barlow+Condensed:wght@400;500;600&display=swap">
<style>
  :root {
    color-scheme: dark;
    --night: #12161b; --slate: #1d242c; --mist: #c9d2d8; --bone: #e9e4d8; --dim: #8a949c;
    --gold: #e8c46a; --blood: #c0584a; --pine: #24332c;
    --title: 'Cinzel', 'Trajan Pro', Georgia, serif;
    --ui: 'Barlow Condensed', 'Futura Condensed', 'Arial Narrow', system-ui, sans-serif;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; height: 100%; background: var(--night); color: var(--bone); overflow: hidden; font-family: var(--ui); }
  #stage { position: fixed; inset: 0; overflow: hidden; cursor: grab;
    background: radial-gradient(120% 90% at 50% 35%, #2a333c 0%, #161b21 55%, #0b0e12 100%); }
  #stage.dragging { cursor: grabbing; }
  #plane { position: absolute; left: 50%; top: 52%; width: 2400px; height: 1400px; margin: -700px 0 0 -1200px;
    transform-origin: 50% 50%; will-change: transform;
    -webkit-mask-image: radial-gradient(ellipse 50% 50% at 50% 50%, #000 74%, transparent 100%);
    mask-image: radial-gradient(ellipse 50% 50% at 50% 50%, #000 74%, transparent 100%); }
  #plane svg { width: 100%; height: 100%; display: block; }
  #clouds, #overlay { position: fixed; inset: 0; pointer-events: none; }
  #waiting { position: fixed; inset: 0; display: grid; place-items: center; font: 600 15px var(--ui); letter-spacing: .25em;
    text-transform: uppercase; color: var(--mist); background: var(--night); z-index: 5; padding: 24px; text-align: center; }
  #waiting[hidden] { display: none; }
  #scrim { position: fixed; inset: 0; pointer-events: none;
    background: linear-gradient(180deg, rgba(8,10,13,.85) 0, rgba(8,10,13,0) 190px), linear-gradient(0deg, rgba(8,10,13,.8) 0, rgba(8,10,13,0) 120px); }
  /* Smoke: a tiling texture drawn once at load (--smoke), drifted in two layers
     at different speeds and scales inside a soft mask, so it billows. Only
     transforms animate, which the browser composites cheaply. */
  .smoke { position: absolute; overflow: hidden; pointer-events: none;
    -webkit-mask-image: radial-gradient(closest-side, #000 25%, rgba(0,0,0,.55) 60%, transparent 100%);
    mask-image: radial-gradient(closest-side, #000 25%, rgba(0,0,0,.55) 60%, transparent 100%); }
  .smoke::before, .smoke::after { content: ''; position: absolute; top: -50%; left: 0; width: 300%; height: 200%;
    background-image: var(--smoke); background-size: 380px 380px; animation: roll 70s linear infinite; }
  .smoke::after { background-size: 560px 560px; opacity: .7; animation-duration: 110s; animation-direction: reverse; top: -30%; }
  @keyframes roll { from { transform: translate3d(0, 0, 0); } to { transform: translate3d(-33.333%, 0, 0); } }
  .cloud { opacity: .38; animation: drift linear infinite; }
  .fogbank { transform: translate(-50%, -50%); opacity: .97; }
  .fogbank::before { background-color: rgba(214,221,226,.55); }
  #haze { position: fixed; left: 0; right: 0; top: 0; pointer-events: none; overflow: hidden;
    background: linear-gradient(180deg, rgba(150,165,178,0) 0%, rgba(150,165,178,.07) 55%, rgba(190,202,212,.24) 86%, rgba(190,202,212,0) 100%); }
  #haze::after { content: ''; position: absolute; left: 0; bottom: 0; width: 300%; height: 220px; opacity: .22;
    background-image: var(--smoke); background-size: 520px 520px; animation: roll 140s linear infinite;
    -webkit-mask-image: linear-gradient(180deg, transparent, #000 45%, #000 70%, transparent); mask-image: linear-gradient(180deg, transparent, #000 45%, #000 70%, transparent); }
  #localmap .mistroll { transform-box: fill-box; animation: roll 160s linear infinite; }
  #localmap .mistroll.slow { animation-duration: 260s; animation-direction: reverse; }
  @keyframes puff { 0% { transform: translate(0, 0) scale(.6); opacity: 0; } 15% { opacity: .5; } 100% { transform: translate(6px, -46px) scale(2.4); opacity: 0; } }
  #localmap .puff { transform-box: fill-box; transform-origin: 50% 50%; animation: puff 3.6s ease-out infinite; }
  @keyframes drift { from { transform: translateX(-30vw); } to { transform: translateX(130vw); } }
  .loc { position: absolute; transform: translate(-50%, -100%); pointer-events: auto; cursor: pointer; text-align: center; }
  .loc svg { display: block; margin: 0 auto; filter: drop-shadow(0 2px 3px rgba(0,0,0,.8)); transition: transform .15s; }
  .loc:hover svg, .loc.sel svg { transform: scale(1.2); }
  .loc .name { margin-top: 4px; font-size: 13px; letter-spacing: .06em; white-space: nowrap; text-shadow: 0 1px 3px #000, 0 0 8px #000; }
  .loc .label { max-width: 220px; margin: 0 auto; }
  .loc .name, .loc .real { overflow: hidden; text-overflow: ellipsis; max-width: 220px; }
  .loc.muted .label { visibility: hidden; }
  .loc:hover, .loc.sel, .loc:focus { z-index: 3; }
  .loc:hover .label, .loc.sel .label, .loc:focus .label { visibility: visible; }
  .loc:hover .label, .loc:focus .label { background: rgba(10,12,15,.72); padding: 2px 6px; max-width: 320px; }
  .loc:hover .name, .loc:hover .real, .loc:focus .name, .loc:focus .real { white-space: normal; max-width: 320px; }
  .loc.reached .name { color: var(--bone); }
  .loc.frontier .name { color: #fff; font-weight: 600; }
  .loc.ahead .name { color: #c3cbd1; }
  .loc.foresight .name { color: #9aa4ab; }
  .loc.foresight { opacity: .65; }
  .badge { display: inline-block; margin-top: 2px; padding: 0 6px; font: 600 12px var(--ui); letter-spacing: .06em; border-radius: 2px;
    background: rgba(10,12,15,.75); border: 1px solid currentColor; text-shadow: none; }
  .badge.warn { color: #e07a6a; margin-left: 4px; }
  .badge.key { color: var(--gold); margin-left: 4px; }
  .keep { position: relative; display: inline-block; }
  .foe { position: absolute; right: -14px; top: -6px; display: flex; align-items: center; filter: drop-shadow(0 1px 2px #000); }
  .foe b { font: 600 11px var(--ui); margin-left: 1px; }
  .foe.alive { color: #e0584a; animation: menace 1.8s ease-in-out infinite; }
  .foe.beaten { color: #6c757c; }
  .foe.beaten::after { content: ''; position: absolute; left: -1px; right: -1px; top: 7px; height: 2px; background: #7fb08a; transform: rotate(-35deg); }
  @keyframes menace { 0%, 100% { filter: drop-shadow(0 0 2px rgba(224,88,74,.4)); } 50% { filter: drop-shadow(0 0 7px rgba(224,88,74,.95)); } }
  .lair { position: absolute; transform: translate(-50%, -100%); text-align: center; pointer-events: auto; cursor: pointer; z-index: 2; }
  .lair svg { display: block; margin: 0 auto; filter: drop-shadow(0 0 14px rgba(192,88,74,.7)); }
  .lair .bossname { margin-top: 4px; font: 700 15px var(--title); letter-spacing: .14em; text-transform: uppercase; color: #e07a6a; text-shadow: 0 2px 6px #000, 0 0 12px #000; white-space: nowrap; }
  .lair .bosskick { font: 500 11px var(--ui); letter-spacing: .3em; text-transform: uppercase; color: var(--mist); text-shadow: 0 1px 4px #000; }
  .loc .real { margin-top: 1px; font-size: 11px; letter-spacing: .04em; color: var(--dim); white-space: nowrap; text-shadow: 0 1px 3px #000, 0 0 8px #000; }
  .loc.frontier .real { color: var(--mist); }
  .hold .label { max-width: 300px; }
  .hold .chapline { margin-top: 4px; font: 500 11px var(--ui); letter-spacing: .32em; color: var(--dim); text-transform: uppercase; text-shadow: 0 1px 3px #000; white-space: nowrap; }
  .hold .name { margin-top: 1px; font: 700 18px var(--title); letter-spacing: .12em; text-transform: uppercase; max-width: 300px; text-shadow: 0 2px 6px #000, 0 0 14px rgba(0,0,0,.9); }
  .hold .real { font-size: 12px; letter-spacing: .08em; max-width: 300px; }
  .hold .name, .hold .real { white-space: normal; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; }
  .hold .vline { margin-top: 2px; font: 500 12px var(--ui); letter-spacing: .1em; color: var(--blood); text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 300px; text-shadow: 0 1px 4px #000; }
  .hold .badges { margin-top: 4px; display: flex; gap: 4px; justify-content: center; flex-wrap: wrap; }
  .hold .badge { margin: 0; }
  .badge.prog { color: var(--mist); letter-spacing: 0; }
  .hold.fog { opacity: .8; }
  .hold.fog .name { color: #5d676e; text-shadow: none; font-size: 15px; }
  .hold.fog .chapline, .hold.fog .real { color: #6d777e; text-shadow: none; }
  .hold.fog .vline { color: #7d6a66; text-shadow: none; }
  .loc.hold:hover .name, .loc.hold:focus .name { white-space: normal; }
  #panel .ms { border-top: 1px solid rgba(233,228,216,.1); }
  #panel .ms:first-of-type { border-top: 0; }
  #panel .mshead { display: grid; grid-template-columns: 16px 1fr auto; gap: 8px; align-items: baseline; padding: 7px 0; cursor: pointer; font-size: 15px; color: var(--mist); }
  #panel .mshead:hover { color: #fff; }
  #panel .ms.next .msn { color: #fff; font-weight: 600; }
  #panel .msr { display: block; font-size: 12px; color: var(--dim); font-weight: 400; letter-spacing: .02em; }
  #panel .msm { font-size: 13px; white-space: nowrap; }
  #panel .msbody { padding: 2px 0 10px 24px; }
  #panel .msbody .label { margin-top: 8px; }
  #panel .ms:focus-visible { outline: 1px solid var(--gold); outline-offset: 2px; }
  #panel .realname { margin: -2px 0 8px; font-size: 14px; letter-spacing: .06em; color: var(--mist); }
  #panel .sub { font-size: 13px; color: var(--dim); margin: 2px 0 4px 18px; }
  #ring { color: var(--gold) !important; letter-spacing: .08em; }
  .marker { position: absolute; left: 50%; bottom: calc(100% + 2px); transform: translateX(-50%); animation: bob 1.6s ease-in-out infinite; }
  @keyframes bob { 0%, 100% { transform: translate(-50%, 0); } 50% { transform: translate(-50%, -6px); } }
  #compass { position: fixed; top: 18px; left: 50%; transform: translateX(-50%); width: min(640px, 80vw); height: 34px;
    border-top: 1px solid rgba(233,228,216,.35); border-bottom: 1px solid rgba(233,228,216,.35);
    background: linear-gradient(90deg, transparent, rgba(10,12,15,.55) 15%, rgba(10,12,15,.55) 85%, transparent); overflow: hidden; }
  #compass .tick { position: absolute; top: 7px; transform: translateX(-50%); font: 600 15px var(--ui); letter-spacing: .1em; color: var(--bone); }
  #compass .cm { position: absolute; top: 9px; transform: translateX(-50%); }
  header { position: fixed; top: 64px; left: 28px; max-width: 420px; pointer-events: none; }
  header h1 { margin: 0; font: 700 22px var(--title); letter-spacing: .16em; text-transform: uppercase; text-shadow: 0 2px 8px #000; }
  header p { margin: 6px 0 0; font-size: 15px; color: var(--mist); text-shadow: 0 1px 4px #000; line-height: 1.3; }
  #panel { position: fixed; right: 24px; top: 70px; width: 330px; max-height: calc(100vh - 140px); overflow: auto;
    background: linear-gradient(180deg, rgba(14,17,21,.99), rgba(14,17,21,.98)); z-index: 4; border: 1px solid rgba(233,228,216,.18);
    padding: 18px 20px; box-shadow: 0 10px 40px rgba(0,0,0,.6); }
  #panel h2 { margin: 2px 0 2px; font: 700 18px var(--title); letter-spacing: .1em; text-transform: uppercase; }
  #panel .kicker { font-size: 12px; letter-spacing: .3em; color: var(--dim); text-transform: uppercase; }
  #panel .state { font-size: 14px; letter-spacing: .08em; text-transform: uppercase; margin-bottom: 10px; }
  #panel .rule { height: 1px; margin: 12px 0; background: linear-gradient(90deg, transparent, rgba(233,228,216,.35), transparent); }
  #panel .label { font-size: 12px; letter-spacing: .25em; color: var(--dim); text-transform: uppercase; margin-bottom: 6px; }
  #panel .text { font-size: 15px; line-height: 1.35; color: var(--mist); }
  .road { display: grid; grid-template-columns: 14px 1fr auto; gap: 8px; align-items: center; font-size: 15px; padding: 3px 0; }
  .road.chosen { color: #fff; font-weight: 600; }
  .road:not(.chosen) { color: var(--mist); }
  .odds { font-variant-numeric: tabular-nums; }
  .bar { grid-column: 2 / 4; height: 3px; background: rgba(233,228,216,.12); margin-top: -1px; }
  .bar i { display: block; height: 100%; }
  .boost { grid-column: 2 / 4; font-size: 13px; color: var(--gold); opacity: .85; letter-spacing: .03em; }
  .quest { border-left: 2px solid var(--gold); padding: 4px 0 4px 10px; font-size: 15px; }
  footer { position: fixed; left: 28px; bottom: 20px; right: 380px; display: flex; gap: 22px; flex-wrap: wrap;
    font-size: 13px; letter-spacing: .14em; text-transform: uppercase; color: var(--dim); pointer-events: none; }
  footer b { color: var(--bone); font-weight: 600; }
  .key { display: inline-block; min-width: 20px; padding: 0 5px; border: 1px solid rgba(233,228,216,.4); border-radius: 3px; color: var(--bone); text-align: center; margin-right: 6px; }
  button { pointer-events: auto; font: 600 13px var(--ui); letter-spacing: .14em; text-transform: uppercase; color: var(--bone);
    background: rgba(14,17,21,.7); border: 1px solid rgba(233,228,216,.3); padding: 6px 12px; cursor: pointer; }
  button:hover { border-color: var(--gold); color: #fff; }
  #home { position: fixed; left: 28px; bottom: 52px; }
  @media (max-width: 820px) {
    #panel { left: 12px; right: 12px; top: auto; bottom: 12px; width: auto; max-height: 42vh; }
    header { left: 14px; top: 60px; max-width: calc(100vw - 28px); }
    header h1 { font-size: 16px; }
    header p { display: none; }
    footer { display: none; }
    #home { left: 14px; bottom: auto; top: 100px; }
    .loc .name { font-size: 11px; }
    .hold .name { font-size: 14px; }
    .hold .real, .hold .vline { display: none; }
  }
  /* The local map: a hold seen from above, its milestones as places on its land. */
  #local { position: fixed; inset: 0; right: 380px; z-index: 3; background: #1e242a; display: flex; flex-direction: column; }
  #local[hidden] { display: none; }
  #localbar { display: flex; align-items: center; gap: 16px; padding: 18px 28px 6px; }
  #localbar .where { min-width: 0; }
  #back { flex-shrink: 0; max-width: 260px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #localbar .kick { font-size: 12px; letter-spacing: .3em; color: var(--dim); text-transform: uppercase; }
  #localbar h2 { margin: 2px 0 0; font: 700 22px var(--title); letter-spacing: .14em; text-transform: uppercase; text-shadow: 0 2px 8px #000; }
  #localbar .real { font-size: 14px; color: var(--mist); letter-spacing: .05em; }
  #localbar .vil { font-size: 13px; letter-spacing: .1em; color: var(--blood); text-transform: uppercase; }
  #localmap { flex: 1; min-height: 0; padding: 0 20px 20px; }
  #local { isolation: isolate; }
  #localmap svg { width: 100%; height: 100%; display: block; }
  #localmap .site { cursor: pointer; }

  #localnav { display: flex; justify-content: space-between; gap: 12px; padding: 0 28px 18px; }
  #localnav button { max-width: 48%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #localmap .site:focus { outline: none; }
  #localmap .site:focus .halo, #localmap .site:hover .halo { opacity: .55; }
  #localmap .site.sel .halo { opacity: .9; }
  #localmap .chamber { cursor: pointer; }
  #localmap .chamber:focus { outline: none; }
  #localmap .chamber text { paint-order: stroke; stroke: rgba(8,10,12,.85); stroke-width: 4px; stroke-linejoin: round; }
  #localmap .chamber:hover > polygon:first-of-type, #localmap .chamber:focus > polygon:first-of-type { stroke: rgba(232,196,106,.55); stroke-width: 2px; }
  #localmap .chamber.sel > polygon:first-of-type { stroke: #e8c46a; stroke-width: 2.5px; }
  @keyframes flick { 0%, 100% { opacity: 1; transform: scaleY(1); } 30% { opacity: .82; transform: scaleY(.9); } 60% { opacity: .95; transform: scaleY(1.06); } }
  @keyframes glow { 0%, 100% { opacity: .5; } 50% { opacity: .36; } }
  #localmap .flame { transform-box: fill-box; transform-origin: 50% 100%; animation: flick 1.3s ease-in-out infinite; }
  #localmap .glow { animation: glow 2.1s ease-in-out infinite; }
  #panel .backrow { margin: -4px 0 12px; padding: 4px 10px; font-size: 12px; }
  #localmap .bob { animation: bobsvg 1.6s ease-in-out infinite; }
  @keyframes bobsvg { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
  @keyframes march { to { stroke-dashoffset: -28; } }
  #localmap .pulseline { animation: march 1.4s linear infinite; }
  #localnav[hidden] { display: none; }
  #localmap .edge:hover text { fill: #fff; }
  @keyframes pulse { 0% { r: 20; opacity: .7; } 100% { r: 40; opacity: 0; } }
  #localmap .pulse { animation: pulse 2s ease-out infinite; }
  body.local-open #compass, body.local-open header, body.local-open footer, body.local-open #home, body.local-open #overlay, body.local-open #clouds, body.local-open #haze { display: none; }
  @media (max-width: 820px) {
    #local { right: 0; bottom: calc(42vh + 20px); }
    #localbar { padding: 14px 14px 4px; }
    #localbar h2 { font-size: 16px; }
    #localbar .real, #localbar .vil { display: none; }
    #localmap { padding: 0 6px 6px; overflow-y: auto; }
    #localmap svg { height: auto; }
    #localnav { padding: 0 10px 8px; }
  }
  @media (prefers-reduced-motion: reduce) { .cloud, .marker, .foe.alive, #localmap .pulse, #localmap .bob, #localmap .pulseline, #localmap .flame, #localmap .glow, .smoke::before, .smoke::after, #haze::after, #localmap .mistroll, #localmap .puff { animation: none; } }
</style>
</head>
<body>
<div id="stage"><div id="plane"></div></div>
<div id="haze"></div>
<div id="clouds"></div>
<div id="scrim"></div>
<div id="overlay"></div>
<div id="compass"></div>
<header><h1 id="title"></h1><p id="outcome"></p><p id="ring"></p></header>
<aside id="panel" aria-live="polite"></aside>
<div id="waiting">Unrolling the map…</div>
<button id="home" type="button">◉ Where we are</button>
<section id="local" hidden aria-label="Local map"><div id="localbar"><button id="back" type="button">← World map</button><div class="where" id="localwhere"></div></div><div id="localmap"></div><nav id="localnav" aria-label="Neighbouring holds"></nav></section>
<footer><span><span class="key">Drag</span>pan</span><span><span class="key">Scroll</span>zoom</span><span><span class="key">Click</span>a hold</span><span><span class="key">Esc</span>back</span><span id="lvl"></span><span id="upd"></span></footer>
<script id="data" type="application/json">__DATA__</script>
<script>
(function () {
  var EMBEDDED = JSON.parse(document.getElementById('data').textContent);
  // A tiling smoke texture: periodic value noise in a few octaves, soft white
  // billows on transparency. Drawn once, shared by every cloud, bank and mist.
  (function makeSmoke() {
    try {
      var N = 256, cv = document.createElement('canvas'); cv.width = N; cv.height = N;
      var cx2 = cv.getContext('2d'); if (!cx2) return;
      var img = cx2.createImageData(N, N), acc = new Float32Array(N * N), s0 = 1337;
      function r() { s0 = (s0 * 1103515245 + 12345) >>> 0; return s0 / 4294967296; }
      [[4, .5], [8, .27], [16, .14], [32, .07], [64, .03]].forEach(function (oc) {
        var P = oc[0], g = [], cell = N / P; for (var q = 0; q < P * P; q++) g.push(r());
        for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
          var gx = x / cell, gy = y / cell, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
          fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
          var a = g[(y0 % P) * P + (x0 % P)], b = g[(y0 % P) * P + ((x0 + 1) % P)], c = g[((y0 + 1) % P) * P + (x0 % P)], d = g[((y0 + 1) % P) * P + ((x0 + 1) % P)];
          acc[y * N + x] += oc[1] * (a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy);
        }
      });
      for (var i2 = 0; i2 < N * N; i2++) { var v = Math.max(0, Math.min(1, (acc[i2] - 0.36) * 2.1)); img.data[i2 * 4] = 236; img.data[i2 * 4 + 1] = 240; img.data[i2 * 4 + 2] = 244; img.data[i2 * 4 + 3] = Math.round(v * v * (3 - 2 * v) * 255); }
      cx2.putImageData(img, 0, 0);
      document.documentElement.style.setProperty('--smoke', 'url(' + cv.toDataURL('image/png') + ')');
    } catch (e) {}
  })();
  function start(D) {
  var M = D.map, W = 2400, H = 1400;
  var NS = 'http://www.w3.org/2000/svg';
  var store = { get: function (k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
                set: function (k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} } };

  // A stable random so the land doesn't reshape on every redraw.
  var seed = 0; for (var i = 0; i < M.campaign.length; i++) seed = (seed * 31 + M.campaign.charCodeAt(i)) >>> 0;
  function rnd() { seed = (seed + 0x6D2B79F5) >>> 0; var t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }

  document.getElementById('title').textContent = M.campaign;
  document.getElementById('outcome').textContent = M.outcome || '';
  var ringN = (D.keys || []).length;
  document.getElementById('ring').textContent = ringN ? '🗝 Keyring · ' + ringN + ' key' + (ringN === 1 ? '' : 's') + ' held' : '';
  document.getElementById('lvl').innerHTML = 'Party <b>level ' + D.level.level + '</b> · ' + esc(D.level.title);
  document.getElementById('upd').textContent = 'Drawn ' + new Date(D.updated).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function el(tag, attrs, parent) { var n = document.createElementNS(NS, tag); for (var k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; }

  function bossesAt(id) { return (D.bosses || []).filter(function (b) { return b.milestone === id; }); }
  function keysFor(id) { return (D.keys || []).filter(function (k) { return k.opens.indexOf(id) >= 0; }); }
  var SKULL = '<svg width="16" height="16" viewBox="0 0 16 16"><path d="M8 1C4.1 1 1.5 3.6 1.5 7c0 2 .9 3.4 2.3 4.2V14h2v-1.5h1.2V14h2v-1.5h1.2V14h2v-2.8c1.4-.8 2.3-2.2 2.3-4.2C14.5 3.6 11.9 1 8 1z" fill="currentColor"/><circle cx="5.4" cy="7.4" r="1.6" fill="#12161b"/><circle cx="10.6" cy="7.4" r="1.6" fill="#12161b"/></svg>';
  var LAIR = '<svg width="58" height="58" viewBox="0 0 58 58"><path d="M6 56V30l6-6v-8h5v5l5-5V6l7-5 7 5v10l5 5v-5h5v8l6 6v26z" fill="#1a0d0c" stroke="#c0584a" stroke-width="1.6"/><path d="M24 56V44a5 5 0 0 1 10 0v12" fill="#c0584a" opacity=".85"/><circle cx="29" cy="19" r="2.4" fill="#e07a6a"/></svg>';
  function showBoss() {
    locs.forEach(function (x) { x.node.classList.remove('sel'); });
    // Bring the lair into view, clear of the panel.
    if (lair) { cam.x = (W / 2 - lair.x) * cam.z * 0.8 - Math.min(260, window.innerWidth * 0.15); cam.y = (H / 2 - lair.y) * cam.z * 0.5; apply(); }
    var done = M.arcs.length > 0 && M.arcs.every(function (a) { return a.status === 'done'; });
    var standing = (D.bosses || []).filter(function (b) { return b.status === 'alive'; }).length;
    panel.innerHTML = '<div class="kicker">The end of the road</div><h2>☠ ' + esc(M.boss.lore || M.boss.name) + '</h2>' + (M.boss.lore ? '<div class="realname">' + esc(M.boss.name) + '</div>' : '') + '<div class="state" style="color:' + (done ? '#7fb08a' : '#e07a6a') + '">' + (done ? 'Defeated' : 'The big boss') + '</div>' +
      (M.boss.note ? '<div class="text">' + esc(M.boss.note) + '</div><div class="rule"></div>' : '<div class="rule"></div>') +
      '<div class="label">Beaten when</div><div class="text">' + esc(M.outcome || 'every arc is conquered') + '</div><div class="rule"></div>' +
      '<div class="text">' + (standing ? standing + ' mini boss' + (standing === 1 ? '' : 'es') + ' still standing on the road.' : 'No mini bosses standing on the road.') + ' ' + ((D.keys || []).length ? (D.keys.length + ' key' + (D.keys.length === 1 ? '' : 's') + ' on the keyring.') : '') + '</div>';
  }
  function oddsColor(o) { return o >= 0.65 ? '#7fb08a' : o >= 0.4 ? '#d9b45a' : '#c0584a'; }
  // The best road's odds, and the level the easiest road needs when it's above the party's.
  function riskOf(ms) {
    var rated = (ms.routes || []).filter(function (r) { return typeof r.odds === 'number'; });
    var best = rated.length ? Math.max.apply(null, rated.map(function (r) { return r.odds; })) : null;
    var dcs = (ms.routes || []).map(function (r) { return r.dc; }).filter(function (x) { return typeof x === 'number'; });
    var easiest = dcs.length ? Math.min.apply(null, dcs) : null, needs = null;
    if (easiest !== null && easiest > D.level.maxDc) { var rung = D.ladder.find(function (l) { return l.maxDc >= easiest; }); needs = rung ? rung.level : null; }
    return { best: best, needs: needs, easiest: easiest };
  }

  // --- Lay out the land: one hold per arc, its keep at the heart and its
  // milestones inside, laid across the land with the road winding between them.
  var holds = M.arcs.map(function (arc, ai) { return { arc: arc, ai: ai, fog: arc.status === 'fog' }; });
  var stops = holds;
  var currentArc = M.arcs.find(function (a) { return a.status === 'current'; }) || M.arcs.find(function (a) { return a.status !== 'done'; }) || null;
  var frontier = null;
  holds.forEach(function (h) {
    h.state = h.fog ? 'fog' : h.arc.status === 'done' ? 'reached' : h.arc === currentArc ? 'frontier' : h.arc.status === 'next' ? 'foresight' : 'ahead';
    if (h.state === 'frontier') frontier = h;
    h.next = h.arc.milestones.find(function (m) { return m.status !== 'reached'; }) || null;
  });
  var lairSlot = M.boss ? 1 : 0;
  var n = Math.max(holds.length + lairSlot, 1);
  var cols = Math.max(1, Math.min(4, Math.ceil(Math.sqrt(n * 1.6)))), rows = Math.ceil(n / cols);
  var CW = 640, CH = 540;
  W = Math.max(2600, cols * CW + 1000); H = Math.max(1700, rows * CH + 1100);
  var planeEl = document.getElementById('plane');
  planeEl.style.width = W + 'px'; planeEl.style.height = H + 'px'; planeEl.style.marginLeft = (-W / 2) + 'px'; planeEl.style.marginTop = (-H / 2) + 'px';
  var ox = (W - cols * CW) / 2, oy = H - rows * CH - 360;
  // The road snakes: left to right, then back, row by row.
  function slot(i) { var r = Math.floor(i / cols), c = i % cols; if (r % 2) c = cols - 1 - c; return { x: ox + CW / 2 + c * CW + (rnd() - 0.5) * 140, y: oy + CH / 2 + r * CH + (rnd() - 0.5) * 100 }; }
  holds.forEach(function (h, i) { var p = slot(i); h.x = p.x; h.y = p.y; });
  var lair = M.boss ? slot(holds.length) : null;

  // --- The land.
  var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, 'aria-hidden': 'true' }, document.getElementById('plane'));
  var defs = el('defs', {}, svg);
  var f = el('filter', { id: 'grain', x: '0', y: '0', width: '100%', height: '100%' }, defs);
  el('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.9', numOctaves: '2', seed: '7' }, f);
  el('feColorMatrix', { type: 'matrix', values: '0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .05 0' }, f);
  var soft = el('filter', { id: 'soft', x: '-50%', y: '-50%', width: '200%', height: '200%' }, defs); el('feGaussianBlur', { stdDeviation: '22' }, soft);
  // The world in shaded relief, like each hold's local map: a height field of
  // fractal noise lit from the north-west, with snow on the highest ground.
  var wr = el('filter', { id: 'wrelief', x: '0', y: '0', width: '100%', height: '100%', 'color-interpolation-filters': 'sRGB' }, defs);
  el('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.0011', numOctaves: '6', seed: String(1 + (seed % 997)), result: 'noise' }, wr);
  el('feColorMatrix', { in: 'noise', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.8 0 0 0 -0.4', result: 'raw' }, wr);
  var tf = el('feComponentTransfer', { in: 'raw', result: 'shaped' }, wr); el('feFuncA', { type: 'table', tableValues: '0 0.01 0.03 0.07 0.15 0.32 0.6 0.85 1' }, tf);
  el('feGaussianBlur', { in: 'shaped', stdDeviation: '2.5', result: 'height' }, wr);
  var wl = el('feDiffuseLighting', { in: 'height', surfaceScale: '95', diffuseConstant: '1.1', 'lighting-color': '#e2e6ea', result: 'shade' }, wr);
  el('feDistantLight', { azimuth: '225', elevation: '52' }, wl);
  el('feComposite', { in: 'shade', in2: 'SourceGraphic', operator: 'arithmetic', k1: '1', k2: '0', k3: '0', k4: '0', result: 'land' }, wr);
  var sc = el('feComponentTransfer', { in: 'height', result: 'peaks' }, wr); el('feFuncA', { type: 'table', tableValues: '0 0 0 0 0 0 0 .2 .85 1' }, sc);
  el('feFlood', { 'flood-color': '#f5f7f9', result: 'white' }, wr);
  el('feComposite', { in: 'white', in2: 'peaks', operator: 'in', result: 'snow0' }, wr);
  el('feComposite', { in: 'snow0', in2: 'shade', operator: 'arithmetic', k1: '1.05', k2: '0', k3: '0', k4: '0', result: 'snow' }, wr);
  var wm = el('feMerge', {}, wr); el('feMergeNode', { in: 'land' }, wm); el('feMergeNode', { in: 'snow' }, wm);
  el('rect', { width: W, height: H, fill: '#929ba3', filter: 'url(#wrelief)' }, svg);
  function blob(cx, cy, rx, ry, n) {
    var pts = []; for (var b2 = 0; b2 < n; b2++) { var ang = (b2 / n) * Math.PI * 2, rr = 0.84 + rnd() * 0.22; pts.push([cx + Math.cos(ang) * rx * rr, cy + Math.sin(ang) * ry * rr]); }
    var d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
    for (var q = 0; q < n; q++) { var p0 = pts[(q - 1 + n) % n], p1 = pts[q], p2 = pts[(q + 1) % n], p3 = pts[(q + 2) % n];
      d += ' C' + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + ' ' + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) + ' ' + (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + ' ' + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) + ' ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1); }
    return d + 'Z';
  }
  // A lake, and a river out of it to the edge of the world.
  var lk = null, far = -1;
  for (var lt = 0; lt < 40; lt++) {
    var cand = { x: W * (0.1 + rnd() * 0.8), y: H * (0.1 + rnd() * 0.8) }, near = Infinity;
    // Keeps stand upright on the tilted land, so water just beyond one hides behind it: count ground north of a hold as nearer.
    holds.concat(lair ? [lair] : []).forEach(function (h) { var dx = h.x - cand.x, dy = (h.y - cand.y) * (cand.y < h.y ? 0.45 : 1.4); near = Math.min(near, Math.sqrt(dx * dx + dy * dy)); });
    if (near > far) { far = near; lk = cand; }
  }
  var lakeD = blob(lk.x, lk.y, 170, 90, 9);
  var edges = [{ x: -20, y: lk.y + (rnd() - 0.5) * 400, d: lk.x }, { x: W + 20, y: lk.y + (rnd() - 0.5) * 400, d: W - lk.x }, { x: lk.x + (rnd() - 0.5) * 500, y: -20, d: lk.y }, { x: lk.x + (rnd() - 0.5) * 500, y: H + 20, d: H - lk.y }];
  var to = edges.sort(function (p1, p2) { return p1.d - p2.d; })[0], bendX = (lk.x + to.x) / 2 + (rnd() - 0.5) * 300, bendY = (lk.y + to.y) / 2 + (rnd() - 0.5) * 300;
  var river = 'M' + lk.x + ' ' + lk.y + ' Q' + bendX + ' ' + bendY + ' ' + to.x + ' ' + to.y;
  el('path', { d: river, fill: 'none', stroke: '#1c252c', 'stroke-width': '12', 'stroke-opacity': '.6', 'stroke-linecap': 'round' }, svg);
  el('path', { d: river, fill: 'none', stroke: '#4d6474', 'stroke-width': '7', 'stroke-linecap': 'round' }, svg);
  el('path', { d: river, fill: 'none', stroke: '#8fa6b4', 'stroke-width': '1.6', 'stroke-opacity': '.5', 'stroke-linecap': 'round' }, svg);
  el('path', { d: lakeD, fill: '#2f4352', stroke: '#18212a', 'stroke-width': '4' }, svg);
  el('path', { d: lakeD, fill: 'none', stroke: '#8fa6b4', 'stroke-opacity': '.45', 'stroke-width': '1.6', transform: 'translate(0 -2)' }, svg);
  // Each hold's land: paler, flatter ground with a dotted border, brighter where the party has been.
  holds.forEach(function (h) {
    if (h.fog) return;
    var bd = blob(h.x, h.y + 20, 290, 200, 11);
    el('path', { d: bd, fill: h.state === 'reached' ? '#a9b8ad' : h.state === 'frontier' ? '#b4bdc4' : '#8d969e', opacity: h.state === 'reached' || h.state === 'frontier' ? .2 : .1, filter: 'url(#soft)' }, svg);
    el('path', { d: bd, fill: 'none', stroke: '#efe9dc', 'stroke-opacity': h.state === 'frontier' ? '.6' : '.38', 'stroke-width': '2.6', 'stroke-dasharray': '2 11', 'stroke-linecap': 'round' }, svg);
  });

  // The road: travelled solid, ahead dashed, into the fog faint.
  function curve(pts) { if (!pts.length) return ''; var d = 'M' + pts[0].x + ' ' + pts[0].y; for (var i = 1; i < pts.length; i++) { var a = pts[i - 1], b = pts[i], my = (a.y + b.y) / 2; d += Math.abs(a.y - b.y) > CH * 0.5 ? ' C' + a.x + ' ' + my + ' ' + b.x + ' ' + my + ' ' + b.x + ' ' + b.y : ' C' + ((a.x + b.x) / 2) + ' ' + a.y + ' ' + ((a.x + b.x) / 2) + ' ' + b.y + ' ' + b.x + ' ' + b.y; } return d; }
  var fi = frontier ? holds.indexOf(frontier) : 0;
  var lastSeen = holds.reduce(function (m, s, i) { return s.fog ? m : i; }, 0);
  var walked = holds.slice(0, fi + 1), ahead = holds.slice(fi, lastSeen + 1), lost = holds.slice(lastSeen);
  el('path', { d: curve(holds.slice(0, lastSeen + 1)), fill: 'none', stroke: '#101418', 'stroke-width': '11', 'stroke-opacity': '.45', 'stroke-linecap': 'round' }, svg);
  el('path', { d: curve(walked), fill: 'none', stroke: '#f4efe4', 'stroke-width': '5', 'stroke-opacity': '.9', 'stroke-linecap': 'round' }, svg);
  el('path', { d: curve(ahead), fill: 'none', stroke: '#efe9dc', 'stroke-width': '3.6', 'stroke-opacity': '.55', 'stroke-dasharray': '11 13', 'stroke-linecap': 'round' }, svg);
  el('path', { d: curve(lair ? lost.concat([lair]) : lost), fill: 'none', stroke: '#e9e4d8', 'stroke-width': '3', 'stroke-opacity': '.18', 'stroke-dasharray': '4 16' }, svg);
  if (lair) {
    el('ellipse', { cx: lair.x, cy: lair.y, rx: 250, ry: 150, fill: '#5a1712', opacity: 0.55, filter: 'url(#soft)' }, svg);
    lair.anchor = el('circle', { cx: lair.x, cy: lair.y, r: 1, fill: 'none' }, svg);
  }
  el('rect', { width: W, height: H, filter: 'url(#grain)' }, svg);
  holds.forEach(function (h) { h.anchor = el('circle', { cx: h.x, cy: h.y, r: 1, fill: 'none' }, svg); });
  var horizon = el('circle', { cx: W / 2, cy: H * 0.04, r: 1, fill: 'none' }, svg), hazeEl = document.getElementById('haze');

  // --- Overlay: each hold's keep, drawn upright like a signpost.
  var overlay = document.getElementById('overlay'), clouds = document.getElementById('clouds');
  var FORT = '<svg width="46" height="50" viewBox="0 0 46 50"><path d="M3 49V24h5v-6h4v6h3V10H12V3h5v4h3V3h6v4h3V3h5v7h-3v14h3v-6h4v6h5v25z" fill="FILL" stroke="STROKE" stroke-width="1.6"/><path d="M18 49v-9a5 5 0 0 1 10 0v9" fill="#12161b"/>CHECK</svg>';
  var CHECK = '<path d="M14 30l6 6 12-13" fill="none" stroke="#3b6b4c" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>';
  var MARK = '<svg width="22" height="20" viewBox="0 0 22 20"><path d="M2 2h18L11 18z" fill="#e8c46a" stroke="#6a4f12" stroke-width="1.5"/></svg>';
  function holdStats(h) {
    var ms = h.arc.milestones, reached = ms.filter(function (m) { return m.status === 'reached'; }).length;
    var alive = 0, keyBonus = 0;
    ms.forEach(function (m) {
      alive += bossesAt(m.id).filter(function (b) { return b.status === 'alive'; }).length;
      if (m.status !== 'reached') keyBonus += keysFor(m.id).reduce(function (t, k) { return t + k.bonus; }, 0);
    });
    var risk = h.next ? riskOf(h.next) : { best: null, needs: null };
    return { total: ms.length, reached: reached, alive: alive, keyBonus: keyBonus, risk: risk };
  }
  var locs = [];
  holds.forEach(function (h, i) {
    var d = document.createElement('div');
    d.className = 'loc hold ' + h.state; d.tabIndex = 0; d.setAttribute('role', 'button'); d.setAttribute('aria-label', h.arc.name);
    var chap = 'Chapter ' + (h.ai + 1) + (h.state === 'reached' ? ' · conquered' : h.state === 'foresight' ? ' · foresight' : h.state === 'fog' ? ' · uncharted' : '');
    var villain = h.arc.villain ? '<div class="vline">☠ ' + esc(h.arc.villainLore || h.arc.villain) + (h.fog ? ' (rumored)' : '') + '</div>' : '';
    var names = '<div class="name">' + esc(h.arc.lore || h.arc.name) + '</div>' + (h.arc.lore ? '<div class="real">' + esc(h.arc.name) + '</div>' : '');
    if (h.fog) {
      var bank = document.createElement('div'); bank.className = 'smoke fogbank'; clouds.appendChild(bank); h.bank = bank;
      d.innerHTML = '<div class="label"><div class="chapline">' + chap + '</div>' + names + villain + '</div>';
      h.rank = 6;
    } else {
      var st = holdStats(h), badges = '';
      if (st.total) badges += '<span class="badge prog">' + '▰'.repeat(st.reached) + '▱'.repeat(Math.max(0, st.total - st.reached)) + ' ' + st.reached + '/' + st.total + '</span>';
      if (h.state !== 'reached' && st.risk.best !== null) badges += '<span class="badge" style="color:' + oddsColor(st.risk.best) + '">' + Math.round(st.risk.best * 100) + '%</span>';
      if (h.state !== 'reached' && st.risk.needs !== null) badges += '<span class="badge warn" title="The next milestone’s easiest road is above the current level">⚠ L' + st.risk.needs + '</span>';
      if (st.keyBonus) badges += '<span class="badge key">🗝 +' + st.keyBonus + '</span>';
      var icon = FORT.replace('FILL', h.state === 'reached' ? '#e9e4d8' : h.state === 'frontier' ? '#ffffff' : h.state === 'foresight' ? 'none' : '#3a434b')
        .replace('STROKE', h.state === 'foresight' ? '#9aa4ab' : '#0d1014').replace('CHECK', h.state === 'reached' ? CHECK : '');
      var foeMark = st.alive ? '<div class="foe alive" title="' + st.alive + ' mini boss' + (st.alive === 1 ? '' : 'es') + ' still standing">' + SKULL + (st.alive > 1 ? '<b>' + st.alive + '</b>' : '') + '</div>' : '';
      d.innerHTML = (h.state === 'frontier' ? '<div class="marker">' + MARK + '</div>' : '') + '<div class="keep">' + icon + foeMark + '</div>' +
        '<div class="label"><div class="chapline">' + chap + '</div>' + names + villain + (badges ? '<div class="badges">' + badges + '</div>' : '') + '</div>';
      h.rank = h.state === 'frontier' ? 0 : h.state === 'foresight' ? 3 : 4;
    }
    d.title = h.arc.lore ? h.arc.lore + ' — ' + h.arc.name : h.arc.name;
    d.onclick = function () { select(i); openLocal(i); };
    d.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(i); openLocal(i); } };
    overlay.appendChild(d); h.node = d; locs.push(h);
  });
  if (lair) {
    var ld = document.createElement('div'); ld.className = 'lair'; ld.tabIndex = 0; ld.setAttribute('role', 'button'); ld.setAttribute('aria-label', 'The big boss: ' + M.boss.name);
    ld.innerHTML = LAIR + '<div class="bossname">☠ ' + esc(M.boss.lore || M.boss.name) + '</div><div class="bosskick">The big boss' + (M.boss.lore ? ' · ' + esc(M.boss.name) : '') + '</div>';
    ld.onclick = showBoss; ld.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showBoss(); } };
    overlay.appendChild(ld); lair.node = ld;
  }
  for (var c = 0; c < 9; c++) { var w = document.createElement('div'); w.className = 'smoke cloud'; var sz = 320 + rnd() * 480; w.style.width = sz + 'px'; w.style.height = sz * 0.45 + 'px'; w.style.top = (rnd() * 90) + 'vh'; w.style.animationDuration = (90 + rnd() * 90) + 's'; w.style.animationDelay = (-rnd() * 180) + 's'; clouds.appendChild(w); }

  // --- The detail panel: a hold and the milestones inside it.
  var panel = document.getElementById('panel');
  function msDetail(ms, reached) {
    var h = '', quests = D.history.filter(function (q) { return q.milestone === ms.id; });
    if (D.quest && D.quest.milestone === ms.id) h += '<div class="label">Quest underway</div><div class="quest">' + esc(D.quest.name) + (D.quest.dc ? ' · DC ' + D.quest.dc : '') + (D.quest.stage ? ' · ' + esc(D.quest.stage) : '') + '</div>';
    (D.underway || []).filter(function (q) { return q.milestone === ms.id; }).forEach(function (q) { h += '<div class="label">Also underway, in another session</div><div class="quest">' + esc(q.name) + (q.dc ? ' · DC ' + q.dc : '') + (q.stage ? ' · ' + esc(q.stage) : '') + '</div>'; });
    if (ms.check) h += '<div class="label">Won when</div><div class="text">' + esc(ms.check) + '</div>';
    var risk = riskOf(ms);
    if (!reached && risk.needs !== null) h += '<div class="text" style="color:#e07a6a">⚠ Even the easiest road here is DC ' + risk.easiest + '. A level ' + D.level.level + ' party takes quests up to DC ' + D.level.maxDc + ': level ' + risk.needs + ' first, or split it smaller.</div>';
    if (ms.routes && ms.routes.length) {
      h += '<div class="label">Roads</div>';
      ms.routes.forEach(function (r) {
        var o = typeof r.odds === 'number' ? r.odds : null;
        h += '<div class="road' + (r.chosen ? ' chosen' : '') + '"><span>' + (r.chosen ? '▸' : '·') + '</span><span>' + esc(r.name) + '</span><span class="odds" style="color:' + (o === null ? 'var(--dim)' : oddsColor(o)) + '">' + (o === null ? 'sketched' : Math.round(o * 100) + '%') + '</span>' +
          (o === null ? '' : '<div class="bar"><i style="width:' + Math.round(o * 100) + '%;background:' + oddsColor(o) + '"></i></div>') +
          (r.boosts && r.boosts.length ? '<div class="boost">' + r.boosts.map(function (b) { return 'Equip ' + esc(b.skill) + ': ' + (b.value > 0 ? '+' : '') + b.value; }).join(' · ') + '</div>' : '') + '</div>';
      });
    }
    var foes = bossesAt(ms.id);
    if (foes.length) {
      h += '<div class="label">Mini bosses</div>';
      foes.forEach(function (b) { h += '<div class="text">' + (b.status === 'alive' ? '<span style="color:#e07a6a">☠ Standing:</span> ' : '<span style="color:#7fb08a">✓ Beaten:</span> ') + esc(b.lore || b.name) + (b.lore ? '<span style="color:var(--dim)"> · ' + esc(b.name) + '</span>' : '') + (b.note ? '<div class="sub">' + esc(b.note) + '</div>' : '') + '</div>'; });
    }
    var held = keysFor(ms.id);
    if (held.length && !reached) {
      h += '<div class="label">Keys to this door</div>';
      held.forEach(function (k) { h += '<div class="text"><span style="color:var(--gold)">🗝 +' + k.bonus + '</span> ' + esc(k.name) + (k.finding ? '<div class="sub">' + esc(k.finding) + '</div>' : '') + '</div>'; });
    }
    if (quests.length) {
      h += '<div class="label">Quests fought here</div>';
      quests.slice(-6).forEach(function (q) { h += '<div class="text">' + (q.outcome === 'victory' ? '<span style="color:#7fb08a">✓</span> ' : '<span style="color:#c0584a">✕</span> ') + esc(q.quest) + '</div>'; });
    }
    return h || '<div class="text" style="color:var(--dim)">Nothing charted here yet.</div>';
  }
  function select(i, openMs) {
    var hd = holds[i]; if (!hd) return;
    locs.forEach(function (x) { x.node.classList.toggle('sel', x === hd); });
    store.set('dnd-map-sel', String(i));
    var a = hd.arc, stateText = { reached: '<span style="color:#7fb08a">Conquered</span>', frontier: '<span style="color:var(--gold)">The party is here</span>', ahead: 'Ahead', foresight: 'Foresight · not rated', fog: 'Uncharted' }[hd.state];
    var h = '<div class="kicker">Chapter ' + (hd.ai + 1) + '</div><h2>' + esc(a.lore || a.name) + '</h2>' + (a.lore ? '<div class="realname">' + esc(a.name) + '</div>' : '') + '<div class="state">' + stateText + '</div>';
    if (a.villain) h += '<div class="text" style="color:#e07a6a">☠ ' + esc(a.villainLore || a.villain) + (a.villainLore ? '<span style="color:var(--dim)"> · ' + esc(a.villain) + '</span>' : '') + (hd.fog ? ' <span style="color:var(--dim)">(rumored)</span>' : '') + '</div>';
    if (hd.fog) { panel.innerHTML = h + '<div class="rule"></div><div class="text" style="color:var(--dim)">Nothing is charted past the next arc. Its milestones appear when the war table maps it.</div>'; return; }
    h += '<div class="rule"></div><div class="label">Inside the keep</div>';
    var open = openMs || store.get('dnd-map-ms-' + a.id) || (hd.next && hd.state === 'frontier' ? hd.next.id : '');
    a.milestones.forEach(function (ms) {
      var reached = ms.status === 'reached', isNext = hd.next && ms.id === hd.next.id && hd.state === 'frontier';
      var risk = riskOf(ms), foes = bossesAt(ms.id).filter(function (b) { return b.status === 'alive'; }).length;
      var keyB = reached ? 0 : keysFor(ms.id).reduce(function (t, k) { return t + k.bonus; }, 0);
      var marks = (!reached && risk.best !== null ? '<span class="odds" style="color:' + oddsColor(risk.best) + '">' + Math.round(risk.best * 100) + '%</span>' : '') +
        (!reached && risk.needs !== null ? ' <span style="color:#e07a6a">⚠L' + risk.needs + '</span>' : '') + (keyB ? ' <span style="color:var(--gold)">🗝+' + keyB + '</span>' : '') + (foes ? ' <span style="color:#e0584a">☠' + (foes > 1 ? foes : '') + '</span>' : '');
      h += '<div class="ms' + (open === ms.id ? ' open' : '') + (isNext ? ' next' : '') + '" data-ms="' + esc(ms.id) + '" tabindex="0" role="button">' +
        '<div class="mshead"><span class="mst" style="color:' + (reached ? '#7fb08a' : isNext ? 'var(--gold)' : 'var(--dim)') + '">' + (reached ? '✓' : isNext ? '◉' : '◇') + '</span><span class="msn">' + esc(ms.lore || ms.name) + (ms.lore ? '<span class="msr">' + esc(ms.name) + '</span>' : '') + '</span><span class="msm">' + marks + '</span></div>' +
        (open === ms.id ? '<div class="msbody">' + msDetail(ms, reached) + '</div>' : '') + '</div>';
    });
    if (!a.milestones.length) h += '<div class="text" style="color:var(--dim)">No milestones charted.</div>';
    panel.innerHTML = h;
    panel.querySelectorAll('.ms').forEach(function (row) {
      var go = function () { var id = row.getAttribute('data-ms'); var now = open === id ? '' : id; store.set('dnd-map-ms-' + a.id, now); select(i, now || '-'); if (localAt === i) localMap.querySelectorAll('.site').forEach(function (x) { x.classList.toggle('sel', x.getAttribute('data-ms') === now); }); };
      row.querySelector('.mshead').onclick = go;
      row.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
    });
  }

  // --- The local map: click into a hold and see its land from above, its
  // milestones as places along the trail, like a hold's local map.
  var localEl = document.getElementById('local'), localMap = document.getElementById('localmap'), localWhere = document.getElementById('localwhere'), localNav = document.getElementById('localnav');
  var localAt = -1;
  function wrapWords(text, max) {
    var words = String(text).split(/\s+/), lines = [''], i;
    for (i = 0; i < words.length; i++) {
      var cur = lines[lines.length - 1];
      if (cur && (cur + ' ' + words[i]).length > max) { if (lines.length === 2) { lines[1] = (cur + ' ' + words.slice(i).join(' ')).slice(0, max - 1).replace(/\s+\S*$/, '') + '…'; return lines; } lines.push(words[i]); }
      else lines[lines.length - 1] = cur ? cur + ' ' + words[i] : words[i];
    }
    return lines;
  }
  var backBtn = document.getElementById('back'), dungeonAt = '';
  function closeLocal() {
    localAt = -1; dungeonAt = ''; localEl.hidden = true; document.body.classList.remove('local-open'); store.set('dnd-map-local', ''); store.set('dnd-map-dungeon', '');
  }
  // Up one level: from a dungeon to its hold, from a hold to the world.
  function stepOut() { if (dungeonAt && localAt >= 0) { var at = localAt, was = dungeonAt; openLocal(at, was); } else closeLocal(); }
  function openLocal(i, focusMs) {
    var hd = holds[i]; if (!hd || hd.fog) { closeLocal(); return; }
    localAt = i; dungeonAt = ''; localEl.hidden = false; document.body.classList.add('local-open'); store.set('dnd-map-local', String(i)); store.set('dnd-map-dungeon', '');
    backBtn.textContent = '← World map'; localNav.hidden = false;
    var a = hd.arc, ms = a.milestones;
    localWhere.innerHTML = '<div class="kick">Chapter ' + (hd.ai + 1) + ' · local map</div><h2>' + esc(a.lore || a.name) + '</h2>' +
      (a.lore ? '<div class="real">' + esc(a.name) + '</div>' : '') + (a.villain ? '<div class="vil">☠ ' + esc(a.villainLore || a.villain) + '</div>' : '');
    // A rng of its own, so each hold keeps its own land between visits.
    var ls = 7; for (var c0 = 0; c0 < a.id.length; c0++) ls = (ls * 33 + a.id.charCodeAt(c0)) >>> 0;
    function lr() { ls = (ls + 0x6D2B79F5) >>> 0; var t = ls; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
    // On a phone the hold is drawn tall, one place under the next, and scrolls.
    var narrow = window.innerWidth <= 820;
    var n = Math.max(ms.length, 1), lc = narrow ? 1 : n <= 3 ? n : n <= 9 ? 3 : 4, lrw = Math.ceil(n / lc);
    var VW = narrow ? 560 : 1200, VH = narrow ? 140 + n * 230 : Math.max(700, 250 + lrw * 210), mx = narrow ? 80 : 170, my = narrow ? 110 : 150;
    var cellW = (VW - 2 * mx) / lc, cellH = (VH - my - 120) / lrw;
    var sites = ms.map(function (m, k) {
      var r = Math.floor(k / lc), cc = k % lc; if (r % 2) cc = lc - 1 - cc;
      if (narrow) return { m: m, x: VW / 2 + (k % 2 ? 1 : -1) * 70 + (lr() - 0.5) * 30, y: my + 60 + k * 230 };
      return { m: m, x: mx + cellW * (cc + 0.5) + (lr() - 0.5) * cellW * 0.35, y: my + cellH * (r + 0.4) + (lr() - 0.5) * 50 };
    });
    localMap.innerHTML = '';
    var sv = el('svg', { viewBox: '0 0 ' + VW + ' ' + VH, preserveAspectRatio: 'xMidYMid meet', role: 'img', 'aria-label': 'Local map of ' + (a.lore || a.name) }, localMap);
    var df = el('defs', {}, sv);
    // Shaded relief: fractal noise as a height field, lit from the north-west,
    // in the world map's cold greys. Each hold's land comes from its own seed.
    var rf = el('filter', { id: 'relief', x: '0', y: '0', width: '100%', height: '100%', 'color-interpolation-filters': 'sRGB' }, df);
    el('feTurbulence', { type: 'fractalNoise', baseFrequency: String(narrow ? 0.0042 : 0.003), numOctaves: '5', seed: String(1 + (ls % 997)), result: 'noise' }, rf);
    el('feColorMatrix', { in: 'noise', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.6 0 0 0 -0.3', result: 'raw' }, rf);
    el('feGaussianBlur', { in: 'raw', stdDeviation: '2.4', result: 'height' }, rf);
    var dl = el('feDiffuseLighting', { in: 'height', surfaceScale: '42', diffuseConstant: '1.12', 'lighting-color': '#e2e6ea', result: 'shade' }, rf);
    el('feDistantLight', { azimuth: '225', elevation: '40' }, dl);
    el('feComposite', { in: 'shade', in2: 'SourceGraphic', operator: 'arithmetic', k1: '1', k2: '0', k3: '0', k4: '0' }, rf);
    var sf = el('filter', { id: 'lsoft', x: '-50%', y: '-50%', width: '200%', height: '200%' }, df); el('feGaussianBlur', { stdDeviation: '26' }, sf);
    var hf = el('filter', { id: 'halo', x: '-20%', y: '-40%', width: '140%', height: '180%' }, df);
    el('feMorphology', { in: 'SourceAlpha', operator: 'dilate', radius: '1.6', result: 'thick' }, hf);
    el('feGaussianBlur', { in: 'thick', stdDeviation: '2.6', result: 'blur' }, hf);
    el('feFlood', { 'flood-color': '#0b0e12', 'flood-opacity': '.92', result: 'ink' }, hf);
    el('feComposite', { in: 'ink', in2: 'blur', operator: 'in', result: 'glow' }, hf);
    var hm2 = el('feMerge', {}, hf); el('feMergeNode', { in: 'glow' }, hm2); el('feMergeNode', { in: 'SourceGraphic' }, hm2);
    var mk0 = el('filter', { id: 'mshadow', x: '-50%', y: '-50%', width: '200%', height: '200%' }, df); el('feDropShadow', { dx: '0', dy: '1.5', stdDeviation: '1.6', 'flood-color': '#000', 'flood-opacity': '.8' }, mk0);
    var vg = el('radialGradient', { id: 'lvig', cx: '50%', cy: '50%', r: '72%' }, df);
    el('stop', { offset: '55%', 'stop-color': '#0e1115', 'stop-opacity': '0' }, vg); el('stop', { offset: '100%', 'stop-color': '#0e1115', 'stop-opacity': '.85' }, vg);
    el('rect', { width: VW, height: VH, fill: '#8c959d', filter: 'url(#relief)' }, sv);
    // Flatter, paler ground where the places stand, so their names read.
    sites.forEach(function (st) { el('ellipse', { cx: st.x, cy: st.y + 30, rx: narrow ? 170 : 150, ry: 88, fill: '#7d868e', opacity: .55, filter: 'url(#lsoft)' }, sv); });
    // A river, cut through the hills.
    var cx = VW / 2, cy = VH / 2;
    var ry0 = VH * (0.25 + lr() * 0.5), riv = narrow
      ? 'M ' + (VW * (0.2 + lr() * 0.2)) + ' -10 C ' + (VW * 0.9) + ' ' + VH * 0.3 + ' ' + (VW * 0.1) + ' ' + VH * 0.6 + ' ' + (VW * (0.6 + lr() * 0.3)) + ' ' + (VH + 10)
      : 'M -10 ' + ry0 + ' C ' + VW * 0.3 + ' ' + (ry0 - 140 + lr() * 280) + ' ' + VW * 0.6 + ' ' + (ry0 - 140 + lr() * 280) + ' ' + (VW + 10) + ' ' + (VH * (0.3 + lr() * 0.4));
    el('path', { d: riv, fill: 'none', stroke: '#1c252c', 'stroke-width': '8', 'stroke-opacity': '.7', 'stroke-linecap': 'round' }, sv);
    el('path', { d: riv, fill: 'none', stroke: '#4d6474', 'stroke-width': '4.5', 'stroke-linecap': 'round' }, sv);
    el('path', { d: riv, fill: 'none', stroke: '#8fa6b4', 'stroke-width': '1.2', 'stroke-opacity': '.55', 'stroke-linecap': 'round' }, sv);
    // The hold's border: a smooth dotted line, the land beyond it fading out.
    var bpts = [], bn = 12;
    for (var b = 0; b < bn; b++) { var ang = (b / bn) * Math.PI * 2, rr = 0.86 + lr() * 0.12; bpts.push([cx + Math.cos(ang) * (VW / 2 - 26) * rr, cy + Math.sin(ang) * (VH / 2 - 26) * rr]); }
    function smooth(pts) {
      var d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
      for (var q = 0; q < pts.length; q++) { var p0 = pts[(q - 1 + pts.length) % pts.length], p1 = pts[q], p2 = pts[(q + 1) % pts.length], p3 = pts[(q + 2) % pts.length];
        d += ' C' + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + ' ' + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) + ' ' + (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + ' ' + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) + ' ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1); }
      return d + 'Z';
    }
    var border = smooth(bpts);
    var hm = el('mask', { id: 'holdmask', maskUnits: 'userSpaceOnUse', x: '0', y: '0', width: String(VW), height: String(VH) }, df);
    el('rect', { width: VW, height: VH, fill: '#fff' }, hm); el('path', { d: border, fill: '#000' }, hm);
    el('rect', { width: VW, height: VH, fill: '#0f1317', opacity: .62, mask: 'url(#holdmask)' }, sv);
    el('path', { d: border, fill: 'none', stroke: '#efe9dc', 'stroke-opacity': '.5', 'stroke-width': '1.8', 'stroke-dasharray': '1.5 7', 'stroke-linecap': 'round' }, sv);
    el('rect', { width: VW, height: VH, fill: 'url(#lvig)', 'pointer-events': 'none' }, sv);
    // The trail through the hold: in from the last chapter, out toward the next.
    var first = sites[0], last = sites[sites.length - 1];
    var inPt = narrow ? { x: first ? first.x : cx, y: 10 } : first ? { x: 10, y: first.y } : { x: 10, y: cy };
    var outPt = narrow ? { x: last ? last.x : cx, y: VH - 10 } : last ? { x: lrw % 2 ? VW - 10 : 10, y: last.y + (lrw % 2 ? 0 : 60) } : { x: VW - 10, y: cy };
    var trail = [inPt].concat(sites).concat([outPt]);
    function bend(p) { var d = 'M' + p[0].x + ' ' + p[0].y; for (var t2 = 1; t2 < p.length; t2++) { var p0 = p[t2 - 1], p1 = p[t2]; if (narrow) { d += ' C' + p0.x + ' ' + ((p0.y + p1.y) / 2 + 40) + ' ' + p1.x + ' ' + ((p0.y + p1.y) / 2 - 40) + ' ' + p1.x + ' ' + p1.y; } else if (Math.abs(p0.y - p1.y) > cellH * 0.5) { var side = p0.x > VW / 2 ? 1 : -1, bx = Math.min(VW - 40, Math.max(40, Math.max(p0.x, p1.x) * (side > 0 ? 1 : 0) + Math.min(p0.x, p1.x) * (side > 0 ? 0 : 1) + side * 150)); d += ' C' + bx + ' ' + p0.y + ' ' + bx + ' ' + p1.y + ' ' + p1.x + ' ' + p1.y; } else { var mxp = (p0.x + p1.x) / 2; d += ' C' + mxp + ' ' + (p0.y - 30) + ' ' + mxp + ' ' + (p1.y + 30) + ' ' + p1.x + ' ' + p1.y; } } return d; }
    var nextIdx = hd.next ? ms.indexOf(hd.next) : ms.length;
    var walkedTo = hd.state === 'reached' ? trail.length : nextIdx + 1;
    el('path', { d: bend(trail), fill: 'none', stroke: '#101418', 'stroke-width': '6', 'stroke-opacity': '.5', 'stroke-linecap': 'round' }, sv);
    el('path', { d: bend(trail), fill: 'none', stroke: '#efe9dc', 'stroke-width': '2', 'stroke-opacity': '.55', 'stroke-dasharray': '6 7', 'stroke-linecap': 'round' }, sv);
    if (walkedTo > 0 && hd.state !== 'foresight' && hd.state !== 'ahead') el('path', { d: bend(trail.slice(0, walkedTo + (hd.state === 'reached' ? 0 : 1))), fill: 'none', stroke: '#f4efe4', 'stroke-width': '2.8', 'stroke-opacity': '.95', 'stroke-linecap': 'round' }, sv);
    localNav.innerHTML = '';
    [[i - 1, '← '], [i + 1, '']].forEach(function (pair) {
      var to = holds[pair[0]]; if (!to) { localNav.appendChild(document.createElement('span')); return; }
      var bt = document.createElement('button'); bt.type = 'button';
      bt.textContent = pair[1] + 'Chapter ' + (to.ai + 1) + ' · ' + (to.fog ? 'Uncharted' : (to.arc.lore || to.arc.name)) + (pair[1] ? '' : ' →');
      bt.onclick = function () { select(pair[0]); if (to.fog) closeLocal(); else openLocal(pair[0]); };
      localNav.appendChild(bt);
    });
    // The places.
    var KEEP = 'M-16 18V-2h4v-5h3v5h3v-14h-3v-6h4v3h3v-3h4v3h3v-3h4v6h-3v14h3v-5h3v5h4v20z';
    sites.forEach(function (st, k) {
      var m = st.m, reached = m.status === 'reached', isNext = hd.state === 'frontier' && hd.next && m.id === hd.next.id;
      var risk = riskOf(m), alive = bossesAt(m.id).filter(function (x) { return x.status === 'alive'; }).length, beaten = bossesAt(m.id).length - alive;
      var keyB = reached ? 0 : keysFor(m.id).reduce(function (t3, x) { return t3 + x.bonus; }, 0);
      var underway = (D.quest && D.quest.milestone === m.id) || (D.underway || []).some(function (q) { return q.milestone === m.id; });
      var g = el('g', { class: 'site' + (focusMs === m.id ? ' sel' : ''), transform: 'translate(' + st.x.toFixed(1) + ' ' + st.y.toFixed(1) + ')', tabindex: '0', role: 'button', 'aria-label': (m.lore || m.name) + (reached ? ', reached' : isNext ? ', the party is here' : '') }, sv);
      g.setAttribute('data-ms', m.id);
      el('circle', { class: 'halo', r: 26, fill: 'none', stroke: '#e8c46a', 'stroke-width': '1.6', opacity: 0 }, g);
      if (isNext) el('circle', { class: 'pulse', r: 16, fill: 'none', stroke: '#e8c46a', 'stroke-width': '1.6' }, g);
      var ic = el('g', { transform: 'scale(.82)', filter: 'url(#mshadow)' }, g);
      el('path', { d: KEEP, fill: reached || isNext ? '#f4efe4' : hd.state === 'foresight' ? 'none' : '#a6afb6', stroke: hd.state === 'foresight' ? '#c9d2d8' : '#0d1014', 'stroke-width': '1.4', 'stroke-dasharray': hd.state === 'foresight' ? '3 2' : '', 'stroke-linejoin': 'round' }, ic);
      if (reached) el('path', { d: 'M-6 5l4.5 4.5 9-10', fill: 'none', stroke: '#3b6b4c', 'stroke-width': '3', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, ic);
      if (isNext) el('path', { d: 'M-7 -36h14l-7 11z', fill: '#e8c46a', stroke: '#6a4f12', 'stroke-width': '1.3', class: 'bob' }, g);
      if (underway) { el('path', { d: 'M15 -20v20', stroke: '#efe9dc', 'stroke-width': '1.6' }, g); el('path', { d: 'M15 -20h12l-3.5 4 3.5 4h-12z', fill: '#e8c46a' }, g); }
      if (alive) { var sk = el('g', { transform: 'translate(-24 -18)' }, g); el('circle', { r: 9, fill: '#2a0f0d', stroke: '#e0584a', 'stroke-width': '1.3' }, sk); var tt = el('text', { 'text-anchor': 'middle', y: 4, 'font-size': '11', fill: '#f0b3a8' }, sk); tt.textContent = '☠'; }
      var ty = 40, labels = el('g', { filter: 'url(#halo)' }, g);
      var nm = el('text', { y: ty, 'text-anchor': 'middle', fill: reached ? '#d5dce1' : '#f4efe4', 'font-family': 'Cinzel, Georgia, serif', 'font-weight': '700', 'font-size': '14.5', 'letter-spacing': '2.4' }, labels);
      wrapWords((m.lore || m.name).toUpperCase(), 26).forEach(function (line, li) { var sp = el('tspan', { x: 0, dy: li ? 17 : 0 }, nm); sp.textContent = line; if (li) ty += 17; });
      if (m.lore) { var rl = el('text', { y: ty + 18, 'text-anchor': 'middle', fill: '#b3bcc2', 'font-family': 'Barlow Condensed, Arial Narrow, sans-serif', 'font-size': '14', 'letter-spacing': '.3' }, labels);
        wrapWords(m.name, 36).forEach(function (line, li) { var sp = el('tspan', { x: 0, dy: li ? 15 : 0 }, rl); sp.textContent = line; if (li) ty += 15; }); ty += 18; }
      var marks = [];
      if (reached) marks.push(['✓ reached', '#7fb08a']);
      else {
        if (risk.best !== null) marks.push([Math.round(risk.best * 100) + '%', oddsColor(risk.best)]);
        else marks.push([hd.state === 'foresight' ? 'foresight' : 'not rated', '#8a949c']);
        if (risk.needs !== null) marks.push(['⚠ L' + risk.needs, '#e07a6a']);
        if (keyB) marks.push(['🗝 +' + keyB, '#e8c46a']);
      }
      if (alive) marks.push(['☠ ' + alive + ' standing', '#e0584a']);
      else if (beaten) marks.push(['☠ beaten', '#7fb08a']);
      var mk = el('text', { y: ty + 19, 'text-anchor': 'middle', 'font-family': 'Barlow Condensed, Arial Narrow, sans-serif', 'font-size': '14', 'font-weight': '600', 'letter-spacing': '.8' }, labels);
      marks.forEach(function (mm, mi) { var sp = el('tspan', { fill: mm[1] }, mk); sp.textContent = (mi ? '  ·  ' : '') + mm[0]; });
      var enter = enterable(m);
      if (enter) { var hint = el('text', { y: ty + 38, 'text-anchor': 'middle', fill: '#e8c46a', 'font-family': 'Barlow Condensed, Arial Narrow, sans-serif', 'font-size': '12', 'letter-spacing': '2.6' }, labels); hint.textContent = (enter === 'quest' ? 'ENTER THE DUNGEON ▸' : 'SCOUT THE APPROACHES ▸'); ty += 20; }
      // One generous target for the whole place: icon, names and marks.
      var hit = el('rect', { x: -120, y: -44, width: 240, height: ty + 72, fill: 'transparent' }, g); g.insertBefore(hit, g.firstChild);
      var pick = function () { localMap.querySelectorAll('.site').forEach(function (x) { x.classList.toggle('sel', x === g); }); store.set('dnd-map-ms-' + a.id, m.id); select(i, m.id); if (enter) openDungeon(i, m.id); };
      g.addEventListener('click', pick); g.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pick(); } });
    });
    // On a phone, scroll to the place that matters: the one picked, or where the party stands.
    if (narrow) { var want = localMap.querySelector('.site.sel') || (hd.next ? localMap.querySelector('.site[data-ms="' + hd.next.id.replace(/"/g, '') + '"]') : null); if (want) want.scrollIntoView({ block: 'center' }); }
    if (!ms.length) { var nt = el('text', { x: cx, y: cy, 'text-anchor': 'middle', fill: '#8a949c', 'font-family': 'Barlow Condensed, Arial Narrow, sans-serif', 'font-size': '20' }, sv); nt.textContent = 'No milestones charted in this hold yet.'; }
  }
  // --- The dungeon map: inside one place. For the quest underway, its planned
  // rooms as chambers in order, lit as they're cleared, then the Hall of Wards
  // and the boss. Anywhere else not yet reached, the roads to its sealed door.
  function enterable(m) {
    if (m.status === 'reached') return '';
    if (D.quest && D.quest.milestone === m.id && D.quest.rooms && D.quest.rooms.length) return 'quest';
    return (m.routes || []).length ? 'roads' : '';
  }
  // A chamber's whole story, in the panel: every estimate of it, and how it went.
  function showRoom(i, m, cl, k, Q, here) {
    function bar(label, o) { return '<div class="road"><span>·</span><span>' + label + '</span><span class="odds" style="color:' + (o === null ? 'var(--dim)' : oddsColor(o)) + '">' + (o === null ? 'not yet' : Math.round(o * 100) + '%') + '</span>' + (o === null ? '' : '<div class="bar"><i style="width:' + Math.round(o * 100) + '%;background:' + oddsColor(o) + '"></i></div>') + '</div>'; }
    var r = cl.r, h = '<button type="button" class="backrow">← ' + esc(m.lore || m.name) + '</button>';
    h += '<div class="kicker">' + (cl.kind === 'room' ? 'Room ' + (k + 1) + ' of ' + Q.rooms.length : cl.kind === 'wards' ? 'Before the boss' : cl.kind === 'boss' ? 'The end of the dungeon' : 'A road to the door') + '</div><h2>' + esc(cl.name) + '</h2>';
    if (cl.kind === 'room') {
      h += '<div class="state">' + (r.result === 'cleared' ? '<span style="color:#7fb08a">Cleared on the first attempt</span>' : r.result === 'retreat' ? '<span style="color:#e07a6a">Needed a retreat</span>' : k === here ? '<span style="color:var(--gold)">The party is here</span>' : k < here ? 'Passed' : 'Ahead') + '</div>';
        h += '<div class="label">The odds, DC ' + r.dc + '</div>' + bar('The Wizard', r.odds) + bar('The Fighter’s confidence', r.fighter === null ? null : r.fighter / 100) + bar('The crystal ball', r.ball === null ? null : r.ball / 100);
      if (r.verdict) h += '<div class="label" style="margin-top:12px">Ready check</div><div class="text">' + (r.verdict === 'ready' ? 'Ready.' : r.verdict === 'needs-buff' ? '<span style="color:#d9b45a">⚠ Needs a buff the party isn’t carrying.</span>' : '<span style="color:#e07a6a">⚠ Re-plan: the Fighter and the Wizard are too far apart.</span>') + '</div>';
      if (r.enchanted) h += '<div class="text" style="color:var(--gold);margin-top:8px">✦ Your enchantments bind this room.</div>';
      if (r.fighters) h += '<div class="label" style="margin-top:12px">Fighters sent</div><div class="text">' + r.fighters + ' fresh Fighter' + (r.fighters > 1 ? 's, one per attempt' : '') + '.</div>';
      if (r.handoff) h += '<div class="label" style="margin-top:12px">🔥 The short rest after it</div><div class="text">' + esc(r.handoff) + '</div>';
    } else if (cl.kind === 'wards') {
      h += '<div class="text">The Paladin’s saving throws, one per review lens, after the last room is built.</div><div class="state" style="margin-top:8px">' + (here > k ? '<span style="color:#7fb08a">The saves held</span>' : here === k ? '<span style="color:var(--gold)">Rolling now</span>' : 'Ahead') + '</div>';
    } else if (cl.kind === 'boss') {
      h += '<div class="text">An adversarial review by a model that isn’t on the party’s side, at the quest’s own DC ' + (Q.dc || '?') + '.</div><div class="state" style="margin-top:8px">' + (here > k ? '<span style="color:#7fb08a">Beaten</span>' : here === k ? '<span style="color:#e07a6a">The fight is on</span>' : 'Waiting') + '</div>';
    } else {
      h += '<div class="state">' + (r.chosen ? '<span style="color:var(--gold)">The chosen road</span>' : 'A road not yet taken') + '</div>' + (typeof r.odds === 'number' ? bar('Odds' + (typeof r.dc === 'number' ? ', DC ' + r.dc : ''), r.odds) : '<div class="text" style="color:var(--dim)">Sketched, not rated yet.</div>');
      if (r.boosts && r.boosts.length) h += '<div class="boost" style="margin-top:6px">' + r.boosts.map(function (b2) { return 'Equip ' + esc(b2.skill) + ': ' + (b2.value > 0 ? '+' : '') + b2.value; }).join(' · ') + '</div>';
      if (r.note) h += '<div class="text" style="margin-top:8px">' + esc(r.note) + '</div>';
    }
    panel.innerHTML = h;
    panel.querySelector('.backrow').onclick = function () { localMap.querySelectorAll('.chamber').forEach(function (x) { x.classList.remove('sel'); }); select(i, m.id); };
  }
  function openDungeon(i, msId) {
    var hd = holds[i]; if (!hd) return;
    var m = hd.arc.milestones.find(function (x) { return x.id === msId; }); if (!m) return;
    var kind = enterable(m); if (!kind) return;
    dungeonAt = m.id; store.set('dnd-map-dungeon', m.id);
    backBtn.textContent = '← ' + (hd.arc.lore || hd.arc.name); localNav.hidden = true;
    var Q = kind === 'quest' ? D.quest : null;
    localWhere.innerHTML = '<div class="kick">Chapter ' + (hd.ai + 1) + ' · ' + (Q ? 'the dungeon' : 'the approaches') + '</div><h2>' + esc(m.lore || m.name) + '</h2>' +
      (m.lore ? '<div class="real">' + esc(m.name) + '</div>' : '') + (Q ? '<div class="real">Quest: ' + esc(Q.name) + (Q.dc ? ' · DC ' + Q.dc : '') + (Q.retreats ? ' · ' + Q.retreats + ' retreat' + (Q.retreats > 1 ? 's' : '') : '') + '</div>' : '') +
      bossesAt(m.id).filter(function (x) { return x.status === 'alive'; }).map(function (x) { return '<div class="vil">☠ ' + esc(x.lore || x.name) + ' still stands here</div>'; }).join('');
    var narrow = window.innerWidth <= 820;
    var cells = [];
    if (Q) {
      Q.rooms.forEach(function (r) { cells.push({ kind: 'room', r: r, name: r.name }); });
      cells.push({ kind: 'wards', name: 'The Hall of Wards' });
      cells.push({ kind: 'boss', name: 'The Boss' });
    } else {
      (m.routes || []).forEach(function (r) { cells.push({ kind: 'road', r: r, name: r.name }); });
    }
    // Where the party stands: before the first room, in the room being built, at the wards, at the boss, or out.
    var here = -1;
    if (Q) {
      var st = Q.stage, firstOpen = Q.rooms.findIndex(function (r) { return !r.result; });
      if (st === 'crawl') here = firstOpen < 0 ? Q.rooms.length - 1 : firstOpen;
      else if (st === 'saves') here = Q.rooms.length;
      else if (st === 'boss') here = Q.rooms.length + 1;
      else if (st === 'town' || st === 'court') here = Q.rooms.length + 2;
    }
    var total = cells.length;
    var ds = 11; for (var c1 = 0; c1 < m.id.length; c1++) ds = (ds * 31 + m.id.charCodeAt(c1)) >>> 0;
    function dr() { ds = (ds + 0x6D2B79F5) >>> 0; var t = ds; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
    var cols = narrow ? 1 : Math.min(Q ? 3 : 4, total), rowsN = Math.ceil(total / cols);
    var VW = narrow ? 560 : 1200, mx = narrow ? 50 : 80, top = narrow ? 110 : 120;
    var cellW = (VW - 2 * mx) / cols, cellH = narrow ? 230 : 250, VH = top + rowsN * cellH + (Q ? 40 : 220);
    var CW = Math.min(cellW - 70, narrow ? 380 : 270);
    cells.forEach(function (cl, k) {
      var r = Math.floor(k / cols), c = k % cols; if (Q && r % 2) c = cols - 1 - c;
      cl.x = mx + cellW * (c + 0.5) + (dr() - 0.5) * (narrow ? 20 : 34); cl.y = top + cellH * (r + 0.5) + (dr() - 0.5) * 26;
      var dcv = cl.r && typeof cl.r.dc === 'number' ? cl.r.dc : 10;
      cl.w = cl.kind === 'boss' ? Math.min(CW + 50, cellW - 24) : cl.kind === 'road' ? CW * 0.86 : CW * (0.84 + dr() * 0.16);
      cl.h = cl.kind === 'boss' ? 176 : cl.kind === 'wards' ? 140 : Math.max(108, Math.min(150, 116 + (dcv - 10) * 4));
      cl.notch = cl.kind === 'room' && dr() < 0.5 ? (dr() - 0.5) * 2 : null;
      cl.ch = cl.kind === 'boss' ? Math.min(cl.w, cl.h) * 0.3 : 8 + dr() * 14;
    });
    localMap.innerHTML = '';
    var sv = el('svg', { viewBox: '0 0 ' + VW + ' ' + VH, preserveAspectRatio: 'xMidYMid meet', role: 'img', 'aria-label': (Q ? 'Dungeon map of ' : 'The approaches to ') + (m.lore || m.name) }, localMap);
    var df = el('defs', {}, sv);
    // Rough rock around everything, and dressed stone underfoot: both are
    // noise lit from the north-west, like the land above.
    function litNoise(id, freq, oct, scale, color, seed) {
      var f = el('filter', { id: id, x: '0', y: '0', width: '100%', height: '100%', 'color-interpolation-filters': 'sRGB' }, df);
      el('feTurbulence', { type: 'fractalNoise', baseFrequency: String(freq), numOctaves: String(oct), seed: String(seed), result: 'n' }, f);
      el('feColorMatrix', { in: 'n', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0', result: 'h' }, f);
      var l = el('feDiffuseLighting', { in: 'h', surfaceScale: String(scale), diffuseConstant: '1', 'lighting-color': color, result: 's' }, f);
      el('feDistantLight', { azimuth: '225', elevation: '48' }, l);
      el('feComposite', { in: 's', in2: 'SourceGraphic', operator: 'arithmetic', k1: '1', k2: '0', k3: '0', k4: '0', result: 'm' }, f);
      el('feComposite', { in: 'm', in2: 'SourceGraphic', operator: 'in' }, f);
    }
    litNoise('rockf', 0.022, 5, 6, '#9aa1a8', 1 + (ds % 500));
    litNoise('stonef', 0.06, 3, 1.6, '#e3e0d8', 7);
    var flags = el('pattern', { id: 'flags', width: 48, height: 32, patternUnits: 'userSpaceOnUse' }, df);
    el('path', { d: 'M0 0.5H48M0 16.5H48M0.5 0V16M24.5 16V32', fill: 'none', stroke: '#000', 'stroke-opacity': '.28', 'stroke-width': '1.2' }, flags);
    var hole = el('radialGradient', { id: 'hole' }, df);
    // Light pools fade to nothing at their edge, so overlapping pools add up instead of cutting rings into each other.
    el('stop', { offset: '0%', 'stop-color': '#000', 'stop-opacity': '1' }, hole); el('stop', { offset: '45%', 'stop-color': '#000', 'stop-opacity': '1' }, hole); el('stop', { offset: '100%', 'stop-color': '#000', 'stop-opacity': '0' }, hole);
    var warm = el('radialGradient', { id: 'warm' }, df);
    el('stop', { offset: '0%', 'stop-color': '#f0a54a', 'stop-opacity': '.22' }, warm); el('stop', { offset: '100%', 'stop-color': '#f0a54a', 'stop-opacity': '0' }, warm);
    var red = el('radialGradient', { id: 'redl' }, df);
    el('stop', { offset: '0%', 'stop-color': '#d0503f', 'stop-opacity': '.3' }, red); el('stop', { offset: '100%', 'stop-color': '#d0503f', 'stop-opacity': '0' }, red);
    var pb = el('filter', { id: 'puffblur', x: '-100%', y: '-100%', width: '300%', height: '300%' }, df); el('feGaussianBlur', { stdDeviation: '2.2' }, pb);
    var flameg = el('radialGradient', { id: 'flameg' }, df);
    el('stop', { offset: '0%', 'stop-color': '#ffd27a', 'stop-opacity': '.85' }, flameg); el('stop', { offset: '100%', 'stop-color': '#ff9a3c', 'stop-opacity': '0' }, flameg);
    el('rect', { width: VW, height: VH, fill: '#2a2f35', filter: 'url(#rockf)' }, sv);
    el('rect', { width: VW, height: VH, fill: '#07090b', opacity: .35 }, sv);
    function shape(cl) {
      var w = cl.w, h = cl.h, c = cl.ch, x0 = -w / 2, x1 = w / 2, y0 = -h / 2, y1 = h / 2, p;
      if (cl.kind === 'boss') return [[x0 + c, y0], [x1 - c, y0], [x1, y0 + c], [x1, y1 - c], [x1 - c, y1], [x0 + c, y1], [x0, y1 - c], [x0, y0 + c]];
      p = [[x0 + c, y0], [x1 - c, y0], [x1, y0 + c], [x1, y1 - c], [x1 - c, y1]];
      if (cl.notch !== null && cl.notch !== undefined) { var nx = cl.notch * w * 0.25; p.push([nx + 26, y1], [nx + 26, y1 + 18], [nx - 26, y1 + 18], [nx - 26, y1]); }
      p.push([x0 + c, y1], [x0, y1 - c], [x0, y0 + c]);
      return p;
    }
    function polyAt(cl, pad) { var sc = pad ? 1 + pad / Math.min(cl.w, cl.h) : 1; return shape(cl).map(function (q) { return (cl.x + q[0] * sc).toFixed(1) + ',' + (cl.y + q[1] * sc).toFixed(1); }).join(' '); }
    // The routes between chambers.
    var door = { x: Q ? (narrow ? cells[0].x : 20) : VW / 2, y: Q ? (narrow ? 34 : cells[0].y) : top - 70 };
    var runs = [];
    if (Q) {
      runs.push([door, { x: cells[0].x, y: cells[0].y }]);
      for (var k = 1; k < cells.length; k++) { var a0 = cells[k - 1], b0 = cells[k]; runs.push(Math.abs(a0.y - b0.y) < 30 ? [a0, { x: (a0.x + b0.x) / 2, y: a0.y }, { x: (a0.x + b0.x) / 2, y: b0.y }, b0] : [a0, { x: a0.x, y: (a0.y + b0.y) / 2 }, { x: b0.x, y: (a0.y + b0.y) / 2 }, b0]); }
    } else {
      var seal = { kind: 'seal', name: 'The Sealed Door', x: VW / 2, y: VH - 120, w: Math.min(360, VW - 80), h: 96, ch: 10, notch: null };
      cells.forEach(function (cl) { runs.push([door, { x: door.x, y: door.y + 46 }, { x: cl.x, y: door.y + 46 }, cl]); runs.push([cl, { x: cl.x, y: seal.y - 70 }, { x: seal.x, y: seal.y - 70 }, seal]); });
    }
    function runPath(pts) { return 'M' + pts.map(function (q) { return q.x.toFixed(1) + ' ' + q.y.toFixed(1); }).join(' L'); }
    var all = Q ? cells : cells.concat([seal]);
    // Walls first, then the floor carved out of them.
    var walls = el('g', {}, sv), floor = el('g', { filter: 'url(#stonef)' }, sv), joints = el('g', { opacity: .9 }, sv);
    runs.forEach(function (pts) { el('path', { d: runPath(pts), fill: 'none', stroke: '#050607', 'stroke-width': '44', 'stroke-linejoin': 'round', 'stroke-linecap': 'square' }, walls); });
    all.forEach(function (cl) { el('polygon', { points: polyAt(cl, 0), fill: '#050607', stroke: '#050607', 'stroke-width': '18', 'stroke-linejoin': 'round' }, walls); });
    runs.forEach(function (pts) { el('path', { d: runPath(pts), fill: 'none', stroke: '#6e737a', 'stroke-width': '28', 'stroke-linejoin': 'round', 'stroke-linecap': 'square' }, floor); });
    all.forEach(function (cl) { el('polygon', { points: polyAt(cl, 0), fill: cl.kind === 'boss' ? '#6f6766' : '#73787f' }, floor); });
    all.forEach(function (cl) { el('polygon', { points: polyAt(cl, 0), fill: 'url(#flags)' }, joints); el('polygon', { points: polyAt(cl, 0), fill: 'none', stroke: '#9aa0a6', 'stroke-opacity': '.25', 'stroke-width': '2' }, joints); });
    // The stair down.
    var sg = el('g', { transform: 'translate(' + door.x.toFixed(1) + ' ' + door.y.toFixed(1) + ')' }, sv);
    for (var s2 = 0; s2 < 5; s2++) el('rect', { x: -20, y: -24 + s2 * 9.6, width: 40, height: 8, fill: s2 % 2 ? '#585e65' : '#6b7178', stroke: '#0a0c0e', 'stroke-width': '1' }, sg);
    // Darkness over all of it, with light where the party has been and where it stands.
    var lit = function (k) { if (!Q) return false; var cl = cells[k]; return (cl.r && cl.r.result) || k <= here; };
    var dm = el('mask', { id: 'dark', maskUnits: 'userSpaceOnUse', x: '0', y: '0', width: String(VW), height: String(VH) }, df);
    el('rect', { width: VW, height: VH, fill: '#fff' }, dm);
    // A lantern at the stair, even before anyone goes down.
    el('ellipse', { cx: door.x, cy: door.y, rx: Q ? 90 : 160, ry: Q ? 90 : 120, fill: 'url(#hole)' }, dm);
    if (Q) {
      cells.forEach(function (cl, k) { if (lit(k)) { el('ellipse', { cx: cl.x, cy: cl.y, rx: cl.w * 1.2, ry: cl.h * 1.6, fill: 'url(#hole)' }, dm); if (k > 0 && lit(k - 1)) runs[k].forEach(function (q) { el('ellipse', { cx: q.x, cy: q.y, rx: 70, ry: 70, fill: 'url(#hole)' }, dm); }); } });
      if (lit(0)) runs[0].forEach(function (q) { el('ellipse', { cx: q.x, cy: q.y, rx: 70, ry: 70, fill: 'url(#hole)' }, dm); });
    }
    el('rect', { width: VW, height: VH, fill: '#020304', opacity: Q ? .78 : .5, mask: 'url(#dark)', 'pointer-events': 'none' }, sv);
    // Mist drifting through the dark: the shared smoke texture, tiled and rolled slowly in two layers.
    var smoke = (getComputedStyle(document.documentElement).getPropertyValue('--smoke') || '').trim().replace(/^url\(["']?/, '').replace(/["']?\)$/, '');
    if (smoke.indexOf('data:') === 0) {
      [[420, ''], [640, ' slow']].forEach(function (lay, li) {
        var pt = el('pattern', { id: 'smk' + li, width: lay[0], height: lay[0], patternUnits: 'userSpaceOnUse' }, df);
        el('image', { href: smoke, width: lay[0], height: lay[0] }, pt);
      });
      var clip = el('clipPath', { id: 'dclip' }, df); el('rect', { width: VW, height: VH }, clip);
      var mg = el('g', { 'clip-path': 'url(#dclip)', opacity: Q ? .13 : .1, style: 'mix-blend-mode:screen', 'pointer-events': 'none' }, sv);
      el('rect', { class: 'mistroll', width: VW * 3, height: VH, fill: 'url(#smk0)' }, mg);
      el('rect', { class: 'mistroll slow', width: VW * 3, height: VH, fill: 'url(#smk1)', opacity: .8 }, mg);
    }
    function pct(x) { return Math.round(x * 100) + '%'; }
    function torch(g, x, y) {
      el('circle', { cx: x, cy: y + 10, r: 34, fill: 'url(#flameg)', opacity: .5, class: 'glow' }, g);
      el('rect', { x: x - 3, y: y + 2, width: 6, height: 12, fill: '#2b2118', stroke: '#0b0806', 'stroke-width': '1' }, g);
      el('path', { d: 'M' + x + ' ' + (y - 10) + 'c4 5 6 8 4 11c-1 2-3 3-4 3c-2 0-4-1-4-4c0-3 2-5 4-10z', fill: '#ffcf6a', class: 'flame' }, g);
      // Smoke curling up off the flame.
      for (var pf = 0; pf < 3; pf++) el('circle', { cx: x, cy: y - 14, r: 4, fill: '#b9bec4', filter: 'url(#puffblur)', class: 'puff', style: 'animation-delay:' + (-pf * 1.2 - (x % 7) * 0.13).toFixed(2) + 's' }, g);
    }
    cells.concat(Q ? [] : [seal]).forEach(function (cl, k) {
      var r = cl.r, result = r && r.result, isHere = Q && k === here, on = lit(k);
      var g = el('g', { class: 'chamber', transform: 'translate(' + cl.x.toFixed(1) + ' ' + cl.y.toFixed(1) + ')', tabindex: '0', role: 'button', 'aria-label': cl.name }, sv);
      var tt = el('title', {}, g); tt.textContent = cl.name;
      var w = cl.w, h = cl.h;
      el('polygon', { points: shape(cl).map(function (q) { return q[0] + ',' + q[1]; }).join(' '), fill: 'transparent' }, g);
      if (on) { el('ellipse', { rx: w * 0.75, ry: h * 0.85, fill: cl.kind === 'boss' ? 'url(#redl)' : 'url(#warm)', style: 'mix-blend-mode:screen', 'pointer-events': 'none' }, g); if (cl.kind !== 'seal') { torch(g, -w * 0.3, -h / 2 + 6); torch(g, w * 0.3, -h / 2 + 6); } }
      // The floor's mark: the Hall of Wards' rune circle, the boss's sigil, the iron of the sealed door.
      if (cl.kind === 'wards') { var rc = el('g', { opacity: on ? .75 : .35 }, g); el('circle', { r: 40, fill: 'none', stroke: '#9fc2d6', 'stroke-width': '1.6' }, rc); el('circle', { r: 31, fill: 'none', stroke: '#9fc2d6', 'stroke-width': '1', 'stroke-dasharray': '3 5' }, rc); for (var tk = 0; tk < 12; tk++) { var ta = tk * Math.PI / 6; el('path', { d: 'M' + (Math.cos(ta) * 34).toFixed(1) + ' ' + (Math.sin(ta) * 34).toFixed(1) + 'L' + (Math.cos(ta) * 40).toFixed(1) + ' ' + (Math.sin(ta) * 40).toFixed(1), stroke: '#9fc2d6', 'stroke-width': '1.6' }, rc); } }
      if (cl.kind === 'boss') { var bs = el('g', { opacity: .55 }, g); el('circle', { r: 52, fill: 'none', stroke: '#b0473a', 'stroke-width': '2' }, bs); el('path', { d: 'M0 -52L30 42L-49 -16H49L-30 42Z', fill: 'none', stroke: '#b0473a', 'stroke-width': '1.4' }, bs); }
      if (cl.kind === 'seal') { el('rect', { x: -22, y: -40, width: 44, height: 30, rx: 3, fill: '#2a2d31', stroke: '#0a0b0d', 'stroke-width': '2' }, g); for (var rv = 0; rv < 3; rv++) el('circle', { cx: -12 + rv * 12, cy: -25, r: 2, fill: '#8a8f95' }, g); }
      var mute = Q && !on && !isHere;
      var lab = el('g', { opacity: mute ? .62 : 1 }, g);
      var nameY = cl.kind === 'wards' || cl.kind === 'boss' ? 6 : cl.kind === 'seal' ? 8 : -2;
      if (cl.kind === 'room') {
        var md = el('g', { transform: 'translate(' + (-w / 2 + 22) + ' ' + (-h / 2 + 22) + ')' }, lab);
        el('circle', { r: 13, fill: '#15181c', stroke: '#a88f55', 'stroke-width': '1.5' }, md);
        var num = el('text', { y: 5, 'text-anchor': 'middle', fill: '#ecd9a4', 'font-family': 'Cinzel, Georgia, serif', 'font-weight': '700', 'font-size': '13' }, md); num.textContent = String(k + 1);
        if (r.enchanted) { var en = el('text', { x: w / 2 - 20, y: -h / 2 + 27, 'text-anchor': 'middle', fill: '#e8c46a', 'font-size': '15' }, lab); en.textContent = '✦'; var et = el('title', {}, en); et.textContent = 'Your enchantments bind this room'; }
      }
      var nameLines = wrapWords(cl.kind === 'boss' ? '☠ ' + cl.name : cl.name, Math.max(14, Math.floor((w - 30) / 9)));
      var nt = el('text', { y: nameY - (nameLines.length - 1) * 9, 'text-anchor': 'middle', fill: cl.kind === 'boss' ? '#f3c0b5' : '#f4efe4', 'font-family': cl.kind === 'room' || cl.kind === 'road' ? 'Barlow Condensed, Arial Narrow, sans-serif' : 'Cinzel, Georgia, serif', 'font-weight': '700', 'font-size': cl.kind === 'room' || cl.kind === 'road' ? '18' : '16', 'letter-spacing': cl.kind === 'room' || cl.kind === 'road' ? '.4' : '2' }, lab);
      nameLines.forEach(function (ln, li) { var sp = el('tspan', { x: 0, dy: li ? 19 : 0 }, nt); sp.textContent = cl.kind === 'room' || cl.kind === 'road' ? ln : ln.toUpperCase(); });
      var sub = '', subc = '#a9b3ba';
      if (cl.kind === 'room') {
        if (result === 'cleared') { sub = '✓ cleared first time'; subc = '#8fc29a'; }
        else if (result === 'retreat') { sub = '✕ needed a retreat'; subc = '#ee8a7a'; }
        else if (isHere) { sub = 'the party is here · ' + pct(r.odds); subc = '#e8c46a'; }
        else if (r.verdict === 'replan') { sub = '⚠ re-plan'; subc = '#ee8a7a'; }
        else if (r.verdict === 'needs-buff') { sub = '⚠ needs a buff'; subc = '#e0be6a'; }
        else { sub = 'DC ' + r.dc + ' · ' + pct(r.odds); subc = oddsColor(r.odds); }
      } else if (cl.kind === 'wards') { sub = here > k ? '✓ the saves held' : here === k ? 'the Paladin is rolling' : 'the saving throws'; subc = here > k ? '#8fc29a' : here === k ? '#e8c46a' : '#a9b3ba'; }
      else if (cl.kind === 'boss') { sub = here > k ? '✓ beaten' : here === k ? 'the fight is on' : 'DC ' + (Q.dc || '?'); subc = here > k ? '#8fc29a' : '#ee8a7a'; }
      else if (cl.kind === 'road') { sub = typeof r.odds === 'number' ? pct(r.odds) + (typeof r.dc === 'number' ? ' · DC ' + r.dc : '') : 'sketched, not rated'; subc = typeof r.odds === 'number' ? oddsColor(r.odds) : '#a9b3ba'; if (r.chosen) sub = '▸ ' + sub; }
      else { sub = 'Planned when a quest takes a road'; }
      var st2 = el('text', { y: nameY + (nameLines.length - 1) * 10 + 24, 'text-anchor': 'middle', fill: subc, 'font-family': 'Barlow Condensed, Arial Narrow, sans-serif', 'font-weight': '600', 'font-size': '15', 'letter-spacing': '.6' }, lab); st2.textContent = sub;
      if (isHere) {
        el('polygon', { points: shape(cl).map(function (q) { return (q[0] * (1 + 16 / w)).toFixed(1) + ',' + (q[1] * (1 + 16 / h)).toFixed(1); }).join(' '), fill: 'none', stroke: '#e8c46a', 'stroke-width': '2', 'stroke-dasharray': '8 6', class: 'pulseline' }, g);
        el('path', { d: 'M-9 ' + (-h / 2 - 40) + 'h18l-9 13z', fill: '#e8c46a', stroke: '#6a4f12', 'stroke-width': '1.4', class: 'bob' }, g);
      }
      if (cl.kind !== 'seal') {
        var show = function () { localMap.querySelectorAll('.chamber').forEach(function (x) { x.classList.toggle('sel', x === g); }); showRoom(i, m, cl, k, Q, here); };
        g.addEventListener('click', show); g.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); show(); } });
      }
    });
    if (Q && here === -1) el('path', { d: 'M' + (door.x - 9) + ' ' + (door.y - 50) + 'h18l-9 13z', fill: '#e8c46a', stroke: '#6a4f12', 'stroke-width': '1.4', class: 'bob' }, sv);
    if (Q && here === total) { var out = cells[total - 1]; var og = el('text', { x: out.x, y: out.y + out.h / 2 + 40, 'text-anchor': 'middle', fill: '#8fc29a', 'font-family': 'Cinzel, Georgia, serif', 'font-size': '14', 'letter-spacing': '3' }, sv); og.textContent = 'THE PARTY HAS RETURNED TO TOWN'; }
    if (narrow) { var cur = localMap.querySelector('.pulseline'); if (cur) cur.scrollIntoView({ block: 'center' }); }
  }

  backBtn.onclick = stepOut;
  var wasNarrow = window.innerWidth <= 820;
  window.addEventListener('resize', function () {
    var now = window.innerWidth <= 820; if (now === wasNarrow) return; wasNarrow = now;
    if (localAt >= 0) { var hd = holds[localAt], dz = dungeonAt; openLocal(localAt, hd ? store.get('dnd-map-ms-' + hd.arc.id) || undefined : undefined); if (dz) openDungeon(localAt, dz); }
  });
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && localAt >= 0) stepOut(); });

  // --- Camera: tilt, pan and zoom, kept across refreshes.
  var plane = document.getElementById('plane'), stage = document.getElementById('stage');
  var cam = { x: 0, y: 0, z: Math.min(window.innerWidth / 1500, 1) };
  try { var saved = JSON.parse(store.get('dnd-map-cam') || 'null'); if (saved) cam = saved; } catch (e) {}
  function focus(s) { if (!s) return; var side = window.innerWidth > 820 ? 180 : 0; cam.x = (W / 2 - s.x) * cam.z * 0.8 - side; cam.y = (H / 2 - s.y) * cam.z * 0.5; }
  if (!store.get('dnd-map-cam')) focus(frontier || holds[0]);
  function apply() { plane.style.transform = 'translate(' + cam.x + 'px,' + cam.y + 'px) perspective(1700px) rotateX(42deg) scale(' + cam.z + ')'; store.set('dnd-map-cam', JSON.stringify(cam)); }
  var drag = null;
  stage.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y }; stage.classList.add('dragging'); stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointermove', function (e) { if (!drag) return; cam.x = drag.cx + e.clientX - drag.x; cam.y = drag.cy + e.clientY - drag.y; apply(); });
  stage.addEventListener('pointerup', function () { drag = null; stage.classList.remove('dragging'); });
  stage.addEventListener('wheel', function (e) { e.preventDefault(); cam.z = Math.max(0.35, Math.min(2.2, cam.z * (e.deltaY < 0 ? 1.1 : 0.91))); apply(); }, { passive: false });
  document.getElementById('home').onclick = function () { cam.z = Math.min(window.innerWidth / 1500, 1); focus(frontier || holds[0]); apply(); if (frontier) select(holds.indexOf(frontier)); };
  window.addEventListener('keydown', function (e) {
    var step = 60; if (e.key === 'ArrowLeft') cam.x += step; else if (e.key === 'ArrowRight') cam.x -= step; else if (e.key === 'ArrowUp') cam.y += step; else if (e.key === 'ArrowDown') cam.y -= step; else if (e.key === '+' || e.key === '=') cam.z = Math.min(2.2, cam.z * 1.1); else if (e.key === '-') cam.z = Math.max(0.35, cam.z * 0.91); else return; apply();
  });

  // --- Compass across the top, with the locations on it.
  var compass = document.getElementById('compass');
  ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].forEach(function (t, i) { var d = document.createElement('div'); d.className = 'tick'; d.textContent = t; d.dataset.deg = String(i * 45); compass.appendChild(d); });
  var cms = locs.map(function (s) { var d = document.createElement('div'); d.className = 'cm'; d.innerHTML = s.state === 'frontier' ? MARK.replace('width="22" height="20"', 'width="14" height="13"') : '<svg width="8" height="8"><rect x="1" y="1" width="6" height="6" transform="rotate(45 4 4)" fill="' + (s.state === 'reached' ? '#e9e4d8' : '#6c757c') + '"/></svg>'; compass.appendChild(d); return { s: s, d: d }; });

  // Every frame: place the upright overlay where its anchor lands on the tilted land.
  // Labels make way for each other: the most important claim their space first,
  // and the rest step aside until hovered, selected or zoomed into room.
  var lastView = '';
  function declutter() {
    var placed = [];
    function clear(r) {
      for (var i = 0; i < placed.length; i++) { var p = placed[i]; if (r.left < p.right + 6 && r.right > p.left - 6 && r.top < p.bottom + 3 && r.bottom > p.top - 3) return false; }
      return true;
    }
    locs.forEach(function (s) {
      var kp = s.node.querySelector('.keep'); if (kp) placed.push(kp.getBoundingClientRect());
      var mk = s.node.querySelector('.marker'); if (mk) placed.push(mk.getBoundingClientRect());
    });
    if (lair) placed.push(lair.node.getBoundingClientRect());
    var items = locs.map(function (s) { return { rank: s.rank, node: s.node, box: s.node.querySelector('.label') }; });
    items.sort(function (a, b) { return a.rank - b.rank; });
    items.forEach(function (it) {
      var r = it.box.getBoundingClientRect();
      var ok = it.rank === 0 || clear(r);
      it.node.classList.toggle('muted', !ok);
      if (ok) placed.push(r);
    });
  }
  function frame() {
    var cw = compass.clientWidth, mid = window.innerWidth / 2, heading = ((-cam.x / 6) % 360 + 360) % 360;
    var hz = horizon.getBoundingClientRect().top; hazeEl.style.height = Math.max(0, hz + 150) + 'px';
    stops.forEach(function (s) {
      var b = s.anchor.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
      if (s.node) { s.node.style.left = x + 'px'; s.node.style.top = y + 'px'; }
      if (s.bank) { var sz = 520 * cam.z; s.bank.style.left = x + 'px'; s.bank.style.top = (y - 40 * cam.z) + 'px'; s.bank.style.width = sz + 'px'; s.bank.style.height = sz * 0.7 + 'px'; }
      s.sx = x;
    });
    if (lair) { var lb = lair.anchor.getBoundingClientRect(); lair.node.style.left = (lb.left + lb.width / 2) + 'px'; lair.node.style.top = (lb.top + lb.height / 2) + 'px'; }
    var view = cam.x + ',' + cam.y + ',' + cam.z + ',' + window.innerWidth + ',' + window.innerHeight;
    if (view !== lastView) { lastView = view; declutter(); }
    compass.querySelectorAll('.tick').forEach(function (t) { var d = ((Number(t.dataset.deg) - heading + 540) % 360) - 180; t.style.left = (cw / 2 + d * (cw / 180)) + 'px'; t.style.opacity = Math.abs(d) > 85 ? '0' : '1'; });
    cms.forEach(function (m) { var off = (m.s.sx - mid) / window.innerWidth; m.d.style.left = (cw / 2 + off * cw) + 'px'; m.d.style.opacity = Math.abs(off) > 0.5 ? '0' : '1'; });
    requestAnimationFrame(frame);
  }
  apply();
  var savedSel = store.get('dnd-map-sel'), sel = savedSel === null ? -1 : Number(savedSel);
  select(holds[sel] ? sel : frontier ? holds.indexOf(frontier) : 0);
  var savedLocal = store.get('dnd-map-local');
  if (savedLocal) { var li = Number(savedLocal), hl0 = holds[li], savedDungeon = store.get('dnd-map-dungeon'); if (hl0) { openLocal(li, store.get('dnd-map-ms-' + hl0.arc.id) || undefined); if (savedDungeon) openDungeon(li, savedDungeon); } }
  requestAnimationFrame(frame);
  }

  var waiting = document.getElementById('waiting');
  if (EMBEDDED) {
    waiting.hidden = true;
    start(EMBEDDED);
    // The plugin redraws this file as the campaign moves; look again now and then.
    setTimeout(function () { location.reload(); }, 20000);
    return;
  }
  // Shared: the campaign lives in the artifact's database. Draw the first state,
  // and redraw (keeping the camera) whenever the DM pushes a newer one.
  var timer = setTimeout(function () { waiting.textContent = 'The map can’t reach its campaign right now. Open it in Claude to see it live.'; }, 10000);
  var seen = null;
  if (typeof claude === 'undefined' || !claude.use) { waiting.textContent = 'Open this map in Claude to see the campaign.'; return; }
  claude.use('db').then(function (db) {
    if (!db) { clearTimeout(timer); waiting.textContent = 'Sign in to Claude to see this campaign.'; return; }
    db.doc('campaign/state').onSnapshot(function (snap) {
      clearTimeout(timer);
      if (!snap.exists) { waiting.textContent = 'No campaign has been shared here yet.'; return; }
      var d = snap.data();
      if (seen === null) { seen = d.updated; waiting.hidden = true; start(d); }
      else if (d.updated !== seen) location.reload();
    }, function () { clearTimeout(timer); waiting.textContent = 'The campaign couldn’t be loaded. Reload to try again.'; });
  });
})();
</script>
</body>
</html>
`

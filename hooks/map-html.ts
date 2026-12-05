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
    -webkit-mask-image: radial-gradient(ellipse 50% 50% at 50% 50%, #000 62%, transparent 100%);
    mask-image: radial-gradient(ellipse 50% 50% at 50% 50%, #000 62%, transparent 100%); }
  #plane svg { width: 100%; height: 100%; display: block; }
  #clouds, #overlay { position: fixed; inset: 0; pointer-events: none; }
  #waiting { position: fixed; inset: 0; display: grid; place-items: center; font: 600 15px var(--ui); letter-spacing: .25em;
    text-transform: uppercase; color: var(--mist); background: var(--night); z-index: 5; padding: 24px; text-align: center; }
  #waiting[hidden] { display: none; }
  #scrim { position: fixed; inset: 0; pointer-events: none;
    background: linear-gradient(180deg, rgba(8,10,13,.85) 0, rgba(8,10,13,0) 190px), linear-gradient(0deg, rgba(8,10,13,.8) 0, rgba(8,10,13,0) 120px); }
  .cloud { position: absolute; border-radius: 50%; filter: blur(28px); opacity: .5;
    background: radial-gradient(closest-side, rgba(230,236,240,.75), rgba(230,236,240,0)); animation: drift linear infinite; }
  .fogbank { position: absolute; border-radius: 50%; filter: blur(22px); transform: translate(-50%, -50%);
    background: radial-gradient(closest-side, rgba(222,228,232,.97), rgba(222,228,232,.6) 55%, rgba(222,228,232,0)); }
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
  #localmap svg { width: 100%; height: 100%; display: block; }
  #localmap .site { cursor: pointer; }
  #localmap .site text { paint-order: stroke; stroke: #262d34; stroke-width: 5px; stroke-linejoin: round; }
  #localnav { display: flex; justify-content: space-between; gap: 12px; padding: 0 28px 18px; }
  #localnav button { max-width: 48%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #localmap .site:focus { outline: none; }
  #localmap .site:focus .halo, #localmap .site:hover .halo { opacity: .55; }
  #localmap .site.sel .halo { opacity: .9; }
  #localmap .chamber text { paint-order: stroke; stroke: #1b1f24; stroke-width: 4px; stroke-linejoin: round; }
  #localmap .bob { animation: bobsvg 1.6s ease-in-out infinite; }
  @keyframes bobsvg { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
  @keyframes march { to { stroke-dashoffset: -28; } }
  #localmap .pulseline { animation: march 1.4s linear infinite; }
  #localnav[hidden] { display: none; }
  #localmap .edge:hover text { fill: #fff; }
  @keyframes pulse { 0% { r: 20; opacity: .7; } 100% { r: 40; opacity: 0; } }
  #localmap .pulse { animation: pulse 2s ease-out infinite; }
  body.local-open #compass, body.local-open header, body.local-open footer, body.local-open #home, body.local-open #overlay, body.local-open #clouds { display: none; }
  @media (max-width: 820px) {
    #local { right: 0; bottom: calc(42vh + 20px); }
    #localbar { padding: 14px 14px 4px; }
    #localbar h2 { font-size: 16px; }
    #localbar .real, #localbar .vil { display: none; }
    #localmap { padding: 0 6px 6px; overflow-y: auto; }
    #localmap svg { height: auto; }
    #localnav { padding: 0 10px 8px; }
  }
  @media (prefers-reduced-motion: reduce) { .cloud, .marker, .foe.alive, #localmap .pulse, #localmap .bob, #localmap .pulseline { animation: none; } }
</style>
</head>
<body>
<div id="stage"><div id="plane"></div></div>
<div id="clouds"></div>
<div id="scrim"></div>
<div id="overlay"></div>
<div id="compass"></div>
<header><h1 id="title"></h1><p id="outcome"></p><p id="ring"></p></header>
<aside id="panel" aria-live="polite"></aside>
<div id="waiting">Unrolling the map…</div>
<button id="home" type="button">◉ Where we are</button>
<section id="local" hidden aria-label="Local map"><div id="localbar"><button id="back" type="button">← World map</button><div class="where" id="localwhere"></div></div><div id="localmap"></div><nav id="localnav" aria-label="Neighbouring holds"></nav></section>
<footer><span><span class="key">Drag</span>pan</span><span><span class="key">Scroll</span>zoom</span><span><span class="key">Click</span>a hold to enter it</span><span><span class="key">Esc</span>up a level</span><span id="lvl"></span><span id="upd"></span></footer>
<script id="data" type="application/json">__DATA__</script>
<script>
(function () {
  var EMBEDDED = JSON.parse(document.getElementById('data').textContent);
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
  W = Math.max(2400, cols * CW + 600); H = Math.max(1400, rows * CH + 560);
  var planeEl = document.getElementById('plane');
  planeEl.style.width = W + 'px'; planeEl.style.height = H + 'px'; planeEl.style.marginLeft = (-W / 2) + 'px'; planeEl.style.marginTop = (-H / 2) + 'px';
  var ox = (W - cols * CW) / 2, oy = (H - rows * CH) / 2;
  // The road snakes: left to right, then back, row by row.
  function slot(i) { var r = Math.floor(i / cols), c = i % cols; if (r % 2) c = cols - 1 - c; return { x: ox + CW / 2 + c * CW + (rnd() - 0.5) * 140, y: oy + CH / 2 + r * CH + (rnd() - 0.5) * 100 }; }
  holds.forEach(function (h, i) { var p = slot(i); h.x = p.x; h.y = p.y; });
  var lair = M.boss ? slot(holds.length) : null;

  // --- The land.
  var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, 'aria-hidden': 'true' }, document.getElementById('plane'));
  var defs = el('defs', {}, svg);
  var g1 = el('radialGradient', { id: 'ground', cx: '50%', cy: '45%', r: '75%' }, defs);
  el('stop', { offset: '0%', 'stop-color': '#4a5560' }, g1); el('stop', { offset: '60%', 'stop-color': '#2e373f' }, g1); el('stop', { offset: '100%', 'stop-color': '#151a1f' }, g1);
  var f = el('filter', { id: 'grain', x: '0', y: '0', width: '100%', height: '100%' }, defs);
  el('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.9', numOctaves: '2', seed: '7' }, f);
  el('feColorMatrix', { type: 'matrix', values: '0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .07 0' }, f);
  var soft = el('filter', { id: 'soft' }, defs); el('feGaussianBlur', { stdDeviation: '10' }, soft);
  el('rect', { width: W, height: H, fill: 'url(#ground)' }, svg);
  for (var v = 0; v < 30; v++) el('ellipse', { cx: rnd() * W, cy: rnd() * H, rx: 140 + rnd() * 260, ry: 80 + rnd() * 160, fill: rnd() > 0.5 ? '#56616b' : '#262e35', opacity: 0.35, filter: 'url(#soft)' }, svg);
  // Each hold's own ground, tinted by how far the party has come.
  holds.forEach(function (h) {
    if (h.fog) return;
    var tint = h.state === 'reached' ? '#5f6e66' : h.state === 'frontier' ? '#6a7680' : '#4f5962';
    el('ellipse', { cx: h.x, cy: h.y, rx: 270, ry: 170, fill: tint, opacity: 0.55, filter: 'url(#soft)' }, svg);
  });
  el('path', { d: 'M ' + (W * 0.12) + ' ' + (H * 0.1) + ' q 120 -60 260 -10 q 120 50 40 110 q -140 70 -270 10 q -90 -50 -30 -110 z', fill: '#30404c', stroke: '#6f8291', 'stroke-opacity': '.35', 'stroke-width': '2' }, svg);

  var spots = holds.concat(lair ? [lair] : []);
  function nearRoad(x, y, d) { for (var i = 0; i < spots.length; i++) { var dx = spots[i].x - x, dy = spots[i].y - y; if (dx * dx + dy * dy < d * d) return true; } return false; }
  var peaks = [];
  var peakCount = Math.round(W * H / 13000);
  for (var p = 0; p < peakCount; p++) { var px = rnd() * W, py = rnd() * H; if (nearRoad(px, py, 230)) continue; var big = rnd() < 0.12; peaks.push({ x: px, y: py, w: big ? 110 + rnd() * 90 : 40 + rnd() * 70, h: big ? 90 + rnd() * 70 : 26 + rnd() * 50 }); }
  peaks.sort(function (a, b) { return a.y - b.y; });
  peaks.forEach(function (k) {
    var lx = k.x - k.w / 2, rx = k.x + k.w / 2, tx = k.x + (rnd() - 0.5) * k.w * 0.3, ty = k.y - k.h;
    el('path', { d: 'M' + lx + ' ' + k.y + ' L' + tx + ' ' + ty + ' L' + tx + ' ' + k.y + ' Z', fill: '#6b7680' }, svg);
    el('path', { d: 'M' + tx + ' ' + ty + ' L' + rx + ' ' + k.y + ' L' + tx + ' ' + k.y + ' Z', fill: '#38424b' }, svg);
    var sl = 0.34 + rnd() * 0.12, sx1 = tx + (lx - tx) * sl, sx2 = tx + (rx - tx) * sl, sy = ty + k.h * sl;
    el('path', { d: 'M' + tx + ' ' + ty + ' L' + sx1 + ' ' + sy + ' L' + (tx - k.w * 0.04) + ' ' + (sy - 6) + ' L' + tx + ' ' + (sy + 4) + ' L' + (tx + k.w * 0.05) + ' ' + (sy - 5) + ' L' + sx2 + ' ' + sy + ' Z', fill: '#e8edf0', opacity: 0.92 }, svg);
  });
  for (var t = 0; t < holds.length * 110; t++) { var s0 = holds[Math.floor(rnd() * holds.length)]; if (!s0 || s0.fog) continue; var ang = rnd() * Math.PI * 2, rad = 110 + rnd() * 200, wx = s0.x + Math.cos(ang) * rad * 1.4, wy = s0.y + Math.sin(ang) * rad * 0.8; var th = 8 + rnd() * 10; el('path', { d: 'M' + wx + ' ' + (wy - th) + ' l ' + (th * 0.4) + ' ' + th + ' l ' + (-th * 0.8) + ' 0 z', fill: '#1f2b25', opacity: 0.9 }, svg); }

  // The road: travelled solid, ahead dashed, into the fog faint.
  function curve(pts) { if (!pts.length) return ''; var d = 'M' + pts[0].x + ' ' + pts[0].y; for (var i = 1; i < pts.length; i++) { var a = pts[i - 1], b = pts[i], my = (a.y + b.y) / 2; d += Math.abs(a.y - b.y) > CH * 0.5 ? ' C' + a.x + ' ' + my + ' ' + b.x + ' ' + my + ' ' + b.x + ' ' + b.y : ' C' + ((a.x + b.x) / 2) + ' ' + a.y + ' ' + ((a.x + b.x) / 2) + ' ' + b.y + ' ' + b.x + ' ' + b.y; } return d; }
  var fi = frontier ? holds.indexOf(frontier) : 0;
  var lastSeen = holds.reduce(function (m, s, i) { return s.fog ? m : i; }, 0);
  var walked = holds.slice(0, fi + 1), ahead = holds.slice(fi, lastSeen + 1), lost = holds.slice(lastSeen);
  el('path', { d: curve(walked), fill: 'none', stroke: '#e9e4d8', 'stroke-width': '5', 'stroke-opacity': '.75', 'stroke-linecap': 'round' }, svg);
  el('path', { d: curve(ahead), fill: 'none', stroke: '#e9e4d8', 'stroke-width': '4', 'stroke-opacity': '.45', 'stroke-dasharray': '12 14', 'stroke-linecap': 'round' }, svg);
  el('path', { d: curve(lair ? lost.concat([lair]) : lost), fill: 'none', stroke: '#e9e4d8', 'stroke-width': '3', 'stroke-opacity': '.18', 'stroke-dasharray': '4 16' }, svg);
  if (lair) {
    el('ellipse', { cx: lair.x, cy: lair.y, rx: 250, ry: 150, fill: '#5a1712', opacity: 0.55, filter: 'url(#soft)' }, svg);
    lair.anchor = el('circle', { cx: lair.x, cy: lair.y, r: 1, fill: 'none' }, svg);
  }
  el('rect', { width: W, height: H, filter: 'url(#grain)' }, svg);
  holds.forEach(function (h) { h.anchor = el('circle', { cx: h.x, cy: h.y, r: 1, fill: 'none' }, svg); });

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
      var bank = document.createElement('div'); bank.className = 'fogbank'; clouds.appendChild(bank); h.bank = bank;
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
  for (var c = 0; c < 9; c++) { var w = document.createElement('div'); w.className = 'cloud'; var sz = 260 + rnd() * 420; w.style.width = sz + 'px'; w.style.height = sz * 0.45 + 'px'; w.style.top = (rnd() * 90) + 'vh'; w.style.animationDuration = (90 + rnd() * 90) + 's'; w.style.animationDelay = (-rnd() * 180) + 's'; clouds.appendChild(w); }

  // --- The detail panel: a hold and the milestones inside it.
  var panel = document.getElementById('panel');
  function msDetail(ms, reached) {
    var h = '', quests = D.history.filter(function (q) { return q.milestone === ms.id; });
    if (D.quest && D.quest.milestone === ms.id) h += '<div class="label">Quest underway</div><div class="quest">' + esc(D.quest.name) + (D.quest.dc ? ' · DC ' + D.quest.dc : '') + (D.quest.stage ? ' · ' + esc(D.quest.stage) : '') + '</div>';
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
    var lg = el('radialGradient', { id: 'lground', cx: '50%', cy: '45%', r: '70%' }, df);
    el('stop', { offset: '0%', 'stop-color': '#59626b' }, lg); el('stop', { offset: '70%', 'stop-color': '#3a424a' }, lg); el('stop', { offset: '100%', 'stop-color': '#232a31' }, lg);
    var gr = el('filter', { id: 'lgrain', x: '0', y: '0', width: '100%', height: '100%' }, df);
    el('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.85', numOctaves: '2', seed: '3' }, gr);
    el('feColorMatrix', { type: 'matrix', values: '0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .08 0' }, gr);
    var sf = el('filter', { id: 'lsoft' }, df); el('feGaussianBlur', { stdDeviation: '14' }, sf);
    el('rect', { width: VW, height: VH, fill: '#1e242a' }, sv);
    // The hold's border: an uneven line of land, the world beyond it in shadow.
    var cx = VW / 2, cy = VH / 2, pts = [], steps = 28;
    for (var b = 0; b < steps; b++) { var ang = (b / steps) * Math.PI * 2, rr = 0.9 + lr() * 0.12; pts.push((cx + Math.cos(ang) * (VW / 2 - 24) * rr).toFixed(1) + ',' + (cy + Math.sin(ang) * (VH / 2 - 24) * rr).toFixed(1)); }
    el('polygon', { points: pts.join(' '), fill: 'url(#lground)', stroke: '#c9d2d8', 'stroke-opacity': '.35', 'stroke-width': '2', 'stroke-dasharray': '10 8', 'stroke-linejoin': 'round' }, sv);
    function nearSite(x, y, d) { for (var q = 0; q < sites.length; q++) { var dx = sites[q].x - x, dy = sites[q].y + 40 - y; if (dx * dx / 1.8 + dy * dy < d * d) return true; } return false; }
    // Hills: rings of contour around each summit, kept off the places and their names.
    for (var hl = 0; hl < 26; hl++) {
      var hx = 60 + lr() * (VW - 120), hy = 60 + lr() * (VH - 120), hr = 40 + lr() * 70;
      if (nearSite(hx, hy, hr + 90)) continue;
      for (var ring = 4; ring >= 1; ring--) {
        var rp = [], rs = 20, wob = lr() * 10;
        for (var e2 = 0; e2 < rs; e2++) { var an = (e2 / rs) * Math.PI * 2, wr = hr * ring / 4 * (0.85 + 0.25 * Math.sin(an * 3 + wob)); rp.push((hx + Math.cos(an) * wr * 1.2).toFixed(1) + ',' + (hy + Math.sin(an) * wr).toFixed(1)); }
        el('polygon', { points: rp.join(' '), fill: ring === 1 ? '#8f98a0' : '#5d666f', 'fill-opacity': ring === 1 ? '.5' : '.18', stroke: '#e9e4d8', 'stroke-opacity': '.13', 'stroke-width': '1.2' }, sv);
      }
    }
    // A river, and woods by the trail.
    var ry0 = VH * (0.25 + lr() * 0.5);
    el('path', { d: 'M -10 ' + ry0 + ' C ' + VW * 0.3 + ' ' + (ry0 - 120 + lr() * 240) + ' ' + VW * 0.6 + ' ' + (ry0 - 120 + lr() * 240) + ' ' + (VW + 10) + ' ' + (VH * (0.3 + lr() * 0.4)), fill: 'none', stroke: '#4c5d6b', 'stroke-width': '9', 'stroke-opacity': '.75', 'stroke-linecap': 'round' }, sv);
    for (var w = 0; w < 260; w++) { var wx = 40 + lr() * (VW - 80), wy = 40 + lr() * (VH - 80); if (nearSite(wx, wy, 80)) continue; if (lr() < 0.55) continue; el('circle', { cx: wx, cy: wy, r: 3 + lr() * 4, fill: '#25332c', opacity: .85 }, sv); }
    // The trail through the hold: in from the last chapter, out toward the next.
    var first = sites[0], last = sites[sites.length - 1];
    var inPt = narrow ? { x: first ? first.x : cx, y: 10 } : first ? { x: 10, y: first.y } : { x: 10, y: cy };
    var outPt = narrow ? { x: last ? last.x : cx, y: VH - 10 } : last ? { x: lrw % 2 ? VW - 10 : 10, y: last.y + (lrw % 2 ? 0 : 60) } : { x: VW - 10, y: cy };
    var trail = [inPt].concat(sites).concat([outPt]);
    function bend(p) { var d = 'M' + p[0].x + ' ' + p[0].y; for (var t2 = 1; t2 < p.length; t2++) { var p0 = p[t2 - 1], p1 = p[t2]; if (narrow) { d += ' C' + p0.x + ' ' + ((p0.y + p1.y) / 2 + 40) + ' ' + p1.x + ' ' + ((p0.y + p1.y) / 2 - 40) + ' ' + p1.x + ' ' + p1.y; } else if (Math.abs(p0.y - p1.y) > cellH * 0.5) { var side = p0.x > VW / 2 ? 1 : -1, bx = Math.min(VW - 40, Math.max(40, Math.max(p0.x, p1.x) * (side > 0 ? 1 : 0) + Math.min(p0.x, p1.x) * (side > 0 ? 0 : 1) + side * 150)); d += ' C' + bx + ' ' + p0.y + ' ' + bx + ' ' + p1.y + ' ' + p1.x + ' ' + p1.y; } else { var mxp = (p0.x + p1.x) / 2; d += ' C' + mxp + ' ' + (p0.y - 30) + ' ' + mxp + ' ' + (p1.y + 30) + ' ' + p1.x + ' ' + p1.y; } } return d; }
    var nextIdx = hd.next ? ms.indexOf(hd.next) : ms.length;
    var walkedTo = hd.state === 'reached' ? trail.length : nextIdx + 1;
    el('path', { d: bend(trail), fill: 'none', stroke: '#e9e4d8', 'stroke-width': '3', 'stroke-opacity': '.35', 'stroke-dasharray': '10 10', 'stroke-linecap': 'round' }, sv);
    if (walkedTo > 0 && hd.state !== 'foresight' && hd.state !== 'ahead') el('path', { d: bend(trail.slice(0, walkedTo + (hd.state === 'reached' ? 0 : 1))), fill: 'none', stroke: '#e9e4d8', 'stroke-width': '4.5', 'stroke-opacity': '.8', 'stroke-linecap': 'round' }, sv);
    el('rect', { width: VW, height: VH, filter: 'url(#lgrain)', 'pointer-events': 'none' }, sv);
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
      var underway = D.quest && D.quest.milestone === m.id;
      var g = el('g', { class: 'site' + (focusMs === m.id ? ' sel' : ''), transform: 'translate(' + st.x.toFixed(1) + ' ' + st.y.toFixed(1) + ')', tabindex: '0', role: 'button', 'aria-label': (m.lore || m.name) + (reached ? ', reached' : isNext ? ', the party is here' : '') }, sv);
      g.setAttribute('data-ms', m.id);
      el('circle', { class: 'halo', r: 34, fill: 'none', stroke: '#e8c46a', 'stroke-width': '2', opacity: 0 }, g);
      if (isNext) el('circle', { class: 'pulse', r: 20, fill: 'none', stroke: '#e8c46a', 'stroke-width': '2' }, g);
      el('ellipse', { cx: 0, cy: 20, rx: 26, ry: 7, fill: '#000', opacity: .35 }, g);
      el('path', { d: KEEP, fill: reached ? '#e9e4d8' : isNext ? '#ffffff' : hd.state === 'foresight' ? 'none' : '#2d353c', stroke: hd.state === 'foresight' ? '#9aa4ab' : '#0d1014', 'stroke-width': '1.6', 'stroke-dasharray': hd.state === 'foresight' ? '3 2' : '' }, g);
      if (reached) el('path', { d: 'M-7 4l5 5 10-11', fill: 'none', stroke: '#3b6b4c', 'stroke-width': '3.4', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
      if (isNext) el('path', { d: 'M-9 -44h18l-9 14z', fill: '#e8c46a', stroke: '#6a4f12', 'stroke-width': '1.5' }, g);
      if (underway) { el('path', { d: 'M16 -26v26', stroke: '#e9e4d8', 'stroke-width': '2' }, g); el('path', { d: 'M16 -26h14l-4 5 4 5h-14z', fill: '#e8c46a' }, g); }
      if (alive) { var sk = el('g', { transform: 'translate(-30 -26)' }, g); el('circle', { r: 11, fill: '#3a1210', stroke: '#e0584a', 'stroke-width': '1.5' }, sk); var tt = el('text', { 'text-anchor': 'middle', y: 5, 'font-size': '13' }, sk); tt.textContent = '☠'; }
      var ty = 46;
      var nm = el('text', { y: ty, 'text-anchor': 'middle', fill: reached ? '#c9d2d8' : '#ffffff', 'font-family': 'Cinzel, Georgia, serif', 'font-weight': '700', 'font-size': '17', 'letter-spacing': '2' }, g);
      wrapWords((m.lore || m.name).toUpperCase(), 24).forEach(function (line, li) { var sp = el('tspan', { x: 0, dy: li ? 20 : 0 }, nm); sp.textContent = line; if (li) ty += 20; });
      if (m.lore) { var rl = el('text', { y: ty + 20, 'text-anchor': 'middle', fill: '#a9b3ba', 'font-family': 'Barlow Condensed, Arial Narrow, sans-serif', 'font-size': '15' }, g);
        wrapWords(m.name, 34).forEach(function (line, li) { var sp = el('tspan', { x: 0, dy: li ? 17 : 0 }, rl); sp.textContent = line; if (li) ty += 17; }); ty += 20; }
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
      var mk = el('text', { y: ty + 22, 'text-anchor': 'middle', 'font-family': 'Barlow Condensed, Arial Narrow, sans-serif', 'font-size': '16', 'font-weight': '600', 'letter-spacing': '1' }, g);
      marks.forEach(function (mm, mi) { var sp = el('tspan', { fill: mm[1] }, mk); sp.textContent = (mi ? '  ·  ' : '') + mm[0]; });
      var enter = enterable(m);
      if (enter) { var hint = el('text', { y: ty + 44, 'text-anchor': 'middle', fill: '#e8c46a', 'font-family': 'Barlow Condensed, Arial Narrow, sans-serif', 'font-size': '14', 'letter-spacing': '2' }, g); hint.textContent = (enter === 'quest' ? 'ENTER THE DUNGEON ▸' : 'SCOUT THE APPROACHES ▸'); ty += 22; }
      // One generous target for the whole place: icon, names and marks.
      var hit = el('rect', { x: -120, y: -50, width: 240, height: ty + 82, fill: 'transparent' }, g); g.insertBefore(hit, g.firstChild);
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
    var cols = narrow ? 1 : Math.min(Q ? 3 : 4, total), rowsN = Math.ceil(total / cols);
    var VW = narrow ? 560 : 1200, mx = narrow ? 50 : 70, top = narrow ? 120 : 130;
    var cellW = (VW - 2 * mx) / cols, cellH = narrow ? 210 : 220, VH = top + rowsN * cellH + (Q ? 60 : 200);
    var CW = Math.min(cellW - 46, narrow ? 420 : 310), CH = 138;
    cells.forEach(function (cl, k) {
      var r = Math.floor(k / cols), c = k % cols; if (Q && r % 2) c = cols - 1 - c;
      cl.x = mx + cellW * (c + 0.5); cl.y = top + cellH * (r + 0.5);
      cl.w = cl.kind === 'boss' ? Math.min(CW + 40, cellW - 20) : CW; cl.h = cl.kind === 'boss' ? CH + 24 : CH;
    });
    localMap.innerHTML = '';
    var sv = el('svg', { viewBox: '0 0 ' + VW + ' ' + VH, preserveAspectRatio: 'xMidYMid meet', role: 'img', 'aria-label': (Q ? 'Dungeon map of ' : 'The approaches to ') + (m.lore || m.name) }, localMap);
    var df = el('defs', {}, sv);
    var pat = el('pattern', { id: 'tiles', width: 22, height: 22, patternUnits: 'userSpaceOnUse' }, df);
    el('rect', { width: 22, height: 22, fill: '#353b42' }, pat);
    el('path', { d: 'M22 0H0V22', fill: 'none', stroke: '#2a2f35', 'stroke-width': '1.5' }, pat);
    var rock = el('pattern', { id: 'rock', width: 60, height: 60, patternUnits: 'userSpaceOnUse' }, df);
    el('rect', { width: 60, height: 60, fill: '#14181c' }, rock);
    el('path', { d: 'M0 30l12-8 14 6 10-10 24 6M10 60l8-14 18 4 12-12', fill: 'none', stroke: '#1d2228', 'stroke-width': '2' }, rock);
    var torch = el('radialGradient', { id: 'torch' }, df);
    el('stop', { offset: '0%', 'stop-color': '#e8c46a', 'stop-opacity': '.28' }, torch); el('stop', { offset: '100%', 'stop-color': '#e8c46a', 'stop-opacity': '0' }, torch);
    var blood = el('radialGradient', { id: 'bloodlight' }, df);
    el('stop', { offset: '0%', 'stop-color': '#c0584a', 'stop-opacity': '.32' }, blood); el('stop', { offset: '100%', 'stop-color': '#c0584a', 'stop-opacity': '0' }, blood);
    el('rect', { width: VW, height: VH, fill: 'url(#rock)' }, sv);
    function corridor(pts) {
      var d = 'M' + pts.map(function (p) { return p.x.toFixed(1) + ' ' + p.y.toFixed(1); }).join(' L');
      el('path', { d: d, fill: 'none', stroke: '#07090b', 'stroke-width': '40', 'stroke-linejoin': 'round' }, sv);
      el('path', { d: d, fill: 'none', stroke: 'url(#tiles)', 'stroke-width': '28', 'stroke-linejoin': 'round' }, sv);
    }
    // The way in, and the corridors between chambers.
    var door = { x: Q ? (narrow ? cells[0].x : 16) : VW / 2, y: Q ? (narrow ? 40 : cells[0].y) : top - 60 };
    if (Q) {
      corridor([door, { x: cells[0].x, y: cells[0].y }]);
      for (var k = 1; k < cells.length; k++) { var a0 = cells[k - 1], b0 = cells[k]; corridor(Math.abs(a0.y - b0.y) < 1 || Math.abs(a0.x - b0.x) < 1 ? [a0, b0] : [a0, { x: a0.x, y: b0.y }, b0]); }
    } else {
      var seal = { x: VW / 2, y: VH - 110 };
      cells.forEach(function (cl) { corridor([door, { x: cl.x, y: door.y + 40 }, cl]); corridor([cl, { x: cl.x, y: seal.y - 40 }, seal]); });
      el('rect', { x: seal.x - 170, y: seal.y - 40, width: 340, height: 80, fill: '#1f2429', stroke: '#07090b', 'stroke-width': '7' }, sv);
      var sd = el('text', { x: seal.x, y: seal.y - 4, 'text-anchor': 'middle', fill: '#c9d2d8', 'font-family': 'Cinzel, Georgia, serif', 'font-weight': '700', 'font-size': '16', 'letter-spacing': '2' }, sv); sd.textContent = 'THE SEALED DOOR';
      var sd2 = el('text', { x: seal.x, y: seal.y + 18, 'text-anchor': 'middle', fill: '#8a949c', 'font-family': 'Barlow Condensed, Arial Narrow, sans-serif', 'font-size': '14' }, sv); sd2.textContent = 'Its rooms are planned when a quest takes this road';
    }
    // The stair down.
    var sg = el('g', { transform: 'translate(' + door.x + ' ' + door.y + ')' }, sv);
    for (var s2 = 0; s2 < 4; s2++) el('rect', { x: -22 + s2 * 2, y: -22 + s2 * 11, width: 44 - s2 * 4, height: 9, fill: s2 % 2 ? '#4a5159' : '#5a626b' }, sg);
    if (here === -1 && Q) el('path', { d: 'M-9 -48h18l-9 14z', fill: '#e8c46a', stroke: '#6a4f12', 'stroke-width': '1.5', class: 'bob' }, sg);
    function pct(x) { return Math.round(x * 100) + '%'; }
    cells.forEach(function (cl, k) {
      var r = cl.r, result = r && r.result, isHere = Q && k === here;
      var passed = Q && (result === 'cleared' || result === 'retreat' || k < here);
      var g = el('g', { class: 'chamber', transform: 'translate(' + cl.x.toFixed(1) + ' ' + cl.y.toFixed(1) + ')' }, sv);
      var tt = el('title', {}, g); tt.textContent = cl.name;
      var w = cl.w, h = cl.h;
      if (passed || isHere) el('ellipse', { rx: w * 0.8, ry: h * 0.9, fill: cl.kind === 'boss' ? 'url(#bloodlight)' : 'url(#torch)' }, g);
      el('rect', { x: -w / 2, y: -h / 2, width: w, height: h, fill: 'url(#tiles)', stroke: '#07090b', 'stroke-width': '8' }, g);
      el('rect', { x: -w / 2 + 4, y: -h / 2 + 4, width: w - 8, height: h - 8, fill: 'none', stroke: cl.kind === 'boss' ? '#7a2e26' : '#4d555e', 'stroke-width': '1.5' }, g);
      if (Q && !passed && !isHere) el('rect', { x: -w / 2, y: -h / 2, width: w, height: h, fill: '#000', opacity: .45 }, g);
      if (isHere) { el('rect', { x: -w / 2 - 7, y: -h / 2 - 7, width: w + 14, height: h + 14, fill: 'none', stroke: '#e8c46a', 'stroke-width': '2.5', 'stroke-dasharray': '8 6', class: 'pulseline' }, g); el('path', { d: 'M-10 ' + (-h / 2 - 34) + 'h20l-10 15z', fill: '#e8c46a', stroke: '#6a4f12', 'stroke-width': '1.5', class: 'bob' }, g); }
      var lines = [];
      if (cl.kind === 'room') {
        var est = [['Wizard ' + pct(r.odds), oddsColor(r.odds)]];
        if (r.fighter !== null) est.push(['Fighter ' + r.fighter + '%', oddsColor(r.fighter / 100)]);
        if (r.ball !== null) est.push(['Ball ' + r.ball + '%', oddsColor(r.ball / 100)]);
        lines.push([['Room ' + (k + 1) + ' · DC ' + r.dc, '#8a949c']]);
        lines.push(est);
        var status = [];
        if (result === 'cleared') status.push(['✓ cleared first time', '#7fb08a']);
        else if (result === 'retreat') status.push(['✕ needed a retreat', '#e07a6a']);
        else if (r.verdict === 'replan') status.push(['⚠ re-plan', '#e07a6a']);
        else if (r.verdict === 'needs-buff') status.push(['⚠ needs a buff', '#d9b45a']);
        else if (r.verdict === 'ready') status.push(['ready', '#7fb08a']);
        if (r.enchanted) status.push(['✦ enchanted', '#e8c46a']);
        if (status.length) lines.push(status);
      } else if (cl.kind === 'wards') {
        lines.push([['The saving throws', '#8a949c']]);
        lines.push([[here > k ? '✓ passed' : here === k ? 'the Paladin is rolling' : 'after the last room', here > k ? '#7fb08a' : '#a9b3ba']]);
      } else if (cl.kind === 'boss') {
        lines.push([['Adversarial review · DC ' + (Q.dc || '?'), '#a9b3ba']]);
        lines.push([[here > k ? '✓ beaten' : here === k ? '☠ the fight is on' : '☠ waiting', here > k ? '#7fb08a' : '#e07a6a']]);
      } else {
        lines.push([[r.chosen ? '▸ the chosen road' : 'a road', r.chosen ? '#e8c46a' : '#8a949c']]);
        lines.push([[typeof r.odds === 'number' ? pct(r.odds) + (typeof r.dc === 'number' ? ' · DC ' + r.dc : '') : 'sketched, not rated', typeof r.odds === 'number' ? oddsColor(r.odds) : '#8a949c']]);
        if (r.boosts && r.boosts.length) lines.push([['Equip ' + r.boosts.map(function (b2) { return b2.skill; }).join(', '), '#e8c46a']]);
      }
      var fitted = [];
      lines.forEach(function (parts) {
        var len = parts.reduce(function (t4, pp, pi) { return t4 + pp[0].length + (pi ? 5 : 0); }, 0);
        if (len * 7.4 > w - 18 && parts.length > 1) parts.forEach(function (pp) { fitted.push([pp]); }); else fitted.push(parts);
      });
      lines = fitted;
      var nameLines = wrapWords(cl.kind === 'boss' ? '☠ ' + cl.name : cl.name, Math.max(14, Math.floor(w / 9.5)));
      var needH = 34 + 19 * (nameLines.length - 1) + 21 * lines.length + 14;
      if (needH > h) { var grow = needH - h; h = needH; g.querySelectorAll('rect').forEach(function (rc) { rc.setAttribute('height', String(Number(rc.getAttribute('height')) + grow)); rc.setAttribute('y', String(Number(rc.getAttribute('y')) - grow / 2)); }); }
      var y0 = -h / 2 + 30 - (nameLines.length > 1 ? 4 : 0);
      var nt = el('text', { y: y0, 'text-anchor': 'middle', fill: cl.kind === 'boss' ? '#f0b3a8' : '#e9e4d8', 'font-family': 'Barlow Condensed, Arial Narrow, sans-serif', 'font-weight': '600', 'font-size': '18', 'letter-spacing': '.5' }, g);
      nameLines.forEach(function (ln, li) { var sp = el('tspan', { x: 0, dy: li ? 19 : 0 }, nt); sp.textContent = ln; });
      var ly = y0 + 19 * (nameLines.length - 1) + 26;
      lines.forEach(function (parts) {
        var tl = el('text', { y: ly, 'text-anchor': 'middle', 'font-family': 'Barlow Condensed, Arial Narrow, sans-serif', 'font-size': '15', 'letter-spacing': '.5' }, g);
        parts.forEach(function (pp, pi) { var sp = el('tspan', { fill: pp[1] }, tl); sp.textContent = (pi ? '  ·  ' : '') + pp[0]; });
        ly += 21;
      });
    });
    if (Q && here === total) { var out = cells[total - 1]; var og = el('text', { x: out.x, y: out.y + out.h / 2 + 34, 'text-anchor': 'middle', fill: '#7fb08a', 'font-family': 'Barlow Condensed, Arial Narrow, sans-serif', 'font-size': '16', 'letter-spacing': '2' }, sv); og.textContent = 'THE PARTY HAS RETURNED TO TOWN'; }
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

// The illustrated campaign map: a self-contained HTML page written to
// .dungeons/map.html and opened with /dungeon-map. Plain function, no `$`.
// A misty aerial landscape in perspective, drawn in the browser from the data.

import type { CampaignMap, QuestRecord } from '../types'

export type MapPageData = {
  map: CampaignMap
  quest: { name: string; dc: number; milestone: string; stage: string } | null
  history: QuestRecord[]
  level: { level: number; title: string; maxDc: number }
  // The ladder, to say which level a road too hard for the party needs.
  ladder: { level: number; maxDc: number }[]
  updated: number
  // The keyring and the mini bosses, by milestone id.
  keys: { id: string; name: string; finding: string; opens: string[]; bonus: number }[]
  bosses: { id: string; milestone: string; name: string; lore: string; status: 'alive' | 'defeated'; note: string }[]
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
  @media (prefers-reduced-motion: reduce) { .cloud, .marker, .foe.alive { animation: none; } }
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
<footer><span><span class="key">Drag</span>pan</span><span><span class="key">Scroll</span>zoom</span><span><span class="key">Click</span>a location</span><span id="lvl"></span><span id="upd"></span></footer>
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
    d.onclick = function () { select(i); };
    d.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(i); } };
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
      var go = function () { var id = row.getAttribute('data-ms'); var now = open === id ? '' : id; store.set('dnd-map-ms-' + a.id, now); select(i, now || '-'); };
      row.querySelector('.mshead').onclick = go;
      row.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
    });
  }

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

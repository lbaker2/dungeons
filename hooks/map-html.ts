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
  .region { max-width: 460px; }
  .region.muted { visibility: hidden; }
  .region .rreal, .region .villain { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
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
  .region .rreal { margin-top: 2px; font: 500 12px var(--ui); letter-spacing: .2em; text-transform: uppercase; color: var(--mist); text-shadow: 0 1px 4px #000; }
  .region.fog .rreal { color: #5d676e; text-shadow: none; }
  .region .vreal { color: var(--dim); }
  #panel .realname { margin: -2px 0 8px; font-size: 14px; letter-spacing: .06em; color: var(--mist); }
  #panel .sub { font-size: 13px; color: var(--dim); margin: 2px 0 4px 18px; }
  #ring { color: var(--gold) !important; letter-spacing: .08em; }
  .marker { position: absolute; left: 50%; bottom: calc(100% + 2px); transform: translateX(-50%); animation: bob 1.6s ease-in-out infinite; }
  @keyframes bob { 0%, 100% { transform: translate(-50%, 0); } 50% { transform: translate(-50%, -6px); } }
  .region { position: absolute; transform: translate(-50%, -50%); text-align: center; pointer-events: none; }
  .region .chap { font: 500 11px var(--ui); letter-spacing: .35em; color: var(--dim); text-transform: uppercase; }
  .region .rname { overflow: hidden; text-overflow: ellipsis; font: 700 22px var(--title); letter-spacing: .18em; text-transform: uppercase; color: var(--bone);
    text-shadow: 0 2px 6px #000, 0 0 18px rgba(0,0,0,.9); white-space: nowrap; }
  .region .villain { margin-top: 2px; font: 500 13px var(--ui); letter-spacing: .12em; color: var(--blood); text-transform: uppercase; text-shadow: 0 1px 4px #000; }
  .region.done .rname { color: #cfd6cf; }
  .region.next .rname { color: #9aa4ab; }
  .region.fog .rname { color: #5d676e; text-shadow: none; }
  .region.fog .villain { color: #7d6a66; text-shadow: none; }
  #compass { position: fixed; top: 18px; left: 50%; transform: translateX(-50%); width: min(640px, 80vw); height: 34px;
    border-top: 1px solid rgba(233,228,216,.35); border-bottom: 1px solid rgba(233,228,216,.35);
    background: linear-gradient(90deg, transparent, rgba(10,12,15,.55) 15%, rgba(10,12,15,.55) 85%, transparent); overflow: hidden; }
  #compass .tick { position: absolute; top: 7px; transform: translateX(-50%); font: 600 15px var(--ui); letter-spacing: .1em; color: var(--bone); }
  #compass .cm { position: absolute; top: 9px; transform: translateX(-50%); }
  header { position: fixed; top: 64px; left: 28px; max-width: 420px; pointer-events: none; }
  header h1 { margin: 0; font: 700 22px var(--title); letter-spacing: .16em; text-transform: uppercase; text-shadow: 0 2px 8px #000; }
  header p { margin: 6px 0 0; font-size: 15px; color: var(--mist); text-shadow: 0 1px 4px #000; line-height: 1.3; }
  #panel { position: fixed; right: 24px; top: 70px; width: 330px; max-height: calc(100vh - 140px); overflow: auto;
    background: linear-gradient(180deg, rgba(14,17,21,.88), rgba(14,17,21,.78)); border: 1px solid rgba(233,228,216,.18);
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
    .region .rname { font-size: 15px; }
    .region .chap, .region .villain { font-size: 10px; }
    .loc .name { font-size: 11px; }
    .loc.ahead .name, .loc.foresight .name { display: none; }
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

  // --- Lay out the road: every milestone a stop, every fog arc a cloud bank.
  var stops = [], regions = [];
  M.arcs.forEach(function (arc, ai) {
    var list = arc.status === 'fog' ? [null] : (arc.milestones.length ? arc.milestones : [null]);
    var first = stops.length;
    list.forEach(function (ms) { stops.push({ arc: arc, ai: ai, ms: ms, fog: arc.status === 'fog' }); });
    regions.push({ arc: arc, ai: ai, from: first, to: stops.length - 1 });
  });
  // The big boss waits at the end of the road, one slot past the last land.
  var lairSlot = M.boss ? 1 : 0;
  var n = Math.max(stops.length + lairSlot, 1), phase = rnd() * Math.PI;
  // The land grows with the road, so a long campaign gets room instead of a crowd.
  W = Math.max(2400, 320 * n + 500);
  var planeEl = document.getElementById('plane'); planeEl.style.width = W + 'px'; planeEl.style.marginLeft = (-W / 2) + 'px';
  var lair = null;
  var bends = Math.max(2.1, n / 4);
  function roadY(t, i) { return H * 0.56 + Math.sin(t * Math.PI * bends + phase) * H * 0.14 + (i % 2 ? 1 : -1) * H * 0.08; }
  if (M.boss) { lair = { x: W - 200, y: roadY(1, n - 1) }; }
  stops.forEach(function (s, i) {
    var t = n === 1 ? 0.5 : i / (n - 1);
    s.x = 200 + t * (W - 400) + (rnd() - 0.5) * 30;
    s.y = roadY(t, i) + (rnd() - 0.5) * 30;
  });
  var currentArc = M.arcs.find ? M.arcs.find(function (a) { return a.status === 'current'; }) : null;
  var frontier = null;
  stops.forEach(function (s) { if (!frontier && s.ms && s.arc === currentArc && s.ms.status !== 'reached') frontier = s; });
  stops.forEach(function (s) {
    if (!s.ms) s.state = 'fog';
    else if (s.ms.status === 'reached') s.state = 'reached';
    else if (s === frontier) s.state = 'frontier';
    else if (s.arc.status === 'next') s.state = 'foresight';
    else s.state = 'ahead';
  });

  // --- The land.
  var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, 'aria-hidden': 'true' }, document.getElementById('plane'));
  var defs = el('defs', {}, svg);
  var g1 = el('radialGradient', { id: 'ground', cx: '50%', cy: '45%', r: '75%' }, defs);
  el('stop', { offset: '0%', 'stop-color': '#4a5560' }, g1); el('stop', { offset: '60%', 'stop-color': '#2e373f' }, g1); el('stop', { offset: '100%', 'stop-color': '#151a1f' }, g1);
  var f = el('filter', { id: 'grain', x: '0', y: '0', width: '100%', height: '100%' }, defs);
  el('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.9', numOctaves: '2', seed: '7' }, f);
  el('feColorMatrix', { type: 'matrix', values: '0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .07 0' }, f);
  var soft = el('filter', { id: 'soft' }, defs); el('feGaussianBlur', { stdDeviation: '6' }, soft);
  el('rect', { width: W, height: H, fill: 'url(#ground)' }, svg);
  // Valleys of lighter ground under the road, and darker lowland patches.
  for (var v = 0; v < 26; v++) el('ellipse', { cx: rnd() * W, cy: rnd() * H, rx: 140 + rnd() * 260, ry: 80 + rnd() * 160, fill: rnd() > 0.5 ? '#56616b' : '#262e35', opacity: 0.35, filter: 'url(#soft)' }, svg);
  stops.forEach(function (s) { el('ellipse', { cx: s.x, cy: s.y, rx: 190, ry: 120, fill: '#5d6871', opacity: 0.45, filter: 'url(#soft)' }, svg); });
  // A lake.
  el('path', { d: 'M ' + (W * 0.18) + ' ' + (H * 0.16) + ' q 120 -60 260 -10 q 120 50 40 110 q -140 70 -270 10 q -90 -50 -30 -110 z', fill: '#30404c', stroke: '#6f8291', 'stroke-opacity': '.35', 'stroke-width': '2' }, svg);

  function nearRoad(x, y, d) { for (var i = 0; i < stops.length; i++) { var dx = stops[i].x - x, dy = stops[i].y - y; if (dx * dx + dy * dy < d * d) return true; } return false; }
  // Ridges, back to front, kept off the road.
  var peaks = [];
  for (var p = 0; p < 260; p++) { var px = rnd() * W, py = rnd() * H; if (nearRoad(px, py, 170)) continue; var big = rnd() < 0.12; peaks.push({ x: px, y: py, w: big ? 110 + rnd() * 90 : 40 + rnd() * 70, h: big ? 90 + rnd() * 70 : 26 + rnd() * 50 }); }
  peaks.sort(function (a, b) { return a.y - b.y; });
  peaks.forEach(function (k) {
    var lx = k.x - k.w / 2, rx = k.x + k.w / 2, tx = k.x + (rnd() - 0.5) * k.w * 0.3, ty = k.y - k.h;
    el('path', { d: 'M' + lx + ' ' + k.y + ' L' + tx + ' ' + ty + ' L' + tx + ' ' + k.y + ' Z', fill: '#6b7680' }, svg);
    el('path', { d: 'M' + tx + ' ' + ty + ' L' + rx + ' ' + k.y + ' L' + tx + ' ' + k.y + ' Z', fill: '#38424b' }, svg);
    var sl = 0.34 + rnd() * 0.12, sx1 = tx + (lx - tx) * sl, sx2 = tx + (rx - tx) * sl, sy = ty + k.h * sl;
    el('path', { d: 'M' + tx + ' ' + ty + ' L' + sx1 + ' ' + sy + ' L' + (tx - k.w * 0.04) + ' ' + (sy - 6) + ' L' + tx + ' ' + (sy + 4) + ' L' + (tx + k.w * 0.05) + ' ' + (sy - 5) + ' L' + sx2 + ' ' + sy + ' Z', fill: '#e8edf0', opacity: 0.92 }, svg);
  });
  // Pine woods along the road.
  for (var t = 0; t < 420; t++) { var s0 = stops[Math.floor(rnd() * stops.length)]; if (!s0) break; var wx = s0.x + (rnd() - 0.5) * 520, wy = s0.y + (rnd() - 0.5) * 320; if (nearRoad(wx, wy, 70)) continue; var th = 8 + rnd() * 10; el('path', { d: 'M' + wx + ' ' + (wy - th) + ' l ' + (th * 0.4) + ' ' + th + ' l ' + (-th * 0.8) + ' 0 z', fill: '#1f2b25', opacity: 0.9 }, svg); }

  // The road: travelled solid, ahead dashed, into the fog faint.
  function curve(pts) { if (!pts.length) return ''; var d = 'M' + pts[0].x + ' ' + pts[0].y; for (var i = 1; i < pts.length; i++) { var a = pts[i - 1], b = pts[i], mx = (a.x + b.x) / 2; d += ' C' + mx + ' ' + a.y + ' ' + mx + ' ' + b.y + ' ' + b.x + ' ' + b.y; } return d; }
  var fi = frontier ? stops.indexOf(frontier) : -1;
  var lastSeen = stops.reduce(function (m, s, i) { return s.fog ? m : i; }, 0);
  var walked = stops.slice(0, fi >= 0 ? fi + 1 : 1), ahead = stops.slice(Math.max(fi, 0), lastSeen + 1), lost = stops.slice(lastSeen);
  el('path', { d: curve(walked), fill: 'none', stroke: '#e9e4d8', 'stroke-width': '4', 'stroke-opacity': '.75', 'stroke-linecap': 'round' }, svg);
  el('path', { d: curve(ahead), fill: 'none', stroke: '#e9e4d8', 'stroke-width': '3', 'stroke-opacity': '.45', 'stroke-dasharray': '10 12', 'stroke-linecap': 'round' }, svg);
  el('path', { d: curve(lair ? lost.concat([lair]) : lost), fill: 'none', stroke: '#e9e4d8', 'stroke-width': '2', 'stroke-opacity': '.18', 'stroke-dasharray': '4 14' }, svg);
  if (lair) {
    el('ellipse', { cx: lair.x, cy: lair.y, rx: 230, ry: 140, fill: '#5a1712', opacity: 0.55, filter: 'url(#soft)' }, svg);
    lair.anchor = el('circle', { cx: lair.x, cy: lair.y, r: 1, fill: 'none' }, svg);
  }
  el('rect', { width: W, height: H, filter: 'url(#grain)' }, svg);

  // Anchors to project overlay icons onto the tilted land.
  stops.forEach(function (s) { s.anchor = el('circle', { cx: s.x, cy: s.y, r: 1, fill: 'none' }, svg); });
  regions.forEach(function (r) {
    var a = stops[r.from], b = stops[r.to], top = Math.min.apply(null, stops.slice(r.from, r.to + 1).map(function (s) { return s.y; }));
    r.anchor = el('circle', { cx: (a.x + b.x) / 2, cy: Math.max(120, top - 190), r: 1, fill: 'none' }, svg);
  });

  // --- Overlay: locations, regions and fog banks, drawn upright like signposts.
  var overlay = document.getElementById('overlay'), clouds = document.getElementById('clouds');
  var ICON = {
    tower: '<svg width="30" height="34" viewBox="0 0 30 34"><path d="M7 33V12H5V5h4v3h3V5h6v3h3V5h4v7h-2v21z" fill="FILL" stroke="STROKE" stroke-width="1.5"/><path d="M12 33v-7a3 3 0 0 1 6 0v7" fill="#12161b"/></svg>',
    seal: '<svg width="30" height="34" viewBox="0 0 30 34"><path d="M7 33V12H5V5h4v3h3V5h6v3h3V5h4v7h-2v21z" fill="#e9e4d8" stroke="#12161b" stroke-width="1.5"/><path d="M12 33v-7a3 3 0 0 1 6 0v7" fill="#12161b"/><path d="M10 19l4 4 7-8" fill="none" stroke="#3b6b4c" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };
  var MARK = '<svg width="22" height="20" viewBox="0 0 22 20"><path d="M2 2h18L11 18z" fill="#e8c46a" stroke="#6a4f12" stroke-width="1.5"/></svg>';
  var locs = [];
  stops.forEach(function (s, i) {
    if (s.fog) {
      var bank = document.createElement('div'); bank.className = 'fogbank'; clouds.appendChild(bank); s.bank = bank; return;
    }
    if (!s.ms) return;
    var d = document.createElement('div');
    d.className = 'loc ' + s.state; d.tabIndex = 0; d.setAttribute('role', 'button'); d.setAttribute('aria-label', s.ms.name);
    var icon = s.state === 'reached' ? ICON.seal : ICON.tower.replace('FILL', s.state === 'frontier' ? '#ffffff' : s.state === 'foresight' ? 'none' : '#3a434b').replace('STROKE', s.state === 'foresight' ? '#9aa4ab' : '#0d1014');
    var here = D.quest && D.quest.milestone === s.ms.id;
    var risk = riskOf(s.ms), badges = '';
    var foes = bossesAt(s.ms.id), alive = foes.filter(function (b) { return b.status === 'alive'; }).length, beaten = foes.length - alive;
    var held = keysFor(s.ms.id), keyBonus = held.reduce(function (t, k) { return t + k.bonus; }, 0);
    if (s.state !== 'reached' && risk.best !== null) badges += '<span class="badge" style="color:' + oddsColor(risk.best) + '">' + Math.round(risk.best * 100) + '%</span>';
    if (s.state !== 'reached' && risk.needs !== null) badges += '<span class="badge warn" title="Even the easiest road is above the current level">⚠ L' + risk.needs + '</span>';
    if (s.state !== 'reached' && keyBonus) badges += '<span class="badge key">🗝 +' + keyBonus + '</span>';
    var foeMark = alive ? '<div class="foe alive" title="' + alive + ' mini boss' + (alive === 1 ? '' : 'es') + ' still standing">' + SKULL + (alive > 1 ? '<b>' + alive + '</b>' : '') + '</div>'
      : beaten ? '<div class="foe beaten" title="Mini boss beaten">' + SKULL + '</div>' : '';
    d.innerHTML = (s.state === 'frontier' || here ? '<div class="marker">' + MARK + '</div>' : '') + '<div class="keep">' + icon + foeMark + '</div><div class="label"><div class="name">' + esc(s.ms.lore || s.ms.name) + '</div>' + (s.ms.lore ? '<div class="real">' + esc(s.ms.name) + '</div>' : '') + (badges ? '<div>' + badges + '</div>' : '') + '</div>';
    d.title = s.ms.lore ? s.ms.lore + ' — ' + s.ms.name : s.ms.name;
    s.rank = s.state === 'frontier' || here ? 0 : s.state === 'ahead' ? 2 : s.state === 'reached' ? 3 : 4;
    d.onclick = function () { select(i); };
    d.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(i); } };
    overlay.appendChild(d); s.node = d; locs.push(s);
  });
  if (lair) {
    var ld = document.createElement('div'); ld.className = 'lair'; ld.tabIndex = 0; ld.setAttribute('role', 'button'); ld.setAttribute('aria-label', 'The big boss: ' + M.boss.name);
    ld.innerHTML = LAIR + '<div class="bossname">☠ ' + esc(M.boss.lore || M.boss.name) + '</div><div class="bosskick">The big boss' + (M.boss.lore ? ' · ' + esc(M.boss.name) : '') + '</div>';
    ld.onclick = showBoss; ld.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showBoss(); } };
    overlay.appendChild(ld); lair.node = ld;
  }
  regions.forEach(function (r) {
    var d = document.createElement('div'); d.className = 'region ' + r.arc.status;
    d.title = r.arc.lore ? r.arc.lore + ' — ' + r.arc.name : r.arc.name;
    r.rank = r.arc.status === 'current' ? 1 : r.arc.status === 'fog' ? 6 : 5;
    d.innerHTML = '<div class="chap">Chapter ' + (r.ai + 1) + (r.arc.status === 'next' ? ' · foresight' : r.arc.status === 'done' ? ' · conquered' : r.arc.status === 'fog' ? ' · uncharted' : '') + '</div>' +
      '<div class="rname">' + esc(r.arc.lore || r.arc.name) + '</div>' + (r.arc.lore ? '<div class="rreal">' + esc(r.arc.name) + '</div>' : '') +
      (r.arc.villain ? '<div class="villain">☠ ' + esc(r.arc.villainLore || r.arc.villain) + (r.arc.status === 'fog' ? ' (rumored)' : '') + (r.arc.villainLore ? '<span class="vreal"> · ' + esc(r.arc.villain) + '</span>' : '') + '</div>' : '');
    overlay.appendChild(d); r.node = d;
  });
  // Drifting cloud wisps over everything.
  for (var c = 0; c < 9; c++) { var w = document.createElement('div'); w.className = 'cloud'; var sz = 260 + rnd() * 420; w.style.width = sz + 'px'; w.style.height = sz * 0.45 + 'px'; w.style.top = (rnd() * 90) + 'vh'; w.style.animationDuration = (90 + rnd() * 90) + 's'; w.style.animationDelay = (-rnd() * 180) + 's'; clouds.appendChild(w); }

  // --- The detail panel.
  var panel = document.getElementById('panel');
  function select(i) {
    var s = stops[i]; if (!s || !s.ms) return;
    locs.forEach(function (x) { x.node.classList.toggle('sel', x === s); });
    store.set('dnd-map-sel', String(i));
    var ms = s.ms, quests = D.history.filter(function (q) { return q.milestone === ms.id; });
    var stateText = { reached: '<span style="color:#7fb08a">Cleared</span>', frontier: '<span style="color:var(--gold)">Next objective</span>', ahead: 'Undiscovered', foresight: 'Foresight · not rated' }[s.state];
    var h = '<div class="kicker">Chapter ' + (s.ai + 1) + ' · ' + esc(s.arc.lore || s.arc.name) + '</div><h2>' + esc(ms.lore || ms.name) + '</h2>' + (ms.lore ? '<div class="realname">' + esc(ms.name) + '</div>' : '') + '<div class="state">' + stateText + '</div>';
    if (D.quest && D.quest.milestone === ms.id) h += '<div class="label">Quest underway</div><div class="quest">' + esc(D.quest.name) + (D.quest.dc ? ' · DC ' + D.quest.dc : '') + (D.quest.stage ? ' · ' + esc(D.quest.stage) : '') + '</div><div class="rule"></div>';
    if (ms.check) h += '<div class="label">Won when</div><div class="text">' + esc(ms.check) + '</div><div class="rule"></div>';
    var risk = riskOf(ms);
    if (s.state !== 'reached' && risk.needs !== null) h += '<div class="text" style="color:#e07a6a">⚠ Even the easiest road here is DC ' + risk.easiest + '. A level ' + D.level.level + ' party takes quests up to DC ' + D.level.maxDc + ': level ' + risk.needs + ' first, or split it smaller.</div><div class="rule"></div>';
    if (ms.routes && ms.routes.length) {
      h += '<div class="label">Roads</div>';
      ms.routes.forEach(function (r) {
        var o = typeof r.odds === 'number' ? r.odds : null;
        h += '<div class="road' + (r.chosen ? ' chosen' : '') + '"><span>' + (r.chosen ? '▸' : '·') + '</span><span>' + esc(r.name) + '</span><span class="odds" style="color:' + (o === null ? 'var(--dim)' : oddsColor(o)) + '">' + (o === null ? 'sketched' : Math.round(o * 100) + '%') + '</span>' +
          (o === null ? '' : '<div class="bar"><i style="width:' + Math.round(o * 100) + '%;background:' + oddsColor(o) + '"></i></div>') +
          (r.boosts && r.boosts.length ? '<div class="boost">' + r.boosts.map(function (b) { return 'Equip ' + esc(b.skill) + ': ' + (b.value > 0 ? '+' : '') + b.value; }).join(' · ') + '</div>' : '') + '</div>';
      });
      h += '<div class="rule"></div>';
    }
    var foes = bossesAt(ms.id);
    if (foes.length) {
      h += '<div class="label">Mini bosses</div>';
      foes.forEach(function (b) { h += '<div class="text">' + (b.status === 'alive' ? '<span style="color:#e07a6a">☠ Standing:</span> ' : '<span style="color:#7fb08a">✓ Beaten:</span> ') + esc(b.lore || b.name) + (b.lore ? '<span style="color:var(--dim)"> · ' + esc(b.name) + '</span>' : '') + (b.note ? '<div class="sub">' + esc(b.note) + '</div>' : '') + '</div>'; });
      h += '<div class="rule"></div>';
    }
    var held = keysFor(ms.id);
    if (held.length && s.state !== 'reached') {
      h += '<div class="label">Keys to this door</div>';
      held.forEach(function (k) { h += '<div class="text"><span style="color:var(--gold)">🗝 +' + k.bonus + '</span> ' + esc(k.name) + (k.finding ? '<div class="sub">' + esc(k.finding) + '</div>' : '') + '</div>'; });
      h += '<div class="rule"></div>';
    }
    if (quests.length) {
      h += '<div class="label">Quests fought here</div>';
      quests.slice(-6).forEach(function (q) { h += '<div class="text">' + (q.outcome === 'victory' ? '<span style="color:#7fb08a">✓</span> ' : '<span style="color:#c0584a">✕</span> ') + esc(q.quest) + '</div>'; });
    }
    panel.innerHTML = h;
  }

  // --- Camera: tilt, pan and zoom, kept across refreshes.
  var plane = document.getElementById('plane'), stage = document.getElementById('stage');
  var cam = { x: 0, y: 0, z: Math.min(window.innerWidth / 1500, 1) };
  try { var saved = JSON.parse(store.get('dnd-map-cam') || 'null'); if (saved) cam = saved; } catch (e) {}
  function focus(s) { if (!s) return; cam.x = (W / 2 - s.x) * cam.z * 0.8; cam.y = (H / 2 - s.y) * cam.z * 0.5; }
  if (!store.get('dnd-map-cam')) focus(frontier || stops[0]);
  function apply() { plane.style.transform = 'translate(' + cam.x + 'px,' + cam.y + 'px) perspective(1700px) rotateX(42deg) scale(' + cam.z + ')'; store.set('dnd-map-cam', JSON.stringify(cam)); }
  var drag = null;
  stage.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y }; stage.classList.add('dragging'); stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointermove', function (e) { if (!drag) return; cam.x = drag.cx + e.clientX - drag.x; cam.y = drag.cy + e.clientY - drag.y; apply(); });
  stage.addEventListener('pointerup', function () { drag = null; stage.classList.remove('dragging'); });
  stage.addEventListener('wheel', function (e) { e.preventDefault(); cam.z = Math.max(0.35, Math.min(2.2, cam.z * (e.deltaY < 0 ? 1.1 : 0.91))); apply(); }, { passive: false });
  document.getElementById('home').onclick = function () { cam.z = Math.min(window.innerWidth / 1500, 1); focus(frontier || stops[0]); apply(); if (frontier) select(stops.indexOf(frontier)); };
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
      placed.push(s.node.querySelector('.keep').getBoundingClientRect());
      var mk = s.node.querySelector('.marker'); if (mk) placed.push(mk.getBoundingClientRect());
    });
    if (lair) placed.push(lair.node.getBoundingClientRect());
    var items = locs.map(function (s) { return { rank: s.rank, node: s.node, box: s.node.querySelector('.label') }; })
      .concat(regions.map(function (r) { return { rank: r.rank, node: r.node, box: r.node }; }));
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
    regions.forEach(function (r) { var b = r.anchor.getBoundingClientRect(); r.node.style.left = (b.left + b.width / 2) + 'px'; r.node.style.top = (b.top + b.height / 2) + 'px'; r.node.style.fontSize = ''; });
    var view = cam.x + ',' + cam.y + ',' + cam.z + ',' + window.innerWidth + ',' + window.innerHeight;
    if (view !== lastView) { lastView = view; declutter(); }
    compass.querySelectorAll('.tick').forEach(function (t) { var d = ((Number(t.dataset.deg) - heading + 540) % 360) - 180; t.style.left = (cw / 2 + d * (cw / 180)) + 'px'; t.style.opacity = Math.abs(d) > 85 ? '0' : '1'; });
    cms.forEach(function (m) { var off = (m.s.sx - mid) / window.innerWidth; m.d.style.left = (cw / 2 + off * cw) + 'px'; m.d.style.opacity = Math.abs(off) > 0.5 ? '0' : '1'; });
    requestAnimationFrame(frame);
  }
  apply();
  var savedSel = store.get('dnd-map-sel'), sel = savedSel === null ? -1 : Number(savedSel);
  select(stops[sel] && stops[sel].ms ? sel : frontier ? stops.indexOf(frontier) : stops.findIndex(function (s) { return !!s.ms; }));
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

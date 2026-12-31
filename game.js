// ことばの冒険 — ドット絵の単語RPG
// データは data-*.js の window.WQ_DATA（言語・級ごとに差しかえる）
{
const D = window.WQ_DATA;
const W = 320, H = 180, GY = 150; // 足もとの高さ
const $ = id => document.getElementById(id);
const cv = $('cv'), cx = cv.getContext('2d');
// 画面は 320×180 の 座標のまま、4倍の 細かさで 描く（キャラは ユーザーの 絵を そのまま 使う）
const HI = 4;
cx.setTransform(HI, 0, 0, HI, 0, 0); cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high';
// 4倍で 作った 画像は、width・height を 1倍の 大きさとして あつかう
function hiWrap(c) { const w = (c.naturalWidth || c.width) / HI, h = (c.naturalHeight || c.height) / HI; Object.defineProperty(c, 'width', { value: w, configurable: true }); Object.defineProperty(c, 'height', { value: h, configurable: true }); c._hi = 1; return c; }
function mkHi(w, h) { const c = mk(w * HI, h * HI), x = c.getContext('2d'); x.setTransform(HI, 0, 0, HI, 0, 0); hiWrap(c); return [c, x]; }
{ const di = CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage = function (img, ...a) {
    if (img && img._hi) { if (a.length === 2) return di.call(this, img, a[0], a[1], img.width, img.height); if (a.length === 8) return di.call(this, img, a[0] * HI, a[1] * HI, a[2] * HI, a[3] * HI, a[4], a[5], a[6], a[7]); }
    const sm = this.imageSmoothingEnabled; this.imageSmoothingEnabled = false; di.call(this, img, ...a); this.imageSmoothingEnabled = sm; // ドットの 絵は くっきり
  }; }
const ov = $('ov'), msgEl = $('msg'), acts = $('acts');
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// ゲームの とちゅうで やめる：上の「やめる」を おすと、待っている 入力・sleep が QUIT で 止まる
const QUIT = { quit: 1 };
let quitP = null, quitRej = null, quitHit = false;
const sleep = ms => new Promise(r => setTimeout(r, ms)).then(() => { if (quitHit) throw QUIT; });
const Q = p => quitP ? Promise.race([p, quitP]) : p;
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = a => a[Math.random() * a.length | 0];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- セーブ ----------
const KEY = 'wq_' + D.lang + '_' + (D.id || 'k2j') + '_v1';
// save = この級の記録（カード・クリア）、me = この言語の主人公（レベル・装備・コイン・ストーリー）。世界レベル（級）を変えても me は引きつぐ
let save = { cleared: {}, cards: {} };
const HKEY = 'wq_' + D.lang + '_hero_v1';
let me = { st: null, items: { yaku: 0, ishi: 0 }, coins: 0, muted: false, tts: true, timer: true, yatai: 0, cnt: {}, mis: {}, story: {} };
let MAXH = 24, MAXM = 8, hearts = 24, mp = 8;
function loadSave(extra) {
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) Object.assign(save, s); } catch (e) {}
  let h = null; try { h = JSON.parse(localStorage.getItem(HKEY) || 'null'); } catch (e) {}
  if (h) Object.assign(me, h);
  else ['st', 'items', 'coins', 'muted', 'tts', 'timer', 'yatai'].forEach(k => { if (save[k] != null) me[k] = save[k]; }); // 前のセーブ（級ごと）から引きつぐ
  ['st', 'items', 'coins', 'muted', 'tts', 'timer', 'yatai'].forEach(k => delete save[k]);
  me.cnt = me.cnt || {}; me.mis = me.mis || {}; me.story = me.story || {};
  // マップを 広くした（20×11 → 40×22）ので、前の 場所は 村の 前に もどす
  if (me.mapv !== 2) { if (me.pos) { me.pos.x = VILLAGE[0]; me.pos.y = VILLAGE[1]; delete me.pos.t; } me.mapv = 2; }
  if (extra && extra.save && !Object.keys(save.cards).length) Object.assign(save, extra.save);
}
try { localStorage.setItem('wq_last_' + D.lang, D.id); } catch (e) {}
function store() { if (me.st) { me.st.hp = hearts; me.st.mp = mp; } save._t = me._t = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(save)); localStorage.setItem(HKEY, JSON.stringify(me)); } catch (e) {} cloudPush(); }
// アーティファクトは 更新すると ブラウザの セーブが きえることが あるので、本人だけが 見られる 場所にも のこす
let cSave = null, cloudTimer = 0;
function cloudPush() { if (!cSave) return; clearTimeout(cloudTimer); cloudTimer = setTimeout(() => { try { cSave.s.set({ j: JSON.stringify(save), t: save._t || 0 }).catch(() => {}); cSave.h.set({ j: JSON.stringify(me), t: me._t || 0 }).catch(() => {}); } catch (e) {} }, 1500); }
async function cloudLoad() {
  if (!window.claude || typeof window.claude.use !== 'function') return;
  const db = await claude.use('db'), us = await claude.use('user'); if (!db || !us) return;
  const id = await us.id(); if (!id) return;
  const s = db.doc('data/users/' + id + '/' + KEY), h = db.doc('data/users/' + id + '/' + HKEY);
  const [a, b] = await Promise.all([s.get(), h.get()]);
  const pick2 = (snap, k) => { if (!snap || !snap.exists) return; const d = snap.data(); let loc = null; try { loc = JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) {} if (d && d.j && (!loc || (d.t || 0) > (loc._t || 0))) localStorage.setItem(k, d.j); };
  if (!(a && a.metadata && a.metadata.fromCache)) pick2(a, KEY); if (!(b && b.metadata && b.metadata.fromCache)) pick2(b, HKEY);
  cSave = { s, h };
}
window.claude?.hot?.snapshot?.(() => ({ save, me }));

// ---------- 単語・ステージ ----------
const WORDS = D.words, PER = 5;
const byW = Object.fromEntries(WORDS.map(x => [x.w, x]));
const STAGES = [];
for (let i = 0; i < WORDS.length; i += PER) STAGES.push(WORDS.slice(i, i + PER));
const isVerb = w => /다$/.test(w);
const ALLM = WORDS.map(x => [x.w, x.m]).concat(D.extra || []);

// ---------- ドット絵 ----------
function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function sprite(rows, pal, white) {
  const w = Math.max(...rows.map(r => r.length)), c = mk(w, rows.length), x = c.getContext('2d');
  rows.forEach((r, y) => [...r].forEach((ch, i) => { const col = pal[ch]; if (col) { x.fillStyle = white ? '#fff' : col; x.fillRect(i, y, 1, 1); } }));
  return c;
}
// キャラはユーザーの絵を そのまま 使う（sprites/*.png は 4倍の 大きさ、tools/make-art.html で作る）
const SPR_NAMES = ['hero', 'mogura', 'tamarin', 'kumaki', 'megane', 'inu', 'karasu', 'tori', 'same', 'wani', 'kawauso', 'ninja', 'ebi', 'kani', 'kaika', 'saboten', 'shiro', 'yonin', 'budou', 'budou2', 'aiai', 't_boy', 't_houki', 't_pocha', 't_wao', 't_sakana', 't_cheeta', 't_hari', 't_pug', 't_pen', 't_hamu'];
const SPR = {};
function whiteOf(img) { const c = mk(img.width * HI, img.height * HI), x = c.getContext('2d'); x.drawImage(img, 0, 0, c.width, c.height); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); return hiWrap(c); }
const sprReady = Promise.all(SPR_NAMES.map(n => new Promise(r => { const i = new Image(); i.onload = () => { hiWrap(i); SPR[n] = [i, whiteOf(i)]; r(); }; i.onerror = () => r(); i.src = 'sprites/' + n + '.png'; })));
const HEART = ['.rr.rr.', 'rwrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'];
const STAR = ['...y...', '...y...', 'yyyyyyy', '.yyyyy.', '..yyy..', '.yy.yy.', 'yy...yy'];
const toURL = c => c.toDataURL();
const heartFull = toURL(sprite(HEART, { r: '#ff4d5e', w: '#ffd0d5' }));
const heartEmpty = toURL(sprite(HEART, { r: '#3a3355', w: '#3a3355' }));
const starOn = toURL(sprite(STAR, { y: '#ffd23f' })), starOff = toURL(sprite(STAR, { y: '#3a3355' }));

// ---------- エリア ----------
const AREAS = [
 { name: 'はじまりの草原', sky: ['#6cbcff', '#8fd0ff', '#b8e4ff', '#dff4ff'], far: '#7cc46f', far2: '#5aa555', ground: ['#6ab04c', '#5ea343'], top: '#9be07a', mons: ['budou', 'budou2'], names: { budou: 'ぶどう', budou2: 'ぶどう' }, boss: 'saboten', bossName: 'サボテン', col: ['#9b6fc4', '#d9b8f0'], deco: 'tree', fx: 'cloud', mapG: '#79c05a', mapP: '#ead7a0' },
 { name: 'ささやきの森', sky: ['#1f4a3c', '#2b5d4a', '#3f7a5c', '#5d9a6f'], far: '#1c3d31', far2: '#244a3a', ground: ['#3d6b35', '#345e2e'], top: '#5d9a4a', mons: ['yonin'], names: { yonin: 'イチ・ニッ・サン・シー' }, boss: 'tamarin', bossName: 'エンペラータマリン', col: ['#e84a5f', '#ffe08a'], deco: 'pine', fx: 'firefly', mapG: '#3f7a3c', mapP: '#b89b6a' },
 { name: 'こだまの洞窟', sky: ['#120e22', '#1b1530', '#2a2045', '#3a2d5c'], far: '#4a3d6e', far2: '#3a2f58', ground: ['#4b4458', '#403a4d'], top: '#6d6383', mons: ['karasu'], names: { karasu: 'からす' }, boss: 'wani', bossName: 'ワニ', col: ['#8a8a9a', '#c9a6ff'], deco: 'rock', fx: 'drip', mapG: '#4a4160', mapP: '#8a7fa8' },
 { name: 'こおりの山', sky: ['#8fbfe3', '#a9d0ec', '#c8e3f5', '#eaf6ff'], far: '#ffffff', far2: '#b8d3ea', ground: ['#eef5fb', '#dce9f3'], top: '#ffffff', mons: ['shiro'], names: { shiro: 'しろい3人' }, boss: 'kumaki', bossName: 'くまき', col: ['#ffffff', '#ffe08a'], deco: 'snowpine', fx: 'snow', mapG: '#e6f0f7', mapP: '#a9c6dd' },
 { name: 'さざなみの海辺', sky: ['#4fb0ec', '#72c3f2', '#9fd8f6', '#d2eefa'], far: '#2f8fd0', far2: '#6fbf73', ground: ['#f0d9a0', '#e6cc8e'], top: '#fff3cf', mons: ['ebi', 'kani', 'kaika'], names: { ebi: 'えび', kani: 'かに', kaika: 'かいかむり' }, boss: 'same', bossName: 'サメ', col: ['#ff8a80', '#bfe9ff'], deco: 'palm', fx: 'sparkle', mapG: '#ecd59b', mapP: '#c9a76a' },
 { name: 'まおうの城', sky: ['#12061a', '#1a0b1f', '#3b1030', '#6b1a3a'], far: '#2a0d22', far2: '#3d1430', ground: ['#3a2233', '#301c2b'], top: '#5a3550', mons: ['ninja'], names: { ninja: '忍者' }, boss: 'aiai', bossName: 'まおうアイアイ', col: ['#6b5b8a', '#ff3355'], deco: 'tower', fx: 'ember', mapG: '#3d2436', mapP: '#7a4a5e' }
];
// なかま（ボス戦で1回ずつ手伝う）。from = このエリアをクリアすると仲間になる（-1 は最初から）
// なかま（じゅもんで手伝う）。from = このエリアをクリアすると仲間になる（-1 は最初から）
const ALLIES = [
 { id: 'megane', name: 'メガネザル', from: -1, label: 'いやし・見ぬく', mp: 2, desc: 'ピンチで HPを かいふく（MP3）・まちがえた あとに まちがいを 2つ けす（MP2）' },
 { id: 'tori', name: 'とり', from: 2, label: 'ヒント', mp: 1, desc: 'つぎの問題で 訳を 見せる' }
];
const PERAREA = 6;
// 単語が 多い級は エリアが ふえる（6つの テーマを くりかえす）。強さは ゆるやかに 上がる
for (let i = AREAS.length; i < Math.ceil(STAGES.length / PERAREA); i++) { const B = AREAS[i % 6]; AREAS.push({ ...B, name: `${B.name} ${Math.floor(i / 6) + 1}`, th: i % 6 }); }
AREAS.forEach((A, i) => { if (A.th == null) A.th = i; });
const effA = a => a <= 5 ? a : 5 + Math.log2(a - 4) * 1.5;
const areaOf = s => Math.min(AREAS.length - 1, Math.floor(s / PERAREA));
const stagesIn = a => { const r = []; for (let s = 0; s < STAGES.length; s++) if (areaOf(s) === a) r.push(s); return r; };

function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function circ(x, cx0, cy0, r, col) { x.fillStyle = col; for (let y = -r; y <= r; y++) { const w = Math.floor(Math.sqrt(r * r - y * y)); x.fillRect(cx0 - w, cy0 + y, w * 2 + 1, 1); } }
function tri(x, cx0, top, h, w, col) { x.fillStyle = col; for (let i = 0; i < h; i++) { const ww = Math.round(w * (i + 1) / h); x.fillRect(cx0 - ww, top + i, ww * 2 + 1, 1); } }
function deco(x, type, bx, by, s, r) {
  if (type === 'tree') { x.fillStyle = '#6b4226'; x.fillRect(bx - s, by - 5 * s, 2 * s, 5 * s); circ(x, bx, by - 8 * s, 5 * s, '#2f7a3a'); circ(x, bx - s, by - 9 * s, 3 * s, '#3f9a48'); }
  else if (type === 'pine') { x.fillStyle = '#4a2f1d'; x.fillRect(bx - s, by - 4 * s, 2 * s, 4 * s); tri(x, bx, by - 16 * s, 7 * s, 5 * s, '#183d2c'); tri(x, bx, by - 12 * s, 8 * s, 6 * s, '#1f4d36'); }
  else if (type === 'rock') { tri(x, bx, by - 12 * s, 12 * s, 3 * s, '#5a4d78'); x.fillStyle = '#7a6d98'; x.fillRect(bx - s, by - 10 * s, s, 6 * s); }
  else if (type === 'snowpine') { x.fillStyle = '#5a4030'; x.fillRect(bx - s, by - 4 * s, 2 * s, 4 * s); tri(x, bx, by - 16 * s, 7 * s, 5 * s, '#2f6b6a'); tri(x, bx, by - 12 * s, 8 * s, 6 * s, '#3b7f7c'); tri(x, bx, by - 16 * s, 3 * s, 2 * s, '#fff'); x.fillStyle = '#fff'; x.fillRect(bx - 6 * s, by - 5 * s, 13 * s, s); }
  else if (type === 'cactus') { x.fillStyle = '#3f8a4a'; x.fillRect(bx - s, by - 12 * s, 3 * s, 12 * s); x.fillRect(bx - 4 * s, by - 8 * s, 2 * s, 4 * s); x.fillRect(bx - 4 * s, by - 6 * s, 4 * s, s * 2); x.fillRect(bx + 3 * s, by - 10 * s, 2 * s, 4 * s); x.fillStyle = '#5fb36a'; x.fillRect(bx, by - 12 * s, s, 12 * s); }
  else if (type === 'palm') { x.fillStyle = '#8a5a2b'; for (let i = 0; i < 14 * s; i++) x.fillRect(bx + Math.round(Math.sin(i / (6 * s)) * 2 * s), by - i, 2 * s, 1); const tx = bx + Math.round(Math.sin(14 / 6) * 2 * s), ty = by - 14 * s; x.fillStyle = '#2f8f4a'; for (const [dx, dy] of [[-1, 0], [1, 0], [-.7, .5], [.7, .5]]) for (let i = 0; i < 7 * s; i++) x.fillRect(tx + Math.round(dx * i), ty + Math.round(dy * i + i * i / (12 * s)), 2, 1); }
  else if (type === 'tower') { x.fillStyle = '#24101f'; x.fillRect(bx - 4 * s, by - 18 * s, 8 * s, 18 * s); tri(x, bx, by - 26 * s, 8 * s, 5 * s, '#4a1530'); x.fillStyle = (r ?? 1) > .4 ? '#ffb347' : '#3a1a2e'; x.fillRect(bx - s, by - 13 * s, 2 * s, 3 * s); }
}
function makeBg(a) {
  const A = AREAS[a], th = A.th, c = mk(W, H), x = c.getContext('2d'), R = rng(a * 97 + 13), n = A.sky.length, gt = 128;
  for (let y = 0; y < gt; y++) {
    const f = y / gt * n, i = Math.min(n - 1, f | 0), fr = f - i;
    for (let xx = 0; xx < W; xx++) {
      const next = i + 1 < n && fr > .7 && ((xx + y) & 1) && (fr > .85 || ((xx >> 1) + y) % 2);
      x.fillStyle = next ? A.sky[i + 1] : A.sky[i]; x.fillRect(xx, y, 1, 1);
    }
  }
  if (th === 2 || th === 5) for (let i = 0; i < 40; i++) { x.fillStyle = R() > .5 ? '#ffffffaa' : '#ffffff55'; x.fillRect(R() * W | 0, R() * 70 | 0, 1, 1); }
  if (th === 4) circ(x, 250, 40, 16, '#fff1c4');
  if (th === 5) circ(x, 60, 34, 12, '#ffe7f0');
  // 遠景
  const ph = R() * 9;
  for (let xx = 0; xx < W; xx++) {
    let h;
    if (th === 3) { const t = (xx + ph * 20) % 90; h = 40 + Math.abs(t - 45) * 1.4; }
    else if (th === 2) h = 6 + Math.abs(Math.sin(xx * .09 + ph)) * 30 * (xx % 7 < 3 ? 1 : .5);
    else h = 85 + Math.sin(xx * .03 + ph) * 12 + Math.sin(xx * .11) * 4;
    if (th === 2) { x.fillStyle = A.far; x.fillRect(xx, 0, 1, h); }
    else { x.fillStyle = A.far2; x.fillRect(xx, h, 1, gt - h); if (th === 3 && h < 70) { x.fillStyle = '#fff'; x.fillRect(xx, h, 1, 70 - h); } }
  }
  if (th === 5) { x.fillStyle = A.far; [[40, 50], [70, 30], [100, 55], [200, 40], [230, 20], [262, 45]].forEach(([bx, h]) => { x.fillRect(bx, h, 16, gt - h); tri(x, bx + 8, h - 12, 12, 8, A.far); }); x.fillRect(30, 80, 250, 50); }
  if (th === 4) { x.fillStyle = A.far; x.fillRect(0, 98, W, 30); for (let i = 0; i < 50; i++) { x.fillStyle = R() > .5 ? '#ffffffaa' : '#8fd3ff'; x.fillRect(R() * W | 0, 100 + R() * 26 | 0, 3 + R() * 6 | 0, 1); } x.fillStyle = '#ffffffcc'; x.fillRect(0, 126, W, 2); }
  if (a !== 2 && a !== 5 && a !== 4) for (let xx = 0; xx < W; xx++) { const h = 105 + Math.sin(xx * .05 + ph * 2) * 7; x.fillStyle = A.far; x.fillRect(xx, h, 1, gt - h); }
  // 近景のかざり
  for (let i = 0; i < 7; i++) { const bx = 10 + i * 48 + R() * 20 | 0; if (bx > 110 && bx < 200) continue; deco(x, A.deco, bx, gt + 2, R() > .5 ? 2 : 1, R()); }
  // 地面
  for (let y = gt; y < H; y += 8) for (let xx = 0; xx < W; xx += 16) { x.fillStyle = A.ground[((xx >> 4) + (y >> 3)) & 1]; x.fillRect(xx, y, 16, 8); }
  x.fillStyle = A.top; x.fillRect(0, gt, W, 2);
  for (let i = 0; i < 60; i++) { x.fillStyle = R() > .5 ? A.top : A.ground[1]; x.fillRect(R() * W | 0, gt + 4 + R() * 48 | 0, 2, 1); }
  return c;
}
// ---------- 歩き回れるマップ（16×16のマス、40×22。画面に 見えるのは 20×11 で、カメラが ついてくる） ----------
// 0=草 1=道 2=木など（通れない） 3=草むら（まものが出る） 4=水（通れない）
const TS = 16, MW = 40, MH = 22, MY = 2;
const MAPW = MW * TS, MAPH = MY * 2 + MH * TS; // マップ全体の 大きさ（画面より 広い）
const SPOTS = [[5, 16], [11, 9], [18, 15], [24, 7], [30, 14], [35, 6]]; // ステージの入り口
const VILLAGE = [4, 4], WEST = [0, 16], EAST = [39, 7];
// カメラ：主人公が まんなかに くるように（はしでは 止める）
const cam = { x: 0, y: 0 };
function camUpdate() {
  if (scene !== 'map' && scene !== 'town') { cam.x = cam.y = 0; return; }
  const hx = pos.x * TS + 8 + pos.px, hy = MY + pos.y * TS + 8 + pos.py;
  cam.x = Math.round(Math.max(0, Math.min(MAPW - W, hx - W / 2)) * HI) / HI;
  cam.y = Math.round(Math.max(0, Math.min(MAPH - H, hy - H / 2)) * HI) / HI;
}
const CHESTS = [], GATES = []; // GATES：ふしぎな門（エリアごとに 1つ）
function makeGrid(a) {
  const R = rng(a * 53 + 11), g = Array.from({ length: MH }, () => Array(MW).fill(0));
  const line = ([x0, y0], [x1, y1], hFirst) => {
    let x = x0, y = y0; const step = () => { g[y][x] = 1; };
    step();
    if (hFirst) { while (x !== x1) { x += Math.sign(x1 - x); step(); } while (y !== y1) { y += Math.sign(y1 - y); step(); } }
    else { while (y !== y1) { y += Math.sign(y1 - y); step(); } while (x !== x1) { x += Math.sign(x1 - x); step(); } }
  };
  const n = stagesIn(a).length, pts = SPOTS.slice(0, Math.max(1, n));
  line(VILLAGE, pts[0], false); line(WEST, pts[0], true);
  for (let i = 0; i < pts.length - 1; i++) line(pts[i], pts[i + 1], i % 2 === 0);
  line(pts[pts.length - 1], EAST, true);
  // 道の すぐ となりには 木を あまり 置かない（歩くたびに ぶつからないように）
  const byRoad = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => (g[y + dy] || [])[x + dx] === 1);
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    if (g[y][x] === 1) continue;
    const r = R(), rd = byRoad(x, y); g[y][x] = r < (rd ? .03 : .09) ? 2 : r < .13 && AREAS[a].th === 4 && !rd ? 4 : 0;
  }
  // 木立ち：道から はなれた ところに 木の かたまり
  for (let k = 0; k < 9; k++) {
    const cx0 = R() * MW | 0, cy0 = R() * MH | 0, rx = 1.5 + R() * 2.2, ry = 1.2 + R() * 1.4;
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (((x - cx0) / rx) ** 2 + ((y - cy0) / ry) ** 2 <= 1 && g[y][x] === 0 && !byRoad(x, y) && R() < .8) g[y][x] = 2;
  }
  // まわりの ふちは 木
  for (let x = 0; x < MW; x++) for (const y of [0, MH - 1]) if (g[y][x] === 0) g[y][x] = 2;
  for (let y = 0; y < MH; y++) for (const x of [0, MW - 1]) if (g[y][x] === 0) g[y][x] = 2;
  // 草むら（森は しげみ）：まものが 出るのは ここだけ。大きな かたまりを いくつか
  const near = (x, y) => [VILLAGE, WEST, EAST, ...pts].some(([px, py]) => Math.abs(px - x) + Math.abs(py - y) <= 2);
  for (let k = 0, made = 0; k < 80 && made < 7; k++) {
    const cx0 = 3 + (R() * (MW - 6) | 0), cy0 = 2 + (R() * (MH - 4) | 0), rx = 2 + R() * 2.4, ry = 1.4 + R() * 1.3; let n = 0;
    for (let y = 1; y < MH - 1; y++) for (let x = 1; x < MW - 1; x++) if (((x - cx0) / rx) ** 2 + ((y - cy0) / ry) ** 2 <= 1 && (g[y][x] === 0 || g[y][x] === 2) && !near(x, y)) { g[y][x] = 3; n++; }
    if (n >= 8) made++;
  }
  // 入り口のまわりは あける
  [VILLAGE, WEST, EAST, ...pts].forEach(([px, py]) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { const row = g[py + dy]; if (row && row[px + dx] === 2) row[px + dx] = 0; }));
  CHESTS[a] = placeChests(g, a, R);
  GATES[a] = placeGate(g, a, R);
  return g;
}
const GRID = AREAS.map((_, a) => makeGrid(a));
function makeMap(a) {
  const A = AREAS[a], c = mk(MAPW, MAPH), x = c.getContext('2d'), R = rng(a * 31 + 7), g = GRID[a];
  x.fillStyle = shade(A.mapG, -30); x.fillRect(0, 0, MAPW, MAPH);
  for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) {
    const px = tx * TS, py = MY + ty * TS, t = g[ty][tx];
    x.fillStyle = (tx + ty) & 1 ? A.mapG : shade(A.mapG, -6); x.fillRect(px, py, TS, TS);
    if (t === 1) { x.fillStyle = A.mapP; x.fillRect(px, py, TS, TS); x.fillStyle = shade(A.mapP, -14); for (let i = 0; i < 3; i++) x.fillRect(px + (R() * 14 | 0), py + (R() * 14 | 0), 2, 1); }
    if (t === 3) { x.fillStyle = shade(A.mapG, -22); x.fillRect(px, py, TS, TS); x.fillStyle = shade(A.mapG, 18); for (let i = 0; i < 4; i++) { const gx = px + 2 + (i % 2) * 7, gy = py + 4 + (i >> 1) * 7; x.fillRect(gx, gy, 1, 3); x.fillRect(gx + 2, gy - 1, 1, 4); x.fillRect(gx + 4, gy, 1, 3); } }
    if (t === 4) { x.fillStyle = '#3f8fd0'; x.fillRect(px, py, TS, TS); x.fillStyle = '#8fd3ff'; x.fillRect(px + 3, py + 5, 5, 1); x.fillRect(px + 9, py + 11, 4, 1); }
  }
  for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) if (g[ty][tx] === 2 || g[ty][tx] === 5) deco(x, A.deco, tx * TS + 8, MY + ty * TS + 15, 1, R());
  // 村
  const [vx, vy] = VILLAGE, bx = vx * TS, by = MY + vy * TS;
  x.fillStyle = '#7a4a2a'; x.fillRect(bx + 2, by + 6, 12, 9); tri(x, bx + 8, by - 2, 8, 7, '#c0392b'); x.fillStyle = '#ffd27a'; x.fillRect(bx + 4, by + 9, 3, 3); x.fillStyle = '#3a2214'; x.fillRect(bx + 9, by + 9, 3, 6);
  return c;
}
function shade(hex, d) { const n = parseInt(hex.slice(1), 16); const f = v => Math.max(0, Math.min(255, v + d)); return '#' + ((f(n >> 16) << 16) | (f(n >> 8 & 255) << 8) | f(n & 255)).toString(16).padStart(6, '0'); }
// 背景と マップの絵は はじめて 使うときに 作る（エリアが 多いので）
const lazyArr = mkf => new Proxy([], { get: (t, k) => typeof k === 'string' && /^\d+$/.test(k) ? (t[k] || (t[k] = mkf(+k))) : t[k] });
// ---------- カートゥーン風の 背景と マップ（太い ふち線・ずらした かげ・市松の 空） ----------
const INK = '#2b1d3a', LW = 1.25;
const lighten = (hex, d) => shade(hex, d);
// かげ（右下に ずらした こい色）→ 本体（ふち線つき）
function toonShape(x, path, fill, sh = 1.6, lw = LW) {
  x.save(); x.translate(sh, sh); path(x); x.fillStyle = INK; x.fill(); x.restore();
  path(x); x.fillStyle = fill; x.fill(); x.lineWidth = lw; x.strokeStyle = INK; x.lineJoin = 'round'; x.stroke();
}
const P = f => x => { x.beginPath(); f(x); };
const circleP = (cx0, cy0, r) => P(x => x.arc(cx0, cy0, r, 0, Math.PI * 2));
const rrP = (x0, y0, w, h, r) => P(x => x.roundRect(x0, y0, w, h, r));
function cloud(x, cx0, cy0, s, col = '#fff') {
  toonShape(x, P(x => { x.moveTo(cx0 - 14 * s, cy0 + 6 * s); x.quadraticCurveTo(cx0 - 16 * s, cy0 - 4 * s, cx0 - 7 * s, cy0 - 4 * s); x.quadraticCurveTo(cx0 - 4 * s, cy0 - 12 * s, cx0 + 4 * s, cy0 - 9 * s); x.quadraticCurveTo(cx0 + 12 * s, cy0 - 10 * s, cx0 + 12 * s, cy0 - 2 * s); x.quadraticCurveTo(cx0 + 19 * s, cy0 - 1 * s, cx0 + 17 * s, cy0 + 6 * s); x.closePath(); }), col, 1.4);
}
function toonDeco(x, type, bx, by, s, r) {
  if (type === 'tree') { toonShape(x, rrP(bx - 2 * s, by - 12 * s, 4 * s, 12 * s, 1), '#a0612b'); toonShape(x, circleP(bx, by - 17 * s, 9 * s), '#3fae58'); x.fillStyle = '#7fe08a'; x.beginPath(); x.arc(bx - 3 * s, by - 20 * s, 2.6 * s, 0, 7); x.fill(); }
  else if (type === 'pine' || type === 'snowpine') {
    const g = type === 'pine' ? ['#2f8f5a', '#45a86c'] : ['#4f9f9a', '#6cc0b8'];
    toonShape(x, rrP(bx - 1.6 * s, by - 7 * s, 3.2 * s, 7 * s, 1), '#7a4a2a');
    toonShape(x, P(x => { x.moveTo(bx, by - 30 * s); x.lineTo(bx + 11 * s, by - 6 * s); x.quadraticCurveTo(bx, by - 3 * s, bx - 11 * s, by - 6 * s); x.closePath(); }), g[0]);
    x.fillStyle = g[1]; x.beginPath(); x.moveTo(bx - 1, by - 27 * s); x.lineTo(bx - 6 * s, by - 10 * s); x.lineTo(bx - 2 * s, by - 10 * s); x.closePath(); x.fill();
    if (type === 'snowpine') { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(bx, by - 30 * s); x.lineTo(bx + 4 * s, by - 21 * s); x.quadraticCurveTo(bx, by - 19 * s, bx - 4 * s, by - 21 * s); x.closePath(); x.fill(); x.lineWidth = LW * .8; x.strokeStyle = INK; x.stroke(); }
  }
  else if (type === 'rock') { toonShape(x, P(x => { x.moveTo(bx - 9 * s, by); x.quadraticCurveTo(bx - 9 * s, by - 14 * s, bx - 1 * s, by - 16 * s); x.quadraticCurveTo(bx + 9 * s, by - 13 * s, bx + 9 * s, by); x.closePath(); }), '#8a7bb0'); x.fillStyle = '#b3a6d6'; x.beginPath(); x.ellipse(bx - 3 * s, by - 10 * s, 2 * s, 3.5 * s, -.4, 0, 7); x.fill(); }
  else if (type === 'cactus') { toonShape(x, rrP(bx - 3 * s, by - 20 * s, 6 * s, 20 * s, 3 * s), '#4fb35f'); toonShape(x, rrP(bx - 9 * s, by - 14 * s, 4 * s, 8 * s, 2 * s), '#4fb35f'); toonShape(x, rrP(bx + 5 * s, by - 17 * s, 4 * s, 8 * s, 2 * s), '#4fb35f'); }
  else if (type === 'palm') {
    x.lineCap = 'round'; x.strokeStyle = INK; x.lineWidth = 4.2 * s; x.beginPath(); x.moveTo(bx, by); x.quadraticCurveTo(bx + 5 * s, by - 12 * s, bx + 2 * s, by - 24 * s); x.stroke(); x.strokeStyle = '#b07a3a'; x.lineWidth = 2.2 * s; x.stroke();
    const tx = bx + 2 * s, ty = by - 24 * s;
    for (const a of [-2.6, -1.9, -1.2, -.5]) toonShape(x, P(x => { x.moveTo(tx, ty); x.quadraticCurveTo(tx + Math.cos(a) * 9 * s - 3, ty + Math.sin(a) * 9 * s - 4, tx + Math.cos(a) * 14 * s, ty + Math.sin(a) * 7 * s + 6 * s); x.quadraticCurveTo(tx + Math.cos(a) * 7 * s, ty + Math.sin(a) * 4 * s + 2, tx, ty); }), '#3fae58', .8);
    x.lineCap = 'butt';
  }
  else if (type === 'tower') { toonShape(x, rrP(bx - 6 * s, by - 26 * s, 12 * s, 26 * s, 1), '#4a2440'); toonShape(x, P(x => { x.moveTo(bx - 8 * s, by - 25 * s); x.lineTo(bx, by - 38 * s); x.lineTo(bx + 8 * s, by - 25 * s); x.closePath(); }), '#a8325a'); toonShape(x, rrP(bx - 2 * s, by - 19 * s, 4 * s, 5 * s, 2 * s), (r ?? 1) > .4 ? '#ffc14d' : '#2b1d3a', .5); }
}
function toonBg(a) {
  const A = AREAS[a], th = A.th, [c, x] = mkHi(W, H), R = rng(a * 97 + 13), gt = 128;
  const dark = th === 1 || th === 2 || th === 5;
  // 空：市松 ＋ 白い 水玉
  const s1 = A.sky[dark ? 2 : 1], s2 = lighten(s1, dark ? 10 : 14);
  x.fillStyle = s1; x.fillRect(0, 0, W, gt);
  x.fillStyle = s2; for (let yy = 0; yy < gt; yy += 20) for (let xx = (yy / 20 & 1) * 20; xx < W; xx += 40) x.fillRect(xx, yy, 20, 20);
  x.fillStyle = dark ? '#ffffff1c' : '#ffffff70'; for (let yy = 2; yy < gt; yy += 4) for (let xx = 2; xx < W; xx += 4) { x.beginPath(); x.arc(xx, yy, .55, 0, 7); x.fill(); }
  // 太陽・月・星
  if (th === 0 || th === 4) toonShape(x, circleP(262, 30, 13), '#ffe066');
  if (th === 3) toonShape(x, circleP(258, 28, 11), '#fff6c4');
  if (dark) { toonShape(x, circleP(56, 30, 10), th === 5 ? '#ffd0e0' : '#fff6c4'); x.fillStyle = s1; x.beginPath(); x.arc(61, 26, 9, 0, 7); x.fill(); for (let i = 0; i < 18; i++) { x.fillStyle = '#ffffffcc'; const sx = R() * W, sy = R() * 70; x.beginPath(); x.arc(sx, sy, R() * .7 + .4, 0, 7); x.fill(); } }
  // 雲
  if (!dark) { cloud(x, 54, 34, 1.3); cloud(x, 200, 22, 1); if (th !== 4) cloud(x, 300, 52, .8); }
  // 遠景
  const ph = R() * 9;
  const far2 = th === 3 ? '#cfe3f5' : th === 2 ? '#5b4d86' : A.far2, far = th === 3 ? '#e9f4fd' : th === 2 ? '#6e60a0' : A.far;
  if (th === 3 || th === 2) {
    toonShape(x, P(x => { x.moveTo(-5, gt); const pk = th === 3 ? [[30, 50], [80, 78], [130, 38], [190, 72], [240, 44], [300, 70], [330, 60]] : [[20, 70], [60, 92], [100, 64], [150, 90], [200, 58], [250, 88], [300, 66], [330, 80]]; pk.forEach(([px, py]) => x.lineTo(px, py)); x.lineTo(330, gt); x.closePath(); }), far2);
    if (th === 3) { x.fillStyle = '#fff'; [[130, 38], [240, 44], [30, 50]].forEach(([px, py]) => { x.beginPath(); x.moveTo(px, py); x.lineTo(px + 9, py + 14); x.quadraticCurveTo(px, py + 18, px - 9, py + 14); x.closePath(); x.fill(); }); }
  } else if (th === 4) {
    toonShape(x, rrP(-5, 96, W + 10, 40, 0), '#4fb0ec', 0);
    x.strokeStyle = '#ffffffcc'; x.lineWidth = 1.2; x.lineCap = 'round'; for (let i = 0; i < 14; i++) { const wx = R() * W, wy = 102 + R() * 20; x.beginPath(); x.moveTo(wx, wy); x.quadraticCurveTo(wx + 4, wy - 2, wx + 8, wy); x.stroke(); } x.lineCap = 'butt';
  } else if (th === 5) {
    [[40, 56], [72, 38], [104, 60], [204, 46], [236, 28], [268, 52]].forEach(([bx, h]) => { toonShape(x, rrP(bx, h, 18, gt - h, 1), far2); toonShape(x, P(x => { x.moveTo(bx - 2, h + 1); x.lineTo(bx + 9, h - 13); x.lineTo(bx + 20, h + 1); x.closePath(); }), '#7a1f45'); });
    toonShape(x, rrP(30, 84, 260, 50, 2), far2);
  } else {
    toonShape(x, P(x => { x.moveTo(-5, gt); x.lineTo(-5, 92); for (let xx = 0; xx <= W + 10; xx += 10) x.lineTo(xx, 88 + Math.sin(xx * .025 + ph) * 12 + Math.sin(xx * .07) * 4); x.lineTo(W + 10, gt); x.closePath(); }), far2);
  }
  if (th !== 2 && th !== 3 && th !== 4 && th !== 5) toonShape(x, P(x => { x.moveTo(-5, gt); x.lineTo(-5, 108); for (let xx = 0; xx <= W + 10; xx += 10) x.lineTo(xx, 106 + Math.sin(xx * .04 + ph * 2) * 7); x.lineTo(W + 10, gt); x.closePath(); }), th === 0 ? '#5fc46a' : far);
  // 近景の かざり
  for (let i = 0; i < 7; i++) { const bx = 10 + i * 48 + R() * 20 | 0; if (bx > 100 && bx < 210) continue; toonDeco(x, A.deco, bx, gt + 3, R() > .5 ? 1.1 : .8, R()); }
  // 地面：市松の タイル ＋ 上の ふち線
  const g0 = A.ground[0], g1 = lighten(A.ground[0], 14);
  for (let yy = gt; yy < H; yy += 13) for (let xx = 0; xx < W; xx += 24) { x.fillStyle = ((xx / 24 + (yy - gt) / 13) & 1) ? g0 : g1; x.fillRect(xx, yy, 24, 13); }
  const gr = x.createLinearGradient(0, gt, 0, H); gr.addColorStop(0, '#ffffff00'); gr.addColorStop(1, '#ffffff40'); x.fillStyle = gr; x.fillRect(0, gt, W, H - gt);
  x.fillStyle = INK; x.fillRect(0, gt - .6, W, LW);
  return c;
}
// 草むらの 色（テーマ 0草原 1森 2洞窟 3雪 4海辺 5城）
function grassPal(th) { return [{ base: '#4e9a3a', leaf: '#3c8a2c', hi: '#86d063' }, { base: '#2c6431', leaf: '#3f8a3e', hi: '#6fc06a' }, { base: '#463c5e', leaf: '#5d4f7c', hi: '#9c8ccc' }, { base: '#c4dbec', leaf: '#9fc1db', hi: '#ffffff' }, { base: '#c2ad66', leaf: '#86a650', hi: '#b9d77a' }, { base: '#3a1f33', leaf: '#5e2c4b', hi: '#a0567c' }][th % 6]; }
// 1マスぶんの 草（森は まるい しげみ）。sw = ゆれ（-1〜1）
function grassTuft(x, px, py, th, sw) {
  const G = grassPal(th);
  if (th % 6 === 1) { for (const [ox, oy, r] of [[4.5, 10, 4], [11.5, 10.5, 4], [8, 6, 4.5]]) { const dx = sw * 1.6 * (oy < 8 ? 1.4 : 1); toonShape(x, circleP(px + ox + dx, py + oy, r), G.leaf, 0, .7); x.fillStyle = G.hi; x.beginPath(); x.arc(px + ox + dx - 1.3, py + oy - 1.3, 1.1, 0, 7); x.fill(); } return; }
  for (const [ox, oy] of [[4, 11], [12, 12], [8, 7]]) {
    const d = sw * 2.2;
    toonShape(x, P(x => { x.moveTo(px + ox - 4, py + oy + 3); x.lineTo(px + ox - 2.5 + d * .6, py + oy - 3.5); x.lineTo(px + ox - .5, py + oy); x.lineTo(px + ox + 1 + d, py + oy - 5); x.lineTo(px + ox + 2, py + oy); x.lineTo(px + ox + 3.5 + d * .6, py + oy - 3); x.lineTo(px + ox + 4, py + oy + 3); x.closePath(); }), G.leaf, 0, .7);
    x.strokeStyle = G.hi; x.lineWidth = .7; x.beginPath(); x.moveTo(px + ox + .3, py + oy + 1); x.lineTo(px + ox + .8 + d * .8, py + oy - 3); x.stroke();
  }
}
// まものに 出会う ときの「！」と 暗転（3しゅるいから ランダム）
let exclT = 0, trans = null;
const ENC_TEXT = { 0: ['ガサガサッ…！　草むらで なにかが 動いた！', '草むらが ゆれた…！　まものだ！', 'あっ！　足もとから なにかが とびだしてくる！'], 1: ['しげみが ガサッと ゆれた…！', 'こずえの 上から 何かが 見ている…！　まものだ！', 'しげみの おくで 目が 光った！'] };
async function encounterIntro() {
  held = null; exclT = performance.now(); sfx('alert');
  const th = AREAS[area].th % 6, L = ENC_TEXT[th] || ['あやしい けはいが する…！　まものだ！', 'なにかが ちかづいてくる…！', 'あぶない！　まものの けはいだ！'];
  await say(pick(L)); await sleep(500);
  const type = pick(['bars', 'iris', 'tiles']);
  sfx('encounter'); trans = { type, dir: 'in', t0: performance.now(), ms: 900 }; await sleep(1100);
  trans = { type, dir: 'out', t0: performance.now() + 120, ms: 450 };
}
function drawTrans() {
  if (!trans) return; const now = performance.now(); let p = Math.max(0, Math.min(1, (now - trans.t0) / trans.ms));
  if (trans.dir === 'out') { if (p >= 1) { trans = null; return; } p = 1 - p; }
  // はじめの 2回の フラッシュ
  if (trans.dir === 'in' && now - trans.t0 < 220) { if (((now - trans.t0) / 55 | 0) % 2 === 0) { cx.fillStyle = '#ffffffcc'; cx.fillRect(0, 0, W, H); } return; }
  if (trans.dir === 'in') p = Math.min(1, (now - trans.t0 - 220) / (trans.ms - 220));
  cx.fillStyle = INK;
  if (trans.type === 'bars') { const n = 9, h = H / n; for (let i = 0; i < n; i++) { const w = W * p; if (i % 2) cx.fillRect(0, i * h, w, h + .5); else cx.fillRect(W - w, i * h, w, h + .5); } }
  else if (trans.type === 'iris') { const hx = scene === 'map' || scene === 'town' ? pos.x * TS + 8 - cam.x : W / 2, hy = scene === 'map' || scene === 'town' ? MY + pos.y * TS + 8 - cam.y : H / 2, R = 340 * (1 - p); cx.beginPath(); cx.rect(0, 0, W, H); cx.arc(hx, hy, Math.max(0, R), 0, 7, true); cx.fill('evenodd'); }
  else { const S = 20; for (let y = 0; y < H; y += S) for (let x = 0; x < W; x += S) { const k = ((x / S + y / S) % 2 ? .25 : 0), q = Math.max(0, Math.min(1, (p - k) / .75)), s2 = S * q; cx.beginPath(); cx.roundRect(x + (S - s2) / 2, y + (S - s2) / 2, s2, s2, 3 * (1 - q)); cx.fill(); } }
}
function drawExcl() {
  const e = (performance.now() - exclT) / 1000; if (!exclT || e > 1.3) return;
  const x = pos.x * TS + 8 + pos.px, y = MY + pos.y * TS - 14 + pos.py - (e < .12 ? (1 - e / .12) * 5 : 0);
  toonShape(cx, rrP(x - 5, y - 6, 10, 11, 4), '#fff', .8, 1); cx.fillStyle = '#e8505b'; cx.font = '800 9px "M PLUS Rounded 1c", sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('！', x, y);
}
// 草むらの ゆれ（歩いた マス）
const rustle = [];
function rustleAt(tx, ty) {
  rustle.push({ x: tx, y: ty, t0: performance.now() }); sfx('rustle');
  const A = AREAS[area];
  if (A.th % 6 === 1 || A.th % 6 === 0) for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1], [0, 1]]) if (tileAt(tx + dx, ty + dy) === 2 && Math.random() < .7) { const cxp = (tx + dx) * TS + 8, cyp = MY + (ty + dy) * TS + 4; for (let i = 0; i < 3; i++) parts.push({ x: cxp + (Math.random() * 10 - 5), y: cyp, vx: Math.random() - .5, vy: -.3, g: .03, life: 50, c: pick(['#6fc06a', '#3f8a3e', '#a7dc6f']), s: 1.5 }); treeShake.push({ x: tx + dx, y: ty + dy, t0: performance.now() }); }
}
const treeShake = [];
function drawRustle() {
  const now = performance.now(), A = AREAS[area], G = grassPal(A.th);
  for (let i = rustle.length - 1; i >= 0; i--) { const r = rustle[i], e = (now - r.t0) / 450; if (e >= 1) { rustle.splice(i, 1); continue; } const px = r.x * TS, py = MY + r.y * TS; cx.fillStyle = G.base; cx.fillRect(px + .5, py + .5, TS - 1, TS - 1); grassTuft(cx, px, py, A.th, Math.sin(e * 18) * (1 - e)); }
  // 木の ゆれ：葉の かたまりを 少し ずらして もう一度 かく
  for (let i = treeShake.length - 1; i >= 0; i--) { const r = treeShake[i], e = (now - r.t0) / 500; if (e >= 1) { treeShake.splice(i, 1); continue; } const d = Math.sin(e * 16) * (1 - e) * 1.2; cx.save(); cx.beginPath(); cx.rect(r.x * TS - 2, MY + r.y * TS - 8, TS + 4, TS + 2); cx.clip(); cx.drawImage(MAPS[area], r.x * TS - 2, MY + r.y * TS - 8, TS + 4, 14, r.x * TS - 2 + d, MY + r.y * TS - 8, TS + 4, 14); cx.restore(); }
}
// 草むらに いるときは 足もとに 草を かさねる
function grassFront() {
  if (tileAt(pos.x, pos.y) !== 3 || pos.moving) return;
  const A = AREAS[area], G = grassPal(A.th), px = pos.x * TS, py = MY + pos.y * TS;
  cx.save(); cx.beginPath(); cx.rect(px - 2, py + 10, TS + 4, 8); cx.clip(); grassTuft(cx, px, py + 2, A.th, Math.sin(performance.now() / 500) * .15); cx.restore();
}
function toonMap(a) {
  const A = AREAS[a], [c, x] = mkHi(MAPW, MAPH), R = rng(a * 31 + 7), g = GRID[a];
  const gA = A.mapG, gB = lighten(A.mapG, 10);
  x.fillStyle = shade(gA, -30); x.fillRect(0, 0, MAPW, MAPH);
  for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) { x.fillStyle = (tx + ty) & 1 ? gA : gB; x.fillRect(tx * TS, MY + ty * TS, TS, TS); }
  // 水
  for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) if (g[ty][tx] === 4) { toonShape(x, rrP(tx * TS + 1, MY + ty * TS + 1, TS - 2, TS - 2, 5), '#5fb8f0', .8); x.strokeStyle = '#fff'; x.lineWidth = 1; x.beginPath(); x.moveTo(tx * TS + 4, MY + ty * TS + 7); x.quadraticCurveTo(tx * TS + 7, MY + ty * TS + 5, tx * TS + 10, MY + ty * TS + 7); x.stroke(); }
  // 道：まるい ふち線つき（ふち → 中身の 順に かく）
  const road = (col, pad) => { x.fillStyle = col; for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) if (g[ty][tx] === 1) { const px = tx * TS, py = MY + ty * TS, on = (dx, dy) => (g[ty + dy] || [])[tx + dx] === 1; x.beginPath(); x.roundRect(px + 3 - pad, py + 3 - pad, TS - 6 + pad * 2, TS - 6 + pad * 2, 4); x.fill(); if (on(1, 0)) x.fillRect(px + 8, py + 3 - pad, TS, TS - 6 + pad * 2); if (on(0, 1)) x.fillRect(px + 3 - pad, py + 8, TS - 6 + pad * 2, TS); } };
  road(INK, LW); road(A.mapP, 0);
  // 草むら（森は しげみ）：ふち線 → 地の色 → 草の 葉
  const GP = grassPal(A.th);
  const patch = (col, pad) => { x.fillStyle = col; for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) if (g[ty][tx] === 3) { const on = (dx, dy) => (g[ty + dy] || [])[tx + dx] === 3; x.beginPath(); x.roundRect(tx * TS - pad - (on(-1, 0) ? 5 : 0), MY + ty * TS - pad - (on(0, -1) ? 5 : 0), TS + pad * 2 + (on(-1, 0) ? 5 : 0) + (on(1, 0) ? 5 : 0), TS + pad * 2 + (on(0, -1) ? 5 : 0) + (on(0, 1) ? 5 : 0), 5); x.fill(); } };
  patch(INK, LW); patch(GP.base, 0);
  for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) if (g[ty][tx] === 3) grassTuft(x, tx * TS, MY + ty * TS, A.th, 0);
  for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) if (g[ty][tx] === 2 || g[ty][tx] === 5) toonDeco(x, A.deco, tx * TS + 8, MY + ty * TS + 15, .5, R());
  // 村
  const [vx, vy] = VILLAGE, bx = vx * TS, by = MY + vy * TS;
  toonShape(x, rrP(bx + 2, by + 5, 12, 10, 1), '#f3d9a6', .8, .9); toonShape(x, P(x => { x.moveTo(bx, by + 6); x.lineTo(bx + 8, by - 3); x.lineTo(bx + 16, by + 6); x.closePath(); }), '#e8505b', .8, .9); toonShape(x, rrP(bx + 6.5, by + 9, 3.5, 6, 1), '#8a5a2b', .3, .7);
  return c;
}
// マップの 絵は 大きいので、さいきん 使った 3つだけ のこす
const lruArr = (mkf, n) => { const m = new Map(); return new Proxy([], { get: (t, k) => { if (typeof k !== 'string' || !/^\d+$/.test(k)) return t[k]; const i = +k; let v = m.get(i); if (v) { m.delete(i); m.set(i, v); return v; } v = mkf(i); m.set(i, v); if (m.size > n) m.delete(m.keys().next().value); return v; } }); };
const BG = lazyArr(toonBg), MAPS = lruArr(toonMap, 3);
// ---------- 音 ----------
let ac = null, master = null;
function audio() {
  if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = me.muted ? 0 : .5; master.connect(ac.destination); } catch (e) { return null; } }
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  return ac;
}
function tone(f, t0, d, type = 'square', v = .12, f2) {
  const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t0);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + d);
  g.gain.setValueAtTime(v, t0); g.gain.exponentialRampToValueAtTime(.0005, t0 + d);
  o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + d + .03);
}
function noise(t0, d, v = .2, hp = 800) {
  const b = ac.createBuffer(1, ac.sampleRate * d | 0, ac.sampleRate), ch = b.getChannelData(0);
  for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; f.type = 'highpass'; f.frequency.value = hp;
  g.gain.setValueAtTime(v, t0); g.gain.exponentialRampToValueAtTime(.001, t0 + d); s.connect(f); f.connect(g); g.connect(master); s.start(t0);
}
const NOTE = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const hz = n => { const m = n.match(/^([a-g])(#?)(\d)$/); const k = 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] ? 1 : 0); return 440 * 2 ** ((k - 69) / 12); };
function sfx(n) {
  if (!audio() || me.muted) return; const t = ac.currentTime;
  if (n === 'sel') tone(988, t, .05, 'square', .06);
  if (n === 'rustle') noise(t, .14, .07, 2500);
  if (n === 'alert') { tone(hz('a5'), t, .07, 'square', .08); tone(hz('e6'), t + .08, .12, 'square', .08); }
  if (n === 'encounter') {
    const run = ['e6', 'd#6', 'd6', 'c#6', 'c6', 'b5', 'a#5', 'a5', 'g#5', 'g5', 'f#5', 'f5'];
    run.forEach((k, i) => { tone(hz(k), t + i * .035, .05, 'square', .07); tone(hz(k) / 2, t + i * .035, .05, 'square', .04); });
    const up = ['c5', 'e5', 'g5', 'c6', 'e5', 'g5', 'c6', 'e6'];
    up.forEach((k, i) => tone(hz(k), t + .45 + i * .04, .06, 'square', .06));
    tone(hz('c3'), t + .8, .35, 'sawtooth', .12, hz('c2')); noise(t + .8, .3, .2, 300);
  }
  if (n === 'whoosh') { noise(t, .5, .16, 600); tone(110, t, .5, 'sawtooth', .05, 440); }
  if (n === 'hit') { noise(t, .12, .25, 1200); tone(220, t, .12, 'square', .1, 80); }
  if (n === 'dmg') { noise(t, .25, .3, 300); tone(160, t, .25, 'sawtooth', .12, 50); }
  if (n === 'miss') { tone(300, t, .1, 'square', .08); tone(200, t + .1, .15, 'square', .08); }
  if (n === 'card') ['e5', 'g5', 'c6', 'e6', 'g6'].forEach((k, i) => tone(hz(k), t + i * .06, .14, 'square', .07));
  if (n === 'appear') tone(200, t, .3, 'triangle', .15, 600);
  if (n === 'poof') { noise(t, .35, .2, 2000); tone(600, t, .3, 'square', .06, 1400); }
  if (n === 'win') [['c5', 0], ['c5', .12], ['c5', .24], ['c5', .36], ['g#4', .56], ['a#4', .76], ['c5', .96], ['a#4', 1.14], ['c5', 1.26]].forEach(([k, d], i) => tone(hz(k), t + d, i === 8 ? .6 : .12, 'square', .09));
  if (n === 'lose') ['e4', 'd#4', 'd4', 'c#4'].forEach((k, i) => tone(hz(k), t + i * .25, .3, 'triangle', .18));
  if (n === 'hop') tone(400, t, .08, 'square', .05, 800);
  if (n === 'step') tone(hz('c6'), t, .04, 'square', .04);
  if (n === 'lvup') [['g4', 0], ['c5', .1], ['e5', .2], ['g5', .3], ['e5', .42], ['g5', .5], ['c6', .62]].forEach(([k, d], i) => tone(hz(k), t + d, i === 6 ? .5 : .1, 'square', .09));
}
const SONGS = {
 title: { bpm: 96, mel: 'a4 . c5 . f5 - e5 . d5 . c5 . a4 - - . g4 . a4 . c5 - d5 . c5 - - - . . . .', bass: 'f2 - - - c3 - - - d2 - - - a2 - - - a#1 - - - c3 - - - f2 - - - c3 - - -' },
 field: { bpm: 140, mel: 'c5 . e5 g5 a5 . g5 e5 f5 . a5 c6 b5 . g5 . e5 . g5 c6 d6 . c6 a5 g5 - - . f5 e5 d5 .', bass: 'c3 . c3 . g2 . g2 . f2 . f2 . g2 . g2 . a2 . a2 . e2 . e2 . f2 . g2 . c3 . . .' },
 boss: { bpm: 164, mel: 'a4 c5 e5 a5 g5 e5 c5 e5 f4 a4 c5 f5 e5 c5 a4 c5 g4 b4 d5 g5 f5 d5 b4 d5 e5 . e5 . g#5 - b5 .', bass: 'a2 a2 a3 a2 a2 a2 a3 a2 f2 f2 f3 f2 f2 f2 f3 f2 g2 g2 g3 g2 g2 g2 g3 g2 e2 e2 e3 e2 e2 e2 e3 e2' }
};
let song = null, songT = 0, songI = 0, songTimer = null;
function parse(s) { const t = s.split(/\s+/), out = []; t.forEach((k, i) => { if (k === '.' || k === '-') return; let len = 1; while (t[i + len] === '-') len++; out.push([i, k, len]); }); return { ev: out, n: t.length }; }
function bgm(name) {
  if (song && song.name === name) return;
  song = name ? Object.assign({ name }, SONGS[name], { m: parse(SONGS[name].mel), b: parse(SONGS[name].bass) }) : null;
  if (!song || !audio()) return;
  songT = ac.currentTime + .1; songI = 0;
  if (!songTimer) songTimer = setInterval(tick, 60);
}
function tick() {
  if (!song || !ac) return;
  const step = 60 / song.bpm / 2;
  while (songT < ac.currentTime + .25) {
    const i = songI % song.m.n;
    if (!me.muted) {
      song.m.ev.forEach(([p, k, l]) => { if (p === i) tone(hz(k), songT, step * l * .9, 'square', .035); });
      song.b.ev.forEach(([p, k, l]) => { if (p === i % song.b.n) tone(hz(k), songT, step * l * .95, 'triangle', .1); });
    }
    songT += step; songI++;
  }
}
function speak(text) {
  if (!me.tts) return;
  try { const s = speechSynthesis; s.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = D.tts; u.rate = .9; const v = s.getVoices().find(v => (v.lang || '').replace('_', '-').toLowerCase().startsWith(D.tts.slice(0, 2))); if (v) u.voice = v; s.speak(u); } catch (e) {}
}

// ---------- 描画ループ ----------
let scene = 'title', area = 0, shakeT = 0;
const hero = { x: 92, dx: 0, dy: 0, flash: 0, vis: true };
const foe = { s: null, w: null, sc: 2, x: 236, dx: 0, a: 0, flash: 0, vis: false, hp: 0, max: 0, boss: false };
const map = { x: 0, y: 0, hop: 0 };
const anims = [], parts = [], amb = [];
function anim(ms, fn) { return new Promise(r => anims.push({ t0: performance.now(), ms, fn, r })); }
function burst(x, y, cols, n = 18, sp = 2.2) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = Math.random() * sp + .5; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1, life: 30 + Math.random() * 20, c: pick(cols), s: Math.random() > .7 ? 2 : 1, g: .08 }); } }
function slash(x, y) { for (let i = 0; i < 3; i++) parts.push({ slash: 1, x, y, k: i, life: 12 }); }
const dot = (x0, y0, r) => { cx.beginPath(); cx.arc(x0, y0, r, 0, 7); cx.fill(); };
function ambient(t) {
  const fx = AREAS[area].fx; if (scene === 'map') return;
  if (amb.length < 26 && Math.random() < .2) {
    if (fx === 'cloud' && amb.filter(p => p.t === 'c').length < 2 && Math.random() < .01) amb.push({ t: 'c', x: -40, y: 8 + Math.random() * 40, v: .1 + Math.random() * .15, w: 14 + Math.random() * 14 });
    if (fx === 'firefly') amb.push({ t: 'f', x: Math.random() * W, y: 60 + Math.random() * 70, v: 0, p: Math.random() * 6, life: 200 });
    if (fx === 'drip') amb.push({ t: 'd', x: Math.random() * W, y: 10 + Math.random() * 20, v: 1.5, life: 120 });
    if (fx === 'snow') amb.push({ t: 's', x: Math.random() * W, y: -2, v: .3 + Math.random() * .4, life: 400 });
    if (fx === 'sand') amb.push({ t: 'a', x: -5, y: 90 + Math.random() * 80, v: 2 + Math.random() * 2, life: 200 });
    if (fx === 'sparkle') amb.push({ t: 'k', x: Math.random() * W, y: 99 + Math.random() * 27, v: 0, life: 40 });
    if (fx === 'ember') amb.push({ t: 'e', x: Math.random() * W, y: H, v: .4 + Math.random() * .5, life: 300 });
  }
  for (let i = amb.length - 1; i >= 0; i--) {
    const p = amb[i];
    if (p.t === 'c') { p.x += p.v; cloud(cx, p.x, p.y, p.w / 30); if (p.x > W + 30) amb.splice(i, 1); continue; }
    if (p.t === 'f') { p.p += .05; p.x += Math.sin(p.p) * .3; p.y += Math.cos(p.p * .7) * .2; cx.fillStyle = Math.sin(p.p * 3) > 0 ? '#fff59d' : '#fff59d55'; dot(p.x, p.y, 1.1); }
    if (p.t === 'd') { p.y += p.v; cx.fillStyle = '#9fd3ff'; cx.fillRect(p.x | 0, p.y | 0, 1, 2); if (p.y > 128) p.life = 0; }
    if (p.t === 's') { p.y += p.v; p.x += Math.sin(p.y * .05) * .3; cx.fillStyle = '#fff'; dot(p.x, p.y, 1); }
    if (p.t === 'a') { p.x += p.v; cx.fillStyle = '#fff1c499'; cx.fillRect(p.x | 0, p.y | 0, 4, 1); }
    if (p.t === 'k') { cx.fillStyle = p.life % 16 < 8 ? '#ffffff' : '#bfe9ff'; cx.fillRect(p.x | 0, p.y | 0, p.life > 20 ? 2 : 1, 1); }
    if (p.t === 'e') { p.y -= p.v; p.x += Math.sin(p.y * .1) * .3; cx.fillStyle = p.life % 20 < 10 ? '#ff7a45' : '#ffcf5a'; dot(p.x, p.y, .9); }
    if (--p.life <= 0 || p.x > W + 10 || p.y > H) amb.splice(i, 1);
  }
}
// flip：左右反転。もとの絵が 右向きの 敵だけ 反転して、カエルの ほう（左）を 向かせる
const FACE_RIGHT = new Set(['same', 'aiai']);
function drawActor(sp, wsp, sc, x, flash, alpha, bob, flip) {
  const w = sp.width * sc, h = sp.height * sc;
  cx.globalAlpha = alpha;
  const now = performance.now(), img = flash > now && ((now / 70) | 0) % 2 === 0 ? wsp : sp;
  if (flip) { cx.save(); cx.translate(Math.round(x), 0); cx.scale(-1, 1); cx.drawImage(img, -Math.round(w / 2), Math.round(GY - h + bob), w, h); cx.restore(); }
  else cx.drawImage(img, Math.round(x - w / 2), Math.round(GY - h + bob), w, h);
  cx.globalAlpha = 1;
  cx.fillStyle = '#2b1d3a33'; cx.beginPath(); cx.ellipse(x, GY + .5, w / 3, 2.2, 0, 0, 7); cx.fill();
}
function stepAnims(t) { for (let i = anims.length - 1; i >= 0; i--) { const a = anims[i], p = Math.max(0, Math.min(1, (t - a.t0) / a.ms)); a.fn(p); if (p >= 1) { anims.splice(i, 1); a.r(); } } }
// 画面が裏にあって描画が止まっても、動きの続きは進める
setInterval(() => stepAnims(performance.now()), 100);
function frame(t) {
  requestAnimationFrame(frame);
  stepAnims(performance.now());
  cx.save();
  if (shakeT > 0 && !reduce) { cx.translate((Math.random() * 6 - 3) | 0, (Math.random() * 6 - 3) | 0); shakeT--; }
  // 草原と 村は 画面より 広いので、カメラの ぶん ずらして かく
  camUpdate(); const world = scene === 'map' || scene === 'town';
  if (world) { cx.save(); cx.translate(-cam.x, -cam.y); }
  if (scene === 'map') drawMap(t);
  else if (scene === 'town') drawTown(t);
  else if (scene === 'shopin') drawShopIn(t);
  else if (scene === 'room') drawRoom(t);
  else {
    if (scene === 'dungeon' || scene === 'dlist') drawDungeon(t); else if (scene === 'yatai') drawYatai(t); else { cx.drawImage(BG[area], 0, 0); ambient(t); }
    if (scene === 'battle' || scene === 'title' || scene === 'dungeon' || scene === 'yatai' || scene === 'talk') party().forEach((al, i) => { const sp = SPR[al.id]; if (sp) drawActor(sp[0], sp[1], 1, hero.x - 30 - i * 22 + (al.dx || 0), 0, 1, (al.dy || 0) + (Math.sin(t / 300 + i) > 0 ? 0 : -1)); });
    if (scene === 'yatai') drawCounter(t);
    if (scene === 'fish') drawFish(t);
    if (hero.vis && SPR.hero) { const hb = hero.dy + (Math.sin(t / 260) > 0 ? 0 : -1); drawActor(SPR.hero[0], SPR.hero[1], 1, hero.x + hero.dx, hero.flash, 1, hb); drawAcc(hero.x + hero.dx, GY - SPR.hero[0].height + hb + 3, 2); }
    if (foe.vis && foe.s) drawActor(foe.s, foe.w, foe.sc, foe.x + foe.dx, foe.flash, foe.a, Math.round(Math.sin(t / 200) * (foe.boss ? 2 : 1.5)), FACE_RIGHT.has(foe.id));
    if (scene === 'battle' || scene === 'dungeon') statusBox();
    if (dojoOn && scene === 'battle') drawDummy(t);
    if (foe.twin && foe.twin.vis && foe.vis) drawActor(foe.twin.s, foe.twin.w, 1, foe.x + 34 + foe.twin.dx, foe.twin.flash || 0, foe.a * foe.twin.a, Math.round(Math.sin(t / 200 + 2) * 1.5), FACE_RIGHT.has(foe.twin.id));
    if (foe.vis && foe.max && (scene === 'battle' || scene === 'dungeon')) foeBox();
  }
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    if (p.num) { p.y += p.vy; p.vy += .06; if (p.vy > 0) p.vy = 0; cx.font = '800 10px "M PLUS Rounded 1c", sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillStyle = '#000'; [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([a, b]) => cx.fillText(p.num, p.x + a, p.y + b)); cx.fillStyle = p.c; cx.fillText(p.num, p.x, p.y); if (--p.life <= 0) parts.splice(i, 1); continue; }
    if (p.slash) { const k = 12 - p.life; cx.fillStyle = '#fff'; for (let j = 0; j < 14 + k; j++) cx.fillRect(p.x - 10 + j + p.k * 5, p.y - 12 + j - p.k * 3, 2, 1); }
    else { p.x += p.vx; p.y += p.vy; p.vy += p.g; cx.fillStyle = p.c; cx.fillRect(p.x | 0, p.y | 0, p.s, p.s); }
    if (--p.life <= 0) parts.splice(i, 1);
  }
  if (world) cx.restore();
  drawBossFx(t);
  if (scene === 'map' || scene === 'town' || scene === 'shopin') fieldStatus();
  cx.restore();
  drawTrans();
}
function rbox(x, y, w, h) { cx.fillStyle = '#000'; cx.fillRect(x + 1, y, w - 2, h); cx.fillRect(x, y + 1, w, h - 2); cx.fillStyle = '#fff'; cx.fillRect(x + 2, y + 1, w - 4, 1); cx.fillRect(x + 2, y + h - 2, w - 4, 1); cx.fillRect(x + 1, y + 2, 1, h - 4); cx.fillRect(x + w - 2, y + 2, 1, h - 4); }
function bar(x, y, w, h, f, col, bg) { cx.beginPath(); cx.roundRect(x, y, w, h, h / 2); cx.fillStyle = bg; cx.fill(); if (f > 0) { cx.beginPath(); cx.roundRect(x, y, Math.max(h, w * Math.min(1, f)), h, h / 2); cx.fillStyle = col; cx.fill(); } cx.beginPath(); cx.roundRect(x, y, w, h, h / 2); cx.lineWidth = .9; cx.strokeStyle = INK; cx.stroke(); }
// マップ・村・店の 左上：つよさの まど（タップで くわしく）
const ST_BOX = { x: W - 78, y: 4, w: 74, h: 34 };
// 村では 家に かぶらないよう 左下
const stBox = () => scene === 'town' ? { x: 4, y: H - 38, w: 74, h: 34 } : ST_BOX;
function fieldStatus() {
  if (!me.st || D.yataiOnly) return;
  const { x, y, w, h } = stBox(), f = Math.max(0, hearts / MAXH);
  cx.save(); cx.translate(x, y);
  // 主人公が まどの 下に いるときは うすくする
  const hx = pos.x * TS + (pos.px || 0) + 8 - cam.x, hy = MY + pos.y * TS + (pos.py || 0) - cam.y;
  const under = scene !== 'shopin' && hx > x - 10 && hx < x + w + 10 && hy > y - 20 && hy < y + h + 8;
  cx.globalAlpha = under ? .3 : .93; toonShape(cx, rrP(0, 0, w, h, 6), '#fff', 1.6); cx.globalAlpha = 1;
  cx.font = '900 7px "M PLUS Rounded 1c", sans-serif'; cx.textAlign = 'left'; cx.textBaseline = 'top'; cx.fillStyle = INK;
  cx.fillText('Lv' + me.st.lv, 5, 3);
  cx.textAlign = 'right'; cx.fillStyle = '#b07a00'; cx.fillText('● ' + (me.coins || 0), w - 5, 3); cx.textAlign = 'left'; cx.fillStyle = INK;
  cx.font = '800 5.5px "M PLUS Rounded 1c", sans-serif'; cx.fillText('HP ' + hearts + '/' + MAXH, 5, 12); cx.fillText('MP ' + mp + '/' + MAXM, 42, 12);
  bar(5, 19, w - 10, 4, f, f <= .25 ? '#ff4d5e' : f <= .5 ? '#ffb020' : '#ff6b8a', '#ffe0e6');
  bar(5, 25, w - 10, 3, mp / MAXM, '#3fb6ff', '#dff3ff');
  cx.globalAlpha = 1; cx.restore();
}
function showStatus() {
  if (!me.st) return; sfx('sel');
  const W0 = WEAPONS[me.st.wep], A0 = ARMORS[me.st.arm], it = me.items || {};
  msgEl.innerHTML = `<b>つよさ</b>　カエル Lv${me.st.lv}（つぎの レベルまで あと ${needExp(me.st.lv) - me.st.exp}）<span class="tr">HP ${hearts}/${MAXH}　MP ${mp}/${MAXM}　こうげき ${atkOf()}　まもり ${defOf()}<br>ぶき：${esc(W0.name)}　よろい：${esc(A0.name)}<br>コイン ${me.coins || 0}　やくそう ${it.yaku || 0}　ひかりの石 ${it.ishi || 0}　カード ${Object.keys(save.cards).length}/${WORDS.length}<br>コレクション ${Object.keys(me.coll || {}).length}こ${Object.keys(me.coll || {}).length ? '：' + Object.keys(me.coll).map(a => esc(collName(+a))).join('・') : '（ふしぎな 門の 先で 見つかる）'}</span>`;
}
// 敵の まど：右上に なまえ・Lv・HP
function foeShow(E) { foe.max = E.max || 0; foe.hp = Math.max(0, E.hp); foe.nm = E.name; foe.lv = E.lv || 0; }
function foeBox() {
  const w = 96, x = W - w - 6, y = 5, f = Math.max(0, foe.hp / foe.max);
  cx.save(); cx.translate(x, y); cx.rotate(.02);
  toonShape(cx, rrP(0, 0, w, 24, 6), '#fff', 1.6);
  cx.font = '900 7px "M PLUS Rounded 1c", sans-serif'; cx.textAlign = 'left'; cx.textBaseline = 'top'; cx.fillStyle = INK;
  let nm = foe.nm || ''; while (nm.length > 1 && cx.measureText(nm).width > w - 34) nm = nm.slice(0, -1);
  cx.fillText(nm === foe.nm ? nm : nm + '…', 5, 3);
  cx.textAlign = 'right'; cx.fillStyle = foe.boss ? '#b0306a' : INK; cx.fillText(foe.lv ? 'Lv' + foe.lv : '', w - 5, 3);
  cx.font = '800 5.5px "M PLUS Rounded 1c", sans-serif'; cx.fillStyle = INK; cx.fillText(foe.boss ? '' : 'HP ' + Math.ceil(foe.hp) + '/' + foe.max, w - 5, 11.5);
  bar(5, 17, w - 10, 4, f, f > .5 ? (foe.boss ? '#b06cff' : '#5ccf6a') : f > .25 ? '#ffb020' : '#ff4d5e', '#eee');
  cx.restore();
}
function statusBox() {
  // シールふうの ステータス（白・ふち線・ずらした かげ）
  const x = 6, y = 5, w = 78, h = 33, f = Math.max(0, hearts / MAXH);
  cx.save(); cx.translate(x, y); cx.rotate(-.02);
  toonShape(cx, rrP(0, 0, w, h, 6), '#fff', 1.8);
  cx.font = '900 8px "M PLUS Rounded 1c", sans-serif'; cx.textAlign = 'left'; cx.textBaseline = 'top'; cx.fillStyle = INK;
  cx.fillText('カエル　Lv' + (me.st ? me.st.lv : 1), 5, 3);
  cx.font = '800 6px "M PLUS Rounded 1c", sans-serif'; cx.fillText('HP ' + hearts, 5, 13); cx.fillText('MP ' + mp, 46, 13);
  bar(5, 20, w - 10, 4.5, f, f <= .25 ? '#ff4d5e' : f <= .5 ? '#ffb020' : '#ff6b8a', '#ffe0e6');
  bar(5, 26.5, w - 10, 3.2, mp / MAXM, '#3fb6ff', '#dff3ff');
  cx.restore();
}
const pos = { x: VILLAGE[0], y: VILLAGE[1], px: 0, py: 0, dir: 1, moving: false };
function tileAt(x, y) { if (x < 0 || y < 0 || x >= MW || y >= MH) return 2; return scene === 'town' ? TOWN.g[y][x] : GRID[area][y][x]; }
const spotIndex = (x, y) => scene === 'town' ? -1 : SPOTS.findIndex(([sx, sy], i) => sx === x && sy === y && i < stagesIn(area).length);
function drawMap(t) {
  cx.drawImage(MAPS[area], 0, 0);
  const ss = stagesIn(area), top = maxOpen();
  ss.forEach((s, i) => {
    const [tx, ty] = SPOTS[i], x = tx * TS + 8, y = MY + ty * TS + 10, done = save.cleared[s] > 0, open = s <= top;
    const hw = Math.max(7, String(s + 1).length * 2 + 4);
    cx.fillStyle = '#00000055'; cx.fillRect(x - hw, y + 3, hw * 2 + 1, 3);
    cx.fillStyle = '#1a1426'; cx.fillRect(x - hw, y - 5, hw * 2 + 1, 9);
    cx.fillStyle = done ? '#ffd23f' : open ? ((t / 300 | 0) % 2 ? '#ff7a6b' : '#ffffff') : '#7a7a8a'; cx.fillRect(x - hw + 1, y - 4, hw * 2 - 1, 7);
    cx.fillStyle = '#1a1426'; cx.font = '800 7px "M PLUS Rounded 1c", sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(String(s + 1), x, y);
    if (done) { cx.fillStyle = '#1a1426'; cx.fillRect(x + 6, y - 16, 1, 12); cx.fillStyle = '#ff4d5e'; cx.fillRect(x + 7, y - 16, 5, 4); }
  });
  // 出口
  const canE = area < AREAS.length - 1 && areaOf(maxOpen()) > area, canW = area > 0;
  const arrow = ([tx, ty], dir, on) => { const x = tx * TS + 8, y = MY + ty * TS + 8; cx.fillStyle = on ? ((t / 400 | 0) % 2 ? '#fff' : '#ffd23f') : '#00000066'; for (let i = 0; i < 5; i++) cx.fillRect(x + dir * (i - 2) - (dir < 0 ? 0 : 0), y - (4 - i), 1, (4 - i) * 2 + 1); };
  arrow(EAST, 1, canE); if (canW) arrow(WEST, -1, true);
  drawGate(t); drawColl(t); drawChests(t); drawNpcs(t); drawFolk(t);
  // 主人公（半分の大きさ）
  drawMapHero(t);
}
requestAnimationFrame(frame);

// ---------- ダンジョンの部屋 ----------
const DBG = (() => {
  const [c, x] = mkHi(W, H), R = rng(77);
  x.fillStyle = '#3b3156'; x.fillRect(0, 0, W, 128);
  for (let y = 0; y < 128; y += 14) for (let xx = (y / 14 % 2) * 14 - 14; xx < W; xx += 28) { x.beginPath(); x.roundRect(xx + 1, y + 1, 26, 12, 3); x.fillStyle = R() > .5 ? '#54487a' : '#4d4272'; x.fill(); x.lineWidth = .7; x.strokeStyle = INK; x.stroke(); x.fillStyle = '#ffffff18'; x.fillRect(xx + 4, y + 3, 12, 1.2); }
  for (let i = 0; i < 10; i++) { x.fillStyle = '#5fa86a'; const vx = R() * W, vy = R() * 110; x.beginPath(); x.ellipse(vx, vy, 3, 1.4, 0, 0, 7); x.fill(); }
  for (let y = 128; y < H; y += 13) for (let xx = 0; xx < W; xx += 24) { x.fillStyle = ((xx / 24 + (y - 128) / 13) & 1) ? '#6d6383' : '#7b7192'; x.fillRect(xx, y, 24, 13); }
  x.fillStyle = INK; x.fillRect(0, 127.4, W, LW);
  for (const tx of [40, 280]) { toonShape(x, rrP(tx - 2, 62, 4, 16, 1.5), '#a0612b', 1); toonShape(x, rrP(tx - 5, 60, 10, 4, 2), '#5a4d78', 1); }
  return c;
})();
const dprop = { door: null, open: 0, chest: null, tablet: false };
function drawDungeon(t) {
  cx.drawImage(DBG, 0, 0);
  for (const tx of [40, 280]) {
    const f = 1 + Math.sin(t / 90 + tx) * .12, g = cx.createRadialGradient(tx, 54, 2, tx, 54, 26); g.addColorStop(0, '#ffb34766'); g.addColorStop(1, '#ffb34700'); cx.fillStyle = g; cx.fillRect(tx - 26, 28, 52, 52);
    toonShape(cx, P(x => { x.moveTo(tx, 59); x.quadraticCurveTo(tx - 6, 57, tx - 4, 52); x.quadraticCurveTo(tx - 2, 48, tx, 59 - 13 * f); x.quadraticCurveTo(tx + 2, 48, tx + 4, 52); x.quadraticCurveTo(tx + 6, 57, tx, 59); }), '#ff7a2a', 0, .8);
    cx.fillStyle = '#ffe066'; cx.beginPath(); cx.ellipse(tx, 55.5, 2, 3.2 * f, 0, 0, 7); cx.fill();
  }
  if (dprop.door) { const dx = 140, dy = 72, w = 20 * (1 - dprop.open);
    toonShape(cx, P(x => { x.moveTo(dx - 5, dy + 58); x.lineTo(dx - 5, dy + 14); x.quadraticCurveTo(dx + 20, dy - 14, dx + 45, dy + 14); x.lineTo(dx + 45, dy + 58); x.closePath(); }), '#8a7bb0', 1.8);
    cx.fillStyle = '#1a1230'; cx.beginPath(); cx.moveTo(dx, dy + 58); cx.lineTo(dx, dy + 16); cx.quadraticCurveTo(dx + 20, dy - 6, dx + 40, dy + 16); cx.lineTo(dx + 40, dy + 58); cx.closePath(); cx.fill();
    if (dprop.open > .5) { cx.fillStyle = '#ffe06633'; cx.fill(); }
    cx.save(); cx.clip();
    for (const side of [0, 1]) if (w > .5) { const x0 = side ? dx + 40 - w : dx; cx.beginPath(); cx.rect(x0, dy - 10, w, 68); cx.fillStyle = '#b5713a'; cx.fill(); cx.lineWidth = LW; cx.strokeStyle = INK; cx.stroke(); cx.fillStyle = '#8a5228'; for (let i = 5; i < w; i += 6) cx.fillRect(x0 + i, dy - 10, .8, 68); cx.fillStyle = '#c9c4d8'; cx.fillRect(x0, dy + 22, w, 2.5); cx.fillRect(x0, dy + 46, w, 2.5); }
    cx.restore();
    if (dprop.open < 1) { toonShape(cx, circleP(dx + 17, dy + 34, 1.8), '#ffd23f', .4, .7); toonShape(cx, circleP(dx + 23, dy + 34, 1.8), '#ffd23f', .4, .7); }
  }
  if (dprop.tablet) { const bx = 236, by = GY;
    toonShape(cx, P(x => { x.moveTo(bx - 15, by); x.lineTo(bx - 15, by - 32); x.quadraticCurveTo(bx, by - 46, bx + 15, by - 32); x.lineTo(bx + 15, by); x.closePath(); }), '#b3a6d6', 1.8);
    cx.strokeStyle = '#6d5e94'; cx.lineWidth = 1; cx.lineCap = 'round'; for (let i = 0; i < 5; i++) { cx.beginPath(); cx.moveTo(bx - 9, by - 30 + i * 6); cx.lineTo(bx - 9 + 14 + (i * 7 % 6), by - 30 + i * 6); cx.stroke(); } cx.lineCap = 'butt'; }
  if (dprop.chest) { const bx = 236, by = GY, op = dprop.chest === 'open', mim = dprop.chest === 'mimic';
    if (op) { const g = cx.createRadialGradient(bx, by - 20, 2, bx, by - 20, 22); g.addColorStop(0, '#ffe066aa'); g.addColorStop(1, '#ffe06600'); cx.fillStyle = g; cx.fillRect(bx - 24, by - 44, 48, 40); }
    toonShape(cx, rrP(bx - 13, by - 17, 26, 17, 3), '#c97f3c', 1.6);
    if (op) toonShape(cx, rrP(bx - 13, by - 30, 26, 8, 4), '#c97f3c', 1);
    else if (mim) { toonShape(cx, rrP(bx - 13, by - 28, 26, 11, 5), '#c97f3c', 1); cx.fillStyle = '#7a1f45'; cx.fillRect(bx - 11, by - 19, 22, 3); cx.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { cx.beginPath(); cx.moveTo(bx - 10 + i * 4.5, by - 19); cx.lineTo(bx - 8 + i * 4.5, by - 16); cx.lineTo(bx - 6 + i * 4.5, by - 19); cx.fill(); } toonShape(cx, circleP(bx - 5, by - 23, 1.6), '#ff3355', .3, .6); toonShape(cx, circleP(bx + 5, by - 23, 1.6), '#ff3355', .3, .6); }
    else toonShape(cx, rrP(bx - 13, by - 22, 26, 7, 3), '#d98f4a', .8);
    cx.fillStyle = '#ffd23f'; cx.fillRect(bx - 12.4, by - 11, 24.8, 2); toonShape(cx, rrP(bx - 2, by - 13, 4, 5, 1), '#ffd23f', .3, .7);
  }
}

// ---------- 画面の部品 ----------
function hud() {
  $('areaName').textContent = scene === 'title' ? 'ことばの冒険' : scene === 'dungeon' || scene === 'dlist' ? '物語ダンジョン' : scene === 'yatai' ? (window.WQ_YATAI || {}).stall : AREAS[area].name;
  $('hearts').textContent = D.yataiOnly || !me.st ? '' : `Lv${me.st.lv}　HP ${hearts}/${MAXH}　MP ${mp}/${MAXM}`;
  $('hearts').setAttribute('aria-label', `レベル${me.st ? me.st.lv : 1} HP ${hearts}/${MAXH} MP ${mp}/${MAXM}`);
  $('bTime').textContent = '時間 ' + (timerOn() ? 'ON' : 'OFF');
  $('cardCount').textContent = `カード ${Object.keys(save.cards).length}/${WORDS.length}`;
  $('coins').textContent = `コイン ${me.coins || 0}`;
  const busy = scene === 'battle' || scene === 'dungeon' || D.yataiOnly; $('bMap').disabled = busy; $('bTitle').disabled = !!D.yataiOnly || scene === 'title'; $('bTitle').hidden = !!D.yataiOnly && scene === 'title'; $('cardCount').hidden = !!D.yataiOnly; $('bZukan').disabled = busy;
  $('bSnd').textContent = '音 ' + (me.muted ? 'OFF' : 'ON');
  $('bTts').textContent = '読み上げ ' + (me.tts ? 'ON' : 'OFF');
}
let typing = null;
function say(html) {
  msgEl.innerHTML = html;
  if (reduce) return Promise.resolve();
  const nodes = []; const walk = n => n.childNodes.forEach(c => c.nodeType === 3 ? nodes.push([c, c.textContent]) : walk(c)); walk(msgEl);
  nodes.forEach(([n]) => n.textContent = '');
  let i = 0, k = 0;
  return Q(new Promise(res => {
    const done = () => { clearInterval(typing); nodes.forEach(([n, s]) => n.textContent = s); typing = null; msgEl.onclick = null; res(); };
    msgEl.onclick = done;
    clearInterval(typing);
    typing = setInterval(() => {
      if (k >= nodes.length) return done();
      const [n, s] = nodes[k]; n.textContent = s.slice(0, ++i);
      if (i % 3 === 0 && s[i - 1] !== ' ') sfx('step');
      if (i >= s.length) { k++; i = 0; }
    }, 22);
  }));
}
function ko(s) { return `<span class="ko">${esc(s)}</span>`; }
function buttons(list, cls = 'row') {
  acts.innerHTML = `<div class="${cls}">` + list.map((b, i) => `<button type="button" data-i="${i}">${b}</button>`).join('') + '</div>';
  return Q(new Promise(res => {
    acts.querySelectorAll('button').forEach(b => b.onclick = () => { sfx('sel'); res(+b.dataset.i); });
    acts.querySelector('button')?.focus({ preventScroll: true });
  }));
}
function clearOv() { ov.innerHTML = ''; }
function tagAt(text) {
  clearOv(); const d = document.createElement('div'); d.className = 'tag ko'; d.textContent = text;
  d.style.left = (foe.x / W * 100) + '%'; d.style.top = ((GY - foe.s.height * foe.sc - 6) / H * 100) + '%'; ov.appendChild(d);
}
function flyCard() {
  const scr = $('screen').getBoundingClientRect(), dst = $('cardCount').getBoundingClientRect();
  const el = document.createElement('div'); el.className = 'fly';
  const sx = scr.left + scr.width * foe.x / W, sy = scr.top + scr.height * (GY - 20) / H;
  el.style.position = 'fixed'; el.style.left = sx + 'px'; el.style.top = sy + 'px'; document.body.appendChild(el);
  const a = el.animate([{ transform: 'translate(-50%,-50%) scale(.3) rotate(0)' }, { transform: `translate(-50%,-50%) translate(0,-40px) scale(1.4) rotate(180deg)`, offset: .35 }, { transform: `translate(${dst.left + dst.width / 2 - sx}px,${dst.top + dst.height / 2 - sy}px) translate(-50%,-50%) scale(.4) rotate(360deg)`, opacity: .6 }], { duration: reduce ? 10 : 900, easing: 'ease-in-out' });
  a.onfinish = () => el.remove();
}

// ---------- 戦闘の動き ----------
async function heroAttack(far) {
  sfx('hop');
  await anim(140, p => { hero.dx = p * far; hero.dy = -Math.sin(p * Math.PI) * 10; });
  sfx('hit'); slash(foe.x - 6, GY - 20); foe.flash = performance.now() + 300; shakeT = 6;
  burst(foe.x, GY - 16, [AREAS[area].col[0], '#fff', AREAS[area].col[1]], 10);
  await anim(220, p => { hero.dx = far * (1 - p); hero.dy = 0; });
}
async function foeAttack() {
  await anim(160, p => foe.dx = -p * (foe.boss ? 90 : 110));
  sfx('dmg'); hero.flash = performance.now() + 400; shakeT = 12; burst(hero.x + 10, GY - 18, ['#ff4d5e', '#fff'], 10);
  await anim(240, p => foe.dx = -(foe.boss ? 90 : 110) * (1 - p));
}
async function foeIn(boss) {
  const A = AREAS[area]; foe.id = boss ? (ura ? 'aiai' : A.boss) : pick(A.mons); [foe.s, foe.w] = SPR[foe.id]; foe.sc = 1; foe.boss = boss; foe.vis = true; foe.dx = 0;
  sfx('appear');
  await anim(420, p => { foe.a = p; foe.dx = (1 - p) * 70; });
}
async function foeOut(big) {
  sfx('poof'); clearOv();
  burst(foe.x, GY - (big ? 36 : 14), [AREAS[area].col[0], AREAS[area].col[1], '#ffd23f', '#fff'], big ? 60 : 24, big ? 3.5 : 2.2);
  await anim(300, p => foe.a = 1 - p); foe.vis = false;
}

// ---------- なかま（じゅもん） ----------
const areaDone = a => stagesIn(a).every(s => save.cleared[s] > 0);
const party = () => ALLIES.filter(a => a.from < 0 || areaDone(a.from));
async function allyHop(al) { sfx('hop'); await anim(360, p => { al.dy = -Math.sin(p * Math.PI) * 12; al.dx = Math.sin(p * Math.PI) * 14; }); al.dy = 0; al.dx = 0; }

// ---------- ステータス（レベル・HP・MP・装備） ----------
const WEAPONS = [{ name: 'すで', atk: 0, price: 0 }, { name: 'きのえだ', atk: 3, price: 15 }, { name: 'てつのつるぎ', atk: 7, price: 45 }, { name: 'ほしのつるぎ', atk: 12, price: 120 }];
const ARMORS = [{ name: 'ぬののふく', def: 0, price: 0 }, { name: 'かわのよろい', def: 2, price: 20 }, { name: 'うろこのよろい', def: 5, price: 60 }, { name: 'ほしのよろい', def: 9, price: 150 }];
const needExp = lv => Math.round(8 * Math.pow(lv, 1.6)); // つぎのレベルまでに いる経験値
function stats() { const s = me.st; MAXH = 24 + (s.lv - 1) * 5; MAXM = 8 + (s.lv - 1) * 2; }
const atkOf = () => 6 + (me.st.lv - 1) * 2 + WEAPONS[me.st.wep].atk;
const defOf = () => 1 + Math.floor((me.st.lv - 1) / 2) + ARMORS[me.st.arm].def;
const rnd = (a, b) => a + Math.random() * (b - a);
function hurt(d) { hearts = Math.max(0, hearts - d); popNum(hero.x + hero.dx, GY - 40, d, '#ff6b6b'); hud(); store(); }
function heal(d, m) { hearts = Math.min(MAXH, hearts + d); if (m) mp = Math.min(MAXM, mp + m); if (d) popNum(hero.x, GY - 40, d, '#7dff9b'); hud(); store(); }
function comboFx(n) { parts.push({ num: n + 'れんぞく!', x: hero.x + 10, y: GY - 46, vy: -.5, life: 70, c: '#ff8a3d' }); }
function popNum(x, y, v, col) { parts.push({ num: String(v), x, y, vy: -1.2, life: 46, c: col }); }
async function gainExp(n) {
  me.st.exp += n;
  while (me.st.exp >= needExp(me.st.lv)) {
    me.st.exp -= needExp(me.st.lv); const h0 = MAXH, m0 = MAXM; me.st.lv++; stats();
    hearts += MAXH - h0; mp += MAXM - m0; store(); hud(); sfx('lvup');
    burst(hero.x, GY - 20, ['#ffd23f', '#fff', '#7dff9b'], 30, 3);
    await say(`レベルが あがった！　Lv${me.st.lv}　さいだいHP +${MAXH - h0}　さいだいMP +${MAXM - m0}　ちから +2`); await sleep(500);
  }
  store();
}

// ---------- ゲームの流れ ----------
let miss = 0, stage = 0, got = [], stageWords = [];
const maxOpen0 = () => { let s = 0; while (save.cleared[s] > 0 && s < STAGES.length - 1) s++; return s; };
// アーティファクト版（claude.ai の 中）は 確認用：ぜんぶの エリア・ステージを ひらく。GitHub Pages 版は ふつう
// GitHub Pages・手もとの テスト（localhost）以外＝アーティファクト版
const OPEN_ALL = !/(^|\.)github\.io$|^localhost$|^127\.0\.0\.1$/.test(location.hostname) || /[?&]openall/.test(location.search);
const maxOpen = () => OPEN_ALL ? STAGES.length - 1 : maxOpen0();
const lastDone = () => OPEN_ALL || !!ST().end[5]; // うらボス・つよさの ほし
function distractors(word, n) {
  const v = isVerb(word.w), used = new Set([word.m]), out = [];
  for (const [w, m] of shuffle(ALLM.slice())) { if (out.length >= n) break; if (isVerb(w) !== v || used.has(m) || w === word.w) continue; used.add(m); out.push([w, m]); }
  return out;
}
// 次の問題にかかる効果（じゅもん・どうぐ・敵のじゃま）
let fx = {};
const timerOn = () => me.timer !== false;
// 選択肢をえらぶ。時間切れは -1
function timedPick(btns, sec) {
  return Q(new Promise(r => {
    let done = false, to = null;
    const fin = k => { if (done) return; done = true; clearTimeout(to); keyHook = null; acts.querySelector('.timer')?.classList.add('stop'); r(k); };
    btns.forEach((b, k) => b.onclick = () => { sfx('sel'); fin(k); });
    keyHook = e => { const d = +e.key; if (d >= 1 && d <= btns.length && !btns[d - 1].disabled) fin(d - 1); };
    if (timerOn() && sec) {
      const bar = document.createElement('div'); bar.className = 'timer'; bar.innerHTML = `<i style="animation-duration:${sec}s"></i>`; acts.prepend(bar);
      to = setTimeout(() => fin(-1), sec * 1000);
    }
  }));
}
// コンボ：つづけて 正解すると こうげきが 強くなる（まちがえると 0に もどる）
let combo = 0, mpCount = 0, quizFlee = null;
function mpTick() { if (++mpCount >= 3) { mpCount = 0; if (mp < MAXM) { const n = Math.min(combo >= 10 ? 3 : combo >= 5 ? 2 : 1, MAXM - mp); mp += n; hud(); toast(`MPが ${n} かいふく！${combo >= 5 ? `（${combo}れんぞく ボーナス）` : ''}`); } } }
const comboMul = () => 1 + Math.min(Math.max(combo - 1, 0), 4) * .15;
function questionSec() { let s = 20; if (fx.freeze) s = 10; return s; }
// まものとの1問。kind 0=単語→意味 1=意味→単語 2=聞きとり
async function quizWord(word, kind) {
  if (kind === 2 && !me.tts) kind = 0;
  if (kind === 3 && (!word.s || word.free)) kind = 0;
  const opts = shuffle([[word.w, word.m], ...distractors(word, 3)]);
  const showW = kind === 1 || kind === 3;
  const lab = kind === 3 ? `例文の ＿＿ に 合う ことばは？<span class="spell ko blank">${ko(word.s)}</span>` : kind === 0 ? `「${ko(word.w)}」の意味は？` : kind === 1 ? `「${esc(word.m)}」は どれ？` : '聞こえた ことばの意味は？';
  if (kind === 2) speak(word.w);
  msgEl.innerHTML = lab + (kind === 2 ? ' <button type="button" class="mini" id="again">もう一度きく</button>' : '');
  if (kind === 2) $('again').onclick = () => speak(word.w);
  if (fx.hint && !word.free && word.s) { msgEl.innerHTML += `<span class="tr">ヒント：${esc(word.s.replace('＿＿', word.a))}　${esc(word.t)}</span>`; fx.hint = false; }
  const hideK = fx.hide ? Math.random() * 4 | 0 : -1;
  acts.innerHTML = '<div class="choices">' + opts.map((o, k) => `<button type="button" data-k="${k}"${fx.gone && o[0] !== word.w && opts.filter(x => x[0] !== word.w).indexOf(o) < 2 ? ' disabled' : ''} class="${fx.glow && o[0] === word.w ? 'glowb' : ''}"><kbd>${k + 1}</kbd>${k === hideK ? '？？？' : showW ? ko(o[0]) : esc(o[1])}</button>`).join('') + '</div>';
  const sec = questionSec(); fx.hide = fx.freeze = fx.gone = fx.glow = false;
  // ヒント（MP2：まちがいを 2つ けす）・にげる
  const tools = document.createElement('div'); tools.className = 'row qtools';
  tools.innerHTML = `<button type="button" class="mini" id="qHint"${mp >= 2 && !fx.forget ? '' : ' disabled'}>${fx.forget ? 'ヒントは わすれさせられた' : 'ヒント（MP2）まちがいを 2つ けす'}</button>` + (quizFlee ? `<button type="button" class="mini" id="qFlee">${quizFlee === 'stage' ? 'ステージから にげる' : 'にげる'}</button>` : '');
  acts.append(tools);
  const btns = [...acts.querySelectorAll('.choices button')];
  $('qHint').onclick = () => { if (mp < 2 || fx.forget) return; mp -= 2; hud(); sfx('card'); shuffle(btns.filter(b => b.dataset.k != null && opts[+b.dataset.k][0] !== word.w && !b.disabled)).slice(0, 2).forEach(b => { b.disabled = true; b.classList.add('gone'); }); $('qHint').disabled = true; };
  if (quizFlee) btns.push($('qFlee'));
  btns.find(b => !b.disabled)?.focus({ preventScroll: true });
  const k0 = await timedPick(btns, sec); tools.remove();
  if (quizFlee && k0 === btns.length - 1) return 'flee';
  const k = k0; if (quizFlee) btns.pop();
  btns.forEach(b => b.disabled = true);
  const ok = k >= 0 && opts[k][0] === word.w;
  noteWord(word.w, ok); combo = ok ? combo + 1 : 0; if (ok) { dailyHit(); mpTick(); }
  // 逆向き復習の しるし(rq)は、ほかの 場所で 出したら 消す（残ると つり・宝箱などで 同じ ことばが 出つづける）
  { const r = (save.rv || {})[word.w]; if (r && r.rq != null && r.rq <= (save.qn || 0)) delete r.rq; }
  if (k >= 0) btns[k].classList.add(ok ? 'good' : 'bad');
  btns[opts.findIndex(o => o[0] === word.w)].classList.add('good');
  if (!ok) { sfx('miss'); await say(`${k < 0 ? '時間ぎれ！' : 'ちがう！'}　${ko(word.w)} ＝ ${esc(word.m)}`); await sleep(700); }
  else if (kind !== 0) speak(kind === 3 ? word.s.replace('＿＿', word.a) : word.w);
  if (kind === 3) { msgEl.innerHTML = `<span class="spell ko blank">${ko(word.s.replace('＿＿', word.a))}</span><span class="tr">${esc(word.t || '')}</span>`; await sleep(ok ? 900 : 600); }
  return ok;
}
// 敵のデータ
const TIER = D.tier || 0, tf = () => (1 + TIER * .3) * (1 + (me.hard || 0) * .5); const foeA = () => ura ? Math.max(effA(area), 8) : effA(area); // 世界レベルが高いほど 敵が強く、もらえる経験値も多い
let stagePos = 0; // いまの ステージが エリアの 何番目か（0〜5）。奥ほど 敵が 強い
function makeFoe(boss, field) {
  const a = foeA() + (field || ura ? 0 : stagePos * .16), nm = ura ? 'かげのアイアイ' : boss ? AREAS[area].bossName : ((AREAS[area].names || {})[foe.id] || 'まもの');
  const r = x => Math.round(x * tf());
  const lv = Math.max(1, Math.round(1 + a * 3 * (1 + TIER * .3) + (me.hard || 0) * 3));
  return boss ? { name: nm, hp: 0, atk: r(2 + a * 5), exp: r(10 + a * 5), gold: r(5 + a * 3), boss: true, lv: lv + 4 }
    : { name: nm, hp: r(5 + a * 11), atk: r(3 + a * 4), exp: r(2 + a), gold: Math.random() < .5 ? r(1 + a * .5) : 0, lv };
}
// 主人公のこうげき。fixed があればその量（ボスは問題数で割る）
async function heroHit(E, fixed, crit) {
  let d = fixed ?? Math.round(atkOf() * rnd(.85, 1.15));
  const kai = crit || Math.random() < 1 / 12;
  if (kai) d = Math.round(d * (fixed == null ? 1.8 : 1.5));
  if (fixed == null && combo >= 2) d = Math.round(d * comboMul());
  if (fx.power) { d = fixed == null ? d * 2 : d; fx.power = false; }
  if (fx.shell && fixed == null) { d = Math.ceil(d / 2); fx.shell = false; }
  await heroAttack(E.boss ? 100 : 118);
  if (E.boss && E.hp - d < 0) d = E.hp;
  E.hp = Math.max(0, E.hp - d); if (foe.max) foeShow(E.grp || E);
  if (E.boss && E.hp <= 0) await finishFx();
  popNum(foe.x + foe.dx, GY - (foe.s ? foe.s.height : 30) - 4, d, combo >= 2 ? '#ffd23f' : '#ffffff');
  if (combo >= 2) { sfx('card'); comboFx(combo); }
  await say(`${combo >= 2 ? `<b class="combo">${combo}れんぞく！</b>　` : ''}${kai ? 'かいしんの いちげき！　' : ''}${esc(E.name)}に ${d}の ダメージ！`);
  await sleep(350);
}
const QUIRKS = {
  karasu: { p: .3, say: n => `${n}は すばやく 2回 こうげきしてきた！`, twice: true },
  ninja: { p: .35, say: n => `${n}は ふだを 1まい かくした！`, fx: 'hide' },
  shiro: { p: .35, say: n => `${n}は こおりの いきを はいた！　つぎの こたえる時間が みじかくなった。`, fx: 'freeze', hit: true },
  kani: { p: .3, say: n => `${n}は からに こもった！　つぎの こうげきが きかなくなった。`, fx: 'shell' },
  ebi: { p: .3, say: n => `${n}は からに こもった！　つぎの こうげきが きかなくなった。`, fx: 'shell' },
  kaika: { p: .3, say: n => `${n}は からに こもった！　つぎの こうげきが きかなくなった。`, fx: 'shell' },
  boss: { p: .25, say: n => `${n}は わすれの じゅもんを となえた！　つぎは ヒントが つかえない。`, fx: 'forget', hit: true }
};
// 敵のターン。HPが 0 になったら false
async function enemyTurn(E) {
  if (E.hp <= 0) return true;
  await sleep(250);
  let mult = 1, times = 1;
  if (E.charged) {
    E.charged = false;
    if (E.lastOk) { sfx('appear'); await say(`${esc(E.name)}の つよい こうげき！　しかし カエルは みきって かわした！`); await sleep(400); return true; }
    mult = 2.2; await say(`${esc(E.name)}の つよい こうげき！`);
  } else {
    const q = QUIRKS[E.boss ? 'boss' : foe.id];
    if ((area >= 1 || E.boss) && Math.random() < .17) { E.charged = true; sfx('appear'); await say(`${esc(E.name)}は ちからを ためている…！　つぎの問題に 正解すれば かわせる。`); await sleep(400); return true; }
    if (q && Math.random() < q.p) {
      sfx('appear'); await say(q.say(esc(E.name))); await sleep(500);
      if (q.fx) fx[q.fx] = true;
      if (q.twice) times = 2; else if (!q.hit) return true;
    }
  }
  for (let i = 0; i < times; i++) {
    await foeAttack();
    const d = Math.max(1, Math.round((E.atk * mult * (area === 0 && !ura ? .5 : 1) - defOf() / 2) * rnd(.8, 1.2)));
    hurt(d);
    await say(`${esc(E.name)}の こうげき！　カエルは ${d}の ダメージを うけた。`); await sleep(350);
    if (hearts <= 0) return false;
  }
  return true;
}
// 戦いの 手番（コマンドは なし。なかまと どうぐは 自動）
async function command(E, q) {
  // コマンドは なし（テンポ優先）。ピンチや まちがいの あとは、なかまと どうぐが 自動で 手伝う
  const al = id => party().find(a => a.id === id);
  if (hearts <= MAXH * .35) {
    if (al('megane') && mp >= 3) { mp -= 3; hud(); await allyHop(al('megane')); sfx('card'); burst(hero.x, GY - 16, ['#7dff9b', '#ffffff', '#ffb3c7'], 16); const d = Math.round(MAXH * .45); heal(d); await say(`メガネザルの いやし！　HPが ${d} かいふくした。`); await sleep(350); }
    else if (me.items.yaku > 0) { me.items.yaku--; sfx('card'); heal(30); store(); await say('ピンチ！　やくそうを つかった。HPが 30 かいふくした。'); await sleep(350); }
  }
  if (E.tried && !E.lastOk) {
    if (al('megane') && mp >= 2) { mp -= 2; hud(); await allyHop(al('megane')); fx.gone = true; sfx('appear'); await say('メガネザルが 見ぬいた！　まちがいが 2つ きえる。'); await sleep(300); }
    else if (al('tori') && mp >= 1 && !fx.forget) { mp -= 1; hud(); await allyHop(al('tori')); fx.hint = true; sfx('card'); await say('とりが ヒントを はこんできた！'); await sleep(300); }
    else if (me.items.ishi > 0) { me.items.ishi--; fx.glow = true; store(); sfx('card'); await say('ひかりの石が かがやいた！'); await sleep(300); }
  }
  E.tried = true; store();
  return 'fight';
}
// まもの1体との戦い。true=たおした false=やられた 'fled'=にげた
// まちがえたら、まものは べつの ふだに かえる（答えを 見たあとに 同じ問題が 出ないように）。まちがえた ことばは ステージの あとの まものに もどす
let reQ = [];
function otherWord(not) {
  const pool = stagesIn(area).filter(s => s <= maxOpen()).flatMap(s => STAGES[s]).filter(w => !not.some(x => x.w === w.w));
  return pool.length ? reviewPick(pool) : null;
}
async function encounter(word, i, n, field) {
  const rq0 = (save.rv || {})[word.w], revIn = rq0 && rq0.rq != null && rq0.rq <= (save.qn || 0); // 逆向きの 復習：答えの 韓国語は かくす
  // ふだの なまえは たおすまで「？」（名前を 見て 答えが わからないように）
  let kd0 = revIn ? 1 : save.cards[word.w] && word.s && Math.random() < .35 ? 3 : 0;
  const fw = revIn ? `「${esc(word.m)}」の ` : '';
  acts.innerHTML = ''; await foeIn(false); tagAt('？');
  const E = makeFoe(false, field); E.max = E.hp; foeShow(E);
  await say((field ? `${esc(E.name)}が ${fw}ふだを持って とびだしてきた！` : `まもの ${i + 1}/${n}：${esc(E.name)}が ${fw}ふだを持って あらわれた！`) + (revIn ? '<span class="tr">前に 正解した ことばの ふくしゅう！</span>' : ''));
  await sleep(300);
  let first = true, round = 0, orig = word;
  if (Math.random() < .2) { await say(`${esc(E.name)}は いきなり おそいかかってきた！`); if (!await enemyTurn(E)) return false; }
  while (true) {
    const c = await command(E);
    E.lastOk = false;
    if (c === 'flee') {
      if (Math.random() < .6) { sfx('hop'); await anim(300, p => hero.dx = -p * 60); hero.dx = 0; foe.vis = false; clearOv(); await say(field ? 'うまく にげきれた！' : 'うまく にげきれた！　でも この ふだの まものは あとで また あらわれる。'); await sleep(500); return 'fled'; }
      await say('しかし まわりこまれてしまった！'); await sleep(300);
    } else if (c === 'fight') {
      const revNow = round === 0 && revIn;
      const kd = kd0; if (kd === 0) speak(word.w); // 単語→意味は 問題に ことばが 出るので 音も ながす
      quizFlee = field ? 'field' : 'stage'; const ok = await quizWord(word, kd); quizFlee = null;
      if (ok === 'flee') {
        if (!field) { sfx('hop'); await anim(300, p => hero.dx = -p * 60); hero.dx = 0; foe.vis = false; clearOv(); await say('ステージから にげだした…'); await sleep(500); return 'leave'; }
        if (Math.random() < .75) { sfx('hop'); await anim(300, p => hero.dx = -p * 60); hero.dx = 0; foe.vis = false; clearOv(); await say('うまく にげきれた！'); await sleep(500); return 'fled'; }
        await say('しかし まわりこまれてしまった！'); await sleep(300); if (!await enemyTurn(E)) return false; continue;
      }
      round++;
      { const r = (save.rv || {})[word.w]; if (r) { if (revNow) delete r.rq; else if (ok && r.rq == null && !r.rd) { r.rq = (save.qn || 0) + 6; r.rd = 1; } } }
      E.lastOk = ok;
      if (ok) {
        await heroHit(E);
        if (E.hp <= 0) {
          tagAt(word.w); await sleep(350); await foeOut(false); flyCard(); sfx('card');
          const lv = first ? 2 : 1, prev = save.cards[word.w];
          save.cards[word.w] = { lv: Math.max(lv, prev ? prev.lv : 0), n: (prev ? prev.n : 0) + 1 };
          me.coins = (me.coins || 0) + E.gold; got.push(word.w); store(); hud();
          me.cnt.kill = (me.cnt.kill || 0) + 1;
          await say(`${esc(E.name)}を たおした！　「${ko(word.w)}」${word.p ? `（${esc(word.p)}）` : ''}＝ ${esc(word.m)}${first ? '　★' : ''}　けいけんち ${E.exp}${E.gold ? "・コイン " + E.gold : ""}`);
          await sleep(400); await gainExp(E.exp);
          return true;
        }
        kd0 = word.s && !word.free && Math.random() < .5 ? 3 : 2; // まだ たおれていない：同じ ことばを 例文か 聞きとりで（ふだは かくす）
      } else {
        miss++; combo = 0; await say('カエルの こうげきは はずれた…'); await sleep(300);
        // 答えを 見たあとに 同じ ことばを きかない：まものが べつの ふだに もちかえる
        const nw = otherWord([word, orig, ...stageWords, ...reQ]);
        if (nw) {
          if (!field && !reQ.includes(word)) reQ.push(word); // ステージでは まちがえた ことばが あとで また でる
          word = nw; first = true; kd0 = word.s && !word.free && Math.random() < .35 ? 3 : 0;
          foe.flash = performance.now() + 300; sfx('appear'); tagAt('？');
          await say(`${esc(E.name)}は べつの ふだに もちかえた！`); await sleep(400);
        } else first = false;
      }
    }
    if (!await enemyTurn(E)) return false;
  }
}
function spellHTML(q, filled) {
  const [a, b] = q.s.split('＿＿');
  return `<div class="spell ko"><span class="lab">ボスのじゅもん（空欄に合うカードを出そう）</span>${esc(a)}<span class="blank${filled ? ' fill' : ''}">${filled ? esc(q.a) : '？'}</span>${esc(b ?? '')}${filled ? `<span class="tr">${esc(q.t)}</span>` : ''}</div>`;
}
async function bossFight(words) {
  clearOv(); await say('…地面が ゆれている。');
  await bossIntro(ura ? 'かげのアイアイ' : AREAS[area].bossName);
  const old = Object.keys(save.cards).filter(w => !words.some(x => x.w === w) && byW[w]).map(w => byW[w]);
  const qs = shuffle(words.slice()); let review = null;
  if (old.length) { review = pick(old); qs.push(review); }
  const decoys = shuffle(old.filter(x => x !== review)).slice(0, review ? 2 : 3);
  const linked = words.filter(w => !w.free);
  let hand = shuffle(linked.concat(review && !review.free ? [review] : [], decoys.filter(d => !d.free)));
  if (hand.length < 4) hand = shuffle(hand.concat(words.filter(w => w.free)).slice(0, 4));
  const E = makeFoe(true); E.hp = E.max = Math.round(qs.length * (12 + foeA() * 14) * tf()); foeShow(E);
  await say(`${esc(E.name)}が あらわれた！　じゅもんの 空欄に 合う カードで こうげきしよう。`);
  for (let qi = 0; qi < qs.length; qi++) {
    const q = qs[qi];
    if (!E.p2 && E.hp <= E.max / 2) await bossPhase2(E);
    const H = q.free ? shuffle(q.o.map(o => ({ w: o, m: '', opt: 1, ans: o === q.a }))) : hand;
    const right = c => q.free ? c.ans : c === q;
    let ok = false, later = false;
    while (!ok && !later) {
      const c = await command(E);
      E.lastOk = false;
      if (c === 'flee') { await say('ボスからは にげられない！'); await sleep(400); }
      else if (c === 'fight' && E.p2 && reorderToks(q) && Math.random() < .5) {
        const ok2 = await reorderOnce(q, reorderToks(q)); fx.forget = false;
        if (ok2 === 'flee') { sfx('hop'); await anim(300, p => hero.dx = -p * 60); hero.dx = 0; foe.vis = false; clearOv(); await say('ボスから にげだした…'); await sleep(500); return 'leave'; }
        if (ok2) { ok = true; E.lastOk = true; dailyHit(); combo++; mpTick(); if (!q.free) noteWord(q.w, true); speak(q.s.replace('＿＿', q.a)); const left = qs.length - qi; await heroHit(E, Math.ceil(E.hp / left), false); }
        else { miss++; combo = 0; if (!q.free) noteWord(q.w, false); sfx('miss'); await say(`ちがう じゅんばんだ…　正しくは「${ko(q.s.replace('＿＿', q.a))}」`); await sleep(900); if (qs.length - qi > 1) { qs.push(q); later = true; } } // 答えを 見たので、この じゅもんは あとまわし
      }
      else if (c === 'fight') {
        const gone = new Set(fx.gone ? shuffle(H.filter(x => !right(x))).slice(0, 2) : []), hint = fx.hint && !fx.forget, glow = fx.glow;
        const hideK = fx.hide ? Math.random() * H.length | 0 : -1; const sec = fx.freeze ? 12 : 25, forgot = fx.forget;
        fx.gone = fx.hint = fx.glow = fx.hide = fx.freeze = fx.forget = false;
        acts.innerHTML = spellHTML(q).replace('</div>', hint ? `<span class="tr">ヒント：${esc(q.t)}</span></div>` : '</div>') + '<div class="hand">' + H.map((c, k) => `<button type="button" class="card${c.opt ? ' opt' : ''}${save.cards[c.w]?.lv === 2 ? ' lv2' : ''}${c.opt || words.includes(c) ? '' : ' old'}${glow && right(c) ? ' glow' : ''}" data-k="${k}"${gone.has(c) ? ' disabled' : ''}><span class="ko">${k === hideK ? '？？？' : esc(c.w)}</span>${c.m && k !== hideK ? `<small>${esc(c.m)}</small>` : ''}</button>`).join('') + '</div>';
        msgEl.innerHTML = q.free ? 'ボスが ことばの札を ばらまいた！　空欄に合う札は どれ？' : q === review ? '前に手に入れたカードの出番だ！' : 'どのカードを出す？';
        // ヒント（MP2：まちがいを 2まい けして 訳を 見せる）・にげる
        const tools = document.createElement('div'); tools.className = 'row qtools';
        tools.innerHTML = `<button type="button" class="mini" id="bHint"${mp >= 2 && !forgot ? '' : ' disabled'}>${forgot ? 'ヒントは わすれさせられた' : 'ヒント（MP2）まちがいを 2まい けす・訳'}</button><button type="button" class="mini" id="bFlee">ステージから にげる</button>`;
        acts.append(tools);
        const btns = [...acts.querySelectorAll('.card')];
        $('bHint').onclick = () => { if (mp < 2 || forgot) return; mp -= 2; hud(); sfx('card'); shuffle(btns.slice(0, H.length).filter((b, i) => !right(H[i]) && !b.disabled)).slice(0, 2).forEach(b => { b.disabled = true; b.classList.add('gone'); }); if (q.t) acts.querySelector('.spell').insertAdjacentHTML('beforeend', `<span class="tr">ヒント：${esc(q.t)}</span>`); $('bHint').disabled = true; };
        btns.push($('bFlee'));
        btns.find(b => !b.disabled)?.focus({ preventScroll: true });
        const k0 = await timedPick(btns, sec); tools.remove();
        if (k0 === btns.length - 1) { sfx('hop'); await anim(300, p => hero.dx = -p * 60); hero.dx = 0; foe.vis = false; clearOv(); await say('ボスから にげだした…'); await sleep(500); return 'leave'; }
        btns.pop(); const k = k0;
        btns.forEach(b => b.disabled = true);
        if (k >= 0 && right(H[k])) {
          ok = true; E.lastOk = true; dailyHit(); combo++; mpTick(); if (!q.free) noteWord(q.w, true);
          acts.querySelector('.spell').outerHTML = spellHTML(q, true);
          speak(q.s.replace('＿＿', q.a));
          const left = qs.length - qi, d = Math.ceil(E.hp / left);
          await heroHit(E, d, save.cards[H[k].w]?.lv === 2);
        } else {
          miss++; combo = 0; if (!q.free) noteWord(q.w, false); if (k >= 0) btns[k].classList.add('shake'); sfx('miss');
          const cc = H[k];
          await say(k < 0 ? '時間ぎれ！　こうげきは とどかなかった。' : cc.m ? `${ko(cc.w)}（${esc(cc.m)}）は 合わない…` : `${ko(cc.w)} は 合わない…`);
          await sleep(500);
        }
      }
      if (E.hp <= 0) break;
      if (!await enemyTurn(E)) return false;
    }
    if (E.hp <= 0) break;
  }
  await foeOut(true);
  me.coins = (me.coins || 0) + E.gold; store(); hud();
  me.cnt.kill = (me.cnt.kill || 0) + 1;
  await say(`${esc(E.name)}を たおした！　けいけんち ${E.exp}${E.gold ? "・コイン " + E.gold : ""}`); await sleep(400);
  await gainExp(E.exp);
  return true;
}
// ---------- つよい まもの（ボスの いない ステージの さいご） ----------
// しかけ：big＝HPが 多い／swap＝ふだを すりかえる／fake＝ニセの なまえ／twin＝2体。エリアの 奥の ステージほど しかけが ふえる
const STRONG_SAY = {
  big: n => `${n}が あらわれた！　HPが たかい。3回 正解して たおそう。`,
  swap: n => `${n}が あらわれた！　とちゅうで ふだを すりかえてくるぞ。`,
  fake: n => `${n}が あらわれた！　…なんだか ふだが あやしい。`,
  twin: n => `${n}たちが 2体で あらわれた！　どちらも こうげきしてくる。`
};
async function strongFight(words) {
  clearOv(); fx = {};
  const pos = stagePos, kinds = ['big', 'swap', 'fake', 'twin'].slice(0, Math.min(4, pos + 1));
  const kind = pos === 0 ? 'big' : pick(kinds.slice(1));
  const pool = stagesIn(area).flatMap(t => STAGES[t]).concat(STAGES[stage + 1] || []);
  const spare = shuffle(pool.filter(w => !words.includes(w)));
  const ws = shuffle(words.slice()).sort((a, b) => (b.s && !b.free ? 1 : 0) - (a.s && !a.free ? 1 : 0)); // 例文の ある ことばを 先に
  const nQ = kind === 'twin' ? 4 : 3;
  // 問題の ならび：例文の 空欄（kind 3）を かならず 1つ 以上
  const qs = ws.slice(0, nQ).map((w, i) => ({ w, k: w.s && !w.free && i % 2 === 0 ? 3 : i === 1 ? 1 : 0 }));
  while (qs.length < nQ && spare.length) qs.push({ w: spare.shift(), k: 0 });
  if (kind === 'fake' && spare.length) qs.splice(1, 0, { w: spare.shift(), k: 0, fake: 1 }); // ニセの ふだ（正解しても ダメージなし）
  if (kind === 'swap') qs.forEach((q, i) => { if (i > 0 && q.k !== 3 && spare.length && Math.random() < .7) q.swap = spare.shift(); });
  // 敵
  await foeIn(false); foe.sc = kind === 'twin' ? 1 : 1.25;
  const base = makeFoe(false), nm = 'つよい ' + base.name;
  const mk2 = (n2, share) => { const E = makeFoe(false); E.name = n2; E.lv = base.lv + 2; E.atk = Math.round(base.atk * (kind === 'twin' ? .8 : 1.25)); E.hp = E.max = Math.round(base.hp * 2.4 * share); E.exp = Math.round(base.exp * 3 * share); E.gold = Math.round((1 + foeA()) * 2 * share); return E; };
  let units;
  if (kind === 'twin') {
    const A = mk2(nm + ' A', .6), B = mk2(nm + ' B', .6); A.n = 2; B.n = 2; units = [A, B];
    const id2 = pick(AREAS[area].mons); foe.twin = { id: id2, s: SPR[id2][0], w: SPR[id2][1], vis: true, a: 1, dx: 0 };
  } else { const A = mk2(nm, 1); A.n = qs.filter(q => !q.fake).length; units = [A]; }
  const grp = { name: kind === 'twin' ? nm + ' ×2' : nm, lv: base.lv + 2, get hp() { return units.reduce((t, u) => t + Math.max(0, u.hp), 0); }, max: units.reduce((t, u) => t + u.max, 0) };
  units.forEach(u => u.grp = grp); foeShow(grp);
  await say(STRONG_SAY[kind](esc(nm))); await sleep(300);
  let qi = 0;
  const alive = () => units.filter(u => u.hp > 0);
  while (alive().length) {
    if (qi >= qs.length) qs.push({ w: spare.shift() || pick(words), k: 0 }); // かいしんで ずれたときの 予備
    const q = qs[qi], E = alive()[0];
    await command(E); E.lastOk = false;
    let w = q.w, kd = q.k;
    const hideT = !q.fake; // ふだの なまえは かくす（ニセの ふだだけは 見せる）
    tagAt(hideT ? '？' : w.w);
    if (q.swap && !q.swapped) {
      await sleep(250); sfx('appear'); foe.flash = performance.now() + 400;
      await say(hideT ? `${esc(E.name)}は ふだを すりかえた！　あたらしい ふだは…？` : `${esc(E.name)}は ふだを すりかえた！　「${ko(w.w)}」→「${ko(q.swap.w)}」`); q.w = w = q.swap; q.swapped = 1; tagAt(hideT ? '？' : w.w); await sleep(500);
    }
    quizFlee = 'stage'; const ok = await quizWord(w, kd); quizFlee = null;
    if (ok === 'flee') { sfx('hop'); await anim(300, p => hero.dx = -p * 60); hero.dx = 0; foe.vis = false; foe.twin = null; clearOv(); await say('ステージから にげだした…'); await sleep(500); return 'leave'; }
    alive().forEach(u => u.lastOk = ok);
    if (ok) {
      if (q.fake) {
        const real = qs[qi + 1] ? qs[qi + 1].w : w; sfx('appear'); shakeT = 6;
        await heroAttack(118);
        await say(`…きいていない！　「${ko(w.w)}」は ニセの ふだだった。ほんとうの なまえを 見やぶれ！`); await sleep(700);
        if (qs[qi + 1]) qs[qi + 1].k = 2 - (me.tts ? 0 : 2) || 1; // ほんものは 聞きとり（音なしなら 意味→ことば）
        qi++; continue;
      }
      const d = Math.ceil(E.hp / Math.max(1, E.n)); E.n--;
      await heroHit(E, d, false);
      if (E.hp <= 0) {
        if (kind === 'twin' && foe.twin && foe.twin.vis && alive().length) { // 前の 1体が たおれたら うしろが 前に
          sfx('poof'); burst(foe.x, GY - 14, [AREAS[area].col[0], '#fff'], 20); await anim(260, p => foe.a = 1 - p);
          foe.id = foe.twin.id; foe.s = foe.twin.s; foe.w = foe.twin.w; foe.twin = null; foe.a = 1;
          await say(`${esc(E.name)}を たおした！　のこりは 1体！`); await sleep(300);
        }
      }
      qi++;
    } else {
      miss++; combo = 0; await say('カエルの こうげきは はずれた…'); await sleep(300);
      // 答えを 見たので、つぎは べつの ことば。まちがえた ことばは 2問 あとに もういちど
      const nw = spare.shift() || otherWord([w, ...words]);
      if (nw) {
        qs[qi] = { w: nw, k: !q.fake && nw.s && !nw.free && Math.random() < .35 ? 3 : 0, fake: q.fake };
        if (!q.fake) qs.splice(Math.min(qi + 2, qs.length), 0, { w, k: 0 });
        foe.flash = performance.now() + 300; sfx('appear'); await say(`${esc(E.name)}は べつの ふだを とりだした！`); await sleep(300);
      }
    }
    for (const u of alive()) { if (!await enemyTurn(u)) { foe.twin = null; return false; } }
  }
  foe.twin = null; await foeOut(true);
  const exp = units.reduce((t, u) => t + u.exp, 0), gold = units.reduce((t, u) => t + u.gold, 0);
  me.coins = (me.coins || 0) + gold; me.cnt.kill = (me.cnt.kill || 0) + units.length; store(); hud();
  await say(`${esc(nm)}を たおした！　けいけんち ${exp}・コイン ${gold}`); await sleep(400);
  await gainExp(exp);
  return true;
}
// フィールドの道中で、手に入れたカードの まものが出る（ふりかえり）
async function toStage(s) { return startStage(s); }
async function startStage(s) {
  stage = s; area = areaOf(s); stagePos = Math.max(0, stagesIn(area).indexOf(s)); scene = 'battle'; miss = 0; got = []; fx = {};
  hero.vis = true; hero.dx = 0; hero.dy = 0; foe.vis = false; amb.length = 0; parts.length = 0; acts.innerHTML = ''; clearOv(); hud(); bgm(fieldSong());
  await say(`ステージ ${s + 1}　${esc(AREAS[area].name)}`);
  await sleep(300);
  // そのエリアの 単語ぜんぶから、毎回 ちがう 組み合わせを えらぶ
  stageWords = pickMainWords(s, STAGES[s].length); // メインは 新しい ことば中心（復習は 2問まで）
  const ws = stageWords.slice(); reQ = [];
  for (let i = 0; i < ws.length; i++) {
    const r = await encounter(ws[i], i, ws.length);
    while (reQ.length) { const m = reQ.shift(); if (!ws.slice(i + 1).includes(m)) ws.push(m); } // まちがえた ことばは あとの まものに
    if (r === false) return defeat();
    if (r === 'fled') { ws.push(ws[i]); ws.splice(i, 1); i--; }
    if (r === 'leave') { store(); return goMap(); }
  }
  const isBoss = stagesIn(area).at(-1) === s; // ボスは エリアの さいごの ステージだけ
  const br = isBoss ? await bossFight(stageWords) : await strongFight(stageWords); if (br === 'leave') { store(); return goMap(); } if (!br) return defeat();
  return clearStage();
}
async function clearStage() {
  bgm(null); sfx('win');
  const stars = miss === 0 ? 3 : miss <= 2 ? 2 : 1;
  const before = party().length;
  save.cleared[stage] = Math.max(save.cleared[stage] || 0, stars); me.coins = (me.coins || 0) + 5;
  me.cnt.boss = (me.cnt.boss || 0) + 1; if (stars === 3) me.cnt.perfect = (me.cnt.perfect || 0) + 1;
  heal(Math.round(MAXH * .3), Math.round(MAXM * .3));
  store(); hud();
  checkMissions(); checkTitles();
  const joined = party().slice(before);
  if (stagesIn(area).at(-1) === stage && !ST().end[area]) { await say('ステージクリア！'); await sleep(700); await storyEnd(); }
  await say('ステージクリア！　コイン +5　ひとやすみして HPと MPが すこし もどった。' + joined.map(a => `　${esc(a.name)}が なかまになった！（じゅもん「${esc(a.label)}」）`).join(''));
  acts.innerHTML = `<div class="res">${[1, 2, 3].map(i => `<img alt="" src="${i <= stars ? starOn : starOff}">`).join('')}</div>` +
    `<div class="got">${(stageWords.length ? stageWords : STAGES[stage]).map(w => `<span>${ko(w.w)}${esc(w.m)}</span>`).join('')}</div><div class="row" id="rb"></div>`;
  const nx = stage + 1 < STAGES.length;
  const rb = $('rb');
  const list = [nx ? 'つぎのステージへ' : null, 'マップへ', 'もういちど'].filter(Boolean);
  rb.innerHTML = list.map((b, i) => `<button type="button" data-i="${i}">${b}</button>`).join('');
  rb.querySelector('button').focus({ preventScroll: true });
  const i = await new Promise(r => rb.querySelectorAll('button').forEach(b => b.onclick = () => { sfx('sel'); r(+b.dataset.i); }));
  const ch = list[i];
  if (ch === 'つぎのステージへ') return areaOf(stage + 1) === area ? goMap(stage + 1, 'go') : goMap(stage + 1);
  if (ch === 'もういちど') return toStage(stage);
  return goMap(stage);
}
async function defeat(field) {
  bgm(null); sfx('lose'); clearOv(); fx = {};
  await anim(500, p => hero.dy = p * 6);
  const lost = Math.floor((me.coins || 0) / 2);
  me.coins = (me.coins || 0) - lost; hearts = MAXH; mp = MAXM; store(); hud();
  await say(`カエルは ちからつきた…　いぬの宿屋に はこばれて、元気に なった。　コインを ${lost}まい おとした。（カードと レベルは そのまま）`);
  hero.dy = 0;
  // いま いる エリアの 村（宿屋の 前）で 目を さます。ステージなら もういちど も えらべる
  const opts = field ? ['村の 宿屋で やすむ', 'たおれた ところに もどる'] : ['もういちど', '村の 宿屋で やすむ', 'ステージの 前に もどる'];
  const c = opts[await buttons(opts)];
  if (c === 'もういちど') return toStage(stage);
  if (c === 'たおれた ところに もどる') return goMap(null, 'map');
  if (c === 'ステージの 前に もどる') return goMap(stage);
  me.pos = { a: area, x: VILLAGE[0], y: VILLAGE[1], v: 1, t: TOWN.innFront }; store(); return goMap();
}

// ---------- ストーリー（エリアごとに1章） ----------
const LN = D.langName;
const CH = [
  { goal: '村の人 3人と 話す',
    intro: [[null, '', 'むかし、ことばの国には「ことばの石」が あった。'], ['aiai', 'まおうアイアイ', 'この石は いただく！　ことばなんて ぜんぶ きえてしまえ！'], [null, '', '石は 6つに われて、まものたちの 手に わたった。国じゅうの ことばが すこしずつ きえていく…'], ['megane', 'メガネザル', `カエル、たいへん！　村の みんなの ${LN}が きえかけてる！`], ['megane', 'メガネザル', 'もぐらの 畑の ことばも きえたって。まずは 村の みんなに 話を きいてみよう！']],
    npc: { mogura: ['もぐら', '畑の ことばが きえちゃった…。この ことば、おぼえてる？', 'そうそう！　ありがとう。かけらは サボテンが もっていったよ。'], inu: ['いぬ', '宿屋の かんばんの 字が うすくなってるんだ。これ、なんて意味だっけ？', 'たすかった！　つかれたら いつでも 休みに おいで。'], kawauso: ['カワウソ', 'ずかんの ページが まっしろに…。この ことばの 意味は？', 'もどった！　あつめた カードは ずかんで 見られるよ。'] },
    end: [['saboten', 'サボテン', 'うう…　この かけらは かえすよ…'], [null, '', 'ことばの石の かけら（1つめ）を 取りもどした！'], ['mogura', 'もぐら', '畑の ことばが もどってきた！　ありがとう、カエル！'], ['megane', 'メガネザル', 'つぎは 東の ささやきの森だね。']] },
  { goal: 'イチ・ニッ・サン・シーに 話しかける',
    intro: [[null, '', 'ささやきの森。木が ざわざわと ささやいている。'], ['megane', 'メガネザル', 'この森は イチ・ニッ・サン・シーの 4人が 道を まよわせてる。話しかけてみよう。']],
    npc: { yonin: ['イチ・ニッ・サン・シー', 'イチ「この ことばが わかったら」ニッ「通して」サン「あげる」シー「よ！」', 'イチ「まいった！」ニッ「森の おくに」サン「エンペラータマリンが」シー「いるよ！」'] },
    end: [['tamarin', 'エンペラータマリン', 'わたしの ひげより りっぱな ことばを 見せられては しかたない…'], [null, '', 'ことばの石の かけら（2つめ）を 取りもどした！'], ['megane', 'メガネザル', 'つぎは こだまの洞窟。声が きえる ふしぎな 場所だよ。']] },
  { goal: 'からすと とりに 話しかける',
    intro: [[null, '', 'こだまの洞窟。…しーん。声が ひびかない。'], ['megane', 'メガネザル', 'からすが 洞窟の 声を うばっているんだって。'], ['megane', 'メガネザル', '奥で とりが つかまってるらしい。たすけに いこう。']],
    npc: { karasu: ['からす', 'カァ！　声は もらった。とりかえしたければ、この ことばを 言ってみな！', 'カァ…　しかたない。とりは 奥に いるよ。'], tori: ['とり', 'たすけて！　ここから 出る ことばを わすれちゃった…。これ、なんだっけ？', 'ありがとう！　ボスの ワニを たおしたら、ぼくも なかまに なるね。'] },
    end: [['wani', 'ワニ', 'ガブ…　ことばは 食べても おなかが ふくれなかった…'], [null, '', 'ことばの石の かけら（3つめ）を 取りもどした！　洞窟に 声が もどった。'], ['tori', 'とり', 'ぼくも いっしょに 行く！　ヒントの 力を つかってね。'], [null, '', 'とりが なかまに なった！']] },
  { goal: 'しろい3人に 話しかける',
    intro: [[null, '', 'こおりの山。ふぶきの 中に、こおりついた 屋台が ある。'], ['megane', 'メガネザル', 'この屋台…　くまきの 屋台だ！'], ['megane', 'メガネザル', 'くまきは ことばを なくして、山の 上で こおってしまったらしい。']],
    npc: { shiro: ['しろい3人', 'わたしたちも ことばが さむくて ちぢんでいるの。これ、あたためて くれる？', 'ぽかぽか…。くまきは 山の いちばん 上に いるわ。'] },
    end: [['kumaki', 'くまき', '…はっ！　おれは いったい…？'], [null, '', 'くまきの こおりが とけた！　ことばの石の かけら（4つめ）を 取りもどした！'], ['kumaki', 'くまき', 'ありがとな。また 屋台を ひらくから、食べに きてくれよ！']] },
  { goal: '貝に とじこもった 3人に 話しかける',
    intro: [[null, '', 'さざなみの海辺。まおうの城は 海の むこうだ。'], ['megane', 'メガネザル', 'えびも かにも かいかむりも、こわくて 貝に とじこもってるみたい。'], ['tori', 'とり', '話しかけて、出てきて もらおう。']],
    npc: { ebi: ['えび', 'こわいよう…。この ことばを 言えたら 出ていく。', 'ぴょん！　ありがとう。'], kani: ['かに', 'チョキ…。これ、なんて 意味だ？', 'チョキチョキ！　出られた！'], kaika: ['かいかむり', 'わたしの 貝は かたいわよ。この ことばで あけて ごらん。', 'あら、ひらいた。サメが 船を もっているわ。'] },
    end: [['same', 'サメ', 'まけたよ。おれの 船に のりな。城まで つれてってやる。'], [null, '', 'ことばの石の かけら（5つめ）を 取りもどした！'], ['megane', 'メガネザル', 'いよいよ まおうの城だ。']] },
  { goal: '城の 門の 忍者に 話しかける',
    intro: [[null, '', 'まおうの城。くらい 空に いなずまが はしる。'], ['megane', 'メガネザル', 'さいごの かけらは まおうアイアイが もっている。'], ['tori', 'とり', '門に 忍者が いるよ。']],
    npc: { ninja: ['忍者', '…この 門を 通りたくば、この ことばを 見やぶれ。', '…見事。通るがよい。'] },
    end: [['aiai', 'まおうアイアイ', 'なぜだ…　なぜ おまえは ことばを すてない…'], ['aiai', 'まおうアイアイ', 'わたしは むかし、ことばを まちがえて わらわれた。だから ことばなんて きらいだった…'], ['megane', 'メガネザル', 'まちがえても いいんだよ。カエルだって たくさん まちがえて ここまで きたんだから。'], ['aiai', 'まおうアイアイ', '…まちがえても、いいのか…'], [null, '', 'ことばの石の かけらが 6つ そろった！　石が ひかり、国じゅうに ことばが もどっていく。'], ['aiai', 'アイアイ', `…わたしも、もういちど ${LN}を まなんでみるよ。`], [null, '', 'ことばの冒険　おしまい。'], [null, '', 'せかいの石碑で 世界レベルを かえると、べつの ことばで 冒険を つづけられるよ。']] }
];
const SPEAK_NAME = { hero: 'カエル', megane: 'メガネザル', tori: 'とり' };
const ST = () => { const s = me.story = me.story || {}; s.intro = s.intro || {}; s.talk = s.talk || {}; s.end = s.end || {}; return s; };
const npcIds = a => Object.keys((CH[a] || {}).npc || {});
const talked = (a, id) => !!ST().talk[a + '-' + id];
const talkDone = a => npcIds(a).every(id => talked(a, id));
function talkSet(id) {
  scene = 'talk'; clearOv(); parts.length = 0; amb.length = 0; hero.vis = true; hero.dx = 0; hero.dy = 0;
  if (id && SPR[id] && !SPEAK_NAME[id]) { foe.id = id; [foe.s, foe.w] = SPR[id]; foe.sc = 1; foe.boss = false; foe.vis = true; foe.a = 1; foe.dx = 0; foe.max = 0; }
  else if (!id) foe.vis = false;
}
async function cutscene(lines) {
  talkSet(null);
  for (const [id, name, text] of lines) {
    if (id && !SPEAK_NAME[id]) talkSet(id);
    await say(name ? `<b>${esc(name)}</b>「${text}」` : text);
    await buttons(['▶ つぎへ']);
  }
}
// エリアに はじめて 来たとき
async function storyIntro() {
  if (!CH[area] || ST().intro[area] || !stagesIn(area).length) return false;
  ST().intro[area] = 1; store();
  await cutscene(CH[area].intro);
  renderMap(); return true;
}
// エリアの ボスを はじめて たおしたとき
async function storyEnd() {
  if (!CH[area] || ST().end[area] || stagesIn(area).at(-1) !== stage) return;
  ST().end[area] = 1; store();
  await cutscene(CH[area].end);
  scene = 'battle'; foe.vis = false;
}
// 村の人と 話す（学んでいる ことばの 問題に 答える）
async function askTalk(id) {
  const nm = CH[area].npc[id][0], done = talked(area, id);
  msgEl.innerHTML = `<b>${esc(nm)}</b>が いる。${done ? '' : '<span class="tr">こまっている みたい…</span>'}`;
  return (await buttons(['話しかける', 'やめる'])) === 0;
}
async function talkNpc(id) {
  const a = area, ch = CH[a], [name, line, thanks] = ch.npc[id];
  talkSet(id);
  if (talked(a, id)) { await say(`<b>${esc(name)}</b>「${thanks}」`); await buttons(['▶ もどる']); return renderMap(); }
  if (ch.order) {
    const ids = npcIds(a), k = ids.indexOf(id), need = ids.findIndex(x => !talked(a, x));
    if (k !== need) {
      sfx('miss'); await say(`<b>${esc(name)}</b>「ぼくは ${k + 1}ばん。じゅんばんが ちがうよ！」<span class="tr">みちが ぐるぐる まわった…　イチから やりなおし。</span>`);
      ids.forEach(x => delete ST().talk[a + '-' + x]); store(); await buttons(['▶ もどる']); return renderMap();
    }
  }
  await say(`<b>${esc(name)}</b>「${line}」`); await sleep(500);
  const pool = playPool(a);
  const ok = await quizWord(reviewPick(pool.length ? pool : STAGES[0]), 0);
  if (!ok) { await say(`<b>${esc(name)}</b>「うーん、ちがうみたい。また 話しかけてね。」`); await buttons(['▶ もどる']); return renderMap(); }
  sfx('card'); ST().talk[a + '-' + id] = 1; store();
  await say(`<b>${esc(name)}</b>「${thanks}」`); await buttons(['▶ もどる']);
  if (talkDone(a)) { toast('ストーリー：' + ch.goal + '　たっせい！'); checkMissions(); }
  renderMap();
}
// マップの 村人の 場所（道の となりの マス）
const NPCPOS = AREAS.map((_, a) => {
  const g = GRID[a], R = rng(a * 71 + 5), ids = npcIds(a), cand = [], out = {};
  const special = (x, y) => [VILLAGE, WEST, EAST, ...SPOTS].some(([sx, sy]) => Math.abs(sx - x) + Math.abs(sy - y) <= 1);
  for (let y = 1; y < MH - 1; y++) for (let x = 2; x < MW - 2; x++) if (g[y][x] !== 1 && g[y][x] !== 5 && g[y][x] !== 6 && !special(x, y) && !(GATES[a] && Math.abs(GATES[a].x - x) + Math.abs(GATES[a].y - y) <= 2) && !(CHESTS[a] || []).some(c => Math.abs(c.x - x) + Math.abs(c.y - y) <= 1) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => g[y + dy][x + dx] === 1)) cand.push([x, y]);
  const used = [];
  ids.forEach(id => {
    for (let n = 0; n < 200 && cand.length; n++) {
      const c = cand[R() * cand.length | 0];
      if (used.some(([ux, uy]) => Math.abs(ux - c[0]) + Math.abs(uy - c[1]) < 8) && n < 150) continue;
      used.push(c); g[c[1]][c[0]] = 0; out[id] = c; break;
    }
  });
  return out;
});
const npcHere = id => !(area === 0 && ROLE[id] && talked(0, id));
const npcAt = (x, y) => scene === 'town' ? (townF(x, y) || {}).k : Object.keys(NPCPOS[area] || {}).find(id => npcHere(id) && NPCPOS[area][id][0] === x && NPCPOS[area][id][1] === y);
function drawNpcs(t) {
  for (const [id, [tx, ty]] of Object.entries(NPCPOS[area] || {})) {
    const sp = SPR[id] && SPR[id][0]; if (!sp || !npcHere(id)) continue;
    const w = sp.width / 2, h = sp.height / 2, x = tx * TS + 8, y = MY + ty * TS + 15;
    cx.fillStyle = '#00000044'; cx.fillRect(x - 5, y, 10, 2);
    cx.drawImage(sp, Math.round(x - w / 2), Math.round(y - h), w, h);
    if (!talked(area, id) && (t / 400 | 0) % 2) { cx.fillStyle = '#000'; cx.fillRect(x - 3, y - h - 10, 7, 9); cx.fillStyle = '#ffd23f'; cx.fillRect(x - 2, y - h - 9, 5, 7); cx.fillStyle = '#000'; cx.fillRect(x, y - h - 8, 1, 3); cx.fillRect(x, y - h - 4, 1, 1); }
  }
}


// ---------- 旅の人（汎用NPC）・ふしぎな門・コレクション ----------
// 旅の人：エリアに 来るたびに 3人、道の 少し 外に 立つ（道を 歩くだけなら ぶつからない）
const FOLK_KINDS = [
  { k: 'kodomo', nm: 'まちの 子ども', ev: 'riddle', hi: 'なぞなぞを 出したくて うずうず している。' },
  { k: 'gakusha', nm: 'ことば学者', ev: 'scholar', hi: 'ぶあつい 本を よんでいる。' },
  { k: 'obaa', nm: 'おばあさん', ev: 'lost', hi: 'なにかを さがしている みたい。' },
  { k: 'shounin', nm: '行商人', ev: 'shop', hi: '大きな にもつを せおっている。' },
  { k: 'gakushi', nm: '旅の 楽師', ev: 'listen', hi: '楽器を ならしている。' },
  { k: 'tabibito', nm: '旅人', ev: 'rumor', hi: 'この あたりの うわさを 知っている みたい。' }
];
// ユーザーの 絵の 旅の人（ときどき まざる。ふだんは 上の 丸い キャラ）
const FOLK_ART = [
  { spr: 't_boy', nm: 'げんきな 男の子', ev: 'riddle', hi: 'こっちに 手を ふっている。' },
  { spr: 't_houki', nm: 'そうじの 人', ev: 'rumor', hi: 'ほうきで 道を はいている。' },
  { spr: 't_pocha', nm: 'のんびり 行商人', ev: 'shop', hi: 'ねころんで 電話を している。' },
  { spr: 't_wao', nm: 'ワオキツネザルの 旅人', ev: 'rumor', hi: 'しっぽを ゆらして あたりを 見ている。' },
  { spr: 't_sakana', nm: 'さかな売りの 鳥', ev: 'shop', hi: 'とれたての 魚を もっている。' },
  { spr: 't_cheeta', nm: 'チーター', ev: 'listen', hi: '耳を ぴんと 立てている。' },
  { spr: 't_hari', nm: 'ハリネズミ', ev: 'lost', hi: 'きょろきょろ なにかを さがしている。' },
  { spr: 't_pug', nm: 'パグ', ev: 'riddle', hi: 'しっぽを ふって まっている。' },
  { spr: 't_pen', nm: 'ものしりペンギン', ev: 'scholar', hi: 'むずかしい かおで 考えごとを している。' },
  { spr: 't_hamu', nm: 'ハムスター', ev: 'lost', hi: 'ほっぺを ふくらませて こまっている。' }
];
const FOLK_COL = ['#ffd6a5', '#caffbf', '#9bf6ff', '#bdb2ff', '#ffc6ff', '#fdffb6', '#ffadad'];
// まめの 形の からだ＋役の 小物（ユーザーの 絵ではない、コードで かく 汎用キャラ）
function folkArt(x, k, body) {
  const sm = k === 'kodomo';
  x.save(); if (sm) { x.translate(11, 25); x.scale(.86, .86); x.translate(-11, -25); }
  const sh = (p, col, o = .8, lw = 1) => toonShape(x, p, col, o, lw);
  if (k === 'shounin') sh(rrP(2, 11, 9, 11, 3), '#a0612b');                       // せなかの にもつ
  if (k === 'obaa') { x.strokeStyle = INK; x.lineWidth = 1.6; x.lineCap = 'round'; x.beginPath(); x.moveTo(18.5, 25); x.lineTo(18.5, 13); x.quadraticCurveTo(18.5, 10.5, 16.5, 11); x.stroke(); x.strokeStyle = '#a0612b'; x.lineWidth = .8; x.stroke(); x.lineCap = 'butt'; }
  if (k === 'tabibito') { x.strokeStyle = INK; x.lineWidth = 1.6; x.lineCap = 'round'; x.beginPath(); x.moveTo(19, 25.5); x.lineTo(19.5, 9); x.stroke(); x.strokeStyle = '#c48a52'; x.lineWidth = .8; x.stroke(); x.lineCap = 'butt'; }
  if (k === 'kodomo') { x.strokeStyle = INK; x.lineWidth = .5; x.beginPath(); x.moveTo(16, 18); x.quadraticCurveTo(20, 12, 19, 6); x.stroke(); sh(P(c => c.ellipse(19, 4.5, 3, 3.6, 0, 0, 7)), '#ff6b8a', .6, .9); }
  sh(P(c => { c.ellipse(8.3, 24.6, 2.4, 1.4, 0, 0, 7); }), shade(body, -60), .4, .8); sh(P(c => { c.ellipse(13.7, 24.6, 2.4, 1.4, 0, 0, 7); }), shade(body, -60), .4, .8);
  sh(P(c => c.ellipse(11, 17.5, 6.6, 7, 0, 0, 7)), body, 1, 1.1);                    // からだ
  if (k === 'obaa') sh(P(c => { c.moveTo(4.6, 19); c.quadraticCurveTo(11, 23.5, 17.4, 19); c.lineTo(17.2, 21.5); c.quadraticCurveTo(11, 25.5, 4.8, 21.5); c.closePath(); }), '#9b6fc4', .3, .8);
  if (k === 'tabibito') sh(P(c => { c.moveTo(5, 19.6); c.quadraticCurveTo(11, 22.5, 17, 19.6); c.lineTo(16.6, 21.6); c.quadraticCurveTo(11, 24.4, 5.4, 21.6); c.closePath(); }), '#e8505b', .3, .8);
  // かお
  x.fillStyle = INK; x.beginPath(); x.arc(8.8, 16.2, .9, 0, 7); x.arc(13.2, 16.2, .9, 0, 7); x.fill();
  x.fillStyle = '#ff8fa366'; x.beginPath(); x.ellipse(7, 18.4, 1.4, .8, 0, 0, 7); x.ellipse(15, 18.4, 1.4, .8, 0, 0, 7); x.fill();
  x.strokeStyle = INK; x.lineWidth = .6; x.beginPath(); x.arc(11, 17.8, 1.1, .3, Math.PI - .3); x.stroke();
  if (k === 'gakusha') { x.strokeStyle = INK; x.lineWidth = .7; x.beginPath(); x.arc(8.8, 16.2, 2, 0, 7); x.moveTo(15.2, 16.2); x.arc(13.2, 16.2, 2, 0, 7); x.moveTo(10.8, 16.2); x.lineTo(11.2, 16.2); x.stroke(); sh(rrP(14, 19, 6, 5, 1), '#4fa3e8', .4, .8); x.fillStyle = '#fff'; x.fillRect(14.8, 20, .6, 3); sh(P(c => { c.moveTo(7, 11.5); c.quadraticCurveTo(11, 8.5, 15, 11.5); c.quadraticCurveTo(11, 10.5, 7, 11.5); }), '#eee', .2, .7); }
  if (k === 'obaa') sh(circleP(11, 9.6, 2.8), '#d9d4e3', .5, .9);
  if (k === 'kodomo') { sh(P(c => { c.moveTo(4.6, 13); c.quadraticCurveTo(11, 4.5, 17.4, 13); c.closePath(); }), '#e8505b', .5, .9); sh(rrP(11, 11.6, 8, 1.8, .9), '#c0392b', .3, .7); }
  if (k === 'shounin') { sh(P(c => { c.moveTo(5.2, 12.6); c.quadraticCurveTo(11, 6, 16.8, 12.6); c.closePath(); }), '#6ab04c', .5, .9); x.fillStyle = '#fff'; x.beginPath(); x.arc(11, 9.6, .9, 0, 7); x.fill(); }
  if (k === 'gakushi') { sh(P(c => { c.moveTo(3.5, 12.5); c.quadraticCurveTo(11, 5, 18.5, 12.5); c.closePath(); }), '#9b6fc4', .5, .9); sh(P(c => { c.moveTo(14, 9); c.quadraticCurveTo(20, 3, 21, 1.5); c.quadraticCurveTo(18, 7, 14.8, 10); c.closePath(); }), '#ffd23f', .2, .7); sh(P(c => c.ellipse(16.5, 21, 3, 2.4, -.5, 0, 7)), '#f0a050', .4, .8); x.strokeStyle = INK; x.lineWidth = .8; x.beginPath(); x.moveTo(18, 19.5); x.lineTo(21, 15.5); x.stroke(); }
  if (k === 'tabibito') { sh(P(c => c.ellipse(11, 11.8, 9, 2.2, 0, 0, 7)), '#a0612b', .5, .9); sh(P(c => { c.moveTo(6.6, 11.6); c.quadraticCurveTo(7, 5.5, 11, 5.5); c.quadraticCurveTo(15, 5.5, 15.4, 11.6); c.closePath(); }), '#c48a52', .3, .9); }
  x.restore();
}
const FOLK_SPR = {};
function folkSpr(k, ci) { const key = k + ci; if (!FOLK_SPR[key]) { const [c, x] = mkHi(24, 28); folkArt(x, k, FOLK_COL[ci % FOLK_COL.length]); FOLK_SPR[key] = c; } return FOLK_SPR[key]; }
const roadDist = (g, x, y) => { let d = 9; for (let yy = y - 2; yy <= y + 2; yy++) for (let xx = x - 2; xx <= x + 2; xx++) if ((g[yy] || [])[xx] === 1) d = Math.min(d, Math.abs(xx - x) + Math.abs(yy - y)); return d; };
// 歩いて 行ける マス（門・宝箱・村人の ところで 止まる）
function reachSet(a) {
  const g = GRID[a], stop = new Set([...Object.values(NPCPOS[a] || {}), ...(CHESTS[a] || []).map(c => [c.x, c.y])].map(p => p.join())), seen = new Set([VILLAGE.join()]), q = [VILLAGE];
  while (q.length) { const [x, y] = q.shift(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, k = nx + ',' + ny, t = (g[ny] || [])[nx]; if (t == null || seen.has(k) || t === 2 || t === 4 || t === 5 || t === 6) continue; seen.add(k); if (!stop.has(k)) q.push([nx, ny]); } }
  return seen;
}
let folkNow = { a: -1, list: [], t: 0 };
function folkGen(a) {
  const g = GRID[a], rs = reachSet(a), pts = SPOTS.slice(0, Math.max(1, stagesIn(a).length));
  const busy = [VILLAGE, WEST, EAST, ...pts, ...Object.values(NPCPOS[a] || {}), ...(CHESTS[a] || []).map(c => [c.x, c.y]), ...(GATES[a] ? [[GATES[a].x, GATES[a].y], [GATES[a].cx, GATES[a].cy]] : [])];
  const cand = [];
  for (let y = 1; y < MH - 1; y++) for (let x = 1; x < MW - 1; x++) if (g[y][x] === 0 && rs.has(x + ',' + y) && roadDist(g, x, y) === 2 && !busy.some(([bx, by]) => Math.abs(bx - x) + Math.abs(by - y) < 3)) cand.push([x, y]);
  const kinds = shuffle(FOLK_KINDS.slice()), out = [];
  for (let n = 0; n < 300 && out.length < 3 && cand.length; n++) {
    const [x, y] = pick(cand); if (out.some(f => Math.abs(f.x - x) + Math.abs(f.y - y) < 7)) continue;
    // 3人の うち 1人までは ときどき ユーザーの 絵の キャラに する
    const art = !out.some(f => f.spr) && Math.random() < .35 ? pick(FOLK_ART.filter(A => SPR[A.spr])) : null;
    const K = art || kinds[out.length]; out.push({ x, y, k: K.k, spr: K.spr, nm: K.nm, ev: K.ev, hi: K.hi, ci: Math.random() * FOLK_COL.length | 0, done: false, ph: Math.random() * 6 });
  }
  return out;
}
function folkList() {
  const now = Date.now();
  if (folkNow.a !== area || (folkNow.list.every(f => f.done) && now - folkNow.t > 120000)) folkNow = { a: area, list: folkGen(area), t: now };
  return folkNow.list;
}
const folkAt = (x, y) => scene === 'map' ? folkList().find(f => !f.done && f.x === x && f.y === y) : null;
function drawFolk(t) {
  for (const f of folkList()) {
    if (f.done) continue; const x = f.x * TS + 8, y = MY + f.y * TS + 15, bob = Math.abs(Math.sin(t / 420 + f.ph)) * .8;
    cx.fillStyle = '#2b1d3a33'; cx.beginPath(); cx.ellipse(x, y + .5, 5, 1.6, 0, 0, 7); cx.fill();
    const us = f.spr && SPR[f.spr] && SPR[f.spr][0];
    if (us) { const w = us.width / 2, h = us.height / 2; cx.drawImage(us, Math.round(x - w / 2), Math.round(y - h - bob), w, h); }
    else cx.drawImage(folkSpr(f.k, f.ci), x - 12, y - 27 - bob, 24, 28);
    if ((t / 500 + f.ph | 0) % 3 === 0) { cx.fillStyle = INK; cx.font = '900 7px "M PLUS Rounded 1c", sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('…', x + 7, y - 24); }
  }
}
// おばあさんの おとしもの（学んでいる ことばの 名前で 言う）
const LOST = [
  { j: 'めがね', n: { ko: '안경', en: 'glasses', zh: '眼镜', fr: 'lunettes', it: 'occhiali' } },
  { j: 'かぎ', n: { ko: '열쇠', en: 'key', zh: '钥匙', fr: 'clé', it: 'chiave' } },
  { j: 'ぼうし', n: { ko: '모자', en: 'hat', zh: '帽子', fr: 'chapeau', it: 'cappello' } },
  { j: 'かさ', n: { ko: '우산', en: 'umbrella', zh: '雨伞', fr: 'parapluie', it: 'ombrello' } },
  { j: 'さいふ', n: { ko: '지갑', en: 'wallet', zh: '钱包', fr: 'portefeuille', it: 'portafoglio' } },
  { j: 'てぶくろ', n: { ko: '장갑', en: 'gloves', zh: '手套', fr: 'gants', it: 'guanti' } },
  { j: 'とけい', n: { ko: '시계', en: 'watch', zh: '手表', fr: 'montre', it: 'orologio' } },
  { j: 'かばん', n: { ko: '가방', en: 'bag', zh: '包', fr: 'sac', it: 'borsa' } }
];
async function folkTalk(f) {
  const a = area, nm = esc(f.nm);
  msgEl.innerHTML = `<b>${nm}</b>が いる。<span class="tr">${esc(f.hi)}</span>`;
  if ((await buttons(['話しかける', 'やめる'])) !== 0) { sfx('sel'); return renderMap(true); }
  const pool = playPool(a), w = reviewPick(pool.length ? pool : STAGES[0]);
  let ok = false, gift = '';
  const coin = n => { me.coins = (me.coins || 0) + n; return `コイン +${n}`; };
  if (f.ev === 'riddle') {
    await say(`<b>${nm}</b>「ねえねえ、なぞなぞ だよ！　わかるかな？」`); await sleep(400);
    ok = await quizWord(w, 0); if (ok) gift = coin(3 + Math.round(effA(a) * 2));
  } else if (f.ev === 'scholar') {
    await say(`<b>${nm}</b>「ふむ。きみ、この ことばは 知っているかね？」`); await sleep(400);
    ok = await quizWord(w, w.s && !w.free ? 3 : 1);
    if (ok) { gift = coin(2) + '・けいけんち +' + (6 + a * 2); await gainExp(6 + a * 2); }
  } else if (f.ev === 'lost') {
    const L = pick(LOST), ch = shuffle([L, ...shuffle(LOST.filter(o => o !== L)).slice(0, 3)]);
    speak(L.n[D.lang] || L.n.en);
    await say(`<b>${nm}</b>「「${ko(L.n[D.lang] || L.n.en)}」を おとして しまってねえ…」<span class="tr">なにを おとしたのかな？</span>`);
    const i = await buttons(ch.map(o => o.j), 'row'); ok = ch[i] === L;
    if (ok) { me.items.yaku += 1; gift = 'やくそう ×1・' + coin(2); await say(`あたりを さがすと、${L.j}が 見つかった！`); await sleep(300); }
    else await say(`<b>${nm}</b>「ちがう ちがう、「${ko(L.n[D.lang] || L.n.en)}」は「${L.j}」の ことよ。」`);
  } else if (f.ev === 'shop') {
    const price = 14 + Math.round(effA(a) * 3);
    await say(`<b>${nm}</b>「ひかりの石、コイン ${price}まい だよ。クイズに こたえられたら はんがくに するよ！」`); await sleep(400);
    ok = await quizWord(w, 1); const p = ok ? Math.ceil(price / 2) : price;
    const can = (me.coins || 0) >= p;
    await say(`<b>${nm}</b>「${ok ? 'おみごと！ はんがくの ' : ''}コイン ${p}まい。どうする？」${can ? '' : '<span class="tr">コインが たりない…</span>'}`);
    const i = await buttons(can ? [`買う（コイン ${p}）`, 'やめる'] : ['やめる'], 'row');
    if (can && i === 0) { me.coins -= p; me.items.ishi += 1; gift = 'ひかりの石 ×1'; sfx('card'); }
  } else if (f.ev === 'listen') {
    await say(`<b>${nm}</b>「わたしの うたう ことば、なんの 意味か わかるかい？」`); await sleep(400);
    ok = await quizWord(w, me.tts ? 2 : 0); if (ok) { gift = coin(3); if (Math.random() < .4) { me.items.yaku += 1; gift += '・やくそう ×1'; } }
  } else {
    const G = GATES[a], R = G && gateRule(a);
    await say(`<b>${nm}</b>「${G && !gateOpen(a) ? `この あたりに ふしぎな 門が あるそうだ。${esc(R.t)}と ひらくらしい。` : (CHESTS[a] || []).some((c, i) => c.hidden && !chestOpen(a, i)) ? '木の あいだに すきまが ある、という うわさだよ。' : 'この エリアの ひみつは もう 知っている みたいだね。'}」`); await sleep(500);
    await say(`<b>${nm}</b>「ついでに ひとつ。これは わかるかな？」`); await sleep(300);
    ok = await quizWord(w, 0); if (ok) gift = coin(2);
  }
  f.done = true;
  if (ok) { sfx('card'); me.folkA = me.folkA || {}; me.folkA[a] = (me.folkA[a] || 0) + 1; me.cnt.folk = (me.cnt.folk || 0) + 1; }
  store(); hud();
  if (ok || gift) await say(`<b>${nm}</b>「ありがとう！　たすかったよ。」${gift ? `<span class="tr">${gift}</span>` : ''}`);
  else if (f.ev !== 'lost') await say(`<b>${nm}</b>「「${ko(w.w)}」は「${esc(w.m)}」だよ。また どこかで 会おう。」`);
  await buttons(['▶ もどる']); checkMissions(); renderMap(true);
}
// ふしぎな門：道 → 門(6) → 小さな 広場 → コレクションの 宝箱。条件を みたすと ひらく
function placeGate(g, a, R) {
  const pts = SPOTS.slice(0, Math.max(1, stagesIn(a).length)), N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const special = (x, y) => [VILLAGE, WEST, EAST, ...pts, ...(CHESTS[a] || []).map(c => [c.x, c.y])].some(([sx, sy]) => Math.abs(sx - x) + Math.abs(sy - y) <= 2);
  for (let n = 0; n < 800; n++) {
    const ox = 2 + (R() * (MW - 4) | 0), oy = 2 + (R() * (MH - 4) | 0); if (g[oy][ox] !== 1) continue;
    const [dx, dy] = N4[R() * 4 | 0], lx = -dy, ly = dx, at = (d, l) => [ox + dx * d + lx * l, oy + dy * d + ly * l];
    const gate = at(1, 0), room = [], ring = [];
    for (let d = 2; d <= 3; d++) for (let l = -1; l <= 1; l++) room.push(at(d, l));
    for (let l = -2; l <= 2; l++) ring.push(at(4, l));
    for (let d = 1; d <= 3; d++) for (const l of d === 1 ? [-2, -1, 1, 2] : [-2, 2]) ring.push(at(d, l));
    const inner = ([x, y]) => x >= 1 && y >= 1 && x < MW - 1 && y < MH - 1, inb = ([x, y]) => x >= 0 && y >= 0 && x < MW && y < MH;
    if (![gate, ...room].every(inner) || !ring.every(inb)) continue;
    if ([gate, ...room, ...ring].some(([x, y]) => g[y][x] === 1 || g[y][x] === 5 || special(x, y))) continue;
    g[gate[1]][gate[0]] = 6; room.forEach(([x, y]) => g[y][x] = 0); ring.forEach(([x, y]) => g[y][x] = 2);
    const [cxp, cyp] = at(3, 0);
    return { x: gate[0], y: gate[1], cx: cxp, cy: cyp };
  }
  return null;
}
const gateOpen = a => !!(me.gate && me.gate[a]);
function gateRule(a) {
  const ss = stagesIn(a), k = Math.min(3, ss.length);
  if (a % 3 === 0) return { t: `この エリアの ステージを ${k}つ クリアする`, v: () => ss.filter(s => save.cleared[s] > 0).length, n: k };
  if (a % 3 === 1) return { t: 'この エリアで 旅の人の おねがいを 3回 かなえる', v: () => (me.folkA || {})[a] || 0, n: 3 };
  const n = Math.min(MISSIONS.length, 2 + (a / 3 | 0) * 2);
  return { t: `ミッションを ${n}こ たっせいする`, v: () => Object.values(me.mis || {}).filter(v => v === 'done' || v === 'got').length, n };
}
const gateOk = a => { const r = gateRule(a); return r.v() >= r.n; };
const COLLECT = [['ほしの かけら', '#ffe066'], ['にじいろの はね', '#ff8fb8'], ['ふるい ちず', '#e8c48a'], ['こだまの 貝がら', '#8fd3ff'], ['もりの どんぐり', '#c97f3c'], ['ゆきの けっしょう', '#dff3ff'], ['うみの ガラス', '#5fd0c0'], ['おしろの メダル', '#ffd23f'], ['ことばの たね', '#7bd389'], ['つきの いし', '#b3a6d6'], ['ひだまりの 花', '#ffb347'], ['よぞらの ビーズ', '#6a7cff']];
const collName = a => COLLECT[a % COLLECT.length][0] + (a >= COLLECT.length ? ` その${(a / COLLECT.length | 0) + 1}` : '');
const collHave = a => !!(me.coll && me.coll[a]);
const collAt = (x, y) => scene === 'map' && GATES[area] && GATES[area].cx === x && GATES[area].cy === y;
async function gateBump() {
  const a = area, r = gateRule(a); walkQueue = []; held = null;
  if (gateOpen(a)) return true;
  if (r.v() < r.n) { sfx('miss'); await say(`ふしぎな 門だ。かたく とじている。<span class="tr">ひらく じょうけん：${esc(r.t)}（いま ${Math.min(r.v(), r.n)}/${r.n}）</span>`); renderMap(true); return false; }
  me.gate = me.gate || {}; me.gate[a] = 1; me.cnt.gate = (me.cnt.gate || 0) + 1; store(); sfx('win');
  await say(`ふしぎな 門が しずかに ひらいた！<span class="tr">${esc(r.t)}　たっせい</span>`); checkMissions(); renderMap(true); return false;
}
async function openColl() {
  const a = area; walkQueue = []; held = null;
  if (collHave(a)) { await say(`からっぽの 宝箱だ。（「${esc(collName(a))}」は もう もっている）`); renderMap(true); return; }
  await say('きらきら ひかる 宝箱だ！　ことばの かぎが かかっている。'); await sleep(400);
  const pool = playPool(a), w = reviewPick(pool.length ? pool : STAGES[0]);
  const ok = await quizWord(w, w.s && !w.free ? 3 : 1);
  if (!ok) { await say('かぎが あかない…　また ちょうせんしてね。'); await buttons(['マップにもどる']); return renderMap(); }
  me.coll = me.coll || {}; me.coll[a] = 1; const coins = Math.round(40 + effA(a) * 15); me.coins = (me.coins || 0) + coins; me.items.ishi += 1; sfx('win');
  store(); hud(); await say(`コレクション「${esc(collName(a))}」を 手に いれた！<span class="tr">コイン ${coins}・ひかりの石 ×1　（コレクション ${Object.keys(me.coll).length}こ め）</span>`);
  checkMissions(); await buttons(['マップにもどる']); renderMap();
}
function drawGate(t) {
  const G = GATES[area]; if (!G) return;
  const x = G.x * TS, y = MY + G.y * TS, op = gateOpen(area);
  if (!op && gateOk(area)) { const k = .5 + Math.sin(t / 250) * .5, gr = cx.createRadialGradient(x + 8, y + 8, 1, x + 8, y + 8, 14); gr.addColorStop(0, `rgba(255,224,102,${.6 * k})`); gr.addColorStop(1, 'rgba(255,224,102,0)'); cx.fillStyle = gr; cx.fillRect(x - 6, y - 6, 28, 28); }
  toonShape(cx, rrP(x + 1, y - 4, 3.5, 19, 1), '#b3a6d6', .8, .9); toonShape(cx, rrP(x + 11.5, y - 4, 3.5, 19, 1), '#b3a6d6', .8, .9);
  toonShape(cx, rrP(x - .5, y - 6, 17, 4, 1.5), '#8a7bb0', .8, .9);
  if (!op) { cx.fillStyle = INK; for (let i = 0; i < 3; i++) cx.fillRect(x + 5.6 + i * 2.2, y - 2, .9, 16); toonShape(cx, rrP(x + 5.5, y + 5, 5, 4.5, 1), '#ffd23f', .4, .7); cx.fillStyle = INK; cx.fillRect(x + 7.6, y + 6.4, .9, 1.8); }
}
function drawColl(t) {
  const G = GATES[area]; if (!G) return;
  const x = G.cx * TS + 3, y = MY + G.cy * TS + 5, have = collHave(area), col = COLLECT[area % COLLECT.length][1];
  if (!have) { const gr = cx.createRadialGradient(x + 5, y + 5, 1, x + 5, y + 5, 12); gr.addColorStop(0, col + 'aa'); gr.addColorStop(1, col + '00'); cx.fillStyle = gr; cx.fillRect(x - 7, y - 7, 24, 24); }
  toonShape(cx, rrP(x, y + 1, 10, 9, 2), have ? '#6d5e94' : '#9b6fc4', .6, .9);
  if (!have) { toonShape(cx, rrP(x, y - 1, 10, 4, 2), '#b38ad6', .3, .8); cx.fillStyle = '#ffd23f'; cx.fillRect(x + 4, y + 3, 2, 3); if ((t / 400 | 0) % 2) { cx.fillStyle = '#fff'; cx.fillRect(x + 9, y - 2, 1, 1); cx.fillRect(x - 1, y + 4, 1, 1); } }
}

// ---------- プロローグと チュートリアル（スキップできる） ----------
let tutWait = null;
const U = t => ['megane', 'メガネザル', t];
async function waitSteps(n) { return new Promise(r => tutWait = { n, r }); }
async function tutorial(again) {
  // 1. 歩く
  await cutscene([U('まずは 歩いてみよう。マスを タップするか、やじるしキー・十字ボタンで 動けるよ。')]);
  renderMap(); msgEl.innerHTML = 'チュートリアル：3マス 歩いてみよう。<span class="tr">マスを タップ・やじるしキー・下の 十字ボタン</span>';
  await waitSteps(3); sfx('card');
  // 2. 戦う
  await cutscene([U('じょうず！　草むらを 歩くと、ときどき まものが 出るよ。'), U('れんしゅうしてみよう！')]);
  scene = 'battle'; hero.vis = true; foe.vis = false; clearOv(); hud(); bgm(fieldSong()); fx = {};
  await cutscene([U('まものは ことばの ふだを 持っている。まものが 出ると すぐ 問題が 出るよ。'), U('正しい 意味を えらぶと こうげき！　まちがえたり 時間ぎれだと、まものに こうげきされる。'), U('問題の 上の バーが のこり時間。上の「時間」ボタンで けすことも できるよ。')]);
  scene = 'battle'; foe.vis = false; clearOv();
  const r = await encounter(pick(STAGES[0]), 0, 1, true);
  if (r === false) { hearts = MAXH; mp = MAXM; }
  // 3. そのほか
  await cutscene([U(r === true ? 'やったね！　たおした まものは カードに なるよ。' : 'だいじょうぶ、何度でも ちょうせん できるよ。'),
    U('ボスには、例文の 空欄に 合う カードを 出して たたかう。まものの ことばを おぼえておこう。'),
    U('HPが へると、わたしが MPを つかって じどうで かいふく するよ。まちがえた あとは、なかまが ヒントを くれることも。'),
    U('けいけんちが たまると レベルアップ。村の 店で ぶきや ぼうぐも 買えるよ。'),
    U('村には 宿屋・店・ずかん・ミッションの けいじばん・せかいの石碑（世界レベル）が あるよ。'),
    U('マップで「！」が 出ている 人には 話しかけてね。ストーリーが すすむよ。'),
    U(again ? 'あそびかたは いつでも 村で 見られるよ。' : 'あそびかたは 村で もう一度 見られるよ。さあ、出発だ！')]);
  ST().tut = 1; store();
}
async function prologue() {
  ST().tut = 1; store();
  msgEl.innerHTML = 'はじめての ぼうけん！<span class="tr">プロローグ（お話）と チュートリアル（あそびかた）を 見ますか？</span>';
  const k = await buttons(['見る', 'スキップする']);
  ST().intro[0] = 1; store();
  if (k === 0) { await cutscene(CH[0].intro); await tutorial(); }
  renderMap();
}
// ---------- ① 復習の草むら：まちがえた ことば・しばらく 見ていない ことばが 出やすい ----------
const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
// 単語アプリと おなじ 考え方：まちがえた ことばは すぐ また 出る・正解した ことばは しばらく 出ない（正解が つづくほど 間が あく）
const GAPS = [4, 25, 80, 250, 800];
function noteWord(w, ok) {
  save.rv = save.rv || {}; const r = save.rv[w] || { x: 0 }; const n = save.qn = (save.qn || 0) + 1;
  r.t = today(); r.x = ok ? Math.max(0, r.x - 1) : r.x + 2;
  if (ok) { if (r.last !== n - 1 || r.lw !== w) r.b = Math.min(GAPS.length - 1, Math.max(1, (r.b == null ? 0 : r.b) + 1)); r.due = n + GAPS[r.b]; }
  else { r.b = 0; r.due = n + 3; r.ng = (r.ng || 0) + 1; }
  r.last = n; r.lw = w; save.rv[w] = r;
}
// ステージに 出す ことばを えらぶ：①出す時期が来た まちがえた ことば ②まだ 出ていない ことば ③時期が来た 正解ずみ ④それでも 足りなければ 時期が 近い じゅん
// メインステージ：まだ 出ていない ことばを 中心に（このステージ → エリア → ほかの 開いた ステージ）。復習は 時期が来た ものを 2問まで
function pickMainWords(s, n) {
  const rv = save.rv || {}, qn = save.qn || 0, seen = new Set(), out = [];
  const add = w => { if (w && !seen.has(w.w) && out.length < n) { seen.add(w.w); out.push(w); } };
  const isNew = w => !rv[w.w] && !save.cards[w.w];
  const review = pickStageWords(stagesIn(area).flatMap(x => STAGES[x]).filter(w => { const r = rv[w.w]; return r && r.due != null && r.due <= qn; }), 2);
  const here = shuffle(STAGES[s].slice()), area0 = shuffle(stagesIn(area).flatMap(x => STAGES[x])), all = shuffle(STAGES.slice(0, Math.max(maxOpen(), s) + 2).flat());
  [here, area0, all].forEach(list => list.filter(isNew).forEach(add));
  const newCount = out.length; out.length = Math.min(out.length, n - review.length); review.forEach(add);
  if (out.length < n) pickStageWords(here.concat(area0), n).forEach(add); // 新しい ことばが もう ないとき
  return out.slice(0, Math.max(1, Math.min(n, out.length || newCount)));
}
function pickStageWords(pool, n) {
  const qn = save.qn || 0, rv = save.rv || {}, seen = new Set();
  const uniq = shuffle(pool).filter(w => !seen.has(w.w) && seen.add(w.w));
  const rank = w => { const r = rv[w.w]; if (r && r.rq != null && r.rq <= qn) return .5; if (!r || r.due == null) return r ? 1.5 : 2; if (r.due <= qn) return r.b === 0 ? 0 : 1; return 3 + (r.due - qn) / 1000; };
  return uniq.map(w => [rank(w) + Math.random() * .3, w]).sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]);
}
// 1問だけ えらぶ（草むら・つり・宝箱・村人など）。ステージと 同じ ならび（まちがえた→まだ→時期が来た）で、さっき 出した ことばは さける
// ミニゲーム・宝箱・村人などの 出題はんい：ひらいた ステージの ことば。少ないとき（はじめたばかり）は この エリア全体 → 先の ステージまで 広げる
function playPool(a = area, minN = 20) {
  const ss = stagesIn(a); let p = ss.filter(s => s <= maxOpen()).flatMap(s => STAGES[s]);
  if (p.length < minN) p = ss.flatMap(s => STAGES[s]);
  if (p.length < minN) p = STAGES.slice(0, Math.max(maxOpen() + 1, Math.ceil(minN / PER))).flat();
  return p;
}
function reviewPick(pool) {
  const qn = save.qn || 0, rv = save.rv || {};
  const fresh = pool.filter(w => { const r = rv[w.w]; return !r || r.last == null || qn - r.last >= 6; });
  return pickStageWords(fresh.length ? fresh : pool, 1)[0] || pick(pool);
}
// ---------- ⑤ 毎日の目標と 連続記録 ----------
const DAILY_N = 10;
function dailyHit() {
  const d = today(); if (!me.daily || me.daily.d !== d) me.daily = { d, n: 0, done: 0 };
  me.daily.n++;
  if (me.daily.n >= DAILY_N && !me.daily.done) {
    me.daily.done = 1; const s = me.streak = me.streak || { last: -9, n: 0 };
    s.n = s.last === d - 1 ? s.n + 1 : s.last === d ? s.n : 1; s.last = d; if (s.n >= 7) me.best7 = 1; checkTitles();
    const bonus = 10 + Math.min(s.n, 10) * 2; me.coins = (me.coins || 0) + bonus;
    sfx('lvup'); toast(`きょうの目標 たっせい！　れんぞく ${s.n}日　コイン +${bonus}`); hud();
  }
  store();
}
const dailyText = () => { const d = today(), n = me.daily && me.daily.d === d ? me.daily.n : 0, s = me.streak && me.streak.last >= d - 1 ? me.streak.n : 0; return `きょうの目標：${Math.min(n, DAILY_N)}/${DAILY_N}問 せいかい${n >= DAILY_N ? ' ✔' : ''}　れんぞく ${s}日`; };
// ---------- ⑥ 称号と 頭の かざり ----------
const starCount = () => Object.values(save.cards).filter(c => c.lv >= 2).length;
const TITLES = [
  { id: 'new', t: 'かけだしカエル', acc: '', need: '', ok: () => true },
  { id: 'mina', t: 'ことばの見習い', acc: 'leaf', need: 'カードを 10枚', ok: () => Object.keys(save.cards).length >= 10 },
  { id: 'mono', t: '物知りカエル', acc: 'ribbon', need: '★カードを 30枚', ok: () => starCount() >= 30 },
  { id: 'hunt', t: 'ことばハンター', acc: 'hat', need: 'カードを 60枚', ok: () => Object.keys(save.cards).length >= 60 },
  { id: 'boss', t: 'ボスキラー', acc: 'band', need: 'ボス・つよい まものを 12体', ok: () => (me.cnt.boss || 0) >= 12 },
  { id: 'daily', t: 'まいにちカエル', acc: 'star', need: '7日 れんぞくで きょうの目標', ok: () => !!me.best7 },
  { id: 'hero', t: 'ことばの勇者', acc: 'crown', need: 'まおうアイアイを たおす', ok: () => !!(me.story && me.story.end && me.story.end[5]) }
];
const curTitle = () => TITLES.find(x => x.id === me.title && x.ok()) || TITLES[0];
function checkTitles() {
  me.titles = me.titles || {};
  for (const x of TITLES) if (x.id !== 'new' && x.ok() && !me.titles[x.id]) { me.titles[x.id] = 1; toast(`称号「${x.t}」を 手に入れた！　村の「きがえ」で つけられるよ`); }
  store();
}
function drawAcc(x, top, u) {
  const a = curTitle().acc; if (!a) return;
  const P = (dx, dy, w, h, c) => { cx.fillStyle = c; cx.fillRect(Math.round(x + dx * u), Math.round(top + dy * u), Math.max(1, Math.round(w * u)), Math.max(1, Math.round(h * u))); };
  if (a === 'leaf') { P(0, -5, 1, 3, '#2f6b2a'); P(-3, -7, 4, 2, '#5fd35a'); P(-2, -8, 2, 1, '#8ff08a'); }
  if (a === 'ribbon') { P(-4, -3, 3, 3, '#ff4d6d'); P(1, -3, 3, 3, '#ff4d6d'); P(-1, -2, 2, 2, '#c9184a'); }
  if (a === 'hat') { P(-7, -2, 14, 2, '#d9a441'); P(-4, -6, 8, 4, '#f0c35a'); P(-4, -3, 8, 1, '#c0392b'); }
  if (a === 'band') { P(-6, 1, 12, 2, '#2f6bff'); P(6, 1, 3, 1, '#2f6bff'); P(7, 2, 2, 2, '#2f6bff'); }
  if (a === 'star') { P(-1, -7, 2, 6, '#ffd23f'); P(-3, -5, 6, 2, '#ffd23f'); P(-2, -6, 4, 4, '#ffe680'); }
  if (a === 'crown') { P(-5, -4, 10, 4, '#ffd23f'); P(-5, -6, 2, 2, '#ffd23f'); P(-1, -7, 2, 3, '#ffd23f'); P(3, -6, 2, 2, '#ffd23f'); P(-1, -3, 2, 2, '#ff4d5e'); }
}
async function kigae() {
  checkTitles();
  msgEl.innerHTML = `いまの 称号：${esc(curTitle().t)}<span class="tr">称号を えらぶと、カエルの 頭の かざりも かわるよ。</span>`;
  const list = TITLES.map(x => x.ok() ? `${esc(x.t)}${x.id === curTitle().id ? '（いま）' : ''}` : `？？？<small class="lvinfo">${esc(x.need)}</small>`);
  const k = await buttons(list.concat(['もどる']), 'row lvs');
  if (k < TITLES.length && TITLES[k].ok()) { me.title = TITLES[k].id; store(); hud(); sfx('card'); await say(`称号を「${esc(TITLES[k].t)}」に した！`); await sleep(600); return kigae(); }
  if (k < TITLES.length) { sfx('miss'); return kigae(); }
  return village();
}
// ---------- ② 宝箱と 隠し道 ----------
const LORE = [
  '古い メモ：「ことばの石は、たくさんの 人が 話した ことばで できている」',
  '古い メモ：「森の 4人は、むかし 道案内の 名人だった」',
  '古い メモ：「こだまは、だれかが 聞いてくれる から ひびく」',
  '古い メモ：「くまきの 屋台の ひみつの 味は、おしゃべり」',
  '古い メモ：「サメは 本当は さびしがりや」',
  '古い メモ：「アイアイが さいしょに おぼえた ことばは “ありがとう”」'
];
const chestAt = (x, y) => scene === 'town' ? -1 : (CHESTS[area] || []).findIndex(c => c.x === x && c.y === y);
const chestOpen = (a, i) => !!(me.chest && me.chest[a + '-' + i]);
async function openChest(i) {
  const a = area, c = CHESTS[a][i]; walkQueue = [];
  if (chestOpen(a, i)) { await say('からっぽの 宝箱だ。'); renderMap(true); return; }
  scene = 'map';
  await say(c.hidden ? 'ひみつの 宝箱だ！　ことばの かぎが かかっている。' : '宝箱だ！　ことばの かぎが かかっている。'); await sleep(400);
  const pool = playPool(a);
  const ok = await quizWord(reviewPick(pool.length ? pool : STAGES[0]), 1);
  if (!ok) { await say('かぎが あかない…　また ちょうせんしてね。'); await buttons(['マップにもどる']); return renderMap(); }
  me.chest = me.chest || {}; me.chest[a + '-' + i] = 1; sfx('win');
  if (c.hidden) {
    const coins = Math.round(30 + effA(a) * 15); me.coins = (me.coins || 0) + coins; me.items.ishi += 2; me.items.yaku += 2;
    await say(`宝箱が あいた！　コイン ${coins}・ひかりの石 ×2・やくそう ×2<span class="tr">${esc(LORE[a] || '')}</span>`);
  } else {
    const coins = Math.round(15 + effA(a) * 10); me.coins = (me.coins || 0) + coins; me.items.yaku += 1;
    await say(`宝箱が あいた！　コイン ${coins}・やくそう ×1`);
  }
  store(); hud(); await buttons(['マップにもどる']); renderMap();
}
function placeChests(g, a, R) {
  const pts = SPOTS.slice(0, Math.max(1, stagesIn(a).length));
  const special = (x, y) => [VILLAGE, WEST, EAST, ...pts].some(([sx, sy]) => Math.abs(sx - x) + Math.abs(sy - y) <= 1);
  const inb = (x, y) => x >= 1 && y >= 0 && x < MW - 1 && y < MH;
  const out = [], N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  // ふつうの宝箱：道の となり
  const cand = [];
  for (let y = 0; y < MH; y++) for (let x = 1; x < MW - 1; x++) if (g[y][x] !== 1 && !special(x, y) && N4.some(([dx, dy]) => (g[y + dy] || [])[x + dx] === 1)) cand.push([x, y]);
  if (cand.length) { const [x, y] = cand[R() * cand.length | 0]; g[y][x] = 0; out.push({ x, y }); }
  // ひみつの宝箱：道 → あやしい木(5) → 宝箱。まわりは 木
  for (let n = 0; n < 300; n++) {
    const ox = R() * MW | 0, oy = R() * MH | 0; if (g[oy][ox] !== 1) continue;
    const [dx, dy] = N4[R() * 4 | 0], sx = ox + dx, sy = oy + dy, x = ox + dx * 2, y = oy + dy * 2;
    if (!inb(sx, sy) || !inb(x, y) || g[sy][sx] === 1 || g[y][x] === 1 || special(sx, sy) || special(x, y) || out.some(c => Math.abs(c.x - x) + Math.abs(c.y - y) < 3)) continue;
    const nb = N4.map(([ex, ey]) => [x + ex, y + ey]).filter(([px, py]) => !(px === sx && py === sy));
    if (nb.some(([px, py]) => inb(px, py) && (g[py][px] === 1 || special(px, py)))) continue;
    g[sy][sx] = 5; g[y][x] = 0; nb.forEach(([px, py]) => { if (g[py] && px >= 0 && px < MW) g[py][px] = 2; });
    out.push({ x, y, hidden: true }); break;
  }
  return out;
}
function drawChests(t) {
  (CHESTS[area] || []).forEach((c, i) => {
    const x = c.x * TS + 3, y = MY + c.y * TS + 5, open = chestOpen(area, i);
    cx.fillStyle = '#00000044'; cx.fillRect(x, y + 9, 10, 2);
    cx.fillStyle = '#3a2214'; cx.fillRect(x, y + 2, 10, 8);
    cx.fillStyle = open ? '#5a3a20' : '#a0612b'; cx.fillRect(x + 1, y + 3, 8, 6);
    cx.fillStyle = '#ffd23f'; cx.fillRect(x, y + 5, 10, 1); cx.fillRect(x + 4, y + 4, 2, 3);
    if (open) { cx.fillStyle = '#3a2214'; cx.fillRect(x, y - 2, 10, 3); cx.fillStyle = '#1a1006'; cx.fillRect(x + 1, y + 1, 8, 2); }
    else if (c.hidden && (t / 500 | 0) % 3 === 0) { cx.fillStyle = '#fff'; cx.fillRect(x + 8, y, 1, 1); }
  });
}
// ---------- ④ ボスの 第2形態：後半は ならべかえも まざる ----------
const reorderToks = q => { if (D.lang === 'zh' || !q.s) return null; const t = q.s.replace('＿＿', q.a).split(/\s+/).filter(Boolean); return t.length >= 3 && t.length <= 9 ? t : null; };
async function bossPhase2(E) {
  E.p2 = 1; E.atk = Math.round(E.atk * 1.3);
  sfx('appear'); shakeT = 16; foe.flash = performance.now() + 900;
  await say(`${esc(E.name)}の ようすが かわった！　こうげきが はげしく なった。じゅもんを ばらばらに してくるぞ！`); await sleep(500);
}
// 並べかえ（2か所で 使う）：タップで 下に つなげる・ドラッグで すきな 場所に 入れる／入れかえる・上の カードを タップで もどす
let reorderFlee = false;
async function reorderPick(toks, label, sep, hintText) { return Q(reorderPick0(toks, label, sep, hintText)); }
async function reorderPick0(toks, label, sep, hintText) {
  let pool = shuffle(toks.map((t, k) => ({ t, k }))); if (pool.every((x, k) => x.k === k) && toks.length > 1) pool.reverse();
  const built = [];
  return await new Promise(res => {
    const draw = () => {
      const full = pool.every(p => p.used);
      acts.innerHTML = `<div class="spell ko"><span class="lab">${label}</span><div class="slots">${built.map((x, i) => `<button type="button" class="chip ko" data-i="${i}">${esc(x.t)}</button>`).join('') || '<span class="slothint">ここに ならべる（ドラッグで 入れかえ）</span>'}</div></div><div class="tiles">${pool.map((x, k) => `<button type="button" class="tile ko${x.used ? ' used' : ''}" data-k="${k}"${x.used ? ' disabled aria-hidden="true" tabindex="-1"' : ''}>${esc(x.t)}</button>`).join('')}</div><div class="row"><button type="button" id="okR" class="${full ? 'primary' : ''}"${full ? '' : ' disabled'}>けってい</button><button type="button" id="undo"${built.length ? '' : ' disabled'}>ひとつ もどす</button><button type="button" id="hintR"${mp >= 2 && !fx.forget ? '' : ' disabled'}>${fx.forget ? 'ヒントは わすれさせられた' : 'ヒント（MP2）'}</button><button type="button" id="hintT">訳を見る</button>${reorderFlee ? '<button type="button" id="fleeR">ステージから にげる</button>' : ''}</div>`;
      if ($('fleeR')) $('fleeR').onclick = () => res('flee');
      acts.querySelectorAll('.tile:not(.used)').forEach(b => drag(b, () => add(pool[+b.dataset.k], built.length), idx => add(pool[+b.dataset.k], idx)));
      acts.querySelectorAll('.chip').forEach(b => drag(b, () => { const x = built.splice(+b.dataset.i, 1)[0]; x.used = false; sfx('sel'); draw(); }, idx => { const i = +b.dataset.i, x = built.splice(i, 1)[0]; built.splice(idx > i ? idx - 1 : idx, 0, x); sfx('sel'); draw(); }, () => { const x = built.splice(+b.dataset.i, 1)[0]; x.used = false; draw(); }));
      $('undo').onclick = () => { const x = built.pop(); if (x) x.used = false; draw(); };
      $('okR').onclick = () => { if (pool.every(p => p.used)) res(built.map(x => x.t)); };
      $('hintT').onclick = () => { msgEl.innerHTML = `<span class="tr">${esc(hintText || '')}</span>`; };
      $('hintR').onclick = () => { if (mp < 2 || fx.forget) return; mp -= 2; hud(); sfx('card'); let n = 0; while (n < built.length && built[n].t === toks[n]) n++; built.splice(n).forEach(x => x.used = false); const nx = pool.find(p => !p.used && p.t === toks[n]); if (nx) { nx.used = true; built.push(nx); } draw(); };
    };
    const add = (x, idx) => { if (!x || x.used) return; x.used = true; built.splice(idx, 0, x); sfx('sel'); draw(); };
    // ドラッグ（指でも マウスでも）。うごかさなければ タップ
    const drag = (el, onTap, onDrop, onOut) => {
      el.onpointerdown = e => {
        e.preventDefault(); const sx = e.clientX, sy = e.clientY; let ghost = null, moved = false;
        const mv = ev => {
          if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 6) { moved = true; ghost = el.cloneNode(true); ghost.className += ' ghost'; document.body.append(ghost); el.classList.add('dragging'); }
          if (ghost) { ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px'; mark(ev); }
        };
        const up = ev => {
          removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
          if (ghost) ghost.remove(); el.classList.remove('dragging');
          if (!moved) return onTap();
          const idx = dropIndex(ev); if (idx != null) onDrop(idx); else if (onOut) onOut(); else draw();
        };
        addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
      };
    };
    const dropIndex = ev => {
      const box = acts.querySelector('.spell'), r = box.getBoundingClientRect();
      if (ev.clientX < r.left - 10 || ev.clientX > r.right + 10 || ev.clientY < r.top - 14 || ev.clientY > r.bottom + 14) return null;
      const chips = [...acts.querySelectorAll('.chip')];
      for (let i = 0; i < chips.length; i++) { const c = chips[i].getBoundingClientRect(); if (ev.clientY < c.bottom + 4 && (ev.clientY < c.top - 4 || ev.clientX < c.left + c.width / 2)) return i; }
      return chips.length;
    };
    const mark = ev => { acts.querySelectorAll('.chip').forEach(c => c.classList.remove('insL')); const i = dropIndex(ev), chips = acts.querySelectorAll('.chip'); if (i != null && chips[i]) chips[i].classList.add('insL'); };
    draw();
  });
}
// はじめの 3エリアは 文の 一部分（3〜4語）だけ ならべる
function partToks(toks) {
  if (ura || area >= 3 || toks.length <= 4) return { pre: [], mid: toks, post: [] };
  const n = toks.length >= 7 ? 4 : 3, st = Math.random() * (toks.length - n + 1) | 0;
  return { pre: toks.slice(0, st), mid: toks.slice(st, st + n), post: toks.slice(st + n) };
}
async function reorderOnce(q, toks) {
  const P = partToks(toks), part = P.mid.length < toks.length;
  msgEl.innerHTML = `ボスが じゅもんを ばらばらにした！<span class="tr">${esc(q.t || '正しい じゅんばんに ならべよう')}</span>`;
  const lab = part ? `ならべかえ（＿＿の ところだけ）：${esc(P.pre.join(' '))} ＿＿ ${esc(P.post.join(' '))}` : 'ならべかえ';
  reorderFlee = true; const got0 = await reorderPick(P.mid, lab, ' ', q.t); reorderFlee = false;
  if (got0 === 'flee') return 'flee';
  const got = P.pre.concat(got0, P.post);
  const ans = got.join(' '), ok = ans === toks.join(' ');
  acts.innerHTML = `<div class="spell ko"><span class="lab">ならべかえ</span><span class="built${ok ? ' okk' : ''}">${esc(ans)}</span></div>`;
  return ok;
}
// ---------- ③ ひとっとび ----------
async function flyTo() {
  let open = AREAS.map((A, a) => a).filter(a => a <= areaOf(maxOpen()) && stagesIn(a).length);
  if (open.length > 12) {
    const gs = []; for (let i = 0; i < open.length; i += 6) gs.push(open.slice(i, i + 6));
    msgEl.innerHTML = 'ひとっとび！<span class="tr">どの あたりへ 行く？（6エリアずつ）</span>';
    const g = await buttons(gs.map(x => `エリア ${x[0] + 1}〜${x[x.length - 1] + 1}${x.includes(area) ? '（いま）' : ''}`).concat(['もどる']), 'row lvs');
    if (g === gs.length) return renderMap();
    open = gs[g];
  }
  msgEl.innerHTML = `${party().some(p => p.id === 'tori') ? 'とりに のって' : 'ちずを ひらいて'} ひとっとび！<span class="tr">行きたい エリアの 村へ すぐ 行けるよ。</span>`;
  const k = await buttons(open.map(a => esc(AREAS[a].name) + (a === area ? '（いま）' : '')).concat(['もどる']), 'row lvs');
  if (k === open.length) return renderMap();
  sfx('hop'); area = open[k]; [pos.x, pos.y] = VILLAGE; me.pos = { a: area, x: pos.x, y: pos.y }; store();
  renderMap(); await storyIntro();
}

// ---------- ⑨ エリアごとの BGM ----------
Object.assign(SONGS, {
  field1: { bpm: 120, mel: 'e5 . d5 b4 . a4 b4 . g4 a4 b4 . d5 . e5 - . . g5 . f#5 e5 . d5 b4 . a4 . b4 - - .', bass: 'e2 . b2 . e2 . b2 . c3 . g2 . c3 . g2 . d3 . a2 . d3 . a2 . b2 . f#2 . b2 . . .' },
  field2: { bpm: 100, mel: 'a4 . . c5 b4 . . e4 . . . . a4 . . c5 d5 . . e5 . . d5 c5 b4 - - - . . . .', bass: 'a1 - - - - - - - f1 - - - - - - - d2 - - - - - - - e2 - - - - - - -' },
  field3: { bpm: 130, mel: 'e6 . b5 . g5 . b5 . d6 . a5 . f#5 . a5 . c6 . g5 . e5 . g5 . b5 a5 g5 f#5 e5 - - .', bass: 'e3 . . . b2 . . . d3 . . . a2 . . . c3 . . . g2 . . . b2 . . . e3 . . .' },
  field4: { bpm: 150, mel: 'g5 . e5 . c5 . e5 g5 a5 . g5 . e5 . . . f5 . d5 . b4 . d5 f5 g5 . f5 e5 d5 . c5 .', bass: 'c3 g2 c3 g2 c3 g2 c3 g2 f2 c3 f2 c3 f2 c3 f2 c3 g2 d3 g2 d3 g2 d3 g2 d3 c3 g2 c3 g2 c3 . . .' },
  field5: { bpm: 150, mel: 'd5 . d5 f5 e5 . d5 c#5 d5 . a4 . . . . . d5 . d5 f5 g5 . f5 e5 f5 . e5 . d5 - - .', bass: 'd2 d3 d2 d3 d2 d3 d2 d3 a#1 a#2 a#1 a#2 a#1 a#2 a#1 a#2 g1 g2 g1 g2 g1 g2 g1 g2 a1 a2 a1 a2 a1 a2 a1 a2' },
  map: { bpm: 110, mel: 'c5 . d5 . e5 . g5 . e5 . d5 . c5 . . . a4 . c5 . d5 . e5 . d5 . c5 . a4 - - .', bass: 'c3 . g2 . c3 . g2 . a2 . e2 . a2 . e2 . f2 . c3 . f2 . c3 . g2 . d3 . g2 . . .' },
  fish: { bpm: 90, mel: 'g5 - e5 - c5 - d5 e5 - - - . . . . . a5 - f5 - d5 - e5 f5 - - - . . . . .', bass: 'c3 - - - g2 - - - c3 - - - g2 - - - f2 - - - c3 - - - g2 - - - c3 - - -' }
});
const fieldSong = () => { const th = AREAS[area] ? AREAS[area].th : 0; return th ? 'field' + th : 'field'; };

// ---------- ⑤ ミニゲーム：つり（聞き取り） ----------
async function fishing() {
  scene = 'fish'; clearOv(); parts.length = 0; hero.vis = true; hero.dx = -40; hero.dy = 0; foe.vis = false; hud(); bgm('fish');
  const owned = Object.keys(save.cards).filter(w => byW[w]).map(w => byW[w]);
  const pool = owned.length >= 20 ? owned : owned.concat(playPool(area).filter(w => !save.cards[w.w]));
  await say(`つりざおを かりた！　うきが しずんだら、${me.tts ? '聞こえた' : '出てきた'} ことばの 意味を えらぼう。（5回）`); await buttons(['はじめる']);
  let got = 0, coins = 0;
  for (let i = 0; i < 5; i++) {
    fishState.bite = 0; await say(`${i + 1}回目…　しーん…`); await sleep(700 + Math.random() * 900);
    fishState.bite = 1; sfx('appear'); await say('うきが しずんだ！'); await sleep(400);
    const w = reviewPick(pool), ok = await quizWord(w, me.tts ? 2 : 0);
    fishState.bite = 0;
    if (ok) { const big = save.cards[w.w]?.lv === 2 ? 1 : 0, sz = 10 + (Math.random() * 30 | 0) + big * 15, c = 1 + (sz / 20 | 0); got++; coins += c; sfx('card'); await say(`つれた！　${ko(w.w)}（${esc(w.m)}）の さかな　${sz}cm　コイン +${c}`); me.fishBest = Math.max(me.fishBest || 0, sz); }
    else await say('にげられた…');
    await sleep(700);
  }
  me.coins = (me.coins || 0) + coins; me.cnt.fish = (me.cnt.fish || 0) + got; store(); hud(); sfx('win');
  await say(`${got}ひき つれた！　コイン +${coins}　（いちばん 大きいのは ${me.fishBest || 0}cm）`); await buttons(['村にもどる']);
  hero.dx = 0; return goVil();
}
const fishState = { bite: 0 };
function drawFish(t) {
  const hx = hero.x - 40 + 14, hy = GY - 30, bx = 200, by = 150 + (fishState.bite ? 4 + Math.sin(t / 60) * 2 : Math.sin(t / 400));
  cx.fillStyle = '#3f8fd0'; cx.fillRect(150, 140, W - 150, 40); cx.fillStyle = '#8fd3ff'; for (let i = 0; i < 6; i++) cx.fillRect(160 + ((i * 37 + t / 30) % 150), 146 + (i % 3) * 9, 8, 1);
  cx.fillStyle = '#6b4226'; cx.fillRect(hx, hy - 20, 2, 22);
  cx.strokeStyle = '#ffffffaa'; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(hx + 1, hy - 20); cx.quadraticCurveTo((hx + bx) / 2, hy - 40, bx, by); cx.stroke();
  cx.fillStyle = '#ff4d5e'; cx.fillRect(bx - 2, by - 4, 4, 3); cx.fillStyle = '#fff'; cx.fillRect(bx - 2, by - 1, 4, 2);
}

// ---------- ⑤ ミニゲーム：カードあわせ（宿屋） ----------
// ---------- 修練場：その級の 単語を ひたすら 4択（ときどき 短文）。まちがえた ことばは 正解するまで ときどき 出る、正解した ことばは しばらく 出ない ----------
function dojoPick(last) {
  const qn = save.qn || 0, rv = save.rv || {}, recent = w => { const r = rv[w.w]; return r && r.last != null && qn - r.last < 5; };
  const wrong = WORDS.filter(w => { const r = rv[w.w]; return r && r.b === 0 && r.due != null && r.due <= qn && !recent(w); });
  if (wrong.length && Math.random() < .35) return pick(wrong);
  for (let i = 0; i < 40; i++) { const w = pick(WORDS); const r = rv[w.w]; if (w === last || recent(w)) continue; if (r && r.due != null && r.due > qn && r.b > 0) continue; return w; }
  return pick(WORDS);
}
// 修練場の かかし（村の アイコンを 大きくして 戦闘画面に 立てる。たたくと ゆれる）
let dojoOn = false;
function drawDummy(t) {
  const k = 2.6, now = performance.now(), hit = Math.max(0, (foe.flash || 0) - now) / 300;
  const rot = Math.sin(now / 45) * .18 * hit;
  cx.save(); cx.translate(foe.x, GY); cx.rotate(rot); cx.scale(k, k);
  cx.fillStyle = '#2b1d3a33'; cx.beginPath(); cx.ellipse(0, 0, 7, 1.6, 0, 0, 7); cx.fill();
  cx.translate(-8, -(MY + 15)); drawTownIcon({ x: 0, y: 0, ic: 'dojo' }, t);
  cx.restore();
}
async function shuuren() { dojoOn = true; try { return await shuuren0(); } finally { dojoOn = false; } }
async function shuuren0() {
  scene = 'battle'; area = Math.min(area, AREAS.length - 1); foe.vis = false; foe.max = 0; hero.vis = true; hero.dx = 0; hero.dy = 0; fx = {}; clearOv(); hud(); bgm(fieldSong());
  let n = 0, ok = 0, best = 0, w = null; combo = 0;
  await say('修練場へ ようこそ！　ことばの 4択を どんどん とこう。<span class="tr">まちがえた ことばは また 出てくるよ。やめるときは「やめる」。</span>'); await sleep(500);
  while (true) {
    w = dojoPick(w);
    const r = Math.random(), kind = w.s && !w.free && r < .2 ? 3 : me.tts && r < .3 ? 2 : r < .65 ? 0 : 1;
    const mp0 = mp; // 修練場では MPは かいふく しない（宿屋の かわりに ならないように）
    const res = await quizWord(w, kind); mp = mp0; hud();
    n++; if (res) ok++; best = Math.max(best, combo); store();
    msgEl.innerHTML += `<span class="tr">修練場　${ok} / ${n}問 正解　れんぞく ${combo}（さいこう ${best}）</span>`;
    if (res) { await heroAttack(118); if (combo >= 2) { sfx('card'); comboFx(combo); } await sleep(kind === 3 ? 200 : 400); }
    else { await anim(260, p => hero.dx = -Math.sin(p * Math.PI) * 6); hero.dx = 0; await sleep(300); }
    if (n % 20 === 0) { store(); await say(`${n}問 とけた！　正解 ${ok}問　さいこうの れんぞく ${best}`); await sleep(600); }
  }
}
async function cardMatch() {
  const owned = Object.keys(save.cards).filter(w => byW[w]).map(w => byW[w]);
  let src = owned.length >= 12 ? owned : owned.concat(playPool(area).filter(w => !save.cards[w.w])); if (src.length < 6) src = WORDS.slice(0, 12);
  const six = shuffle(pickStageWords(src, 6));
  const tiles = shuffle(six.flatMap((w, i) => [{ i, t: w.w, ko: 1 }, { i, t: w.m }]));
  let turns = 0, open = [], done = new Set();
  msgEl.innerHTML = 'カードあわせ<span class="tr">ことばと 意味の ペアを 見つけよう。少ない 回数ほど ほうびが ふえる。</span>';
  await Q(new Promise(res => {
    const draw = () => {
      acts.innerHTML = '<div class="mgrid">' + tiles.map((x, k) => `<button type="button" data-k="${k}" class="${done.has(x.i) ? 'good' : ''}"${done.has(x.i) ? ' disabled' : ''}>${done.has(x.i) || open.includes(k) ? `<span class="${x.ko ? 'ko' : ''}">${esc(x.t)}</span>` : '？'}</button>`).join('') + `</div><p class="help">めくった 回数：${turns}</p>`;
      acts.querySelectorAll('.mgrid button').forEach(b => b.onclick = async () => {
        const k = +b.dataset.k; if (open.includes(k) || open.length >= 2) return;
        open.push(k); sfx('sel'); if (tiles[k].ko) speak(tiles[k].t); draw();
        if (open.length === 2) {
          turns++; const [a, c] = open;
          if (tiles[a].i === tiles[c].i) { done.add(tiles[a].i); sfx('card'); noteWord(six[tiles[a].i].w, true); open = []; draw(); if (done.size === six.length) res(); }
          else { await sleep(900); open = []; draw(); }
        }
      });
    };
    draw();
  }));
  me.cnt.match = (me.cnt.match || 0) + 1; const coins = Math.max(2, 12 - turns); me.coins = (me.coins || 0) + coins; store(); hud(); sfx('win');
  await say(`ぜんぶ そろった！　${turns}回で クリア。コイン +${coins}`); await buttons(['村にもどる']);
  return goVil();
}

// ---------- ⑥ クリア後：うらボスと つよさの ほし ----------
let ura = 0;
async function uraBoss() {
  const owned = Object.keys(save.cards).filter(w => byW[w] && !byW[w].free).map(w => byW[w]);
  const words = shuffle(pickStageWords(owned.length >= 8 ? owned : WORDS.filter(w => !w.free), 8));
  if (words.length < 3) { await say('かげの塔の とびらは かたく とざされている…'); await buttons(['村にもどる']); return goVil(); }
  await cutscene([[null, '', 'かげの塔。いちばん 上に、黒い かげが まっている。'], ['aiai', 'かげのアイアイ', 'わたしは アイアイの まよいから 生まれた かげ…　おまえの ことば、ためさせて もらう！']]);
  scene = 'battle'; hero.vis = true; hero.dx = 0; hero.dy = 0; foe.vis = false; amb.length = 0; parts.length = 0; clearOv(); hud(); fx = {}; miss = 0;
  area = 5; ura = 1; const r = await bossFight(words); ura = 0;
  if (r === 'leave') { store(); return village(); }
  if (!r) return defeat(true);
  me.cnt.ura = (me.cnt.ura || 0) + 1; const c = 100 + me.cnt.ura * 20; me.coins = (me.coins || 0) + c; me.items.ishi += 3; store(); hud(); checkTitles();
  await cutscene([['aiai', 'かげのアイアイ', '…みごとだ。おまえの ことばは ほんものだ。'], [null, '', `かげが きえていく。コイン ${c}・ひかりの石 ×3 を 手に入れた！`]]);
  return goVil();
}
async function hardMode() {
  msgEl.innerHTML = `つよさの ほし　いまは ${'★'.repeat(me.hard || 0) || 'なし'}<span class="tr">★が 多いほど まものが 強くなり、けいけんちと コインも ふえる（2しゅうめ・3しゅうめの ような あそびかた）。</span>`;
  const k = await buttons(['なし（ふつう）', '★1　つよさ 1.5ばい', '★2　つよさ 2ばい', '★3　つよさ 2.5ばい', 'もどる'], 'row lvs');
  if (k < 4) { me.hard = k; store(); sfx('card'); await say(k ? `つよさの ほしを ${'★'.repeat(k)} に した。まものが ざわめいている…` : 'ふつうに もどした。'); await sleep(600); }
  return village();
}

// ---------- ⑧ セーブの ひっこし（コードで 別の 端末へ） ----------
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const ub64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function gz(str, de) {
  if (!window.CompressionStream) return de ? new TextDecoder().decode(str) : new TextEncoder().encode(str);
  const cs = de ? new DecompressionStream('gzip') : new CompressionStream('gzip');
  const out = new Response(new Blob([de ? str : new TextEncoder().encode(str)]).stream().pipeThrough(cs));
  return de ? await out.text() : new Uint8Array(await out.arrayBuffer());
}
async function moveSave() {
  msgEl.innerHTML = 'セーブの ひっこし<span class="tr">コードを コピーして、別の 端末の この 画面で 「コードを 読みこむ」に はりつけてね。ぜんぶの 言語の 記録が うつります。</span>';
  const k = await buttons(['コードを 作る', 'コードを 読みこむ', 'もどる']);
  if (k === 2) return title();
  if (k === 0) {
    const all = {}; for (let i = 0; i < localStorage.length; i++) { const key = localStorage.key(i); if (/^wq_/.test(key)) all[key] = localStorage.getItem(key); }
    const code = (window.CompressionStream ? 'WQ1' : 'WQ0') + b64(await gz(JSON.stringify(all)));
    acts.innerHTML = `<textarea class="code" readonly rows="5" aria-label="ひっこしコード">${esc(code)}</textarea><div class="row"><button type="button" id="cCopy">コピー</button><button type="button" id="cBack">もどる</button></div>`;
    $('cCopy').onclick = async () => { try { await navigator.clipboard.writeText(code); msgEl.textContent = 'コピーしました！'; } catch (e) { acts.querySelector('textarea').select(); msgEl.textContent = '自動で コピーできなかったので、コードを 長おしして コピーしてね。'; } };
    await new Promise(r => $('cBack').onclick = r); return moveSave();
  }
  acts.innerHTML = `<textarea class="code" rows="5" placeholder="ここに コードを はりつける" aria-label="ひっこしコード"></textarea><div class="row"><button type="button" id="cGo">読みこむ</button><button type="button" id="cBack">もどる</button></div>`;
  const code = await new Promise(r => { $('cGo').onclick = () => r(acts.querySelector('textarea').value.trim()); $('cBack').onclick = () => r(null); });
  if (!code) return moveSave();
  let data = null;
  try { const raw = ub64(code.slice(3)); data = JSON.parse(code.startsWith('WQ1') ? await gz(raw, true) : new TextDecoder().decode(raw)); } catch (e) {}
  if (!data || typeof data !== 'object' || !Object.keys(data).every(k => /^wq_/.test(k))) { sfx('miss'); await say('コードが 読めなかった…　まちがいが ないか たしかめてね。'); await sleep(900); return moveSave(); }
  msgEl.innerHTML = 'この コードの 記録で、いまの 記録を うわがき しますか？<span class="tr">いまの この 端末の 記録は きえます。</span>';
  const ok = await buttons(['うわがきする', 'やめる']);
  if (ok !== 0) return moveSave();
  Object.keys(localStorage).filter(k => /^wq_/.test(k)).forEach(k => localStorage.removeItem(k));
  Object.entries(data).forEach(([k, v]) => localStorage.setItem(k, v));
  msgEl.textContent = 'ひっこし かんりょう！　よみこみなおします…'; setTimeout(() => location.reload(), 800);
}

// ---------- ⑦ スマホ：スワイプで 歩く・十字ボタンを おしっぱなし ----------
let swipe0 = null;
let swipeT = 0, padTimer = null;
function padHold(b) {
  const d = b.dataset.d.split(',').map(Number);
  b.onpointerdown = e => { e.preventDefault(); if (!WALK()) return; walkQueue = []; holdStart(d); };
  b.onpointerup = b.onpointerleave = b.onpointercancel = () => holdEnd(d);
  b.onclick = null;
}

let walking = false, walkQueue = [];
const STEP_MS = 185;
function stepTo(nx, ny) {
  const dx = nx - pos.x, dy = ny - pos.y; pos.moving = true; pos.t0 = pos.t0 || performance.now();
  const now = performance.now(), t0 = pos.endT && now - pos.endT < 80 ? pos.endT : now; pos.endT = t0 + STEP_MS;
  return new Promise(r => anims.push({ t0, ms: STEP_MS, fn: p => { pos.px = dx * TS * p; pos.py = dy * TS * p; }, r })).then(() => { pos.x = nx; pos.y = ny; pos.px = pos.py = 0; pos.moving = false; setTimeout(() => { if (!pos.moving) pos.t0 = 0; }, 40); if (scene === 'map') me.pos = { a: area, x: nx, y: ny }; if (tutWait && --tutWait.n <= 0) { const r = tutWait.r; tutWait = null; r(); } });
}
// 1マス進む。止まったら（入り口・まもの など）false
async function moveBy(dx, dy) {
  if (scene === 'town') return townMove(dx, dy);
  const nx = pos.x + dx, ny = pos.y + dy;
  if (nx === EAST[0] + 1 && ny === EAST[1]) return changeArea(1);
  if (nx === WEST[0] - 1 && ny === WEST[1]) return changeArea(-1);
  const np = npcAt(nx, ny); if (np) { walkQueue = []; held = null; if (await askTalk(np)) await talkNpc(np); else renderMap(true); return false; }
  const ci = chestAt(nx, ny); if (ci >= 0) { await openChest(ci); return false; }
  const fk = folkAt(nx, ny); if (fk) { walkQueue = []; held = null; await folkTalk(fk); return false; }
  if (collAt(nx, ny)) { await openColl(); return false; }
  const t = tileAt(nx, ny);
  if (t === 6 && !(await gateBump())) return false;
  if (t === 2 || t === 4) { sfx('step'); return false; }
  if (t === 3) rustleAt(nx, ny);
  sfx('step'); await stepTo(nx, ny);
  if (t === 5) { walkQueue = []; sfx('card'); await say('木の あいだに すきまが あった！'); renderMap(true); return false; }
  return arrive();
}
async function changeArea(d) {
  if (d > 0 && !(area < AREAS.length - 1 && areaOf(maxOpen()) > area)) { await say('この先は まだ 行けない。この エリアの ステージを ぜんぶ クリアしよう。'); renderMap(true); return false; }
  if (d > 0 && !talkDone(area)) { await say(`この先へは まだ 行けない。<span class="tr">ストーリー：${esc(CH[area].goal)}</span>`); renderMap(true); return false; }
  if (d < 0 && area === 0) return false;
  area += d; [pos.x, pos.y] = d > 0 ? WEST : EAST; me.pos = { a: area, x: pos.x, y: pos.y }; store(); sfx('hop'); renderMap(); await storyIntro(); return false;
}
// マスに着いたとき
// ステージの マスに いるときだけ「入る」ボタンを 出す。ふういん中かどうかは おしたときに 言う
function enterBtn() {
  const b = $('aIn'); if (!b) return; const si = scene === 'map' ? spotIndex(pos.x, pos.y) : -1;
  if (si < 0) { b.hidden = true; return; }
  const s = stagesIn(area)[si]; b.hidden = false; b.textContent = `ステージ ${s + 1} に 入る${save.cleared[s] ? '　' + '★'.repeat(save.cleared[s]) : ''}`;
}
async function enterStage() {
  const si = spotIndex(pos.x, pos.y); if (si < 0 || walking) return;
  walkQueue = []; held = null; const s = stagesIn(area)[si];
  if (s > maxOpen()) { sfx('miss'); await say(`ステージ ${s + 1}　まだ ふういんされている。前の ステージを クリアしよう。`); renderMap(true); return; }
  sfx('sel'); toStage(s);
}
async function arrive() {
  if (pos.x === VILLAGE[0] && pos.y === VILLAGE[1]) { walkQueue = []; await village(); return false; }
  enterBtn();
  if (tileAt(pos.x, pos.y) === 3 && !tutWait && Math.random() < .13) { walkQueue = []; await encounterIntro(); await fieldFight(); return false; }
  if (!tutWait && party().length && ++chatSteps >= 24 && Math.random() < .3) { chatSteps = 0; walkQueue = []; await allyChat(); return false; }
  return true;
}
// 草むらの まもの（手に入れたカード、なければ ひらいている ステージの単語）
async function fieldFight() {
  const owned = Object.keys(save.cards).filter(w => byW[w]);
  const pool = owned.length ? owned.map(w => byW[w]) : stagesIn(area).filter(s => s <= maxOpen()).flatMap(s => STAGES[s]);
  const qn0 = save.qn || 0, rv0 = save.rv || {};
  const reqs = (save.req || []).filter(r => !reqDone(r) && byW[r.w] && !(rv0[r.w] && rv0[r.w].last != null && qn0 - rv0[r.w].last < 8)).map(r => byW[r.w]);
  // 草むら：復習と 新しい ことばを まぜる（新しいのは 4わり）
  const fresh = stagesIn(area).filter(s => s <= maxOpen()).flatMap(s => STAGES[s]).filter(x => !(save.rv || {})[x.w] && !save.cards[x.w]);
  const w = reqs.length && Math.random() < .3 ? pick(reqs) : fresh.length && (Math.random() < .4 || !owned.length) ? pick(fresh) : reviewPick(pool), rr = (save.rv || {})[w.w];
  scene = 'battle'; hero.vis = true; hero.dx = 0; hero.dy = 0; amb.length = 0; parts.length = 0; clearOv(); hud(); bgm(fieldSong()); fx = {};
  sfx('appear'); await say(rr && rr.x > 0 ? '草むらから まものが とびだしてきた！<span class="tr">前に まちがえた ことばの まものだ。ふくしゅうの チャンス！</span>' : '草むらから まものが とびだしてきた！'); await sleep(300);
  const r = await encounter(w, 0, 1, true);
  if (r === false) return defeat(true);
  if (r === 'fled') { store(); await sleep(200); return goMap(); }
  me.cnt.field = (me.cnt.field || 0) + 1; store(); checkMissions();
  await sleep(300); return goMap();
}
// マスをタップしたら そこまで歩く（最短の道）
function pathTo(tx, ty) {
  const prev = new Map(), k = (x, y) => x + ',' + y, q = [[pos.x, pos.y]]; prev.set(k(pos.x, pos.y), null);
  while (q.length) { const [x, y] = q.shift(); if (x === tx && y === ty) break; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (prev.has(k(nx, ny))) continue; const t = tileAt(nx, ny); if (t === 2 || t === 4 || t === 5 || (t === 6 && !gateOpen(area))) continue; if (!(nx === tx && ny === ty) && (chestAt(nx, ny) >= 0 || npcAt(nx, ny) || folkAt(nx, ny) || collAt(nx, ny))) continue; prev.set(k(nx, ny), [x, y]); q.push([nx, ny]); } }
  if (!prev.has(k(tx, ty))) return null;
  const path = []; let c = [tx, ty]; while (c && !(c[0] === pos.x && c[1] === pos.y)) { path.unshift(c); c = prev.get(k(c[0], c[1])); }
  return path;
}
let held = null; // 押しっぱなしの 方向（キー・十字ボタン）
let chatAlly = null; // マップの上で 話しかけてくる なかま
let goLock = false; // 村の 施設に 入っている あいだは 歩かない（2回 入るのを ふせぐ）
const WALK = () => (scene === 'map' || scene === 'town') && !chatAlly && !goLock;
function holdStart(d) { held = d; if (!walking && WALK()) walkPath([]); }
function holdEnd(d) { if (!d || (held && held[0] === d[0] && held[1] === d[1])) held = null; }
async function walkPath(path) {
  if (walking) { walkQueue = path; return; }
  walking = true; walkQueue = path;
  while (WALK()) {
    let next = walkQueue.shift();
    if (!next) { if (!held) break; next = [pos.x + held[0], pos.y + held[1]]; }
    const ok = await moveBy(next[0] - pos.x, next[1] - pos.y); if (!ok) { held = null; break; }
  }
  walking = false; walkQueue = [];
}
// マップは おしたら すぐ 歩きだす。おしたまま 指（マウス）を 動かすと、その マスへ むかって 歩きつづける
let pressing = false, pressTile = '';
function goToward(e, first) {
  const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W + cam.x, y = (e.clientY - r.top) / r.height * H + cam.y;
  const tx = Math.floor(x / TS), ty = Math.floor((y - MY) / TS), k = tx + ',' + ty;
  if (!first && k === pressTile) return; pressTile = k;
  if (scene === 'map' && tx === EAST[0] && ty === EAST[1] && pos.x === EAST[0] && pos.y === EAST[1]) return walkPath([[EAST[0] + 1, EAST[1]]]);
  if (scene === 'map' && tx === WEST[0] && ty === WEST[1] && pos.x === WEST[0] && pos.y === WEST[1]) return walkPath([[WEST[0] - 1, WEST[1]]]);
  const p = pathTo(tx, ty); if (p && p.length) { if (first) sfx('sel'); walkPath(p); }
}
cv.addEventListener('pointerdown', e => {
  if ((scene === 'map' || scene === 'town' || scene === 'shopin') && me.st) { const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H; const b = stBox(); if (x >= b.x - 2 && x <= b.x + b.w + 2 && y >= b.y - 2 && y <= b.y + b.h + 2) { e.preventDefault(); showStatus(); return; } }
  if (!WALK() || !$('zukan').hidden) return;
  e.preventDefault(); pressing = true; try { cv.setPointerCapture(e.pointerId); } catch (_) {} goToward(e, true);
});
cv.addEventListener('pointermove', e => { if (pressing && WALK()) goToward(e); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(ev, () => { pressing = false; });
addEventListener('keydown', e => {
  if (!WALK() || !$('zukan').hidden || e.target.closest?.('input,textarea')) return;
  const d = KEYDIR[e.key];
  if (!d) return; e.preventDefault(); if (e.repeat) return; walkQueue = []; holdStart(d);
});
const KEYDIR = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
addEventListener('keyup', e => { const d = KEYDIR[e.key]; if (d) holdEnd(d); });
addEventListener('blur', () => holdEnd());
// マップ画面。引数なし＝前にいた場所、focus＝そのステージの入り口、walk='go'＝そこまで歩いてステージへ
async function goMap(focus, walk = false) {
  scene = 'map'; foe.vis = false; parts.length = 0; amb.length = 0; clearOv(); bgm('map'); fx = {};
  // 村に いたなら 村に もどる（マップボタンで 出たときは walk === 'map'）
  if (focus == null && walk !== 'map' && me.pos && me.pos.v && me.pos.a <= areaOf(maxOpen()) && ST().tut) {
    area = me.pos.a; townPos = me.pos.t || null; scene = 'map'; return village();
  }
  if (focus == null) {
    if (me.pos && me.pos.a <= areaOf(maxOpen())) { area = me.pos.a; pos.x = me.pos.x; pos.y = me.pos.y; }
    else { area = areaOf(maxOpen()); [pos.x, pos.y] = VILLAGE; }
  } else {
    const from = walk ? stage : focus; area = areaOf(from); const i = stagesIn(area).indexOf(from); [pos.x, pos.y] = i >= 0 ? SPOTS[i] : VILLAGE;
  }
  me.pos = { a: area, x: pos.x, y: pos.y }; store();
  renderMap();
  if (walk !== 'go' && !ST().tut) { if (Object.keys(save.cards).length || maxOpen0() > 0) { ST().tut = 1; store(); } else return prologue(); }
  if (walk !== 'go' && await storyIntro()) return;
  if (walk === 'go') {
    const i = stagesIn(area).indexOf(focus), p = i >= 0 && pathTo(...SPOTS[i]);
    if (p) { walking = true; for (const [nx, ny] of p) { if (scene !== 'map') break; sfx('step'); await stepTo(nx, ny); } walking = false; }
    return toStage(focus);
  }
}
function renderMap(keepMsg) {
  scene = 'map'; foe.vis = false; hud(); clearOv();
  const ss = stagesIn(area), sc = ss.reduce((a, s) => a + (save.cleared[s] || 0), 0);
  if (!keepMsg) msgEl.innerHTML = `${esc(AREAS[area].name)}　★ ${sc}/${ss.length * 3}<span class="tr">マスを タップするか、やじるしキーで あるこう。光っている 入り口の 上で「入る」を おすと ステージ、家で 村。草むらでは まものが 出る。</span>`;
  if (!keepMsg && CH[area] && !talkDone(area)) msgEl.innerHTML += `<span class="tr">ストーリー：${esc(CH[area].goal)}（！の 人に 話しかけよう）</span>`;
  acts.innerHTML = `<div class="mapui"><div class="pad"><button type="button" data-d="0,-1" aria-label="うえ">▲</button><button type="button" data-d="-1,0" aria-label="ひだり">◀</button><button type="button" data-d="1,0" aria-label="みぎ">▶</button><button type="button" data-d="0,1" aria-label="した">▼</button></div><div class="row"><button type="button" id="aIn" class="primary" hidden>入る</button><button type="button" id="aGo">いちばん先の ステージへ</button><button type="button" id="aVil">村へ もどる</button><button type="button" id="aMis">ミッション</button>${areaOf(maxOpen()) > 0 ? '<button type="button" id="aFly">ひとっとび</button>' : ''}</div></div>`;
  acts.querySelectorAll('.pad button').forEach(padHold);
  $('aGo').onclick = async () => { sfx('sel'); const s = maxOpen(); if (areaOf(s) !== area) { area = areaOf(s); [pos.x, pos.y] = WEST; renderMap(); } const i = stagesIn(area).indexOf(s), p = pathTo(...SPOTS[i]); if (p) { walking = true; for (const [nx, ny] of p) { if (scene !== 'map') break; sfx('step'); await stepTo(nx, ny); } walking = false; } enterBtn(); if (spotIndex(pos.x, pos.y) >= 0) enterStage(); else arrive(); };
  $('aIn').onclick = enterStage; enterBtn();
  $('aVil').onclick = () => { sfx('hop'); [pos.x, pos.y] = VILLAGE; me.pos = { a: area, x: pos.x, y: pos.y }; store(); village(); };
  $('aMis').onclick = () => { sfx('sel'); showMissions(); };
  if ($('aFly')) $('aFly').onclick = () => { sfx('sel'); flyTo(); };
}
// 村（どのエリアにも ある）
// おつかい（この級の 記録）：○○の カードを とってきて／★に して
const REQ_WHO = ['もぐら', 'いぬ', 'カワウソ', 'くまき', 'メガネザル', 'とり', 'しろい3人', 'かに'];
function fillReq() {
  save.req = (save.req || []).filter(r => byW[r.w]);
  const open = STAGES.slice(0, maxOpen() + 1).flat(), have = new Set(save.req.map(r => r.w));
  let tries = 0;
  while (save.req.length < 3 && tries++ < 50) {
    const w = pick(open); if (!w || have.has(w.w)) continue;
    const c = save.cards[w.w]; if (c && c.lv === 2) continue;
    save.req.push({ w: w.w, k: c ? 'star' : 'card', who: pick(REQ_WHO) }); have.add(w.w);
  }
  store();
}
const reqDone = r => r.k === 'card' ? !!save.cards[r.w] : save.cards[r.w]?.lv === 2;
async function errands() {
  fillReq();
  while (true) {
    msgEl.innerHTML = 'おつかいの けいじばん<span class="tr">たのまれた まものは 草むらに 出やすく なるよ。★は、1回目で まちがえずに たおすと つくよ。</span>';
    const rows = save.req.map((r, i) => { const w = byW[r.w], ok = reqDone(r); return `<div class="mi${ok ? ' ok' : ''}"><b>${esc(r.who)}「${ko(w.w)}（${esc(w.m)}）の ${r.k === 'card' ? 'カードが ほしいな' : 'カードを ★に してきて'}」</b><span>ほうび：コイン ${Math.round(8 + effA(area) * 4)}・けいけんち ${Math.round(4 + effA(area) * 3)}</span>${ok ? `<button type="button" data-i="${i}">わたす</button>` : ''}</div>`; }).join('');
    acts.innerHTML = '<div class="mis">' + rows + '</div><div class="row"><button type="button" id="mBack">もどる</button></div>';
    const k = await new Promise(r => { acts.querySelectorAll('.mi button').forEach(b => b.onclick = () => r(+b.dataset.i)); $('mBack').onclick = () => r(-1); $('mBack').focus({ preventScroll: true }); });
    sfx('sel'); if (k < 0) return village();
    const r = save.req.splice(k, 1)[0], coins = Math.round(8 + effA(area) * 4);
    me.coins = (me.coins || 0) + coins; me.cnt.req = (me.cnt.req || 0) + 1; store(); hud(); sfx('win');
    await say(`${esc(r.who)}「ありがとう！」　コイン ${coins}`); await gainExp(Math.round(4 + effA(area) * 3)); checkMissions(); fillReq(); await sleep(500);
  }
}
async function villageMenu() {
  checkTitles();
  msgEl.innerHTML = `${esc(AREAS[area].name)}の 村。<span class="tr">称号：${esc(curTitle().t)}　コイン ${me.coins || 0}まい　${esc(dailyText())}${(CHESTS[area] || []).some((c, i) => c.hidden && !chestOpen(area, i)) ? '<br>うわさ：この あたりの 木の あいだに すきまが あるらしい…' : ''}</span>`;
  const list = [['shop', 'もぐらの道具屋'], ['inn', 'いぬの宿屋'], ['zk', 'カワウソのずかん'], ['world', 'せかいの石碑（世界レベル）'], ['mis', 'ミッションの けいじばん'], ['req', 'おつかい（' + (fillReq(), save.req.filter(reqDone).length ? 'わたせる ものが ある！' : save.req.length + 'けん') + '）'], ['kigae', 'きがえ（称号）'], ['room', 'カエルの へや'], ['fish', 'つり（聞き取り）'], ['match', 'カードあわせ'], ['dojo', '修練場（単語の 4択）'], ['tut', 'あそびかた（チュートリアル）']];
  if ((window.WQ_STORY || []).length) list.push(['dun', '物語ダンジョン']);
  if (window.WQ_YATAI) list.push(['yat', WQ_YATAI.stall]);
  if (lastDone()) list.push(['ura', 'かげの塔（うらボス）'], ['hard', `つよさの ほし（${'★'.repeat(me.hard || 0) || 'ふつう'}）`]);
  list.push(['out', '村の マップに もどる']);
  const i = await buttons(list.map(x => esc(x[1])), 'row town');
  return villageGo(list[i][0]);
}
async function villageGo(k) {
  if (k === 'shop') return shop(); if (k === 'inn') return inn(); if (k === 'zk') return kawauso();
  if (k === 'world') return pickWorld(); if (k === 'mis') return showMissions(true);
  if (k === 'kigae') return kigae();
  if (k === 'room') return myRoom();
  if (k === 'req') return errands();
  if (k === 'fish') return playGame(fishing, goVil);
  if (k === 'match') return playGame(cardMatch, goVil);
  if (k === 'dojo') return playGame(shuuren, goVil);
  if (k === 'ura') return uraBoss();
  if (k === 'hard') return hardMode();
  if (k === 'tut') { [pos.x, pos.y] = VILLAGE; await tutorial(true); return village(); }
  if (k === 'dun') return dungeonList(); if (k === 'yat') return playGame(yatai, home);
  return village();
}

// ---------- ミッション（ストーリーとは別の、いつでも進む目標） ----------
const lv2Count = () => Object.values(save.cards).filter(c => c.lv >= 2).length;
const MISSIONS = [
  { id: 'kill10', t: 'まものを 10体 たおす', v: () => me.cnt.kill || 0, n: 10, r: { coins: 10 } },
  { id: 'wep', t: 'もぐらの店で ぶきを 買う', v: () => me.st.wep > 0 ? 1 : 0, n: 1, r: { coins: 5 } },
  { id: 'boss3', t: 'ボス・つよい まものを 3体 たおす', v: () => me.cnt.boss || 0, n: 3, r: { yaku: 2 } },
  { id: 'folk3', t: '旅の人の おねがいを 3回 かなえる', v: () => me.cnt.folk || 0, n: 3, r: { coins: 15 } },
  { id: 'gate1', t: 'ふしぎな 門を ひらく', v: () => me.cnt.gate || 0, n: 1, r: { coins: 20, yaku: 1 } },
  { id: 'coll3', t: 'コレクションを 3こ あつめる', v: () => Object.keys(me.coll || {}).length, n: 3, r: { coins: 40, ishi: 2 } },
  { id: 'folk15', t: '旅の人の おねがいを 15回 かなえる', v: () => me.cnt.folk || 0, n: 15, r: { coins: 60, ishi: 2 } },
  { id: 'field5', t: '草むらの まものを 5体 たおす', v: () => me.cnt.field || 0, n: 5, r: { ishi: 1 } },
  { id: 'review', t: '宿屋で うろ覚えカードを ふりかえる', v: () => me.cnt.review || 0, n: 1, r: { coins: 5 } },
  { id: 'lv5', t: 'レベルを 5に する', v: () => me.st.lv, n: 5, r: { yaku: 3 } },
  { id: 'star15', t: '★の カードを 15枚に する（いまの 世界レベル）', v: lv2Count, n: 15, r: { coins: 20 } },
  { id: 'req3', t: 'おつかいを 3回 する', v: () => me.cnt.req || 0, n: 3, r: { coins: 15 } },
  { id: 'perfect', t: 'まちがえずに ステージを クリア（★3）', v: () => me.cnt.perfect || 0, n: 1, r: { ishi: 2 } },
  { id: 'dun1', t: '物語ダンジョンを 1つ クリア', v: () => me.cnt.dun || 0, n: 1, r: { coins: 15 }, need: () => (window.WQ_STORY || []).length },
  { id: 'yatai3', t: '屋台で 3回 ちゅうもんする', v: () => me.yatai || 0, n: 3, r: { coins: 10 }, need: () => !!window.WQ_YATAI },
  { id: 'kill50', t: 'まものを 50体 たおす', v: () => me.cnt.kill || 0, n: 50, r: { coins: 40 } },
  { id: 'lv10', t: 'レベルを 10に する', v: () => me.st.lv, n: 10, r: { ishi: 3 } },
  { id: 'star60', t: '★の カードを 60枚に する（いまの 世界レベル）', v: lv2Count, n: 60, r: { coins: 60 } },
  { id: 'boss12', t: 'ボス・つよい まものを 12体 たおす', v: () => me.cnt.boss || 0, n: 12, r: { yaku: 5, ishi: 3 } },
  { id: 'furn1', t: 'カエルの へやに 家具を 1つ おく', v: () => me.cnt.furn || 0, n: 1, r: { coins: 8 } },
  { id: 'chat5', t: 'なかまと 5回 おしゃべりする', v: () => me.cnt.chat || 0, n: 5, r: { coins: 10 } },
  { id: 'fish5', t: 'つりで さかなを 5ひき つる', v: () => me.cnt.fish || 0, n: 5, r: { coins: 12 } },
  { id: 'match1', t: 'カードあわせを 1回 クリア', v: () => me.cnt.match || 0, n: 1, r: { coins: 8 } },
  { id: 'chest3', t: '宝箱を 3つ あける', v: () => Object.keys(me.chest || {}).length, n: 3, r: { yaku: 2 } },
  { id: 'streak3', t: '毎日の目標を 3日 つづける', v: () => (me.streak || {}).n || 0, n: 3, r: { coins: 20, ishi: 1 } },
  { id: 'furn6', t: '家具を 6つ そろえる', v: () => Object.keys(me.room || {}).length, n: 6, r: { coins: 25 } },
  { id: 'field20', t: '草むらの まものを 20体 たおす', v: () => me.cnt.field || 0, n: 20, r: { ishi: 2 } },
  { id: 'req10', t: 'おつかいを 10回 する', v: () => me.cnt.req || 0, n: 10, r: { coins: 40 } },
  { id: 'perfect5', t: '★3で ステージを 5回 クリア', v: () => me.cnt.perfect || 0, n: 5, r: { ishi: 3 } },
  { id: 'title3', t: '称号を 3つ 手に入れる', v: () => Object.keys(me.titles || {}).length, n: 3, r: { coins: 20 } },
  { id: 'fish20', t: 'つりで さかなを 20ぴき つる', v: () => me.cnt.fish || 0, n: 20, r: { coins: 40 } },
  { id: 'chat30', t: 'なかまと 30回 おしゃべりする', v: () => me.cnt.chat || 0, n: 30, r: { coins: 30 } },
  { id: 'kill100', t: 'まものを 100体 たおす', v: () => me.cnt.kill || 0, n: 100, r: { coins: 80 } },
  { id: 'lv15', t: 'レベルを 15に する', v: () => me.st.lv, n: 15, r: { yaku: 5, ishi: 5 } },
  { id: 'furn12', t: 'へやの 家具を ぜんぶ そろえる', v: () => Object.keys(me.room || {}).length, n: 12, r: { coins: 60 } },
  { id: 'streak7', t: '毎日の目標を 7日 つづける', v: () => (me.streak || {}).n || 0, n: 7, r: { coins: 70, ishi: 3 } },
  { id: 'star120', t: '★の カードを 120枚に する（いまの 世界レベル）', v: lv2Count, n: 120, r: { coins: 100 } },
  { id: 'boss24', t: 'ボス・つよい まものを 24体 たおす', v: () => me.cnt.boss || 0, n: 24, r: { coins: 100, ishi: 5 } },
  { id: 'ura1', t: 'かげの塔の うらボスを たおす', v: () => me.cnt.ura || 0, n: 1, r: { coins: 150 }, need: () => !!ST().end[5] },
  { id: 'lv20', t: 'レベルを 20に する', v: () => me.st.lv, n: 20, r: { coins: 150, ishi: 5 } }
];
const rewardText = r => [r.coins ? `コイン ${r.coins}` : '', r.yaku ? `やくそう ×${r.yaku}` : '', r.ishi ? `ひかりの石 ×${r.ishi}` : ''].filter(Boolean).join('・');
const activeMissions = () => MISSIONS.filter(m => me.mis[m.id] !== 'got' && (!m.need || m.need())).slice(0, 4);
function toast(text) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = text; $('screen').appendChild(d); setTimeout(() => d.remove(), 2600); }
// 達成したら知らせる（ほうびは けいじばんで 受けとる）
function checkMissions() {
  for (const m of activeMissions()) if (!me.mis[m.id] && m.v() >= m.n) { me.mis[m.id] = 'done'; sfx('card'); toast('ミッション たっせい！ ' + m.t); }
  store();
}
async function showMissions(fromVillage) {
  checkMissions();
  while (true) {
    const ms = activeMissions();
    msgEl.innerHTML = 'ミッション<span class="tr">たっせいしたら ほうびを 受けとろう。ひとつ 受けとると 次の ミッションが 出てくる。</span>';
    const sa = CH.findIndex((c, a) => !ST().end[a] && stagesIn(a).length), sc = CH[sa];
    const storyBox = sc ? `<div class="mi story"><b>【ストーリー ${sa + 1}章】${esc(sc.goal)}</b><span>${npcIds(sa).filter(id => talked(sa, id)).length}/${npcIds(sa).length}　→ そのあと ${esc(AREAS[sa].bossName)}を たおす</span></div>` : '';
    const dayBox = `<div class="mi day"><b>${esc(dailyText())}</b><span>毎日 ${DAILY_N}問 せいかいで コイン。つづけるほど ふえる</span></div>`;
    acts.innerHTML = '<div class="mis">' + storyBox + dayBox + ms.map((m, i) => { const v = Math.min(m.v(), m.n), done = me.mis[m.id] === 'done'; return `<div class="mi${done ? ' ok' : ''}"><b>${esc(m.t)}</b><span>${v}/${m.n}　ほうび：${esc(rewardText(m.r))}</span>${done ? `<button type="button" data-i="${i}">ほうびを 受けとる</button>` : ''}</div>`; }).join('') + '</div><div class="row"><button type="button" id="mBack">もどる</button></div>';
    const k = await new Promise(r => { acts.querySelectorAll('.mi button').forEach(b => b.onclick = () => r(+b.dataset.i)); $('mBack').onclick = () => r(-1); $('mBack').focus({ preventScroll: true }); });
    sfx('sel');
    if (k < 0) return fromVillage ? village() : renderMap();
    const m = ms[k]; me.mis[m.id] = 'got'; me.coins = (me.coins || 0) + (m.r.coins || 0); me.items.yaku += m.r.yaku || 0; me.items.ishi += m.r.ishi || 0; store(); hud(); sfx('win');
    await say(`ほうびを 受けとった！　${esc(rewardText(m.r))}`); await sleep(700);
    checkMissions();
  }
}
async function title() {
  scene = 'title'; area = 0; hud();
  foe.id = 'budou'; [foe.s, foe.w] = SPR.budou; foe.sc = 1; foe.vis = true; foe.a = 1; foe.dx = 0; foe.boss = false;
  ov.innerHTML = `<div class="title"><h1>ことばの冒険</h1><p>${esc(D.title || '')} ・ ${esc(D.langName)} ${esc(lvName(D))}</p></div>`;
  msgEl.innerHTML = `まものの名前（${esc(D.langName || '韓国語')}の単語）の意味をえらぶと、まものはカードになる。ボスには、例文の空欄に合うカードを出して こうげき！`;
  if (D.yataiOnly) {
    msgEl.innerHTML = `${esc(D.langName)}は 屋台だけ。おつかいメモどおりに ${esc(D.langName)}で ちゅうもんしよう。<span class="tr">ちゅうもん せいこう ${me.yatai || 0}回</span>`;
    const j = await buttons([`${esc((window.WQ_YATAI || {}).stall || '屋台')}へ行く`, `言語・級をかえる（いまは ${esc(D.langName)}）`]);
    audio();
    return j === 0 ? playGame(yatai, title) : pickLang();
  }
  const i = await buttons([Object.keys(save.cards).length ? 'つづきから' : 'ぼうけんに出る', 'ずかん', `言語・世界レベルをかえる（いまは ${esc(D.langName)} ${esc(lvName(D))}）`, 'セーブの ひっこし']);
  audio();
  if (i === 1) { openZukan(); return title(); }
  if (i === 2) return pickLang();
  if (i === 3) return moveSave();
  goMap();
}
const lvName = x => x.yataiOnly ? x.level : `${x.cefr}（${x.level}）`;
// 世界レベル（同じ言語の中で級をかえる）。主人公はそのまま
async function pickWorld() {
  const IX = (window.WQ_INDEX || []).filter(x => x.lang === D.lang).sort((a, b) => (a.tier || 0) - (b.tier || 0));
  msgEl.innerHTML = `いまの世界レベルは ${esc(lvName(D))}。<span class="tr">レベルを変えると、まものの ことばと 強さが 変わります。カエルの レベル・そうび・コインは そのまま。</span>`;
  const k = await buttons(IX.map(x => `${esc(lvName(x))}${x.id === D.id ? '（いま）' : ''}`).concat(['もどる']), 'row lvs');
  if (k === IX.length || IX[k].id === D.id) return home();
  try { localStorage.setItem('wq_sel', IX[k].lang + '-' + IX[k].id); } catch (e) {}
  bgm(null); msgEl.textContent = 'せかいが かわっていく…'; acts.innerHTML = ''; location.reload();
}
async function pickLang() {
  const IX = window.WQ_INDEX || [], langs = [...new Set(IX.map(x => x.langName))];
  msgEl.innerHTML = 'どの言語で あそぶ？<span class="tr">セーブは言語・級ごとに べつべつに のこります。</span>';
  const li = await buttons(langs.map(l => esc(l)).concat(['もどる']));
  if (li === langs.length) return title();
  const lv = IX.filter(x => x.langName === langs[li]).sort((a, b) => (a.tier || 0) - (b.tier || 0));
  const nCards = x => { try { return Object.keys((JSON.parse(localStorage.getItem('wq_' + x.lang + '_' + x.id + '_v1')) || {}).cards || {}).length; } catch (e) { return 0; } };
  // 前に あそんだ 級が あれば、まず そこの つづきを すすめる（ちがう級を えらんで「さいしょから」に ならないように）
  let last = null; try { const id = localStorage.getItem('wq_last_' + lv[0].lang); last = lv.find(x => x.id === id) || null; } catch (e) {}
  if (!last) last = lv.filter(x => nCards(x)).sort((a, b) => nCards(b) - nCards(a))[0] || null;
  if (last && !last.yataiOnly && !(last.lang === D.lang && last.id === D.id)) {
    msgEl.innerHTML = `${esc(langs[li])}は まえに ${esc(lvName(last))}で あそんでいたよ。<span class="tr">級ごとに 記録が のこっています。</span>`;
    const c = await buttons([`つづきから（${esc(lvName(last))}${nCards(last) ? ' ・ カード ' + nCards(last) + '枚' : ''}）`, 'ほかの級を えらぶ', 'もどる']);
    if (c === 2) return pickLang();
    if (c === 0) { try { localStorage.setItem('wq_sel', last.lang + '-' + last.id); } catch (e) {} bgm(null); msgEl.textContent = 'よみこみ中…'; acts.innerHTML = ''; return location.reload(); }
  }
  msgEl.innerHTML = `${esc(langs[li])}の どの級にする？`;
  const k = await buttons(lv.map(x => {
    const n = nCards(x);
    return `${esc(lvName(x))}<small class="lvinfo">${x.story ? '物語あり' : ''}${n ? ' ・ カード ' + n + '枚' : ''}${last && x.id === last.id ? ' ・ まえに あそんだ級' : ''}</small>`;
  }).concat(['もどる']), 'row lvs');
  if (k === lv.length) return pickLang();
  const sel = lv[k].lang + '-' + lv[k].id;
  if (sel === D.lang + '-' + D.id) return title();
  try { localStorage.setItem('wq_sel', sel); } catch (e) {}
  bgm(null); msgEl.textContent = 'よみこみ中…'; acts.innerHTML = '';
  location.reload();
}
let keyHook = null;
addEventListener('keydown', e => { if (keyHook && $('zukan').hidden) keyHook(e); });

// ---------- 村（お店・宿屋・ずかん係） ----------
// 役わりの ある 村人：さいしょは 草原の 道で 出会う。助けたあとは 村の お店の カウンターに いる
const ROLE = { mogura: 'shop', inu: 'inn', kawauso: 'zk' };
const met = id => talked(0, id) || areaOf(maxOpen()) > 0;
let shopId = null;
async function enterTown(id) {
  scene = 'shopin'; shopId = id; clearOv(); parts.length = 0; amb.length = 0; hero.vis = false; foe.vis = false; hud(); bgm('title');
  if (!met(id)) {
    const nm = CH[0].npc[id][0];
    await say(`だれも いない…<span class="tr">${esc(nm)}は 草原の 道で こまっているみたい。さがして 話しかけてみよう。</span>`);
    await buttons(['村にもどる']); village(); return false;
  }
  return true;
}
// お店の 中の 絵（かべ・たな・カウンター・店の人）
const SHOPIN = { mogura: { wall: '#f6d9a8', wall2: '#efc98c', sign: 'どうぐや', col: '#e8505b' }, inu: { wall: '#cfe6fb', wall2: '#b9d9f5', sign: 'やどや', col: '#4fa3e8' }, kawauso: { wall: '#e6d7f5', wall2: '#d8c3ef', sign: 'ずかん', col: '#9b6fc4' } };
function drawShopIn(t) {
  const S = SHOPIN[shopId] || SHOPIN.mogura;
  cx.fillStyle = S.wall; cx.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 24) { cx.fillStyle = S.wall2; cx.fillRect(x, 0, 12, 108); }
  // ゆか
  cx.fillStyle = '#c89b62'; cx.fillRect(0, 108, W, H - 108); cx.strokeStyle = '#b0844f'; cx.lineWidth = 1; for (let y = 116; y < H; y += 12) { cx.beginPath(); cx.moveTo(0, y); cx.lineTo(W, y); cx.stroke(); }
  cx.strokeStyle = INK; cx.lineWidth = LW; cx.beginPath(); cx.moveTo(0, 108); cx.lineTo(W, 108); cx.stroke();
  // かんばん
  toonShape(cx, rrP(W / 2 - 34, 8, 68, 18, 6), S.col, 1.2); cx.fillStyle = '#fff'; cx.font = '800 11px "M PLUS Rounded 1c", sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(S.sign, W / 2, 17.5);
  // かべの かざり（店ごとに）
  if (shopId === 'mogura') { for (const sx of [22, 250]) { toonShape(cx, rrP(sx, 30, 52, 56, 3), '#a8743f', 1.2); for (let r = 0; r < 3; r++) { cx.fillStyle = INK; cx.fillRect(sx + 3, 46 + r * 16, 46, 1.4); for (let k = 0; k < 3; k++) toonShape(cx, k % 2 ? circleP(sx + 10 + k * 15, 40 + r * 16, 4.5) : rrP(sx + 5 + k * 15, 35 + r * 16, 9, 10, 2), ['#7dd3a0', '#ff9a8b', '#ffd23f'][(k + r) % 3], .6, .9); } } }
  else if (shopId === 'inu') { toonShape(cx, rrP(22, 58, 70, 30, 6), '#fff', 1.2); toonShape(cx, rrP(22, 50, 22, 16, 6), '#ffe9a0', .8); toonShape(cx, rrP(40, 66, 52, 18, 5), '#7fb8ee', .8); toonShape(cx, rrP(238, 34, 40, 30, 4), '#bfe6ff', 1); cx.strokeStyle = INK; cx.beginPath(); cx.moveTo(258, 34); cx.lineTo(258, 64); cx.moveTo(238, 49); cx.lineTo(278, 49); cx.stroke(); toonShape(cx, circleP(272, 40, 4), '#ffd23f', 0, .8); }
  else { for (const sx of [20, 252]) { toonShape(cx, rrP(sx, 30, 50, 60, 3), '#8a5a2b', 1.2); for (let r = 0; r < 3; r++) for (let k = 0; k < 5; k++) toonShape(cx, rrP(sx + 4 + k * 9, 34 + r * 19, 7, 15, 1), ['#e8505b', '#4fa3e8', '#ffd23f', '#6ab04c', '#9b6fc4'][(k + r * 2) % 5], 0, .8); } }
  // 店の人（カウンターの うしろ）
  const sp = SPR[shopId] && SPR[shopId][0];
  if (sp && met(shopId)) { const sc = Math.min(1.5, 54 / sp.height), w = sp.width * sc, h = sp.height * sc, bob = Math.sin(t / 420) * 1; cx.drawImage(sp, W / 2 - w / 2, 96 + h * .28 - h + bob, w, h); }
  // カウンター
  toonShape(cx, rrP(70, 96, 180, 12, 3), '#b5814a', 1.4); toonShape(cx, rrP(76, 106, 168, 30, 2), '#9a6a3a', 1.4);
  cx.fillStyle = '#86592f'; for (let x = 92; x < 240; x += 30) cx.fillRect(x, 110, 1.5, 22);
  if (shopId === 'inu') { toonShape(cx, circleP(222, 92, 4), '#ffd23f', .6, .9); cx.fillStyle = INK; cx.fillRect(221.3, 84, 1.4, 4); }
  if (shopId === 'kawauso') { toonShape(cx, rrP(92, 86, 22, 12, 2), '#fff', .6, .9); cx.fillStyle = '#9b6fc4'; cx.fillRect(94, 88, 8, 8); }
  // カエル（手前）
  const hs = SPR.hero && SPR.hero[0];
  if (hs) { const sc = 1.15, w = hs.width * sc, h = hs.height * sc; cx.fillStyle = '#2b1d3a33'; cx.beginPath(); cx.ellipse(56, 172, 14, 3, 0, 0, 7); cx.fill(); cx.drawImage(hs, 56 - w / 2, 172 - h + Math.sin(t / 300) * .6, w, h); }
}
async function shop() {
  if (!await enterTown('mogura')) return;
  await say('もぐら「いらっしゃい。ぶきも ぼうぐも あるよ。」');
  while (true) {
    const st = me.st, wn = WEAPONS[st.wep + 1], an = ARMORS[st.arm + 1];
    msgEl.innerHTML = `もぐら「コインは ${me.coins || 0}まい だね。」<span class="tr">ぶき：${WEAPONS[st.wep].name}（ちから+${WEAPONS[st.wep].atk}）・ ぼうぐ：${ARMORS[st.arm].name}（まもり+${ARMORS[st.arm].def}）・ やくそう ${me.items.yaku}こ ・ ひかりの石 ${me.items.ishi}こ</span>`;
    const goods = [['yaku', 'やくそう', 5, 'HPを 30 かいふく'], ['ishi', 'ひかりの石', 8, 'こたえが 光る']];
    if (wn) goods.push(['wep', wn.name, wn.price, `ぶき　ちから+${wn.atk}`]);
    if (an) goods.push(['arm', an.name, an.price, `ぼうぐ　まもり+${an.def}`]);
    const i = await buttons(goods.map(g => `${g[1]}（${g[2]}コイン）<small>${g[3]}</small>`).concat(['村にもどる']), 'skills');
    if (i === goods.length) return goVil();
    const [k, nm, cost] = goods[i];
    if ((me.coins || 0) < cost) { sfx('miss'); await say('もぐら「コインが たりないみたい。まものを たおして あつめてね。」'); await sleep(700); continue; }
    me.coins -= cost;
    if (k === 'wep') st.wep++; else if (k === 'arm') st.arm++; else me.items[k]++;
    store(); hud(); sfx('card');
    await say(`もぐら「まいど！」　${nm}を ${k === 'wep' || k === 'arm' ? 'そうびした！' : '手に入れた。'}`); await sleep(500);
  }
}
const innPrice = () => 6 + (me.st ? me.st.lv : 1) * 2;
async function inn() {
  if (!await enterTown('inu')) return;
  await say(`いぬ「いらっしゃい。ゆっくり やすんでいってね。」<span class="tr">HP ${hearts}/${MAXH}　MP ${mp}/${MAXM}</span>`);
  const price = innPrice();
  const c = await buttons([`やすむ（${price}コイン・HPと MPが ぜんぶ もどる）`, 'うろ覚えカードの ふりかえり', '村にもどる']);
  if (c === 2) return goVil();
  if (c === 0) {
    if (hearts >= MAXH && mp >= MAXM) { await say('いぬ「げんき いっぱいだね。まだ やすまなくて だいじょうぶ。」'); await buttons(['村にもどる']); return goVil(); }
    if ((me.coins || 0) < price) { sfx('miss'); await say(`いぬ「${price}コイン いるんだ…　ごめんね。」<span class="tr">コイン ${me.coins || 0}まい。やくそうでも かいふく できるよ。</span>`); await buttons(['村にもどる']); return goVil(); }
    me.coins -= price;
    await sleep(600); hearts = MAXH; mp = MAXM; store(); hud(); sfx('card');
    await say(`ぐっすり ねむった。HPと MPが ぜんぶ もどった！（コイン -${price}）`); await buttons(['村にもどる']); return goVil();
  }
  return playGame(innReview, goVil);
}
async function innReview() {
  const weak = shuffle(Object.keys(save.cards).filter(w => save.cards[w].lv < 2 && byW[w]).map(w => byW[w])).slice(0, 5);
  if (!weak.length) { await say(Object.keys(save.cards).length ? 'いぬ「★のカードばかりだね。ゆっくり休んでいって。」' : 'いぬ「まだカードがないね。ぼうけんに 出てから おいで。」'); await buttons(['村にもどる']); return goVil(); }
  await say(`いぬ「おつかれ。うろ覚えのカードが ${weak.length}まい あるよ。いっしょに ふりかえろう。」`);
  let ok = 0;
  for (const w of weak) {
    await say(`「${ko(w.w)}」の意味は？`); speak(w.w);
    const opts = shuffle([[w.w, w.m], ...distractors(w, 3)]);
    const k = await buttons(opts.map((o, j) => `<kbd>${j + 1}</kbd>${esc(o[1])}`), 'choices');
    noteWord(w.w, opts[k][0] === w.w);
    if (opts[k][0] === w.w) { ok++; save.cards[w.w].lv = 2; me.coins = (me.coins || 0) + 1; store(); hud(); sfx('card'); await say(`せいかい！「${ko(w.w)}」＝${esc(w.m)}　★になった。コイン +1`); }
    else { sfx('miss'); await say(`おしい！「${ko(w.w)}」は「${esc(w.m)}」だよ。`); }
    await sleep(700);
  }
  me.cnt.review = (me.cnt.review || 0) + 1; checkMissions();
  await say(`いぬ「${weak.length}まい中 ${ok}まい ★にできたね。」`);
  await buttons(['村にもどる']); return goVil();
}
async function kawauso() {
  if (!await enterTown('kawauso')) return;
  await say(`カワウソ「ククク…カードは ${Object.keys(save.cards).length}まい あつまったよ。」`);
  const i = await buttons(['ずかんを見る', '村にもどる']);
  if (i === 0) openZukan();
  return goVil();
}

// ---------- 物語ダンジョン ----------
// 単語アプリの長文を1話=1ダンジョン、1段落=1階に。石版を読む → 番人で単語を覚える → 扉の文の空欄 → 宝箱(内容の質問) → 最後は並べかえボス
const STORY = window.WQ_STORY || [];
function dReset() { dprop.door = null; dprop.open = 0; dprop.chest = null; dprop.tablet = false; foe.vis = false; foe.max = 0; clearOv(); parts.length = 0; }
function hl(p, forms) { let h = esc(p); forms.forEach(f => { const e = esc(f); h = h.split(e).join(`<mark>${e}</mark>`); }); return h; }
async function dungeonList() {
  scene = 'dlist'; dReset(); hero.vis = true; hero.dx = 0; hero.dy = 0; dprop.door = 1; dprop.open = 0; hud(); bgm('title');
  $('areaName').textContent = '物語ダンジョン';
  msgEl.innerHTML = 'ことばの迷宮へようこそ。1話が1つのダンジョン、段落が1つの階になっている。<span class="tr">石版を読む → 番人と戦って単語を覚える → 扉の文の空欄に合う形を選ぶ → 宝箱（内容の質問）→ 最後は文の並べかえボス</span>';
  const ds = save.dun || {};
  const i = await buttons(STORY.map((st, k) => `<span class="ko">${esc(st.title)}</span>　${esc(st.tj)}　${'★'.repeat(ds[k] || 0)}`).concat(['村にもどる']), 'dlist');
  if (i === STORY.length) return goVil();
  return playGame(() => dungeon(i), dungeonList);
}
async function dGuard(w, i, n) {
  foe.id = pick(['budou', 'yonin', 'karasu', 'shiro', 'ebi', 'kani', 'ninja']); [foe.s, foe.w] = SPR[foe.id]; foe.sc = 1; foe.boss = false; foe.vis = true; foe.dx = 0;
  sfx('appear'); await anim(400, p => { foe.a = p; foe.dx = (1 - p) * 60; });
  tagAt(w.f);
  await say(`番人 ${i + 1}/${n}：「${ko(w.f)}」の ふだを持っている！　${w.f !== w.w ? `もとの形は ${ko(w.w)}。` : ''}意味は？`); speak(w.f);
  const opts = shuffle([[w.w, w.m], ...distractors(w, 3)]);
  while (true) {
    const k = await buttons(opts.map((o, j) => `<kbd>${j + 1}</kbd>${esc(o[1])}`), 'choices');
    if (opts[k][0] === w.w) {
      await heroAttack(118); await foeOut(false); sfx('card'); me.coins = (me.coins || 0) + 1;
      save.dw = save.dw || {}; save.dw[w.w] = w.m; store(); hud();
      await say(`${ko(w.w)}（${ko(w.f)}）＝ ${esc(w.m)}　おぼえた！　コイン +1`); await sleep(500); return true;
    }
    await say(`ちがう！「${esc(opts[k][1])}」は ${ko(opts[k][0])}。`); await foeAttack(); hurt(Math.ceil(MAXH * .18)); dmiss++; combo = 0;
    if (hearts <= 0) return false;
    opts.splice(k, 1);
  }
}
let dmiss = 0;
async function dungeon(di) {
  const st = STORY[di]; scene = 'dungeon'; hearts = MAXH; dmiss = 0; bgm('field'); hud();
  for (let f = 0; f < st.floors.length; f++) {
    const fl = st.floors[f]; dReset(); dprop.tablet = true; hud();
    await say(`${f + 1}かい　石版に 文章が きざまれている。`);
    let tr = false;
    while (true) {
      acts.innerHTML = `<div class="spell ko story"><span class="lab">石版（${f + 1}/${st.floors.length}）${f === 0 ? '　' + esc(st.title) : ''}</span>${hl(fl.ko, fl.words.map(w => w.f))}${tr ? `<span class="tr">${esc(fl.ja)}</span>` : ''}</div><div class="row"><button type="button" data-a="go">読んだ！ 先へ</button><button type="button" data-a="tr">${tr ? '訳をかくす' : '訳を見る'}</button><button type="button" data-a="sp">読み上げ</button></div>`;
      acts.querySelector('button').focus({ preventScroll: true });
      const a = await Q(new Promise(r => acts.querySelectorAll('button').forEach(b => b.onclick = () => { sfx('sel'); r(b.dataset.a); })));
      if (a === 'tr') { tr = !tr; continue; } if (a === 'sp') { speak(fl.ko); continue; } break;
    }
    dprop.tablet = false;
    for (let i = 0; i < fl.words.length; i++) if (!await dGuard(fl.words[i], i, fl.words.length)) return dDefeat(di);
    if (fl.door) {
      dprop.door = 1; dprop.open = 0; sfx('appear');
      await say('とびらに 文が きざまれている。空欄に合う形を えらぶと ひらく。');
      const [a, b] = fl.door.s.split('＿＿');
      const others = st.floors.flatMap(x => x.words.map(w => w.f)).filter(x => x !== fl.door.a);
      const opts = shuffle([fl.door.a, ...shuffle(fl.words.map(w => w.f).filter(x => x !== fl.door.a)).slice(0, 2), ...shuffle(others.filter(x => !fl.words.some(w => w.f === x))).slice(0, 1)]);
      while (true) {
        acts.innerHTML = `<div class="spell ko"><span class="lab">とびらの文</span>${esc(a)}<span class="blank">？</span>${esc(b ?? '')}</div>`;
        const box = document.createElement('div'); box.className = 'choices'; acts.appendChild(box);
        box.innerHTML = opts.map((o, j) => `<button type="button" data-j="${j}" class="ko">${esc(o)}</button>`).join('');
        box.querySelector('button').focus({ preventScroll: true });
        const j = await Q(new Promise(r => box.querySelectorAll('button').forEach(bt => bt.onclick = () => { sfx('sel'); r(+bt.dataset.j); })));
        if (opts[j] === fl.door.a) {
          acts.querySelector('.blank').outerHTML = `<span class="blank fill">${esc(fl.door.a)}</span>`; speak(fl.door.s.replace('＿＿', fl.door.a));
          sfx('card'); await anim(700, p => dprop.open = p); await say('とびらが ひらいた！'); await sleep(600);
          await anim(600, p => { hero.dx = p * 70; hero.dy = -Math.abs(Math.sin(p * Math.PI * 3)) * 4; }); hero.dx = 0; hero.dy = 0;
          break;
        }
        sfx('dmg'); hero.flash = performance.now() + 400; shakeT = 10; hurt(Math.ceil(MAXH * .18)); dmiss++; combo = 0;
        await say(`バチッ！ ${ko(opts[j])} では ひらかない…`);
        if (hearts <= 0) return dDefeat(di);
        opts.splice(j, 1);
      }
    }
    if (fl.q) {
      dReset(); dprop.chest = 'closed';
      await say('へやの おくに 宝箱がある。石版の 内容の しつもんに 答えると あく。');
      const q = fl.q, opts = shuffle(q.o.map((o, k) => [o, q.oj[k], k === 0]));
      let jp = false;
      while (true) {
        acts.innerHTML = `<div class="spell ko"><span class="lab">宝箱のしつもん</span>${esc(q.s)}${jp ? `<span class="tr">${esc(q.sj)}</span>` : ''}</div>`;
        const box = document.createElement('div'); box.className = 'choices'; acts.appendChild(box);
        box.innerHTML = opts.map((o, j) => `<button type="button" data-j="${j}"><span class="ko">${esc(o[0])}</span>${jp ? `<small class="oj">${esc(o[1])}</small>` : ''}</button>`).join('') + `<button type="button" data-j="jp">${jp ? '日本語をかくす' : '日本語も見る'}</button>`;
        const j = await Q(new Promise(r => box.querySelectorAll('button').forEach(bt => bt.onclick = () => { sfx('sel'); r(bt.dataset.j); })));
        if (j === 'jp') { jp = !jp; continue; }
        if (opts[+j][2]) { dprop.chest = 'open'; sfx('win'); me.coins = (me.coins || 0) + 3; store(); hud(); burst(236, GY - 20, ['#ffd23f', '#fff', '#ffe9a0'], 24); await say(`宝箱が あいた！　コイン +3　（${esc(q.oj[0])}）`); await sleep(900); break; }
        dprop.chest = 'mimic'; sfx('dmg'); shakeT = 10; hero.flash = performance.now() + 400; hurt(Math.ceil(MAXH * .18)); dmiss++; combo = 0;
        await say('ミミックだった！　ガブッ！'); await sleep(500); dprop.chest = 'closed';
        if (hearts <= 0) return dDefeat(di);
        opts.splice(+j, 1);
      }
    }
  }
  // 最後の部屋：並べかえボス
  dReset(); bgm('boss');
  await say('…いちばん おくの へやだ。');
  const bossId = pick(AREAS.map(a => a.boss)); foe.id = bossId; [foe.s, foe.w] = SPR[bossId]; foe.sc = 1; foe.boss = true; foe.vis = true; foe.dx = 0;
  sfx('appear'); await anim(420, p => { foe.a = p; foe.dx = (1 - p) * 70; });
  const fin = st.final.slice(0, 2); foe.max = foe.hp = fin.length; foe.nm = ''; foe.lv = 0;
  await say(`ことばを ばらばらにする ボスが あらわれた！　文を 正しい じゅんばんに ならべて こうげきしよう。`);
  for (const F of fin) {
    const toks = F.toks || F.s.split(/\s+/), sep = (D.lang === 'zh' ? '' : ' '); let ok = false;
    while (!ok) {
      msgEl.innerHTML = `ならべかえよう！<span class="tr">${esc(st.floors[F.i].ja || '')}</span>`;
      const got = await reorderPick(toks, `ならべかえ（${F.i + 1}かいの石版の文）`, sep, st.floors[F.i].ja);
      const ans = got.join(sep);
      acts.innerHTML = `<div class="spell ko"><span class="lab">ならべかえ（${F.i + 1}かいの石版の文）</span><span class="built">${esc(ans)}</span></div>`;

      if (ans === toks.join(sep)) {
        ok = true; acts.querySelector('.built').classList.add('okk'); speak(F.s);
        await heroAttack(100); foe.hp--; await say('文が つながった！　こうげき！'); await sleep(900);
      } else {
        sfx('miss'); dmiss++; combo = 0; await say(`ちがう じゅんばんだ…　正しくは「${ko(F.s)}」`); await foeAttack(); hurt(Math.ceil(MAXH * .18));
        if (hearts <= 0) return dDefeat(di);
        await sleep(1400);
      }
    }
  }
  await foeOut(true); bgm(null); sfx('win');
  const stars = dmiss === 0 ? 3 : dmiss <= 3 ? 2 : 1;
  save.dun = save.dun || {}; save.dun[di] = Math.max(save.dun[di] || 0, stars); me.cnt.dun = (me.cnt.dun || 0) + 1; checkMissions(); me.coins = (me.coins || 0) + 10; store(); hud();
  await say(`ダンジョン クリア！　コイン +10`);
  acts.innerHTML = `<div class="res">${[1, 2, 3].map(i => `<img alt="" src="${i <= stars ? starOn : starOff}">`).join('')}</div><div class="got">${st.floors.flatMap(f => f.words).map(w => `<span>${ko(w.w)}${esc(w.m)}</span>`).join('')}</div>`;
  const box = document.createElement('div'); box.className = 'row'; acts.appendChild(box);
  box.innerHTML = '<button type="button">ダンジョンのいりぐちへ</button>'; box.querySelector('button').focus({ preventScroll: true });
  await Q(new Promise(r => box.querySelector('button').onclick = r)); sfx('sel');
  return dungeonList();
}
async function dDefeat(di) {
  bgm(null); sfx('lose'); clearOv();
  await anim(500, p => hero.dy = p * 6);
  await say('やられてしまった…　石版の文は おぼえているよ。');
  hero.dy = 0;
  const i = await buttons(['さいしょから もういちど', 'ダンジョンのいりぐちへ']);
  return i === 0 ? dungeon(di) : dungeonList();
}

// ---------- 屋台ロールプレイ ----------
// おつかいメモ(日本語)どおりに、店の人の質問に合うフレーズを選んで注文する
const YT = window.WQ_YATAI;
const ystate = { owner: null, bounce: 0, steam: [], food: null };
// ---------- カートゥーン風：屋台 ----------
const YBG = (() => {
  const [c, x] = mkHi(W, H), R = rng(31);
  x.fillStyle = '#2a2456'; x.fillRect(0, 0, W, 128);
  x.fillStyle = '#322b66'; for (let yy = 0; yy < 128; yy += 20) for (let xx = (yy / 20 & 1) * 20; xx < W; xx += 40) x.fillRect(xx, yy, 20, 20);
  x.fillStyle = '#ffffff16'; for (let yy = 2; yy < 128; yy += 4) for (let xx = 2; xx < W; xx += 4) { x.beginPath(); x.arc(xx, yy, .5, 0, 7); x.fill(); }
  for (let i = 0; i < 22; i++) { x.fillStyle = '#ffffffcc'; x.beginPath(); x.arc(R() * W, R() * 50, R() * .7 + .4, 0, 7); x.fill(); }
  toonShape(x, circleP(40, 22, 9), '#fff6c4'); x.fillStyle = '#2a2456'; x.beginPath(); x.arc(45, 18, 8, 0, 7); x.fill();
  let bx = -6; while (bx < W) { const bw = 26 + R() * 30 | 0, bh = 40 + R() * 50 | 0; toonShape(x, rrP(bx, 128 - bh, bw, bh + 4, 3), R() > .5 ? '#463d7e' : '#3e366f', 1.2); for (let wy = 128 - bh + 6; wy < 118; wy += 10) for (let wx = bx + 5; wx < bx + bw - 6; wx += 9) if (R() > .45) { x.beginPath(); x.roundRect(wx, wy, 5, 5, 1.2); x.fillStyle = R() > .3 ? '#ffd27a' : '#ff9e7a'; x.fill(); } bx += bw + 2; }
  for (let y = 128; y < H; y += 13) for (let xx = 0; xx < W; xx += 24) { x.fillStyle = ((xx / 24 + (y - 128) / 13) & 1) ? '#5a4f7e' : '#665a8c'; x.fillRect(xx, y, 24, 13); }
  x.fillStyle = INK; x.fillRect(0, 127.4, W, LW);
  x.strokeStyle = INK; x.lineWidth = .8; x.beginPath(); x.moveTo(0, 14); x.quadraticCurveTo(160, 34, W, 14); x.stroke();
  return c;
})();
function drawYatai(t) {
  cx.drawImage(YBG, 0, 0);
  for (let i = 0; i < 9; i++) { const lx = 10 + i * 38, ly = 14 + Math.sin(i / 8 * Math.PI) * 18 + 4, on = (t / 500 + i) % 6 > .4;
    if (on) { const g = cx.createRadialGradient(lx, ly + 4, 1, lx, ly + 4, 12); g.addColorStop(0, '#ff6b6b55'); g.addColorStop(1, '#ff6b6b00'); cx.fillStyle = g; cx.fillRect(lx - 12, ly - 8, 24, 24); }
    toonShape(cx, P(x => x.ellipse(lx, ly + 4, 4, 5, 0, 0, 7)), on ? '#ff4d5e' : '#c23a4a', .6, .8); cx.fillStyle = '#ffd23f'; cx.fillRect(lx - 2.5, ly - 1.4, 5, 1.4); cx.fillRect(lx - 2.5, ly + 8.2, 5, 1.4); }
  toonShape(cx, rrP(167, 50, 5, 82, 1.5), '#8a5228', 1); toonShape(cx, rrP(297, 50, 5, 82, 1.5), '#8a5228', 1);
  // しまもようの 屋根（ふちは まるく）
  cx.save(); cx.translate(1.6, 1.6); cx.beginPath(); cx.roundRect(158, 38, 148, 16, 3); for (let i = 0; i < 9; i++) cx.arc(166 + i * 16, 54, 8, 0, Math.PI); cx.fillStyle = INK; cx.fill(); cx.restore();
  for (let i = 0; i < 9; i++) { cx.beginPath(); cx.moveTo(158 + i * 16 + (i ? 0 : 3), 38); cx.lineTo(174 + i * 16, 38); cx.lineTo(174 + i * 16, 54); cx.arc(166 + i * 16, 54, 8, 0, Math.PI); cx.closePath(); cx.fillStyle = i % 2 ? '#fff4e0' : '#e8433f'; cx.fill(); }
  cx.beginPath(); cx.moveTo(158, 54); cx.lineTo(158, 41); cx.quadraticCurveTo(158, 38, 161, 38); cx.lineTo(303, 38); cx.quadraticCurveTo(306, 38, 306, 41); cx.lineTo(306, 54); for (let i = 8; i >= 0; i--) cx.arc(166 + i * 16, 54, 8, 0, Math.PI, false); cx.lineWidth = LW; cx.strokeStyle = INK; cx.stroke();
  toonShape(cx, rrP(198, 20, 68, 19, 4), '#fff4e0', 1.4);
  cx.fillStyle = '#c0282c'; cx.font = (YT.signFont || '13px "Do Hyeon", sans-serif'); cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(YT.sign, 232, 30);
  const o = SPR[YT.owner]; if (o) { const b = Math.sin(t / 300) * .8 - ystate.bounce; cx.drawImage(o[0], 236 - o[0].width / 2, 126 - o[0].height * .78 + b); }
}
function drawCounter(t) {
  toonShape(cx, rrP(160, 118, 144, 34, 2), '#a8683c', 1.6);
  toonShape(cx, rrP(156, 112, 152, 8, 3), '#c97f3c', 1);
  cx.fillStyle = '#8a5228'; for (let i = 172; i < 300; i += 14) cx.fillRect(i, 123, .9, 26);
  // 鍋と 湯気
  toonShape(cx, P(x => { x.moveTo(250, 103); x.lineTo(286, 103); x.quadraticCurveTo(286, 113, 278, 113); x.lineTo(258, 113); x.quadraticCurveTo(250, 113, 250, 103); x.closePath(); }), '#4f4a66', 1);
  cx.fillStyle = '#ff6a3a'; cx.beginPath(); cx.ellipse(268, 103.5, 17, 2.2, 0, 0, 7); cx.fill(); cx.fillStyle = '#ffe9c0'; for (let i = 0; i < 5; i++) { cx.beginPath(); cx.ellipse(256 + i * 6, 103 + (i % 2) * .6, 2, 1, 0, 0, 7); cx.fill(); }
  if (Math.random() < .2) ystate.steam.push({ x: 254 + Math.random() * 28, y: 100, l: 40 });
  cx.fillStyle = '#ffffff55'; for (let i = ystate.steam.length - 1; i >= 0; i--) { const p = ystate.steam[i]; p.y -= .4; p.x += Math.sin((p.l + i) / 6) * .3; cx.beginPath(); cx.arc(p.x, p.y, 1.6 + (40 - p.l) / 20, 0, 7); cx.fill(); if (--p.l <= 0) ystate.steam.splice(i, 1); }
  if (ystate.food) { toonShape(cx, P(x => x.ellipse(199, 110, 16, 3.5, 0, 0, 7)), '#fff', .8, .9); for (let i = 0; i < ystate.food; i++) toonShape(cx, P(x => x.ellipse(190 + i * 8, 107, 3, 2.2, 0, 0, 7)), '#ff7a45', .3, .6); }
}
function numKo(n) {
  const d = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
  const man = Math.floor(n / 10000), th = Math.floor(n % 10000 / 1000), hu = Math.floor(n % 1000 / 100);
  let s = man ? (man === 1 ? '만' : d[man] + '만') : '';
  let r = (th ? (th === 1 ? '천' : d[th] + '천') : '') + (hu ? (hu === 1 ? '백' : d[hu] + '백') : '');
  return [s, r].filter(Boolean).join(' ');
}
const yen = n => n.toLocaleString('ja-JP');
// 言語ごとの差は data-<言語>-yatai.js 側（line=注文の言い方、num=数の読み方、cur=通貨、unit=値段のきざみ、huh=聞き返し）
const yNum = n => YT.num ? YT.num(n) : numKo(n);
const yPrice = (ask, n) => { const t = ask.replace('{p}', yNum(n)); return t[0].toUpperCase() + t.slice(1); };
const yLine = (f, c, form) => YT.line ? YT.line(f, c, form) : `${f.w} ${form ? c[2] : c[0]} ${YT.order.tail}`;
async function ownerSays(k, j) {
  ystate.bounce = 0; anim(300, p => ystate.bounce = Math.sin(p * Math.PI) * 3);
  speak(k); await say(`${esc(YT.ownerName)}「${ko(k)}」<span class="tr">${esc(j)}</span>`);
}
async function yatai() {
  if (!YT) return home();
  scene = 'yatai'; clearOv(); parts.length = 0; amb.length = 0; foe.vis = false; foe.max = 0; hero.vis = true; hero.dx = 10; hero.dy = 0; ystate.food = 0; hud(); bgm('title');
  // おつかいメモを決める
  const food = pick(YT.menu), cnt = pick(YT.count), memo = [], picks = {};
  memo.push(`${food.m}を ${cnt[1]}つ`);
  let takeout = false;
  const steps = YT.steps.filter(st => !st.when || st.when === 'takeout' || food[st.when]);
  for (const st of steps) if (st.opts) { const o = pick(st.opts); picks[st.id] = o; if (st.id === 'eat') takeout = o === st.opts[1]; }
  const total = food.p * cnt[1];
  const live = steps.filter(st => st.when !== 'takeout' || takeout);
  live.forEach(st => { if (picks[st.id] && st.id !== 'bye') memo.push(picks[st.id].j); });
  let miss = 0; const used = [];
  const memoHTML = () => `<div class="memo"><b>おつかいメモ</b>${memo.map(m => `<span>${esc(m)}</span>`).join('')}</div>`;
  await say(`${esc(YT.stall)}に やってきた。メモのとおりに ${esc(D.langName)}で ちゅうもんしよう。`);
  acts.innerHTML = memoHTML() + '<div class="row"><button type="button">ちゅうもんする</button></div>';
  await Q(new Promise(r => acts.querySelector('button').onclick = r)); sfx('sel');
  async function choose(opts, right, onWrong) { // opts: [{k,j?,note?}]
    while (true) {
      acts.innerHTML = memoHTML(); const box = document.createElement('div'); box.className = 'choices'; acts.appendChild(box);
      box.innerHTML = opts.map((o, j) => `<button type="button" data-j="${j}"><kbd>${j + 1}</kbd><span class="${o.ja ? '' : 'ko'}">${esc(o.k)}</span></button>`).join('');
      box.querySelector('button').focus({ preventScroll: true });
      const j = await Q(new Promise(r => box.querySelectorAll('button').forEach(b => b.onclick = () => { sfx('sel'); r(+b.dataset.j); })));
      if (opts[j] === right) { if (!right.ja) speak(right.k); else { used.push({ k: right.price, j: right.k }); sfx('card'); return; } used.push(right); sfx('card'); return; }
      miss++; combo = 0; sfx('miss'); shakeT = 4;
      await say(`${esc(YT.ownerName)}「${ko(YT.huh || '네?')}」　${esc(onWrong(opts[j]))}`); await sleep(900);
      opts.splice(j, 1);
    }
  }
  // 1. ちゅうもん
  await ownerSays(YT.order.ask, YT.order.askj);
  const other = pick(YT.menu.filter(m => m !== food)), oc = pick(YT.count.filter(c => c !== cnt));
  const right = { k: yLine(food, cnt, false), j: `${food.m}を${cnt[1]}つください` };
  const oOpts = shuffle([right,
    { k: yLine(food, cnt, true), why: typeof YT.countNote === 'function' ? YT.countNote(food, cnt) : YT.countNote },
    { k: yLine(food, oc, false), why: `それだと ${oc[1]}つ になるよ` },
    { k: yLine(other, cnt, false), why: `${other.w} は「${other.m}」だよ` }].filter((o, i, a) => a.findIndex(x => x.k === o.k) === i));
  await choose(oOpts, right, o => o.why);
  ystate.food = 0;
  // 2. 質問に答える
  for (const st of live) {
    if (st.price) {
      const U = YT.unit || 1000, cur = YT.cur || 'ウォン';
      await ownerSays(yPrice(st.ask, total), 'いくらと言っている？');
      const cands = new Set([total]); [total + U, total - U, total * 2, total + U * 10, total + U * 2, total + U / 2].forEach(v => { if (v > 0 && v % 1 === 0 && cands.size < 4) cands.add(v); });
      const ps = shuffle([...cands].map(v => ({ k: yen(v) + cur, v })));
      msgEl.innerHTML = `${esc(YT.ownerName)}「${ko(yPrice(st.ask, total))}」<span class="tr">いくらと言っている？</span>`;
      const pr = ps.map(p => ({ k: p.k, v: p.v, ja: true, price: yPrice(st.ask, total) })); const say2 = yPrice(st.ask, total);
      await choose(pr, pr.find(p => p.v === total), o => { setTimeout(() => speak(say2), 600); return `${o.k}ではないよ。もう一度 聞いてみよう。`; });
      continue;
    }
    await ownerSays(st.ask, st.askj);
    const rightO = picks[st.id];
    const opts = shuffle([...st.opts.map(o => ({ ...o })), ...(st.extra || []).map(o => ({ ...o }))]);
    const r2 = opts.find(o => o.k === rightO.k);
    await choose(opts, r2, o => o.note || `メモは「${rightO.j}」。「${o.k}」は「${o.j}」だよ`);
    if (st.id === 'eat') { ystate.food = cnt[1]; sfx('card'); }
  }
  ystate.food = cnt[1];
  const stars = miss === 0 ? 3 : miss <= 2 ? 2 : 1;
  me.yatai = (me.yatai || 0) + 1; me.coins = (me.coins || 0) + 3; store(); hud(); bgm(null); sfx('win');
  burst(200, 100, ['#ffd23f', '#ff5a2a', '#fff'], 22);
  await say(`${food.m}を ${cnt[1]}つ 手に入れた！　ちゅうもん せいこう。コイン +3`);
  acts.innerHTML = `<div class="res">${[1, 2, 3].map(i => `<img alt="" src="${i <= stars ? starOn : starOff}">`).join('')}</div><div class="got phr">${used.filter(u => u.j).map(u => `<span>${ko(u.k)}${esc(u.j)}</span>`).join('')}</div>`;
  const box = document.createElement('div'); box.className = 'row'; acts.appendChild(box);
  box.innerHTML = `<button type="button" data-i="0">もう一度ちゅうもんする</button><button type="button" data-i="1">${D.yataiOnly ? 'タイトルにもどる' : '村にもどる'}</button>`;
  box.querySelector('button').focus({ preventScroll: true });
  const i = await Q(new Promise(r => box.querySelectorAll('button').forEach(b => b.onclick = () => { sfx('sel'); r(+b.dataset.i); })));
  return i === 0 ? yatai() : home();
}
async function playGame(fn, back) {
  if (quitP) return;
  quitHit = false; quitP = new Promise((_, rej) => quitRej = rej); quitP.catch(() => {}); $('bQuit').hidden = false;
  const stop = () => { quitP = quitRej = null; quitHit = false; $('bQuit').hidden = true; };
  try { const r = await fn(); stop(); return r; }
  catch (e) { stop(); if (e !== QUIT) throw e; keyHook = null; fishState.bite = 0; hero.dx = 0; foe.vis = false; clearOv(); parts.length = 0; sfx('hop'); toast('とちゅうで やめた'); return back(); }
}
function home() { return D.yataiOnly ? title() : goMap(); }
async function goVil() { if (!(me.pos && me.pos.v)) me.pos = { a: me.pos ? me.pos.a : area, x: VILLAGE[0], y: VILLAGE[1], v: 1 }; return goMap(); }

// ---------- ずかん ----------
// ずかん：しぼりこみ・さがす・ページ。カードを えらぶと 例文・読み上げ・記録
const zf = { tab: 'all', q: '', page: 0 }, ZPAGE = 60;
function openZukan() {
  const z = $('zukan'); z.hidden = false;
  const n = Object.keys(save.cards).length, st = starCount(), rv = save.rv || {}, d = today();
  $('zCount').textContent = `${n} / ${WORDS.length} 枚　★ ${st}`;
  const TABS = [['all', 'ぜんぶ'], ['star', '★'], ['half', 'うろ覚え'], ['weak', 'にがて'], ['req', 'たのまれ中'], ['no', 'まだ']];
  const weakScore = w => (rv[w.w] ? rv[w.w].x : 0);
  let list = WORDS.map((w, i) => ({ w, i }));
  const reqW = new Set((save.req || []).map(r => r.w));
  if (zf.tab === 'star') list = list.filter(x => save.cards[x.w.w]?.lv === 2);
  if (zf.tab === 'half') list = list.filter(x => save.cards[x.w.w]?.lv === 1);
  if (zf.tab === 'weak') list = list.filter(x => weakScore(x.w) > 0).sort((a, b) => weakScore(b.w) - weakScore(a.w));
  if (zf.tab === 'req') list = list.filter(x => reqW.has(x.w.w));
  if (zf.tab === 'no') list = list.filter(x => !save.cards[x.w.w]);
  if (zf.q) { const q = zf.q.toLowerCase(); list = list.filter(x => save.cards[x.w.w] && (x.w.w.toLowerCase().includes(q) || x.w.m.includes(zf.q) || (x.w.p || '').toLowerCase().includes(q))); }
  const pages = Math.max(1, Math.ceil(list.length / ZPAGE)); zf.page = Math.min(zf.page, pages - 1);
  const show = list.slice(zf.page * ZPAGE, zf.page * ZPAGE + ZPAGE);
  $('zDet').innerHTML = `<div class="ztabs">${TABS.map(([k, l]) => `<button type="button" data-t="${k}" class="${zf.tab === k ? 'on' : ''}">${l}</button>`).join('')}<input id="zQ" type="search" placeholder="さがす（ことば・意味）" value="${esc(zf.q)}" aria-label="カードを さがす"></div><p class="help">${list.length}枚${pages > 1 ? `　${zf.page + 1}/${pages}ページ` : ''}　カードを えらぶと、例文・読み上げ・記録が 出ます。${zf.tab === 'weak' ? '（まちがえた 回数が 多い 順）' : ''}</p>`;
  $('zGrid').innerHTML = show.map(({ w, i }) => save.cards[w.w]
    ? `<button type="button" class="card${save.cards[w.w].lv === 2 ? ' lv2' : ''}${weakScore(w) > 0 ? ' weak' : ''}" data-i="${i}"><span class="ko">${esc(w.w)}</span><small>${esc(w.m)}</small></button>`
    : `<button type="button" class="card no" disabled><span class="ko">${reqW.has(w.w) ? esc(w.m) : '？？？'}</span><small>No.${i + 1}${reqW.has(w.w) ? '　たのまれ中' : ''}</small></button>`).join('')
    + (pages > 1 ? `<div class="zpage"><button type="button" id="zPrev"${zf.page ? '' : ' disabled'}>◀ まえ</button><button type="button" id="zNext"${zf.page < pages - 1 ? '' : ' disabled'}>つぎ ▶</button></div>` : '');
  $('zDet').querySelectorAll('[data-t]').forEach(b => b.onclick = () => { zf.tab = b.dataset.t; zf.page = 0; sfx('sel'); openZukan(); });
  $('zQ').oninput = e => { zf.q = e.target.value.trim(); zf.page = 0; clearTimeout(zf.tm); zf.tm = setTimeout(() => { openZukan(); const q = $('zQ'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }, 300); };
  if ($('zPrev')) { $('zPrev').onclick = () => { zf.page--; openZukan(); }; $('zNext').onclick = () => { zf.page++; openZukan(); }; }
  $('zGrid').querySelectorAll('button[data-i]').forEach(b => b.onclick = () => {
    const w = WORDS[+b.dataset.i], c = save.cards[w.w], r = rv[w.w];
    const rec = `<p class="zrec">たおした回数 ${c.n || 1}　・　${c.lv === 2 ? '★' : 'うろ覚え'}　・　まちがえ ${r ? r.x : 0}${r && r.t != null ? `　・　さいごに 見たのは ${d - r.t === 0 ? 'きょう' : (d - r.t) + '日前'}` : ''}</p>`;
    const ex = w.free ? '' : (() => { const [a, cc] = w.s.split('＿＿'); return `<p class="ko" style="font-size:20px;margin:8px 0 2px">${esc(a)}<span class="ans">${esc(w.a)}</span>${esc(cc ?? '')}</p><p style="margin:0 0 10px;color:#c9d2ff">${esc(w.t)}</p>`; })();
    $('zDet').querySelector('.zdet')?.remove();
    $('zDet').insertAdjacentHTML('beforeend', `<div class="zdet"><span class="ko big">${esc(w.w)}</span>${w.p ? '　' + esc(w.p) : ''}　${esc(w.m)}${ex}${rec}<div class="row"><button type="button" id="zW">単語を読む</button>${w.free ? '' : '<button type="button" id="zS">例文を読む</button>'}</div></div>`);
    $('zW').onclick = () => speak(w.w); if ($('zS')) $('zS').onclick = () => speak(w.s.replace('＿＿', w.a));
    $('zDet').querySelector('.zdet').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
}
$('zClose').onclick = () => { $('zukan').hidden = true; };
addEventListener('keydown', e => { if (e.key === 'Escape') $('zukan').hidden = true; });
$('bZukan').onclick = () => { sfx('sel'); openZukan(); };
{ const box = $('setBox'), bt = $('bSet'), set = open => { box.hidden = !open; bt.setAttribute('aria-expanded', open); bt.textContent = open ? '⚙ 設定を とじる' : '⚙ 設定'; try { localStorage.setItem('wq_setopen', open ? '1' : ''); } catch (_) {} }; set(localStorage.getItem('wq_setopen') === '1'); bt.onclick = () => { sfx('sel'); set(box.hidden); }; }
// 戦闘中は 2回 おすと タイトルへ（その戦闘で 手に入る はずだった ものは なし）
let titleArm = 0;
$('bTitle').onclick = () => {
  if (scene === 'battle' || scene === 'dungeon') {
    const b = $('bTitle');
    if (Date.now() - titleArm > 3000) { titleArm = Date.now(); sfx('sel'); b.textContent = 'もう一度 おすと タイトルへ（この戦闘は なし）'; b.classList.add('warn'); setTimeout(() => { if (Date.now() - titleArm >= 2900) { b.textContent = 'タイトル'; b.classList.remove('warn'); } }, 3000); return; }
    store(); location.reload(); return;
  }
  sfx('sel'); held = null; walkQueue = []; townPos = null; title(); };
$('bQuit').onclick = () => { if (!quitRej || quitHit) return; sfx('sel'); quitHit = true; clearInterval(typing); typing = null; msgEl.onclick = null; msgEl.textContent = 'やめています…'; acts.innerHTML = ''; quitRej(QUIT); };
$('bMap').onclick = () => { sfx('sel'); if (scene !== 'battle' && scene !== 'dungeon') { if (scene === 'town' || (me.pos && me.pos.v)) { townPos = null; [pos.x, pos.y] = VILLAGE; pos.px = pos.py = 0; me.pos = { a: area, x: VILLAGE[0], y: VILLAGE[1] }; store(); } goMap(null, 'map'); } };
$('bSnd').onclick = () => { me.muted = !me.muted; audio(); if (master) master.gain.value = me.muted ? 0 : .5; store(); hud(); };
$('bTts').onclick = () => { me.tts = !me.tts; store(); hud(); };
$('bTime').onclick = () => { me.timer = !timerOn(); store(); hud(); };


// ---------- ⑥ なかまの おしゃべり（マップを 歩いていると ときどき 話しかけてくる） ----------
const CHAT_AREA = [
  ['草の においが するね。ここから 冒険が はじまったんだよね。', 'まものの 名前って、ことばの 名前なんだね。ふしぎ！'],
  ['森の おくから だれかが 見てる 気が する…', '木の 葉っぱが ささやいてる。なんて 言ってるのかな？'],
  ['こだまが ぼくたちの ことばを まねしてる！', 'くらいね…　でも ことばを 思い出すと 元気が 出るよ。'],
  ['さむい…　カエルの 手、つめたいよ。', '雪の 上に 単語を 書いたら、すぐ きえちゃった。'],
  ['波の 音って、聞き取りの れんしゅうに なるかも。', 'すなはまに 貝がらが いっぱい。ひとつ ひろっていい？'],
  ['まおうの 城…　でも みんな いっしょなら こわくない。', 'ここまで 来られたのは、たくさん まちがえて 覚えたからだよ。']
];
const CHAT_TIP = {
  megane: [(w, m) => `「${w}」は「${m}」。わすれないように、心の中で 3回 言ってみよう。`, (w, m) => `ふむ。「${w}」＝「${m}」。にた ことばと まちがえないように。`],
  tori: [(w, m) => `「${w}」！「${w}」！　${m}！　…くちぐせに なっちゃった。`, (w, m) => `とりは「${w}」が すき！　だって「${m}」だもん！`]
};
const CHAT_ASK = { megane: 'もんだい。「W」の 意味は？', tori: '「W」って どういう 意味？　とり、わすれちゃった！' };
const CHAT_OK = { megane: 'せいかい。さすがだね。', tori: 'それそれ！　カエル すごーい！' };
let chatSteps = 0;
async function allyChat() {
  const al = pick(party()), A = AREAS[area], th = A.th || 0;
  const owned = Object.keys(save.cards).filter(w => byW[w] && !byW[w].free).map(w => byW[w]);
  const kind = owned.length < 3 ? 0 : Math.random() < .3 ? 0 : Math.random() < .55 ? 1 : 2;
  me.cnt.chat = (me.cnt.chat || 0) + 1; store();
  held = null; chatAlly = { id: al.id, t0: performance.now() }; sfx('sel');
  if (kind === 0) { await say(`<b>${esc(al.name)}</b>「${esc(pick(CHAT_AREA[th % 6]))}」`); await buttons(['▶ つぎへ']); }
  else if (kind === 1) { const w = reviewPick(owned); speak(w.w); await say(`<b>${esc(al.name)}</b>「${pick(CHAT_TIP[al.id] || CHAT_TIP.megane)(ko(w.w), esc(w.m))}」`); await buttons(['▶ つぎへ']); }
  else {
    const w = reviewPick(owned); await say(`<b>${esc(al.name)}</b>「${(CHAT_ASK[al.id] || CHAT_ASK.megane).replace('W', ko(w.w))}」`); await sleep(500);
    const ok = await quizWord(w, 0);
    if (ok) { sfx('card'); me.coins = (me.coins || 0) + 1; store(); hud(); await say(`<b>${esc(al.name)}</b>「${CHAT_OK[al.id] || CHAT_OK.megane}」<span class="tr">コイン +1</span>`); }
    else await say(`<b>${esc(al.name)}</b>「そっか、「${ko(w.w)}」は「${esc(w.m)}」だったね。いっしょに 覚えよう！」`);
    await buttons(['▶ つぎへ']);
  }
  chatAlly = null; checkMissions(); renderMap();
}

// ---------- ⑧ 家・へやづくり（家具に ことばの 名前が つく） ----------
const FURN = [
  { id: 'rug', j: 'じゅうたん', p: 8, n: { ko: '카펫', en: 'rug', zh: '地毯', fr: 'tapis', it: 'tappeto' }, r: [118, 146, 92, 20] },
  { id: 'window', j: 'まど', p: 10, n: { ko: '창문', en: 'window', zh: '窗户', fr: 'fenêtre', it: 'finestra' }, r: [136, 26, 48, 40] },
  { id: 'plant', j: 'うえき', p: 10, n: { ko: '화분', en: 'plant', zh: '植物', fr: 'plante', it: 'pianta' }, r: [104, 100, 18, 34] },
  { id: 'clock', j: 'とけい', p: 12, n: { ko: '시계', en: 'clock', zh: '钟', fr: 'horloge', it: 'orologio' }, r: [210, 26, 20, 20] },
  { id: 'chair', j: 'いす', p: 12, n: { ko: '의자', en: 'chair', zh: '椅子', fr: 'chaise', it: 'sedia' }, r: [80, 104, 18, 30] },
  { id: 'picture', j: '絵', p: 15, n: { ko: '그림', en: 'picture', zh: '画', fr: 'tableau', it: 'quadro' }, r: [64, 34, 30, 22] },
  { id: 'lamp', j: 'ランプ', p: 15, n: { ko: '램프', en: 'lamp', zh: '台灯', fr: 'lampe', it: 'lampada' }, r: [48, 80, 12, 18] },
  { id: 'desk', j: 'つくえ', p: 20, n: { ko: '책상', en: 'desk', zh: '书桌', fr: 'bureau', it: 'scrivania' }, r: [36, 98, 42, 36] },
  { id: 'shelf', j: '本だな', p: 25, n: { ko: '책장', en: 'bookshelf', zh: '书架', fr: 'étagère', it: 'libreria' }, r: [6, 52, 28, 82] },
  { id: 'sofa', j: 'ソファ', p: 30, n: { ko: '소파', en: 'sofa', zh: '沙发', fr: 'canapé', it: 'divano' }, r: [14, 142, 70, 28] },
  { id: 'bed', j: 'ベッド', p: 35, n: { ko: '침대', en: 'bed', zh: '床', fr: 'lit', it: 'letto' }, r: [236, 104, 70, 34] },
  { id: 'closet', j: 'たんす', p: 40, n: { ko: '옷장', en: 'wardrobe', zh: '衣柜', fr: 'armoire', it: 'armadio' }, r: [196, 62, 34, 72] }
];
const fName = f => f.n[D.lang] || f.n.en;
const ROOMBG = (() => {
  const [c, x] = mkHi(W, H);
  x.fillStyle = '#ffeccc'; x.fillRect(0, 0, W, 136);
  x.fillStyle = '#ffe0b3'; for (let i = 0; i < W; i += 20) x.fillRect(i, 0, 10, 136);
  x.fillStyle = '#ffffff55'; for (let yy = 6; yy < 128; yy += 10) for (let xx = (yy / 10 & 1) * 10 + 5; xx < W; xx += 20) { x.beginPath(); x.arc(xx, yy, .9, 0, 7); x.fill(); }
  x.fillStyle = '#d9a86a'; x.fillRect(0, 128, W, 8); x.fillStyle = INK; x.fillRect(0, 127.4, W, LW); x.fillRect(0, 135.4, W, LW);
  for (let y = 136; y < H; y += 11) for (let i = ((y - 136) / 11 % 2) * 14 - 14; i < W; i += 28) { x.beginPath(); x.roundRect(i + .4, y + .4, 27.2, 10.2, 1.5); x.fillStyle = (i / 28 + y) & 1 ? '#c48a52' : '#b97f48'; x.fill(); x.lineWidth = .6; x.strokeStyle = '#7a4f2a'; x.stroke(); }
  return c;
})();
function drawFurn(f, t) {
  // 家具は 角を まるく、ふち線は こい むらさき（カートゥーン風）
  const [X, Y, w, h] = f.r, R = (a, b, c, d, col) => { cx.fillStyle = col; cx.beginPath(); cx.roundRect(X + a, Y + b, c, d, Math.min(2.2, c / 2.5, d / 2.5)); cx.fill(); };
  const O = INK;
  if (f.id === 'rug') { R(4, 0, w - 8, h, O); R(0, 4, w, h - 8, O); R(5, 1, w - 10, h - 2, '#d0485a'); R(1, 5, w - 2, h - 10, '#d0485a'); R(10, 6, w - 20, h - 12, '#f4c95d'); R(16, 9, w - 32, 2, '#d0485a'); }
  if (f.id === 'window') { R(0, 0, w, h, O); R(2, 2, w - 4, h - 4, '#8fd0ff'); R(2, 2, w - 4, 10, '#b8e4ff'); R(w / 2 - 1, 2, 2, h - 4, O); R(2, h / 2 - 1, w - 4, 2, O); R(-4, -2, 8, h + 4, '#e8606e'); R(w - 4, -2, 8, h + 4, '#e8606e'); R(-6, -4, w + 12, 3, '#8a5a30'); const cl = (t / 80 | 0) % 60; R(6 + cl % 30, 6, 8, 2, '#fff'); }
  if (f.id === 'plant') { R(4, 20, 10, 14, O); R(5, 21, 8, 12, '#c8643c'); R(4, 20, 10, 2, '#e07a50'); R(8, 6, 2, 15, '#3f8f3a'); R(2, 4, 6, 6, '#4fb04a'); R(10, 0, 7, 7, '#4fb04a'); R(0, 12, 7, 5, '#3f9a3c'); R(11, 10, 6, 5, '#3f9a3c'); }
  if (f.id === 'clock') { R(2, 0, 16, 20, O); R(0, 2, 20, 16, O); R(3, 2, 14, 16, '#fff6e0'); R(2, 3, 16, 14, '#fff6e0'); R(9, 4, 2, 6, O); const a = (t / 1000) % 60 / 60 * 6.28; R(10 + Math.round(Math.sin(a) * 5), 10 - Math.round(Math.cos(a) * 5), 1, 1, '#e8606e'); R(9, 9, 6, 2, O); }
  if (f.id === 'chair') { R(2, 0, 3, 30, O); R(3, 1, 1, 28, '#a0612b'); R(2, 14, 14, 4, O); R(3, 15, 12, 2, '#c97f3c'); R(13, 17, 3, 13, O); R(2, 0, 12, 3, O); R(3, 1, 10, 1, '#c97f3c'); }
  if (f.id === 'picture') { R(0, 0, w, h, '#c9a03b'); R(2, 2, w - 4, h - 4, '#8fd0ff'); R(2, 12, w - 4, h - 14, '#6ab04c'); R(18, 5, 5, 5, '#ffd23f'); R(6, 10, 8, 4, '#4f9a3c'); R(-1, -1, w + 2, 1, O); R(-1, h, w + 2, 1, O); }
  if (f.id === 'lamp') { R(0, 0, 12, 8, O); R(1, 1, 10, 6, (t / 700 | 0) % 6 ? '#ffe08a' : '#fff1b8'); R(5, 8, 2, 8, O); R(2, 15, 8, 3, O); }
  if (f.id === 'desk') { R(0, 0, w, 6, O); R(1, 1, w - 2, 4, '#c97f3c'); R(2, 6, 4, 30, O); R(w - 18, 6, 16, 30, O); R(w - 17, 7, 14, 13, '#b06c30'); R(w - 17, 21, 14, 14, '#b06c30'); R(w - 12, 12, 4, 2, '#ffd23f'); R(w - 12, 27, 4, 2, '#ffd23f'); }
  if (f.id === 'shelf') { R(0, 0, w, h, O); R(2, 2, w - 4, h - 4, '#a0612b'); const cols = ['#e8606e', '#4fa3e8', '#ffd23f', '#6ab04c', '#b06cff', '#ff9f43']; for (let s = 0; s < 4; s++) { R(2, 2 + s * 20 + 18, w - 4, 2, O); for (let b = 0; b < 5; b++) R(3 + b * 5, 2 + s * 20 + 6 + (b % 2) * 2, 4, 12 - (b % 2) * 2, cols[(s + b) % 6]); } }
  if (f.id === 'sofa') { R(0, 6, w, h - 6, O); R(6, 0, w - 12, 16, O); R(7, 1, w - 14, 14, '#4f86d0'); R(1, 7, 8, h - 10, '#3f6fb0'); R(w - 9, 7, 8, h - 10, '#3f6fb0'); R(9, 15, w - 18, 9, '#5f9ae0'); R(w / 2, 15, 1, 9, '#3f6fb0'); }
  if (f.id === 'bed') { R(0, 0, 6, h, O); R(1, 1, 4, h - 2, '#a0612b'); R(6, 12, w - 6, h - 16, O); R(7, 13, w - 8, 10, '#fff'); R(7, 13, 16, 8, '#f0f0f8'); R(24, 13, w - 25, 12, '#ff8fa3'); R(24, 13, w - 25, 2, '#ffb3c1'); R(w - 4, 6, 4, h - 6, O); R(6, h - 6, w - 6, 4, '#a0612b'); }
  if (f.id === 'closet') { R(0, 0, w, h, O); R(2, 2, w - 4, h - 4, '#c97f3c'); R(w / 2 - 1, 2, 2, h - 8, O); R(w / 2 - 5, 30, 2, 8, '#ffd23f'); R(w / 2 + 3, 30, 2, 8, '#ffd23f'); R(2, h - 8, w - 4, 2, O); }
}
const roomHas = id => !!(me.room && me.room[id]);
function drawRoom(t) {
  cx.drawImage(ROOMBG, 0, 0);
  const shown = FURN.filter(f => roomHas(f.id) || f === furnPrev);
  shown.sort((a, b) => (a.id === 'rug' ? -1 : 0) - (b.id === 'rug' ? -1 : 0) || (a.r[1] + a.r[3]) - (b.r[1] + b.r[3])).forEach(f => {
    if (f !== furnPrev || roomHas(f.id)) return drawFurn(f, t);
    // ためしおき：ふわふわ 光らせて 点線で かこむ
    const [X, Y, w, h] = f.r, b = Math.sin(t / 180);
    cx.save(); cx.globalAlpha = .75 + b * .2; drawFurn(f, t); cx.restore();
    cx.save(); cx.setLineDash([3, 2]); cx.lineDashOffset = -t / 60; cx.strokeStyle = '#ff8a3d'; cx.lineWidth = 1.2; cx.beginPath(); cx.roundRect(X - 3, Y - 3, w + 6, h + 6, 4); cx.stroke(); cx.restore();
    cx.font = '900 7px "M PLUS Rounded 1c", sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; const tx = Math.min(W - 24, Math.max(24, X + w / 2)), ty = Y > 16 ? Y - 9 : Y + h + 9;
    toonShape(cx, rrP(tx - 20, ty - 5, 40, 10, 5), '#ff8a3d', 1); cx.fillStyle = '#fff'; cx.fillText('ためしおき', tx, ty + .5);
  });
  if (SPR.hero) { const s = SPR.hero[0], bx = 140 + Math.round(Math.sin(t / 900) * 12); cx.fillStyle = '#2b1d3a33'; cx.beginPath(); cx.ellipse(bx, 160.5, 11, 2.2, 0, 0, 7); cx.fill(); cx.drawImage(s, bx - s.width / 2, 160 - s.height - Math.abs(Math.sin(t / 300)) * 1.5); }
  if (roomTag && roomTag.until > performance.now()) { const [X, Y, w] = roomTag.f.r; cx.font = '800 10px "M PLUS Rounded 1c", sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; const tx = Math.min(W - 40, Math.max(40, X + w / 2)), ty = Math.max(10, Y - 8), tw = cx.measureText(roomTag.s).width + 10; toonShape(cx, rrP(tx - tw / 2, ty - 7, tw, 14, 7), '#fff', 1.2, 1); cx.fillStyle = INK; cx.fillText(roomTag.s, tx, ty + 1); }
}
let roomTag = null, furnPrev = null;
cv.addEventListener('click', e => {
  if (scene !== 'room') return;
  const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H;
  const f = FURN.filter(f => roomHas(f.id)).reverse().find(f => x >= f.r[0] - 2 && x <= f.r[0] + f.r[2] + 2 && y >= f.r[1] - 2 && y <= f.r[1] + f.r[3] + 2);
  if (!f) return;
  sfx('sel'); speak(fName(f)); roomTag = { f, s: fName(f), until: performance.now() + 2500 };
  msgEl.innerHTML = `${ko(fName(f))} ＝ ${esc(f.j)}<span class="tr">家具を タップすると、${esc(D.langName)}の 名前が 聞こえるよ。</span>`;
});
async function myRoom() {
  me.room = me.room || {};
  scene = 'room'; clearOv(); parts.length = 0; foe.vis = false; hud(); bgm('title');
  while (true) {
    const n = FURN.filter(f => roomHas(f.id)).length;
    msgEl.innerHTML = `カエルの へや　家具 ${n}/${FURN.length}<span class="tr">${n ? '家具を タップすると、' + esc(D.langName) + 'の 名前が 聞こえるよ。' : 'まだ からっぽ。家具屋で 家具を 買おう。'}　コイン ${me.coins || 0}まい</span>`;
    const k = await buttons(['かぐや（家具を 買う）', '村にもどる']);
    if (k === 1) { roomTag = null; return goVil(); }
    await furnShop();
  }
}
async function furnShop() {
  const left = FURN.filter(f => !roomHas(f.id));
  if (!left.length) { await say('かぐや「もう ぜんぶ そろってるよ！　すてきな へやだね。」'); await sleep(900); return; }
  let f = null;
  while (!f) {
    furnPrev = null;
    msgEl.innerHTML = `かぐや「どれに する？　えらぶと、へやに おいたときの ようすが 見られるよ。」<span class="tr">コイン ${me.coins || 0}まい</span>`;
    const pk = buttons(left.map(f => `${f.j}　${f.p}コイン`).concat(['やめる']), 'row town');
    acts.querySelectorAll('button').forEach((bt, i) => { if (left[i]) bt.onmouseenter = bt.onfocus = () => { furnPrev = left[i]; }; });
    const k = await pk;
    if (k >= left.length) { furnPrev = null; return; }
    furnPrev = left[k]; sfx('sel');
    msgEl.innerHTML = `「${esc(left[k].j)}」を おくと こんな かんじ。<span class="tr">${left[k].p}コイン（いま ${me.coins || 0}まい）</span>`;
    const c = await buttons([`買う（${left[k].p}コイン）`, 'ほかを 見る', 'やめる'], 'row town');
    if (c === 2) { furnPrev = null; return; }
    if (c === 0) f = left[k];
  }
  if ((me.coins || 0) < f.p) { sfx('miss'); furnPrev = null; await say('コインが たりない…'); await sleep(700); return; }
  const opts = shuffle([f, ...shuffle(FURN.filter(x => x !== f)).slice(0, 3)]);
  msgEl.innerHTML = `「${esc(f.j)}」は ${esc(D.langName)}で どれ？`;
  const i = await buttons(opts.map(o => ko(fName(o))), 'choices');
  furnPrev = null;
  if (opts[i] !== f) { sfx('miss'); await say(`ちがう…　「${esc(f.j)}」は ${ko(fName(f))}。<span class="tr">また 来てね。（コインは へっていないよ）</span>`); speak(fName(f)); await sleep(1200); return; }
  me.coins -= f.p; me.room[f.id] = 1; me.cnt.furn = (me.cnt.furn || 0) + 1; store(); hud(); sfx('card'); speak(fName(f));
  roomTag = { f, s: fName(f), until: performance.now() + 3000 };
  await say(`${ko(fName(f))}（${esc(f.j)}）を へやに おいた！`); await sleep(900); checkMissions();
}

// ---------- ⑩ ボスの 演出 ----------
SONGS.boss2 = { bpm: 172, mel: 'e5 . e5 d5 e5 . g5 . a5 g5 e5 d5 c5 . d5 . e5 . e5 d5 e5 . b5 . a5 - g5 - e5 - - .', bass: 'a2 . a3 . a2 . a3 . f2 . f3 . f2 . f3 . c3 . c4 . c3 . c4 . e2 . e3 . e2 . e3 .' };
SONGS.last = { bpm: 150, mel: 'a4 - c5 - d#5 - e5 . d#5 . c5 . a4 - - . f4 - a4 - c5 - d#5 . e5 . f5 . e5 - - . d#5 . e5 . a5 - - - g#5 - - - . . . .', bass: 'a1 a2 a1 a2 a1 a2 a1 a2 f1 f2 f1 f2 f1 f2 f1 f2 d2 d3 d2 d3 d2 d3 d2 d3 e2 e3 e2 e3 e2 e3 e2 e3 a1 a2 a1 a2 a1 a2 a1 a2 e2 e3 e2 e3 e2 e3 e2 e3' };
const bossSong = () => ura ? 'last' : (AREAS[area].th || 0) === 5 ? 'last' : (AREAS[area].th || 0) >= 3 ? 'boss2' : 'boss';
let bfx = null;
function rumble() { if (!audio() || me.muted) return; const t = ac.currentTime; noise(t, 1.2, .25, 120); tone(55, t, 1.2, 'sawtooth', .12, 40); }
async function bossIntro(name) {
  bgm(null); rumble(); shakeT = 40;
  bfx = { k: 'in', t0: performance.now(), name };
  await sleep(900);
  bgm(bossSong()); await foeIn(true); shakeT = 12;
  await sleep(1000); bfx = null;
}
async function finishFx() {
  bfx = { k: 'fin', t0: performance.now() }; shakeT = 30;
  if (audio() && !me.muted) { const t = ac.currentTime; noise(t, .6, .35, 600); [880, 660, 440, 330].forEach((f, i) => tone(f, t + i * .07, .2, 'square', .1)); }
  const cols = [AREAS[area].col[0], AREAS[area].col[1], '#ffd23f', '#fff'];
  for (let i = 0; i < 4; i++) { burst(foe.x + (Math.random() * 30 - 15), GY - 20 - Math.random() * 30, cols, 26, 3.4); await sleep(160); }
  await sleep(500); bfx = null;
}
function drawBossFx(t) {
  if (!bfx) return;
  const p = (performance.now() - bfx.t0) / 1000;
  if (bfx.k === 'in') {
    const bar = Math.min(1, p / .35) * 22;
    cx.fillStyle = '#000'; cx.fillRect(0, 0, W, bar); cx.fillRect(0, H - bar, W, bar);
    if (p < .9) { cx.fillStyle = `rgba(255,40,60,${.25 * Math.abs(Math.sin(p * 9))})`; cx.fillRect(0, 0, W, H); }
    const sx = Math.max(0, 1 - (p - .2) / .35) * W;
    if (p > .2) {
      cx.fillStyle = '#000000cc'; cx.fillRect(sx, 70, W, 30);
      cx.fillStyle = '#ff3355'; cx.fillRect(sx, 70, W, 2); cx.fillRect(sx, 98, W, 2);
      cx.font = '800 8px "M PLUS Rounded 1c", sans-serif'; cx.textAlign = 'left'; cx.textBaseline = 'middle'; cx.fillStyle = '#ff7a8a';
      for (let i = 0; i < 6; i++) cx.fillText('BOSS', sx + ((i * 64 + p * 60) % (W + 64)) - 64, 76);
      cx.font = '800 16px "M PLUS Rounded 1c", sans-serif'; cx.textAlign = 'center'; cx.fillStyle = '#000'; cx.fillText(bfx.name, sx + W / 2 + 1, 91); cx.fillStyle = '#fff'; cx.fillText(bfx.name, sx + W / 2, 90);
    }
  }
  if (bfx.k === 'fin') {
    if (p < .25) { cx.fillStyle = `rgba(255,255,255,${1 - p / .25})`; cx.fillRect(0, 0, W, H); }
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28 + p * 2, r1 = 10 + p * 120, r2 = r1 + 18; cx.strokeStyle = '#ffffffcc'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(foe.x + Math.cos(a) * r1, GY - 30 + Math.sin(a) * r1); cx.lineTo(foe.x + Math.cos(a) * r2, GY - 30 + Math.sin(a) * r2); cx.stroke(); }
    if (p > .15) { const s = Math.min(1, (p - .15) / .2); cx.font = `800 ${Math.round(10 + s * 10)}px "M PLUS Rounded 1c", sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillStyle = '#000'; cx.fillText('とどめ！', W / 2 + 2, 42); cx.fillStyle = '#ffd23f'; cx.fillText('とどめ！', W / 2, 40); }
  }
}

function drawMapHero(t) {
  if (scene === 'map') drawRustle();
  drawMapHeroBody(t);
  if (scene === 'map') { grassFront(); drawExcl(); drawChatAlly(); }
}
function drawChatAlly() {
  if (!chatAlly) return; const sp = SPR[chatAlly.id] && SPR[chatAlly.id][0]; if (!sp) return;
  const e = Math.min(1, (performance.now() - chatAlly.t0) / 250), side = pos.x > 1 ? -1 : 1, sc = 13 / sp.height * 1.6, w = sp.width * sc, h = sp.height * sc;
  const x = pos.x * TS + 8 + side * (6 + 10 * e), y = MY + pos.y * TS + 15;
  cx.fillStyle = '#2b1d3a33'; cx.beginPath(); cx.ellipse(x, y + .5, 4.5, 1.5, 0, 0, 7); cx.fill();
  cx.drawImage(sp, x - w / 2, y - h - Math.abs(Math.sin(performance.now() / 180)) * 1.2, w, h);
  // ふきだし
  const bx = x + side * 4, by = y - h - 13, dots = '・'.repeat(1 + ((performance.now() / 300 | 0) % 3));
  toonShape(cx, rrP(bx - 11, by - 7, 22, 12, 5), '#fff', .8, .9); toonShape(cx, P(c => { c.moveTo(bx - 2, by + 4.5); c.lineTo(bx + side * 1 - 1, by + 9); c.lineTo(bx + 3, by + 4.5); c.closePath(); }), '#fff', 0, .9);
  cx.fillStyle = INK; cx.font = '800 7px "M PLUS Rounded 1c", sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(dots, bx, by - 1);
}
function drawMapHeroBody(t) {
  const hs = SPR.hero && SPR.hero[0];
  if (hs) { const w = hs.width / 2, h = hs.height / 2, x = pos.x * TS + 8 + pos.px, y = MY + pos.y * TS + 15 + pos.py, wk = pos.t0 ? (performance.now() - pos.t0) / 150 * Math.PI : 0; cx.fillStyle = '#2b1d3a33'; cx.beginPath(); cx.ellipse(x, y + .5, 5.5, 1.8, 0, 0, 7); cx.fill(); const hy = y - h - Math.abs(Math.sin(wk * .5)) * .6; cx.save(); cx.translate(x, hy + h); cx.rotate(Math.sin(wk * .5) * .02); cx.drawImage(hs, -w / 2, -h, w, h); cx.restore(); drawAcc(x, hy + 2, 1); }
}
// ---------- 村の マップ（歩いて お店や 看板に 話しかける） ----------
// 建物の 入り口・村の人・看板に ぶつかると その場所に 入る。下の 道から 村を 出る
const TOWN = (() => {
  // 40×22。家は 上の 列、まんなかに 広場、下の 道から 村を 出る
  const g = Array.from({ length: MH }, () => Array(MW).fill(0)), HY = 2; // 家の 上の 段
  const road = (x0, y0, x1, y1) => { for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) g[y][x] = 1; };
  road(2, 6, 37, 6);            // 大通り
  road(20, 6, 20, MH - 1);      // 出口への 道
  road(6, 13, 34, 13);          // 広場の 道
  road(6, 6, 6, 13); road(34, 6, 34, 13);
  const HOUSES = [[5, 'shop', '#e8505b', 'どうぐや'], [13, 'inn', '#4fa3e8', 'やどや'], [24, 'zk', '#9b6fc4', 'ずかん'], [31, 'room', '#6ab04c', 'カエルのへや']];
  for (const [hx] of HOUSES) { for (let y = HY; y <= HY + 1; y++) for (let x = hx; x < hx + 3; x++) g[y][x] = 2; road(hx + 1, HY + 2, hx + 1, 6); }
  // 池（右下）
  for (let y = 15; y <= 18; y++) for (let x = 27; x <= 34; x++) g[y][x] = 4;
  // ふちの 木（出口は あける）
  for (let x = 0; x < MW; x++) { g[0][x] = 2; if (x !== 20) g[MH - 1][x] = 2; }
  for (let y = 0; y < MH; y++) { g[y][0] = 2; g[y][MW - 1] = 2; }
  // 木立ち（道や お店から はなれた ところ）
  const R = rng(9), keep = (x, y) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => (g[y + dy] || [])[x + dx] === 1 || (g[y + dy] || [])[x + dx] === 4);
  for (const [cx0, cy0, rx, ry] of [[3, 17, 2.5, 2.5], [11, 18, 3, 1.6], [16, 9.5, 2, 1.4], [26, 10, 2.4, 1.4], [37, 17, 2, 3], [37, 2.5, 1.5, 1.5], [2, 2.5, 1.2, 1.5], [9, 9.5, 1.5, 1.2]])
    for (let y = 1; y < MH - 1; y++) for (let x = 1; x < MW - 1; x++) if (((x - cx0) / rx) ** 2 + ((y - cy0) / ry) ** 2 <= 1 && g[y][x] === 0 && !keep(x, y) && R() < .85) g[y][x] = 2;
  // 入り口は 歩けない ふつうの マス（ぶつかると 入る）
  for (const [hx] of HOUSES) g[HY + 1][hx + 1] = 0;
  const F = [
    { x: 6, y: HY + 1, k: 'shop', door: 1, t: 'もぐらの道具屋' },
    { x: 14, y: HY + 1, k: 'inn', door: 1, t: 'いぬの宿屋' },
    { x: 25, y: HY + 1, k: 'zk', door: 1, t: 'カワウソのずかん' },
    { x: 32, y: HY + 1, k: 'room', door: 1, t: 'カエルの へや' },
    { x: 10, y: 8, k: 'mis', ic: 'board', t: 'ミッション' }, { x: 13, y: 8, k: 'req', ic: 'post', t: 'おつかい' },
    { x: 23, y: 9, k: 'world', ic: 'stone', t: 'せかいの石碑' }, { x: 4, y: 11, k: 'kigae', ic: 'tent', t: 'きがえ' },
    { x: 12, y: 15, k: 'match', ic: 'table', t: 'カードあわせ' }, { x: 18, y: 18, k: 'tut', ic: 'sign', t: 'あそびかた' },
    { x: 26, y: 16, k: 'fish', ic: 'dock', t: 'つり' }, { x: 31, y: 14, k: 'dojo', ic: 'dojo', t: '修練場' },
    { x: 23, y: 15, k: 'yat', ic: 'stall', t: () => (window.WQ_YATAI || {}).stall || '屋台', if: () => !!window.WQ_YATAI },
    { x: 3, y: 8, k: 'dun', ic: 'cave', t: '物語ダンジョン', if: () => (window.WQ_STORY || []).length > 0 },
    { x: 36, y: 9, k: 'ura', ic: 'tower', t: 'かげの塔', if: () => lastDone() }, { x: 37, y: 11, k: 'hard', ic: 'star', t: 'つよさの ほし', if: () => lastDone() }
  ];
  F.forEach(f => { if (!f.door) g[f.y][f.x] = 0; });
  return { g, F, HOUSES, HY, start: [20, MH - 3], exit: [20, MH - 1], innFront: [14, HY + 2] };
})();
const TOWN_ASK = { fish: 'つりを する？（聞き取り）', match: 'カードあわせを する？', dojo: '修練場で 4択の 練習を する？', yat: '屋台で ちゅうもんの 練習を する？', dun: '物語ダンジョンに 入る？', ura: 'かげの塔に いどむ？', hard: 'つよさの ほしを しらべる？', tut: 'あそびかたを 見る？' };
const townF = (x, y) => TOWN.F.find(f => f.x === x && f.y === y && (!f.if || f.if()));
const fTitle = f => typeof f.t === 'function' ? f.t() : f.t || (TOWN.F.find(o => o.k === f.k && o.t) || {}).t;
let townPos = null;
let _townBg = null; const makeTownBg = () => {
  const [c, x] = mkHi(MAPW, MAPH), g = TOWN.g, R = rng(5), HY = TOWN.HY;
  x.fillStyle = '#4f9a48'; x.fillRect(0, 0, MAPW, MAPH);
  for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) { x.fillStyle = (tx + ty) & 1 ? '#8be07a' : '#9ce88a'; x.fillRect(tx * TS, MY + ty * TS, TS, TS); }
  // 花
  for (let i = 0; i < 160; i++) { const fx = R() * MAPW, fy = MY + 20 + R() * (MAPH - 30); const tx = fx / TS | 0, ty = (fy - MY) / TS | 0; if ((g[ty] || [])[tx] !== 0) continue; x.fillStyle = ['#fff', '#ffd23f', '#ff8fa3'][i % 3]; x.beginPath(); x.arc(fx, fy, 1.1, 0, 7); x.fill(); }
  // 池
  toonShape(x, rrP(27 * TS + 1, MY + 15 * TS + 1, 8 * TS - 2, 4 * TS - 2, 14), '#5fb8f0', 1.2);
  x.strokeStyle = '#ffffffcc'; x.lineWidth = 1; x.lineCap = 'round'; for (const [wx, wy] of [[452, 262], [490, 278], [520, 260], [470, 300], [530, 292]]) { x.beginPath(); x.moveTo(wx, wy); x.quadraticCurveTo(wx + 4, wy - 2, wx + 8, wy); x.stroke(); } x.lineCap = 'butt';
  // 道
  const road = (col, pad) => { x.fillStyle = col; for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) if (g[ty][tx] === 1) { const px = tx * TS, py = MY + ty * TS, on = (dx, dy) => (g[ty + dy] || [])[tx + dx] === 1; x.beginPath(); x.roundRect(px + 2 - pad, py + 2 - pad, TS - 4 + pad * 2, TS - 4 + pad * 2, 4); x.fill(); if (on(1, 0)) x.fillRect(px + 8, py + 2 - pad, TS, TS - 4 + pad * 2); if (on(0, 1)) x.fillRect(px + 2 - pad, py + 8, TS - 4 + pad * 2, TS + 4); } };
  road(INK, LW); road('#f0d9a0', 0);
  // 木
  for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) if (g[ty][tx] === 2 && !TOWN.HOUSES.some(([hx]) => ty >= HY && ty <= HY + 1 && tx >= hx && tx < hx + 3)) toonDeco(x, 'tree', tx * TS + 8, MY + ty * TS + 15, .55, R());
  // 家
  for (const [hx, , roof, label] of TOWN.HOUSES) {
    const bx = hx * TS + 2, by = MY + HY * TS + 6, bw = 3 * TS - 4;
    toonShape(x, rrP(bx, by, bw, 24, 2), '#fff3d6', 1.4);
    toonShape(x, P(x => { x.moveTo(bx - 4, by + 2); x.lineTo(bx + bw / 2, by - 13); x.lineTo(bx + bw + 4, by + 2); x.closePath(); }), roof, 1.4);
    toonShape(x, rrP(bx + bw / 2 - 5, by + 11, 10, 13, 3), '#a0612b', .6, 1);
    toonShape(x, rrP(bx + 4, by + 7, 8, 7, 1.5), '#8fd3ff', .5, .9); toonShape(x, rrP(bx + bw - 12, by + 7, 8, 7, 1.5), '#8fd3ff', .5, .9);
    x.font = '900 6px "M PLUS Rounded 1c", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const tw = x.measureText(label).width + 6; toonShape(x, rrP(bx + bw / 2 - tw / 2, by - 21, tw, 9, 4.5), '#fff', .8, .9); x.fillStyle = INK; x.fillText(label, bx + bw / 2, by - 16.3);
  }
  // 出口の 矢印
  x.fillStyle = INK; x.font = '900 7px "M PLUS Rounded 1c", sans-serif'; x.textAlign = 'center'; x.fillText('▼ 村を出る', TOWN.exit[0] * TS + 8, MY + TOWN.exit[1] * TS + 9);
  return c;
};
function drawTownIcon(f, t) {
  const cx0 = f.x * TS + 8, by = MY + f.y * TS + 15;
  const sh = (p, col, o) => toonShape(cx, p, col, o ?? 1, .9);
  if (f.ic === 'board') { sh(rrP(cx0 - 6, by - 9, 2, 9, 1), '#8a5228', .5); sh(rrP(cx0 + 4, by - 9, 2, 9, 1), '#8a5228', .5); sh(rrP(cx0 - 8, by - 15, 16, 9, 1.5), '#c97f3c'); cx.fillStyle = '#fff'; cx.fillRect(cx0 - 6, by - 13.5, 5, 6); cx.fillRect(cx0 + 1, by - 13.5, 5, 6); }
  if (f.ic === 'post') { sh(rrP(cx0 - 1, by - 7, 2, 7, 1), '#8a5228', .5); sh(rrP(cx0 - 5, by - 15, 10, 9, 3), '#e8505b'); cx.fillStyle = INK; cx.fillRect(cx0 - 3, by - 11, 6, 1); }
  if (f.ic === 'stone') { const g = cx.createRadialGradient(cx0, by - 8, 1, cx0, by - 8, 12); g.addColorStop(0, '#ffe06666'); g.addColorStop(1, '#ffe06600'); cx.fillStyle = g; cx.fillRect(cx0 - 12, by - 20, 24, 24); sh(P(x => { x.moveTo(cx0 - 6, by); x.lineTo(cx0 - 6, by - 11); x.quadraticCurveTo(cx0, by - 18, cx0 + 6, by - 11); x.lineTo(cx0 + 6, by); x.closePath(); }), '#b3a6d6'); cx.fillStyle = '#ffe066'; cx.beginPath(); cx.arc(cx0, by - 9, 1.8 + Math.sin(t / 300) * .4, 0, 7); cx.fill(); }
  if (f.ic === 'tent') { sh(P(x => { x.moveTo(cx0 - 8, by); x.lineTo(cx0, by - 15); x.lineTo(cx0 + 8, by); x.closePath(); }), '#ff8fb8'); cx.fillStyle = '#fff'; cx.beginPath(); cx.moveTo(cx0, by - 15); cx.lineTo(cx0 - 2.5, by); cx.lineTo(cx0 + 2.5, by); cx.closePath(); cx.fill(); }
  if (f.ic === 'table') { sh(rrP(cx0 - 1, by - 6, 2, 6, 1), '#8a5228', .5); sh(P(x => x.ellipse(cx0, by - 7, 8, 3, 0, 0, 7)), '#c97f3c'); for (const [ox, col] of [[-4, '#fff'], [0, '#ffe066'], [4, '#fff']]) { cx.fillStyle = col; cx.fillRect(cx0 + ox - 1.5, by - 9, 3, 2.5); } }
  if (f.ic === 'sign') { sh(rrP(cx0 - 1, by - 8, 2, 8, 1), '#8a5228', .5); sh(rrP(cx0 - 7, by - 15, 14, 7, 1.5), '#f0c070'); cx.fillStyle = INK; cx.font = '900 5px "M PLUS Rounded 1c", sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('?', cx0, by - 11.3); }
  if (f.ic === 'dock') { sh(rrP(cx0 - 7, by - 6, 15, 6, 1), '#c48a52', .6); cx.strokeStyle = INK; cx.lineWidth = .8; cx.beginPath(); cx.moveTo(cx0 + 2, by - 6); cx.lineTo(cx0 + 11, by - 18); cx.stroke(); cx.strokeStyle = '#ffffffaa'; cx.lineWidth = .4; cx.beginPath(); cx.moveTo(cx0 + 11, by - 18); cx.lineTo(cx0 + 13, by - 4 + Math.sin(t / 400)); cx.stroke(); }
  if (f.ic === 'stall') { sh(rrP(cx0 - 7, by - 8, 14, 8, 1.5), '#c97f3c'); sh(rrP(cx0 - 9, by - 16, 18, 5, 2), '#e8433f'); cx.fillStyle = '#fff4e0'; for (let i = 0; i < 3; i++) cx.fillRect(cx0 - 6 + i * 6, by - 15.5, 3, 4); }
  if (f.ic === 'cave') { sh(P(x => { x.moveTo(cx0 - 9, by); x.quadraticCurveTo(cx0 - 9, by - 16, cx0, by - 16); x.quadraticCurveTo(cx0 + 9, by - 16, cx0 + 9, by); x.closePath(); }), '#8a7bb0'); cx.fillStyle = '#1a1230'; cx.beginPath(); cx.moveTo(cx0 - 5, by); cx.quadraticCurveTo(cx0 - 5, by - 10, cx0, by - 10); cx.quadraticCurveTo(cx0 + 5, by - 10, cx0 + 5, by); cx.fill(); }
  if (f.ic === 'tower') { sh(rrP(cx0 - 4, by - 16, 8, 16, 1), '#4a2440'); sh(P(x => { x.moveTo(cx0 - 6, by - 15); x.lineTo(cx0, by - 24); x.lineTo(cx0 + 6, by - 15); x.closePath(); }), '#a8325a'); }
  if (f.ic === 'dojo') { sh(rrP(cx0 - 1, by - 6, 2, 6, 1), '#8a5228', .5); sh(rrP(cx0 - 7, by - 12, 14, 2.5, 1), '#c48a52', .6); sh(rrP(cx0 - 3.5, by - 15, 7, 9, 3), '#e8c48a'); sh(P(x => x.arc(cx0, by - 17.5, 3, 0, 7)), '#e8c48a', .6); cx.fillStyle = '#e8505b'; cx.fillRect(cx0 - 3.5, by - 11, 7, 1.5); }
  if (f.ic === 'star') { sh(rrP(cx0 - 4, by - 4, 8, 4, 1), '#b3a6d6', .5); sh(P(x => { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 2.6 : 6; x.lineTo(cx0 + Math.cos(a) * r, by - 11 + Math.sin(a) * r); } x.closePath(); }), '#ffe066', .6); }
}
function drawTown(t) {
  cx.drawImage(_townBg || (_townBg = makeTownBg()), 0, 0);
  const fs = TOWN.F.filter(f => (!f.if || f.if()) && !f.door);
  fs.filter(f => f.ic).forEach(f => drawTownIcon(f, t));
  for (const f of fs.filter(f => f.spr)) { const sp = SPR[f.spr] && SPR[f.spr][0]; if (!sp) continue; const w = sp.width / 2, h = sp.height / 2, x = f.x * TS + 8, y = MY + f.y * TS + 15; cx.fillStyle = '#2b1d3a33'; cx.beginPath(); cx.ellipse(x, y + .5, w / 3, 1.6, 0, 0, 7); cx.fill(); cx.drawImage(sp, x - w / 2, y - h - Math.abs(Math.sin(t / 500 + f.x)) * .8, w, h); }
  // 近くの ものの 名前
  cx.font = '900 6px "M PLUS Rounded 1c", sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  for (const f of fs) { if (Math.abs(f.x - pos.x) + Math.abs(f.y - pos.y) > 2) continue; const s = fTitle(f), tw = cx.measureText(s).width + 7, x = Math.min(cam.x + W - tw / 2 - 2, Math.max(cam.x + tw / 2 + 2, f.x * TS + 8)), y = MY + f.y * TS - (f.spr ? 15 : 9); toonShape(cx, rrP(x - tw / 2, y - 5, tw, 10, 5), '#fff', .8, .9); cx.fillStyle = INK; cx.fillText(s, x, y + .3); }
  drawMapHero(t);
}
function renderTown(keepMsg) {
  goLock = false;
  scene = 'town'; foe.vis = false; hud(); clearOv();
  if (!keepMsg) msgEl.innerHTML = `${esc(AREAS[area].name)}の 村。<span class="tr">称号：${esc(curTitle().t)}　コイン ${me.coins || 0}まい　${esc(dailyText())}${(CHESTS[area] || []).some((c, i) => c.hidden && !chestOpen(area, i)) ? '<br>うわさ：この あたりの 木の あいだに すきまが あるらしい…' : ''}</span><span class="tr">お店の 入り口・村の人・看板に ぶつかると 入れるよ。下の 道から 村を 出る。</span>`;
  acts.innerHTML = `<div class="mapui"><div class="pad"><button type="button" data-d="0,-1" aria-label="うえ">▲</button><button type="button" data-d="-1,0" aria-label="ひだり">◀</button><button type="button" data-d="1,0" aria-label="みぎ">▶</button><button type="button" data-d="0,1" aria-label="した">▼</button></div><button type="button" id="tMenu">メニューで えらぶ</button><button type="button" id="tOut">村を出る</button></div>`;
  acts.querySelectorAll('.pad button').forEach(padHold);
  $('tMenu').onclick = () => { sfx('sel'); townPos = [pos.x, pos.y]; villageMenu(); };
  $('tOut').onclick = () => { sfx('hop'); leaveTown(); };
}
async function village() {
  checkTitles();
  if (!me.pos || !me.pos.v || me.pos.a !== area) { me.pos = { a: area, x: VILLAGE[0], y: VILLAGE[1], v: 1 }; store(); }
  if (scene !== 'town') { const p = townPos || TOWN.start; [pos.x, pos.y] = p; pos.px = pos.py = 0; bgm('map'); }
  townPos = null; renderTown();
}
function leaveTown() { held = null; walkQueue = []; townPos = null; [pos.x, pos.y] = VILLAGE; pos.px = pos.py = 0; me.pos = { a: area, x: pos.x, y: pos.y }; store(); renderMap(); }
async function townMove(dx, dy) {
  const nx = pos.x + dx, ny = pos.y + dy;
  if (ny >= MH) { leaveTown(); return false; }
  const f = townF(nx, ny); if (f) {
    walkQueue = []; held = null; sfx('sel'); townPos = [pos.x, pos.y]; me.pos = { a: area, x: VILLAGE[0], y: VILLAGE[1], v: 1, t: townPos }; store(); goLock = true;
    setTimeout(async () => {
      try {
        // ゲームが すぐ はじまる ところは、ぶつかったら まず きく
        if (TOWN_ASK[f.k]) {
          msgEl.innerHTML = `${esc(fTitle(f))}<span class="tr">${TOWN_ASK[f.k]}</span>`;
          const i = await buttons(['はじめる', 'やめておく'], 'row');
          if (i !== 0) { sfx('sel'); return renderTown(); }
        }
        await villageGo(f.k);
      } finally { goLock = false; }
    }, 0);
    return false;
  }
  const t = tileAt(nx, ny); if (t === 2 || t === 4) { sfx('step'); return false; }
  sfx('step'); await stepTo(nx, ny);
  if (nx === TOWN.exit[0] && ny === TOWN.exit[1]) { leaveTown(); return false; }
  return true;
}

// ---------- 起動 ----------
function start(d) {
  loadSave(d || {}); me.items = Object.assign({ yaku: 0, ishi: 0 }, me.items);
  me.st = Object.assign({ lv: 1, exp: 0, hp: null, mp: null, wep: 0, arm: 0 }, me.st); stats();
  hearts = me.st.hp ?? MAXH; mp = me.st.mp ?? MAXM; if (hearts <= 0) hearts = MAXH;
  sprReady.then(title);
}
const hot = window.claude?.hot;
const boot = d => { let done = false; const go = () => { if (done) return; done = true; start(d); if (cSave) cloudPush(); }; setTimeout(go, 6000); cloudLoad().catch(() => {}).finally(go); };
hot?.ready ? hot.ready(boot) : boot(hot?.data ?? {});
}

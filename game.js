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
// 世界の 進みぐあい（エリア・周・ストーリー）は 主人公（me）の もの。級の ことばは save.off の エリアから ならべる
// 級を かえるとき wq_mode：carry＝いまの エリアから つづける（ことばは その級の つづきから）、fresh＝はじまりの草原から
const MODE = (() => { try { const m = JSON.parse(localStorage.getItem('wq_mode') || 'null'); if (m && m.k === KEY) return m.m; } catch (e) {} return null; })();
const OFF = (() => { try {
  if (MODE === 'fresh') return 0;
  const s = JSON.parse(localStorage.getItem(KEY) || 'null') || {}, o = s.off || 0;
  if (MODE !== 'carry') return o;
  const h = JSON.parse(localStorage.getItem(HKEY) || 'null') || {};
  let t = o * 6; while ((s.cleared || {})[t] > 0) t++;
  return Math.max(0, (h.wa || 0) - Math.floor((t - o * 6) / 6));
} catch (e) { return 0; } })(), S0 = OFF * 6;
let me = { st: null, items: { yaku: 0, ishi: 0 }, coins: 0, muted: false, tts: true, timer: true, yatai: 0, cnt: {}, mis: {}, story: {} };
let MAXH = 24, MAXM = 8, hearts = 24, mp = 8;
function loadSave(extra) {
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) Object.assign(save, s); } catch (e) {}
  let h = null; try { h = JSON.parse(localStorage.getItem(HKEY) || 'null'); } catch (e) {}
  if (h) Object.assign(me, h);
  else ['st', 'items', 'coins', 'muted', 'tts', 'timer', 'yatai'].forEach(k => { if (save[k] != null) me[k] = save[k]; }); // 前のセーブ（級ごと）から引きつぐ
  ['st', 'items', 'coins', 'muted', 'tts', 'timer', 'yatai'].forEach(k => delete save[k]);
  me.cnt = me.cnt || {}; me.mis = me.mis || {}; me.story = me.story || {};
  if (!MODE && (save.off || 0) !== OFF) { location.reload(); return false; } // クラウドから べつの セーブが 来たとき
  if (MODE) {
    if (MODE === 'fresh') { save.cleared = {}; me.story = {}; me.chest = {}; me.gate = {}; me.folkA = {}; }
    else { const d6 = (OFF - (save.off || 0)) * 6, c = {}; Object.keys(save.cleared || {}).forEach(k => c[+k + d6] = save.cleared[k]); save.cleared = c; }
    me.pos = null; try { localStorage.removeItem('wq_mode'); } catch (e) {}
  }
  save.off = OFF;
  // マップを 広くした（20×11 → 40×22）ので、前の 場所は 村の 前に もどす
  if (me.mapv !== 2) { if (me.pos) { me.pos.x = VILLAGE[0]; me.pos.y = VILLAGE[1]; delete me.pos.t; } me.mapv = 2; }
  if (extra && extra.save && !Object.keys(save.cards).length) Object.assign(save, extra.save);
}
try { localStorage.setItem('wq_last_' + D.lang, D.id); } catch (e) {}
function store() { if (me.st) { me.st.hp = hearts; me.st.mp = mp; } me.wa = areaOf(maxOpen0()); save._t = me._t = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(save)); localStorage.setItem(HKEY, JSON.stringify(me)); } catch (e) {} cloudPush(); }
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
// 1エリア 60語（単語が 360語より 少ない級は 6エリアに なるように へらす）。1エリア 6ステージ
// ステージに 出るのは 各10語の うち 前の 5語。のこりの 5語は 草むら・宝箱・村人などで 出る（FIELD）
const PER_AREA_W = WORDS.length >= 360 ? 60 : Math.max(36, Math.floor(WORDS.length / 6)), SLOT = Math.max(PER, Math.floor(PER_AREA_W / 6));
const STAGES = Array.from({ length: S0 }, () => []), FIELD = Array.from({ length: S0 }, () => []); // off より 前の エリアは ほかの 級で すすんだ ぶん（ことばなし）
for (let a0 = 0; a0 < WORDS.length; a0 += PER_AREA_W) {
  const L = WORDS.slice(a0, a0 + PER_AREA_W);
  for (let k = 0; k < 6 && k * SLOT < L.length; k++) { const c = L.slice(k * SLOT, k === 5 ? L.length : (k + 1) * SLOT); STAGES.push(c.slice(0, PER)); FIELD.push(c.slice(PER)); }
}
const SW = s => STAGES[s].concat(FIELD[s] || []); // その ステージの ぶんの ことば（草むら用も ふくむ）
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
const SPR_NAMES = ['hero', 'mogura', 'tamarin', 'kumaki', 'megane', 'inu', 'karasu', 'tori', 'same', 'wani', 'kawauso', 'ninja', 'ebi', 'kani', 'kaika', 'saboten', 'shiro', 'yonin', 'budou', 'budou2', 'aiai', 't_boy', 't_houki', 't_pocha', 't_wao', 't_sakana', 't_cheeta', 't_hari', 't_pug', 't_pen', 't_hamu', 't_kanmuri', 't_taiko', 't_fusen', 't_kirin', 'g_snail'];
const SPR = {};
function whiteOf(img) { const c = mk(img.width * HI, img.height * HI), x = c.getContext('2d'); x.drawImage(img, 0, 0, c.width, c.height); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); return hiWrap(c); }
const sprReady = Promise.all(SPR_NAMES.map(n => new Promise(r => { const i = new Image(); i.onload = () => { hiWrap(i); SPR[n] = [i, whiteOf(i)]; r(); }; i.onerror = () => r(); i.src = 'sprites/' + n + '.png'; })));
// アイアイの てした ボス 4体（Claudeが コードで かく絵、72×72。見本は mock/boss-art.js）
const BOSS_ART = (function () {
  const OUT = '#34302f';
  const P = f => x => { x.beginPath(); f(x); };
  const E = (cx, cy, rx, ry, r = 0) => P(x => x.ellipse(cx, cy, rx, ry, r, 0, 7));
  function S(x, path, fill, lw = 1.1) { path(x); x.fillStyle = fill; x.fill(); if (lw) { x.lineWidth = lw; x.strokeStyle = OUT; x.lineJoin = 'round'; x.lineCap = 'round'; x.stroke(); } }
  function F(x, path, fill) { path(x); x.fillStyle = fill; x.fill(); }
  function L(x, col, w, ...p) { x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.stroke(); }
  // かたちの 中だけに かげ・光を ぬる
  function shadeIn(x, path, fn) { x.save(); path(x); x.clip(); fn(); x.restore(); }
  function shade(hex, d) { const n = parseInt(hex.slice(1), 16); const f = v => Math.max(0, Math.min(255, v + d)); return '#' + ((f(n >> 16) << 16) | (f(n >> 8 & 255) << 8) | f(n & 255)).toString(16).padStart(6, '0'); }
  // ふちの 光（形の 左上の 内がわに 細い 光）
  function rim(x, path, col = '#ffffff88', w = .8, d = 1) { x.save(); path(x); x.clip(); x.translate(d, d); path(x); x.strokeStyle = col; x.lineWidth = w; x.stroke(); x.restore(); }
  // 形の中に こまかい 点（もようの 書きこみ）
  function speckle(x, path, n, col, seed, x0, y0, w, h, r = .35) { let t = seed; const R = () => (t = (t * 9301 + 49297) % 233280) / 233280; x.save(); path(x); x.clip(); for (let i = 0; i < n; i++) F(x, P(c => c.arc(x0 + R() * w, y0 + R() * h, r * (.6 + R() * .8), 0, 7)), col); x.restore(); }
  // アイアイの しるし（赤い 三つまた）
  function mark(x, cx, cy, s = 1) {
    x.save(); x.translate(cx, cy); x.scale(s, s);
    S(x, P(c => c.arc(0, 0, 3.4, 0, 7)), '#2f2b2c', .7);
    L(x, '#e0414b', .8, 0, 2.2, 0, -1.8); L(x, '#e0414b', .7, -1.6, -1.8, -1.6, -.4, 1.6, -.4, 1.6, -1.8);
    x.restore();
  }
  // ねむそうな 半目（アイアイと おそろい）
  function lidEye(x, cx, cy, r, iris, lid, look = -.6) {
    S(x, P(c => c.arc(cx, cy, r, 0, 7)), iris, .9);
    F(x, P(c => c.ellipse(cx + look, cy + .3, r * .28, r * .62, 0, 0, 7)), '#2b2422');
    F(x, P(c => c.arc(cx - r * .45, cy - r * .1, r * .22, 0, 7)), '#ffffffcc');
    S(x, P(c => { c.moveTo(cx - r - .3, cy - .2); c.arc(cx, cy - .2, r + .3, Math.PI, 0); c.closePath(); }), lid, .9);
  }

  // ---------- 1. ドラゴン ----------
  function dragon(x) {
    const G = '#5cb86e', GD = '#3f9456', B = '#f6e3a6', WM = '#e9606a';
    // しっぽ（右うしろ）＋ ほのおの 先
    S(x, P(c => { c.moveTo(48, 62); c.quadraticCurveTo(66, 66, 66, 50); c.quadraticCurveTo(66, 44, 62, 42); c.quadraticCurveTo(62, 50, 58, 54); c.quadraticCurveTo(54, 57, 47, 54); c.closePath(); }), G);
    S(x, P(c => { c.moveTo(62, 43); c.quadraticCurveTo(58, 36, 63, 30); c.quadraticCurveTo(63, 35, 66, 36); c.quadraticCurveTo(69, 39, 66, 44); c.closePath(); }), '#ffb02e', .9);
    F(x, P(c => { c.moveTo(63, 42); c.quadraticCurveTo(61, 38, 63.6, 34.6); c.quadraticCurveTo(65, 39, 65.4, 42); c.closePath(); }), '#ffe36b');
    // しっぽの とげ・うろこ・ひのこ
    for (const [a, b, r] of [[56, 63.4, 1.9], [61.4, 61, 1.2], [64.6, 56, .6]]) S(x, P(c => { c.save(); c.translate(a, b); c.rotate(r); c.moveTo(-1.6, 0); c.lineTo(0, -2.8); c.lineTo(1.6, 0); c.closePath(); c.restore(); }), WM, .7);
    for (const [a, b] of [[54, 59.4], [59, 58.6], [62.6, 54.4]]) L(x, GD, .5, a - 1.2, b, a, b + 1, a + 1.2, b);
    for (const [a, b, r] of [[60, 28, .7], [67.6, 32, .5], [58.4, 33.4, .4]]) { F(x, P(c => c.arc(a, b, r + .5, 0, 7)), '#ff8a2e66'); F(x, P(c => c.arc(a, b, r, 0, 7)), '#ffe36b'); }
    // つばさ（うしろ 左右）
    for (const sd of [-1, 1]) {
      const w = P(c => { c.moveTo(36 + sd * 8, 40); c.lineTo(36 + sd * 26, 22); c.quadraticCurveTo(36 + sd * 30, 30, 36 + sd * 29, 42); c.quadraticCurveTo(36 + sd * 25, 40, 36 + sd * 23, 45); c.quadraticCurveTo(36 + sd * 19, 42, 36 + sd * 16, 47); c.closePath(); });
      S(x, w, WM);
      shadeIn(x, w, () => {
        F(x, E(36 + sd * 18, 38, 9, 6, sd * -.7), '#f58a90');
        L(x, '#c9454f', .8, 36 + sd * 26, 22, 36 + sd * 23, 45); L(x, '#c9454f', .8, 36 + sd * 26, 22, 36 + sd * 16, 47); L(x, '#c9454f', .6, 36 + sd * 26, 22, 36 + sd * 28.6, 41);
        for (const [a, b] of [[22, 33], [25, 38], [19, 40]]) F(x, P(c => c.arc(36 + sd * a, b, .7, 0, 7)), '#ffc2c5');
      });
      L(x, OUT, 1.3, 36 + sd * 8, 40, 36 + sd * 26, 22); L(x, GD, .7, 36 + sd * 8, 40, 36 + sd * 26, 22);
      S(x, P(c => c.arc(36 + sd * 26, 22, 1.4, 0, 7)), B, .7);
      // つばさの ふちの つめ
      for (const [a, b] of [[29, 42], [23, 45], [16, 47]]) S(x, P(c => { c.moveTo(36 + sd * a - .7, b - .4); c.lineTo(36 + sd * (a + .6), b + 1.4); c.lineTo(36 + sd * a + .7, b - .2); }), B, .4);
    }
    // あし
    for (const o of [27, 45]) { S(x, E(o, 66.5, 6.4, 4), G); for (const k of [-3, 0, 3]) S(x, P(c => { c.moveTo(o + k - 1, 69.2); c.lineTo(o + k, 71); c.lineTo(o + k + 1, 69.2); }), '#fff7e0', .5); }
    // からだ
    const body = E(36, 52, 16.5, 16);
    S(x, body, G);
    shadeIn(x, body, () => {
      F(x, E(42, 58, 15, 14), GD + '55');
      // わきの うろこ
      for (let r = 0; r < 4; r++) for (const sd of [-1, 1]) for (let k = 0; k < 2; k++) { const a = 36 + sd * (12 + k * 3.4), b = 44 + r * 5 + k * 2.4; L(x, GD, .55, a - 1.4, b, a, b + 1.3, a + 1.4, b); }
      F(x, E(36, 55, 9.4, 12), B); F(x, E(33.6, 51, 4, 6), '#fff4c8');
      for (let i = 0; i < 4; i++) L(x, '#d9c07e', .6, 28, 47 + i * 5, 44, 47 + i * 5);
      F(x, E(29, 44, 4, 2.4), '#ffffff40');
    });
    speckle(x, P(c => { c.ellipse(36, 52, 16.5, 16, 0, 0, 7); c.moveTo(45.4, 55); c.ellipse(36, 55, 9.4, 12, 0, 0, 7, true); }), 26, '#4aa25c', 11, 19, 36, 34, 32, .45);
    rim(x, body, '#a8e6b0', .8);
    for (let i = 0; i < 4; i++) L(x, '#fffbe6', .5, 31, 45.6 + i * 5, 35, 45.2 + i * 5);
    S(x, body, 'transparent');
    // うで（つめつき）
    for (const sd of [-1, 1]) { S(x, E(36 + sd * 15, 52, 4, 6, sd * .5), G); for (const k of [-1.6, 0, 1.6]) S(x, P(c => { c.moveTo(36 + sd * 15.6 + k - .7, 57); c.lineTo(36 + sd * 15.6 + k, 58.8); c.lineTo(36 + sd * 15.6 + k + .7, 57); }), '#fff7e0', .45); L(x, GD, .5, 36 + sd * 13.6, 49, 36 + sd * 15, 51); }
    // せなかの とげ（あたまの 後ろ）
    for (const [a, b] of [[30, 13], [36, 11], [42, 13]]) S(x, P(c => { c.moveTo(a - 3, b + 4); c.lineTo(a, b - 2); c.lineTo(a + 3, b + 4); c.closePath(); }), WM, .9);
    // つの
    for (const sd of [-1, 1]) { S(x, P(c => { c.moveTo(36 + sd * 7, 18); c.quadraticCurveTo(36 + sd * 13, 14, 36 + sd * 14, 6); c.quadraticCurveTo(36 + sd * 15, 15, 36 + sd * 11, 21); c.closePath(); }), B, .9); for (const [a, b] of [[9.4, 16.4], [11.6, 13], [13.2, 9.6]]) L(x, '#d9c07e', .5, 36 + sd * (a - .8), b + .6, 36 + sd * (a + 1.4), b - .4); }
    // あたま
    const head = P(c => { c.moveTo(22, 28); c.quadraticCurveTo(22, 14, 36, 14); c.quadraticCurveTo(50, 14, 50, 28); c.quadraticCurveTo(50, 40, 36, 40); c.quadraticCurveTo(22, 40, 22, 28); c.closePath(); });
    S(x, head, G);
    shadeIn(x, head, () => {
      F(x, E(44, 34, 12, 10), GD + '50'); F(x, E(29, 19, 5, 2.6), '#ffffff45'); F(x, E(36, 34.5, 10.5, 6.4), '#8fd69a'); F(x, E(33, 32.6, 4, 1.6), '#b6e8bd');
      // あたまの うろこ
      for (const [a, b] of [[33, 17.6], [39, 17.6], [36, 19.6], [30, 20.4], [42, 20.4]]) L(x, GD, .55, a - 1.3, b, a, b + 1.2, a + 1.3, b);
    });
    speckle(x, head, 14, '#4aa25c', 7, 23, 15, 26, 14, .45); rim(x, head, '#a8e6b0', .8);
    for (const o of [25.6, 46.4]) { F(x, E(o, 31, 2.2, 1.2), '#ff8f9a77'); for (const d of [-.6, .6]) L(x, '#ff6f80', .3, o + d, 30.4, o + d - .3, 31.4); }
    S(x, head, 'transparent');
    // 上の 歯の ならび・はなの 穴の 光
    for (let i = 0; i < 5; i++) S(x, P(c => { const a = 31.4 + i * 2.3; c.moveTo(a - .6, 37.6 + (i % 2) * .3); c.lineTo(a, 38.8); c.lineTo(a + .6, 37.6 + (i % 2) * .3); }), '#fff', .35);
    // はな
    F(x, E(32.6, 33, .9, 1.3), '#2b5a38'); F(x, E(39.4, 33, .9, 1.3), '#2b5a38');
    // 口（ニヤリ）＋ きば
    L(x, OUT, .9, 30, 37, 33, 38.2, 36, 37.6, 39, 38.2, 42, 37);
    S(x, P(c => { c.moveTo(33.4, 37.9); c.lineTo(34.2, 40); c.lineTo(35, 37.8); }), '#fff', .5);
    // 目
    lidEye(x, 30, 26, 3.6, '#ffd84a', G); lidEye(x, 42, 26, 3.6, '#ffd84a', G);
    // まゆの でっぱり（ふきげん）
    L(x, GD, 1, 26.4, 21.6, 32.6, 23.2); L(x, GD, 1, 45.6, 21.6, 39.4, 23.2);
    // けむり
    for (const [a, b, r] of [[22, 31, 1.8], [19.4, 28.6, 1.3], [17.4, 26, .9], [24.6, 32.6, 1.1]]) { S(x, P(c => c.arc(a, b, r, 0, 7)), '#eeeeee', .6); F(x, P(c => c.arc(a - r * .35, b - r * .35, r * .35, 0, 7)), '#ffffff'); }
    // つのに 金の わ
    for (const sd of [-1, 1]) { S(x, P(c => { c.save(); c.translate(36 + sd * 11.6, 16.4); c.rotate(sd * .9); c.roundRect(-2, -.8, 4, 1.6, .6); c.restore(); }), '#ffcf3a', .5); F(x, P(c => c.arc(36 + sd * 11, 16, .35, 0, 7)), '#fff6c4'); }
    // アイアイの 赤い スカーフ
    S(x, P(c => { c.moveTo(25, 39); c.quadraticCurveTo(36, 45, 47, 39); c.lineTo(47.5, 42.5); c.quadraticCurveTo(36, 49, 24.5, 42.5); c.closePath(); }), '#d9404a', .9);
    S(x, P(c => { c.moveTo(42, 44); c.lineTo(46, 51); c.lineTo(41, 50); c.closePath(); }), '#d9404a', .8);
    // スカーフの しま・ふち
    L(x, '#ff8a8f', .5, 27, 41.2, 36, 45, 45, 41.2); L(x, '#a82e36', .5, 43, 46, 45, 50);
    // スカーフの はしの ふさ
    for (let i = 0; i < 4; i++) L(x, '#d9404a', .6, 41.6 + i * 1.3, 50.2 - i * .2, 41.2 + i * 1.4, 52);
    for (const [a, b] of [[29, 42.6], [33, 44.2], [43, 42.6]]) F(x, P(c => c.arc(a, b, .45, 0, 7)), '#ffd23f');
    mark(x, 36, 45.6, .8);
  }

  // ---------- 2. サイクロプス ----------
  function cyclops(x) {
    const K = '#f0b48c', KD = '#d38f66', FUR = '#8a5a32';
    // こんぼう（右手）
    S(x, P(c => { c.moveTo(56, 58); c.lineTo(60, 59); c.lineTo(66, 22); c.quadraticCurveTo(66, 15, 61, 16); c.quadraticCurveTo(56, 18, 58, 25); c.closePath(); }), '#b27a45');
    shadeIn(x, P(c => { c.moveTo(56, 58); c.lineTo(60, 59); c.lineTo(66, 22); c.quadraticCurveTo(66, 15, 61, 16); c.quadraticCurveTo(56, 18, 58, 25); c.closePath(); }), () => { L(x, '#8a5a32', .6, 59, 54, 62, 28); L(x, '#8a5a32', .6, 61, 40, 63, 37); L(x, '#8a5a32', .5, 63.4, 30, 64.6, 22); F(x, E(61, 33, 1.3, .9, -.3), '#7a4a26'); F(x, E(61, 33, .5, .35, -.3), '#c9935c'); F(x, E(63.6, 24, 1, .7), '#7a4a26'); L(x, '#d89a5e', .7, 58, 52, 60.4, 30); });
    // にぎりに まいた ぬの
    for (let i = 0; i < 3; i++) S(x, P(c => { c.moveTo(56.2 + i * .45, 51 - i * 2.6); c.lineTo(60.6 + i * .4, 51.6 - i * 2.6); c.lineTo(60.9 + i * .4, 49.8 - i * 2.6); c.lineTo(56.5 + i * .45, 49.2 - i * 2.6); c.closePath(); }), '#efe3c8', .5);
    L(x, '#efe3c8', .7, 57, 51, 55.4, 54.6); L(x, OUT, .3, 57, 51, 55.4, 54.6);
    for (const [a, b, r] of [[59, 19, -2.4], [65.4, 21, .4], [62, 28, .2], [60, 25.5, -2.8]]) S(x, P(c => { c.save(); c.translate(a, b); c.rotate(r); c.moveTo(-1.2, 0); c.lineTo(0, -2.6); c.lineTo(1.2, 0); c.restore(); }), '#e8e4dc', .6);
    // あし
    for (const o of [26, 46]) { S(x, P(c => c.roundRect(o - 4.6, 58, 9.2, 10, 3)), K); S(x, E(o, 68.6, 6, 2.6), KD, .9); for (const k of [-3, -1, 1, 3]) { S(x, E(o + k, 67.4, .9, .7), '#f6c9a8', .4); F(x, E(o + k - .2, 67.1, .4, .25), '#ffffff'); } rim(x, P(c => c.roundRect(o - 4.6, 58, 9.2, 10, 3)), '#ffe0c8', .7); }
    // ひざの ばんそうこう
    S(x, P(c => { c.save(); c.translate(46, 62); c.rotate(.5); c.roundRect(-2.6, -1, 5.2, 2, .8); c.restore(); }), '#ffe6b3', .5); F(x, P(c => c.arc(46, 62, .5, 0, 7)), '#e7c58a');
    // からだ（まるい）
    const body = E(36, 44, 22, 21);
    S(x, body, K);
    shadeIn(x, body, () => {
      F(x, E(45, 52, 20, 18), KD + '70'); F(x, E(26, 30, 6, 3.4), '#ffffff50'); F(x, E(22, 35, 2.4, 4, .3), '#ffffff2a');
      for (const [a, b] of [[22, 40], [24, 42.4], [20.6, 43], [50, 40.4], [52, 42.6], [48.6, 43.4]]) F(x, P(c => c.arc(a, b, .45, 0, 7)), '#c97c55');
      L(x, KD, .6, 47, 30, 51, 33.6); for (const k of [0, 1, 2]) L(x, KD, .45, 47.8 + k * 1.3, 32.6 + k * .9, 49.2 + k * 1.3, 30.8 + k * 1.1);
      F(x, E(36, 50, 1.1, .7), KD);
      // おなかの 毛・からだの もよう
      for (const [a, b] of [[33, 44], [36, 43.4], [39, 44], [34.4, 46], [37.6, 46]]) L(x, '#b5704a', .4, a, b, a + .3, b - 1.2);
    });
    speckle(x, body, 30, '#e7a27a', 23, 14, 23, 44, 30, .4); rim(x, body, '#ffe0c8', .9);
    S(x, body, 'transparent');
    // 毛皮の こしまき（ギザギザ）
    const skirt = P(c => { c.moveTo(16, 50); c.quadraticCurveTo(36, 58, 56, 50); c.lineTo(56.4, 56); for (let i = 0; i <= 10; i++) c.lineTo(56 - i * 4, i % 2 ? 63 : 59); c.lineTo(15.6, 56); c.closePath(); });
    S(x, skirt, FUR);
    shadeIn(x, skirt, () => { for (const [a, b] of [[22, 56], [30, 58], [40, 57], [48, 55], [35, 61]]) F(x, E(a, b, 1.8, 1.2), '#5e3b1d'); for (let i = 0; i < 14; i++) { const a = 17 + i * 2.8; L(x, '#a97445', .45, a, 55, a + .6, 59.4); } F(x, E(30, 54, 8, 1.4), '#ffffff14'); });
    // こしまきの つぎあて（ぬいめつき）
    S(x, P(c => c.roundRect(22, 55.6, 6, 4.6, .8)), '#c08a4a', .5); for (let i = 0; i < 5; i++) L(x, '#f3ecdd', .35, 22.6 + i * 1.2, 55.2, 23 + i * 1.2, 56.2); for (let i = 0; i < 5; i++) L(x, '#f3ecdd', .35, 22.6 + i * 1.2, 59.6, 23 + i * 1.2, 60.6);
    // ベルトの びょう
    for (const a of [19, 24, 29, 43, 48, 53]) F(x, P(c => c.arc(a, 51.4 + Math.abs(a - 36) * -.06 + 1.6, .45, 0, 7)), '#ffd23f');
    S(x, P(c => c.roundRect(45, 57.4, 6, 1.6, .8)), '#f3ecdd', .5); for (const a of [45, 51]) S(x, P(c => c.arc(a, 58.2, 1.1, 0, 7)), '#f3ecdd', .5);
    // ベルトと アイアイの しるし
    S(x, P(c => { c.moveTo(16, 49); c.quadraticCurveTo(36, 57, 56, 49); c.lineTo(56, 52); c.quadraticCurveTo(36, 60, 16, 52); c.closePath(); }), '#d9404a', .9);
    mark(x, 36, 54.6, .85);
    // うで
    S(x, E(14.6, 46, 5, 8, .3), K);
    S(x, P(c => { c.save(); c.translate(14.6, 44); c.rotate(.3); c.roundRect(-5, -1.3, 10, 2.6, 1); c.restore(); }), '#d9404a', .7); for (const k of [-2.4, 0, 2.4]) F(x, P(c => c.arc(14.6 + k * .95, 44 + k * .3, .4, 0, 7)), '#ffd23f');
    for (const k of [0, 1, 2]) L(x, KD, .45, 13 + k * 1.4, 51.6 + k * .2, 13.4 + k * 1.4, 53.2);
    S(x, E(57, 50, 5, 6.6, -.4), K); S(x, E(58.6, 55, 4.2, 3.6), K); for (const k of [0, 1.4, 2.8]) L(x, KD, .45, 56.4 + k, 53.6, 56.4 + k, 55.4);
    // きばの ネックレス
    L(x, '#7a4a26', .5, 24, 51, 30, 53.2); L(x, '#7a4a26', .5, 48, 51, 42, 53.2);
    // つの（1本）
    S(x, P(c => { c.moveTo(32.6, 25); c.quadraticCurveTo(34, 17, 37, 13); c.quadraticCurveTo(38.6, 19, 39.6, 25); c.closePath(); }), '#f3e8d2', .9);
    L(x, '#cbbfa6', .5, 34.6, 21, 38.4, 21); L(x, '#cbbfa6', .5, 35.4, 17.6, 37.8, 17.6); F(x, E(35.2, 19, .5, 2.4, .3), '#ffffffaa');
    for (const [a, b, r] of [[29.6, 25.6, -.5], [42.4, 25.6, .5], [27, 27.4, -.9]]) S(x, P(c => { c.save(); c.translate(a, b); c.rotate(r); c.moveTo(-1.2, 1); c.quadraticCurveTo(0, -3.4, 1.2, 1); c.restore(); }), '#5e3b1d', .5);
    for (const sd of [-1, 1]) { S(x, E(36 + sd * 21.6, 36, 2.6, 3.6), K, .9); F(x, E(36 + sd * 21.8, 36, 1.2, 2), KD); }
    // 大きな ひとつ目
    S(x, E(36, 37, 9.4, 8.6), '#ffffff', 1.1);
    F(x, P(c => c.arc(34.6, 37.6, 5, 0, 7)), '#4a8fd8'); F(x, P(c => c.arc(34.4, 37.8, 2.6, 0, 7)), '#1e2a3a');
    for (let i = 0; i < 10; i++) { const r = i * .628; L(x, '#7fb6ee', .35, 34.6 + Math.cos(r) * 3, 37.6 + Math.sin(r) * 3, 34.6 + Math.cos(r) * 4.6, 37.6 + Math.sin(r) * 4.6); }
    F(x, P(c => c.arc(32.6, 35.6, 1.4, 0, 7)), '#fff'); F(x, P(c => c.arc(36.4, 39.6, .6, 0, 7)), '#fff');
    x.save(); E(36, 37, 9.4, 8.6)(x); x.clip(); F(x, E(36, 46, 11, 4), '#d9e4f055'); x.restore();
    for (const [a, b, c2, d] of [[27, 33, 25.4, 31.6], [45, 33, 46.6, 31.6], [27.6, 35.6, 25.8, 35]]) L(x, OUT, .6, a, b, c2, d);
    // まぶたの しわ・目の下
    L(x, KD, .5, 28, 30.6, 36, 29.4, 44, 30.6); L(x, KD, .45, 31, 46.4, 36, 46.8, 41, 46.4);
    // こんぼうの ひび
    L(x, '#7a4a26', .45, 64.6, 26, 63.4, 27.6, 64, 29);
    // まゆ（ふきげん）
    S(x, P(c => { c.moveTo(25, 27.6); c.quadraticCurveTo(36, 31.4, 47, 27.6); c.lineTo(46.4, 30); c.quadraticCurveTo(36, 33.4, 25.6, 30); c.closePath(); }), '#5e3b1d', .8);
    // 口と きば
    L(x, OUT, 1, 29, 48.6, 36, 47.2, 43, 48.6);
    for (const o of [31.6, 40.4]) S(x, P(c => { c.moveTo(o - 1.2, 48); c.lineTo(o, 45.4); c.lineTo(o + 1.2, 47.8); }), '#fff', .6);
    for (const o of [24, 48]) F(x, E(o, 44, 2.2, 1.2), '#ff8f8f66');
  }

  // ---------- 3. ゴーレム ----------
  function golem(x) {
    const ST = '#9aa4b0', SD = '#7a8492', SL = '#c3cad3', MO = '#6dbb5a';
    const blk = (x0, y0, w, h, r = 2.4) => P(c => c.roundRect(x0, y0, w, h, r));
    let sd0 = 3;
    const stone = (p, crack) => { S(x, p, ST); shadeIn(x, p, () => { x.save(); x.translate(2, 2.4); p(x); x.restore(); x.fillStyle = SD; x.fill(); x.save(); x.translate(-.6, -.6); p(x); x.restore(); x.fillStyle = ST; x.fill(); if (crack) crack(); }); speckle(x, p, 40, '#8a93a0', sd0 += 17, 0, 0, 72, 72, .4); speckle(x, p, 16, '#c3cad3', sd0 += 5, 0, 0, 72, 72, .35); rim(x, p, '#dde3ea', .8); S(x, p, 'transparent'); };
    // 足もとの 小石
    for (const [a, b, r] of [[14, 69, 1.6], [58, 69.4, 1.3], [61.6, 70, .9], [11, 70, .8]]) S(x, E(a, b, r * 1.3, r), '#8a93a0', .5);
    // あし
    stone(blk(20, 58, 12, 12, 2), () => L(x, SD, .6, 24, 60, 26, 64)); stone(blk(40, 58, 12, 12, 2), () => L(x, SD, .6, 47, 61, 45, 66));
    // からだ
    stone(blk(16, 30, 40, 31, 4), () => {
      // 石の つなぎめ
      L(x, SD, .6, 16, 40, 56, 40); L(x, SD, .6, 16, 51, 56, 51); for (const a of [27, 45]) L(x, SD, .6, a, 30, a, 40); for (const a of [22, 36, 50]) L(x, SD, .6, a, 40, a, 51); for (const a of [29, 43]) L(x, SD, .6, a, 51, a, 61);
      for (const [a, b] of [[19, 32], [33, 33], [48, 32], [18, 42], [40, 42], [53, 43], [24, 53], [47, 53]]) F(x, E(a, b, 2.2, .7), SL);
      L(x, SD, .7, 20, 36, 25, 41, 23, 46); L(x, SD, .7, 50, 50, 46, 54); F(x, E(24, 33.6, 5, 1.6), SL);
      for (const [a, b] of [[30, 56], [52, 36], [20, 47], [38, 34]]) { F(x, P(c => c.arc(a, b, .6, 0, 7)), SD); F(x, P(c => c.arc(a + 3, b + 1.4, .4, 0, 7)), SD); }
    });
    // かどの かけ
    for (const [a, b] of [[55.4, 33], [16.6, 58]]) F(x, P(c => { c.moveTo(a, b - 1.4); c.lineTo(a + (a > 36 ? .8 : -.8), b); c.lineTo(a, b + 1.4); c.closePath(); }), '#5a4058');
    // むねの 赤い もじ（アイアイの しるし）
    F(x, P(c => c.arc(36, 45, 6.4, 0, 7)), '#ff5a6a33');
    // しるしから のびる 光る ひび
    for (const p of [[31, 43, 27, 41, 25, 37], [41, 47, 45, 49, 48, 48, 50, 51], [34, 49.6, 33, 54, 34.6, 58]]) { L(x, '#ff5a6a55', 1.6, ...p); L(x, '#ffb3ba', .5, ...p); }
    mark(x, 36, 45, 1.25);
    // うで（大きい ブロック）
    stone(blk(5, 32, 12, 16, 3), () => { L(x, SD, .55, 5, 40, 17, 40); F(x, E(9, 34, 2.4, .8), SL); }); stone(blk(4, 47, 13, 13, 3.4), () => { L(x, SD, .6, 8, 52, 12, 55); for (const a of [7.4, 10.6, 13.8]) L(x, SD, .5, a, 56.4, a, 60); F(x, E(8, 49, 2.4, .8), SL); });
    stone(blk(55, 32, 12, 16, 3), () => { L(x, SD, .55, 55, 40, 67, 40); F(x, E(59, 34, 2.4, .8), SL); }); stone(blk(55, 47, 13, 13, 3.4), () => { L(x, SD, .6, 63, 51, 60, 56); for (const a of [58.4, 61.6, 64.8]) L(x, SD, .5, a, 56.4, a, 60); F(x, E(59, 49, 2.4, .8), SL); });
    // うでの 光る もじ（ルーン）
    for (const a of [11, 61]) { for (const p of [[a - 2, 35, a, 37.4, a + 2, 35], [a, 37.4, a, 41], [a - 1.6, 43, a + 1.6, 43]]) { L(x, '#ff5a6a44', 1.3, ...p); L(x, '#ffb3ba', .4, ...p); } }
    // かたから たれる つた
    for (const [a, b, n] of [[9, 33, 4], [62, 33, 3], [20, 31, 2]]) { L(x, '#3f8a3e', .6, a, b, a + .8, b + n * 2.6, a - .4, b + n * 4.4); for (let i = 1; i <= n; i++) S(x, E(a + (i % 2 ? 1.6 : -.8), b + i * 4, 1.3, .8, i % 2 ? .6 : -.6), '#6dbb5a', .45); }
    // あたま
    stone(blk(25, 12, 22, 19, 4), () => { F(x, E(30, 14.6, 3.6, 1.2), SL); L(x, SD, .6, 43, 12, 41.4, 15.6, 43.6, 17); for (const [a, b] of [[28, 28], [44, 24]]) F(x, P(c => c.arc(a, b, .5, 0, 7)), SD); });
    // まゆの いわ
    for (const [a, sd] of [[31, 1], [41, -1]]) S(x, P(c => { c.moveTo(a - 3.8, 17.6 - sd * .6); c.lineTo(a + 3.8, 17.6 + sd * .6); c.lineTo(a + 3.4, 16.4 + sd * .4); c.lineTo(a - 3.4, 16.4 - sd * .6); c.closePath(); }), SD, .5);
    // 目（光る）
    for (const o of [31, 41]) { F(x, P(c => c.roundRect(o - 3.2, 18.6, 6.4, 3.6, 1.4)), '#2a3140'); F(x, P(c => c.roundRect(o - 2.4, 19.2, 4.8, 2.4, 1)), '#6ff0ff'); F(x, P(c => c.roundRect(o - 1.8, 19.4, 1.6, 1, .5)), '#ffffff'); }
    L(x, '#5a6270', .9, 32, 26.4, 34, 25.6, 36, 26.6, 38, 25.6, 40, 26.4);
    for (const o of [31, 41]) F(x, E(o, 20.4, 5, 3), '#6ff0ff22');
    // 目の 光の すじ
    for (const o of [31, 41]) for (const [dx, dy] of [[-4.6, -1], [4.6, -1], [-4.2, 1.6], [4.2, 1.6]]) L(x, '#6ff0ff55', .4, o + dx * .75, 20.4 + dy * .6, o + dx, 20.4 + dy);
    // こけ・小さな 花
    for (const [a, b, w] of [[27, 12.4, 7], [8, 32.6, 6], [58, 32.6, 7], [17, 30.6, 6], [48, 30.6, 6]]) S(x, P(c => { c.moveTo(a, b); c.quadraticCurveTo(a + w / 2, b - 3, a + w, b); c.quadraticCurveTo(a + w * .7, b + 1.6, a + w / 2, b + .6); c.quadraticCurveTo(a + w * .3, b + 1.8, a, b); c.closePath(); }), MO, .7);
    for (const [a, b] of [[24, 31], [33, 12], [53, 31], [11, 32.6]]) for (let i = 0; i < 3; i++) F(x, P(c => c.arc(a + i * 1.2, b - (i % 2) * .7, .45, 0, 7)), '#a7dc6f');
    // あたまの 上の 小鳥と す
    S(x, P(c => c.ellipse(41.6, 12, 4, 1.6, 0, 0, 7)), '#b48a52', .6); for (let i = 0; i < 5; i++) L(x, '#8a6534', .35, 38.4 + i * 1.5, 11.4, 39.4 + i * 1.5, 12.8);
    S(x, P(c => c.ellipse(42, 9.2, 2.4, 2.1, 0, 0, 7)), '#7fc8ff', .6); S(x, P(c => c.arc(43.6, 7.6, 1.5, 0, 7)), '#7fc8ff', .6); F(x, P(c => c.arc(44, 7.2, .35, 0, 7)), OUT); S(x, P(c => { c.moveTo(45, 7.4); c.lineTo(46.4, 7.8); c.lineTo(45, 8.2); c.closePath(); }), '#ffb020', .35); F(x, E(41.2, 9.6, 1.2, .7, -.4), '#5aa8e6'); F(x, E(43, 8.6, .5, .3), '#ff9ab0');
    // かたの きのこ
    S(x, P(c => c.roundRect(14.4, 29, 1.6, 2.4, .5)), '#f3ecdd', .45); S(x, P(c => { c.moveTo(12.6, 29.4); c.quadraticCurveTo(15.2, 25.6, 17.8, 29.4); c.closePath(); }), '#e8505b', .6); for (const a of [14.2, 16.2]) F(x, P(c => c.arc(a, 28.2, .4, 0, 7)), '#fff');
    for (const [a, b] of [[30, 10.6], [62, 31]]) { for (let i = 0; i < 5; i++) F(x, P(c => c.arc(a + Math.cos(i * 1.26) * 1, b + Math.sin(i * 1.26) * 1, .7, 0, 7)), '#ffb3c8'); F(x, P(c => c.arc(a, b, .5, 0, 7)), '#ffd23f'); }
  }

  // ---------- 4. ゴースト（ことばを たべる おばけ） ----------
  function ghost(x) {
    const GW = '#eef0ff', GS = '#c9c6ec';
    // まわりで にげる もじ
    // ひとだま
    for (const [a, b, r] of [[9, 16, 1.6], [65, 46, 1.9], [6, 58, 1.2]]) { F(x, P(c => c.arc(a, b, r * 2, 0, 7)), '#9fd8ff33'); S(x, P(c => { c.moveTo(a - r, b); c.quadraticCurveTo(a - r, b - r * 2.6, a + r * .6, b - r * 3.2); c.quadraticCurveTo(a, b - r * 1.6, a + r, b); c.arc(a, b, r, 0, Math.PI); c.closePath(); }), '#c9f0ff', .5); F(x, P(c => c.arc(a, b + .2, r * .5, 0, 7)), '#ffffff'); }
    // きらきら
    for (const [a, b, r] of [[22, 9, 1.4], [59, 10, 1], [4, 30, .9], [67, 60, 1.1], [57, 26, .7]]) { F(x, P(c => { c.moveTo(a, b - r * 2); c.lineTo(a + r * .5, b - r * .5); c.lineTo(a + r * 2, b); c.lineTo(a + r * .5, b + r * .5); c.lineTo(a, b + r * 2); c.lineTo(a - r * .5, b + r * .5); c.lineTo(a - r * 2, b); c.lineTo(a - r * .5, b - r * .5); c.closePath(); }), '#fff6c4'); }
    x.font = 'bold 6px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    // もじが にげる 線
    for (const [a, b] of [[17, 26], [12, 41], [19, 52], [58, 20]]) L(x, '#fff1a888', .5, a, b, a + (a > 36 ? -3 : 3), b + .4);
    for (const [t, a, b, r] of [['あ', 13, 24, -.3], ['A', 8, 40, .2], ['가', 15, 52, -.15], ['ん', 62, 18, .3]]) { x.save(); x.translate(a, b); x.rotate(r); x.lineWidth = 1.6; x.strokeStyle = OUT; x.strokeText(t, 0, 0); x.fillStyle = '#fff1a8'; x.fillText(t, 0, 0); x.restore(); }
    // からだ（ふわふわ、すそが なみ）
    const body = P(c => { c.moveTo(18, 40); c.quadraticCurveTo(17, 12, 38, 12); c.quadraticCurveTo(58, 12, 57, 40); c.quadraticCurveTo(58, 52, 62, 58); c.quadraticCurveTo(57, 61, 53, 57); c.quadraticCurveTo(50, 63, 45, 58); c.quadraticCurveTo(41, 64, 36, 58); c.quadraticCurveTo(31, 63, 27, 57); c.quadraticCurveTo(22, 61, 19, 55); c.quadraticCurveTo(18, 49, 18, 40); c.closePath(); });
    S(x, body, GW);
    shadeIn(x, body, () => {
      F(x, E(50, 48, 14, 20), GS + 'aa'); F(x, E(27, 21, 5, 3), '#ffffff'); F(x, E(22.4, 30, 1.6, 4), '#ffffffcc');
      // すその もやもや・中の 光
      for (const [a, b, r] of [[26, 55, 3], [36, 56, 3.4], [46, 55, 3], [54, 53, 2.6]]) F(x, P(c => c.arc(a, b, r, 0, 7)), '#dcd9f6');
      for (const [a, b] of [[30, 50], [42, 52], [24, 46], [50, 44]]) F(x, P(c => c.arc(a, b, .6, 0, 7)), '#ffffff');
      for (const [a, b] of [[34, 53], [47, 49]]) L(x, GS, .5, a - 2, b, a, b - 1, a + 2, b);
    });
    rim(x, body, '#ffffff', 1);
    // 体の 中の うずまき
    x.save(); body(x); x.clip(); x.strokeStyle = '#d6d3f4'; x.lineWidth = .5; x.beginPath(); for (let i = 0; i < 40; i++) { const a = i * .35, r = 1 + i * .12; const px = 50 + Math.cos(a) * r, py = 46 + Math.sin(a) * r * .8; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); x.restore();
    S(x, body, 'transparent');
    // うで
    S(x, P(c => { c.moveTo(19, 38); c.quadraticCurveTo(11, 36, 10, 30); c.quadraticCurveTo(15, 30, 20, 33); c.closePath(); }), GW, 1);
    S(x, P(c => { c.moveTo(56, 37); c.quadraticCurveTo(63, 34, 63, 27); c.quadraticCurveTo(58, 28, 56, 31); c.closePath(); }), GW, 1);
    // 右手に ちょうちん（むらさきの 火）
    L(x, '#6b5b8a', .5, 62.4, 27.4, 63.4, 31); S(x, P(c => c.roundRect(61.4, 31, 4.2, 1, .4)), '#4a3d6e', .45);
    const lan = P(c => c.ellipse(63.5, 35.4, 3, 3.8, 0, 0, 7)); S(x, lan, '#ffcf6b', .6); shadeIn(x, lan, () => { F(x, P(c => c.arc(63.5, 36, 2, 0, 7)), '#c98bff'); F(x, P(c => c.arc(63.5, 36.4, 1, 0, 7)), '#f3e0ff'); for (const d of [-1.6, 0, 1.6]) L(x, '#e0a040', .35, 63.5 + d, 31.8, 63.5 + d * 1.1, 39); });
    F(x, P(c => c.arc(63.5, 35.4, 6, 0, 7)), '#c98bff22'); S(x, P(c => c.roundRect(61.6, 39, 3.8, 1, .4)), '#4a3d6e', .45);
    // アイアイの 赤い リボン
    S(x, P(c => { c.moveTo(44, 15); c.lineTo(52, 9); c.lineTo(53, 17); c.closePath(); }), '#d9404a', .9);
    S(x, P(c => { c.moveTo(44, 15); c.lineTo(38, 8); c.lineTo(36.6, 15.4); c.closePath(); }), '#d9404a', .9);
    S(x, P(c => c.arc(44, 14.6, 2, 0, 7)), '#b5303a', .8);
    for (const [a, b] of [[49, 12.6], [50.6, 14.8], [40.6, 11.6], [39.4, 13.6]]) F(x, P(c => c.arc(a, b, .5, 0, 7)), '#ffffffcc');
    L(x, '#a82e36', .4, 46, 14.4, 51.6, 11); L(x, '#a82e36', .4, 42, 14.4, 38.6, 10);
    for (const [a, b, c2, d] of [[44, 16, 42.4, 20], [44, 16, 46, 19.6]]) { L(x, OUT, 1.2, a, b, c2, d); L(x, '#d9404a', .7, a, b, c2, d); }
    // 目
    for (const o of [30, 44]) { S(x, E(o, 29, 3.6, 4.6), '#2b2440', .8); x.save(); E(o, 29, 3.6, 4.6)(x); x.clip(); F(x, E(o, 32.6, 3.4, 2.2), '#5a4a9a'); x.restore(); F(x, P(c => c.arc(o - 1.2, 27.4, 1.3, 0, 7)), '#fff'); F(x, P(c => c.arc(o + .9, 30.8, .6, 0, 7)), '#fff'); for (const [dx, dy] of [[1.4, -2], [1.9, -1.2]]) F(x, P(c => c.arc(o + dx, 29 + dy, .25, 0, 7)), '#ffffffcc'); }
    for (const o of [25, 49]) { F(x, E(o, 35, 2.6, 1.4), '#ff9ab066'); for (const d of [-.7, .7]) L(x, '#ff7f9a', .3, o + d, 34.4, o + d - .3, 35.4); }
    // いたずらな まゆ
    L(x, '#2b2440', .7, 26.4, 23, 32.4, 23.8); L(x, '#2b2440', .7, 47.6, 23, 41.6, 23.8);
    // 大きな 口（もじを たべている）
    S(x, P(c => { c.moveTo(31, 37); c.quadraticCurveTo(37, 36, 43, 37); c.quadraticCurveTo(43, 46, 37, 46); c.quadraticCurveTo(31, 46, 31, 37); c.closePath(); }), '#5a2a4a', .9);
    F(x, E(37, 43.6, 3.6, 2), '#ff7f9a'); L(x, '#e05a7a', .4, 37, 42.4, 37, 44.6);
    for (const o of [33.4, 40.6]) S(x, P(c => { c.moveTo(o - 1, 37.2); c.lineTo(o, 39.2); c.lineTo(o + 1, 37.2); }), '#fff', .4);
    // たべかすの もじの かけら
    for (const [a, b, r] of [[45.4, 40.6, .3], [46.6, 43.4, -.4], [29, 42.6, .6]]) { x.save(); x.translate(a, b); x.rotate(r); S(x, P(c => c.rect(-.7, -.5, 1.4, 1)), '#fff1a8', .35); x.restore(); }
    x.save(); x.translate(36, 39.2); x.rotate(.2); x.font = 'bold 5px sans-serif'; x.lineWidth = 1.4; x.strokeStyle = OUT; x.strokeText('の', 0, 0); x.fillStyle = '#fff1a8'; x.fillText('の', 0, 0); x.restore();
  }

  return { dragon, cyclops, golem, ghost };
})();
// ---------- 雑魚敵 18体（Claudeが コードで かく絵。元：mock/mob-art.js） ----------
// 新しい 雑魚敵 18体（Claudeが コードで かく絵）。boss-art.js と 同じ かき方
// 1倍の 座標で かく。大きさは MOB_SIZE[id] = [はば, たかさ]、足もとは 下の端。みんな 左向き
// game.js に 入れるときは  const [c, x] = mkHi(w, h); MOB_ART[id](x); SPR[id] = [c, whiteOf(c)];
(function () {
  const OUT = '#34302f';
  const P = f => x => { x.beginPath(); f(x); };
  const E = (cx, cy, rx, ry, r = 0) => P(x => x.ellipse(cx, cy, rx, ry, r, 0, 7));
  const C = (cx, cy, r) => P(x => x.arc(cx, cy, r, 0, 7));
  function S(x, path, fill, lw = 1.1) { path(x); x.fillStyle = fill; x.fill(); if (lw) { x.lineWidth = lw; x.strokeStyle = OUT; x.lineJoin = 'round'; x.lineCap = 'round'; x.stroke(); } }
  function F(x, path, fill) { path(x); x.fillStyle = fill; x.fill(); }
  function L(x, col, w, ...p) { x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.stroke(); }
  // まがった 線（ふち線つき）
  function Q(x, col, w, x0, y0, cx, cy, x1, y1, lw = 1.1) { for (const [cl, ww] of lw ? [[OUT, w + lw], [col, w]] : [[col, w]]) { x.strokeStyle = cl; x.lineWidth = ww; x.lineCap = 'round'; x.beginPath(); x.moveTo(x0, y0); x.quadraticCurveTo(cx, cy, x1, y1); x.stroke(); } }
  function shadeIn(x, path, fn) { x.save(); path(x); x.clip(); fn(); x.restore(); }
  function rim(x, path, col = '#ffffff88', w = .8, d = 1) { x.save(); path(x); x.clip(); x.translate(d, d); path(x); x.strokeStyle = col; x.lineWidth = w; x.stroke(); x.restore(); }
  function speckle(x, path, n, col, seed, x0, y0, w, h, r = .35) { let t = seed; const R = () => (t = (t * 9301 + 49297) % 233280) / 233280; x.save(); path(x); x.clip(); for (let i = 0; i < n; i++) F(x, C(x0 + R() * w, y0 + R() * h, r * (.6 + R() * .8)), col); x.restore(); }
  const poly = (...p) => P(c => { c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); });
  // もこもこの ふち（雲・わたげ）
  const bumpy = (cx, cy, R, n, rb, sq = 1) => P(c => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 - Math.PI / 2; c.arc(cx + Math.cos(a) * R, cy + Math.sin(a) * R * sq, rb, a - 1.25, a + 1.25); } c.closePath(); });
  // まるい 目（ゴーストと おそろいの かがやき）
  function eye(x, cx, cy, rx, ry, tint = '#5a4a9a', col = '#2b2440') {
    S(x, E(cx, cy, rx, ry), col, .6);
    shadeIn(x, E(cx, cy, rx, ry), () => F(x, E(cx, cy + ry * .8, rx * 1.1, ry * .55), tint));
    const m = Math.min(rx, ry);
    F(x, C(cx - rx * .3, cy - ry * .35, m * .45), '#fff'); F(x, C(cx + rx * .32, cy + ry * .4, m * .2), '#fff');
  }
  // 白目つきの 目（ひとみは 左を 見る）
  function eyeW(x, cx, cy, rx, ry, iris = '#2b2422', lw = .6) {
    S(x, E(cx, cy, rx, ry), '#ffffff', lw);
    F(x, E(cx - rx * .3, cy + ry * .1, rx * .58, ry * .66), iris);
    F(x, E(cx - rx * .3, cy + ry * .15, rx * .3, ry * .36), '#1e1a1a');
    F(x, C(cx - rx * .5, cy - ry * .25, Math.min(rx, ry) * .26), '#fff');
  }
  function cheek(x, cx, cy, r = 1.6, col = '#ff8f9a') { F(x, E(cx, cy, r, r * .55), col + '77'); for (const d of [-.45, .45]) L(x, col, .25, cx + d * r * .8, cy - r * .3, cx + d * r * .8 - .25, cy + r * .3); }
  function star4(x, a, b, r, col) { F(x, P(c => { c.moveTo(a, b - r * 2); c.lineTo(a + r * .45, b - r * .45); c.lineTo(a + r * 2, b); c.lineTo(a + r * .45, b + r * .45); c.lineTo(a, b + r * 2); c.lineTo(a - r * .45, b + r * .45); c.lineTo(a - r * 2, b); c.lineTo(a - r * .45, b - r * .45); c.closePath(); }), col); }
  function leaf(x, cx, cy, len, wd, rot, col = '#6dbb5a', vein = '#3f8a3e', lw = .6) {
    x.save(); x.translate(cx, cy); x.rotate(rot);
    S(x, P(c => { c.moveTo(0, 0); c.quadraticCurveTo(len * .5, -wd, len, 0); c.quadraticCurveTo(len * .5, wd, 0, 0); c.closePath(); }), col, lw);
    L(x, vein, .35, len * .1, 0, len * .85, 0); x.restore();
  }
  // アイアイの しるし（赤い 三つまた）
  function mark(x, cx, cy, s = 1) {
    x.save(); x.translate(cx, cy); x.scale(s, s);
    S(x, C(0, 0, 3.4), '#2f2b2c', .7);
    L(x, '#e0414b', .8, 0, 2.2, 0, -1.8); L(x, '#e0414b', .7, -1.6, -1.8, -1.6, -.4, 1.6, -.4, 1.6, -1.8);
    x.restore();
  }

  // ================= はじまりの草原 =================
  // わたぽぽ（たんぽぽの わたげ）
  function tanpopo(x) {
    const W = '#fbfbf2', WS = '#d9d9ec', G = '#6dbb5a', GD = '#3f8a3e';
    // とんでいく わたげ
    for (const [a, b, s] of [[29.6, 5, 1], [32.4, 11, .75]]) { L(x, '#a9a48c', .4, a, b, a + 1.2 * s, b + 3.4 * s); F(x, E(a + 1.3 * s, b + 3.6 * s, .5 * s, .8 * s), '#b8925a'); for (let i = 0; i < 6; i++) { const r = -Math.PI / 2 + (i - 2.5) * .42; L(x, '#a9a48c', .3, a, b, a + Math.cos(r) * 2.4 * s, b + Math.sin(r) * 2.4 * s); } }
    // くきの あし
    for (const [a, b] of [[13, 12.2], [21, 21.8]]) { Q(x, G, 1.5, a, 27, a, 30, b, 33.4); S(x, E(b + (b < 17 ? -.6 : .6), 34.4, 2.8, 1.3), G, .8); L(x, GD, .35, b - 1.4, 34, b + 1.4, 34); }
    // ギザギザの はの うで
    for (const sd of [-1, 1]) {
      const o = 17 + sd * 9.6;
      const lf = P(c => { c.moveTo(o, 21); c.lineTo(o + sd * 2.4, 19.4); c.lineTo(o + sd * 2.2, 17.8); c.lineTo(o + sd * 4.2, 17); c.lineTo(o + sd * 4.4, 15.2); c.lineTo(o + sd * 6.6, 13.6); c.lineTo(o + sd * 6, 16.6); c.lineTo(o + sd * 6.8, 18.2); c.lineTo(o + sd * 4.8, 19.4); c.lineTo(o + sd * 5, 21.2); c.lineTo(o + sd * 2.6, 22); c.lineTo(o + sd * .4, 23.6); c.closePath(); });
      S(x, lf, G, .8); shadeIn(x, lf, () => F(x, E(o + sd * 4, 21, 4, 2.4), GD + '55'));
      L(x, '#a7dc6f', .4, o, 22, o + sd * 5.6, 15);
    }
    // からだ（わたげの たま）
    const body = bumpy(17, 16.4, 11.6, 16, 2.6);
    S(x, body, W);
    shadeIn(x, body, () => {
      F(x, E(23, 22, 12, 10), WS + 'bb');
      // たねから のびる 細い 線
      for (let i = 0; i < 18; i++) { const r = i / 18 * Math.PI * 2; L(x, '#e2e0cf', .35, 17 + Math.cos(r) * 4, 16.4 + Math.sin(r) * 4, 17 + Math.cos(r) * 12.6, 16.4 + Math.sin(r) * 12.6); F(x, C(17 + Math.cos(r) * 12, 16.4 + Math.sin(r) * 12, .5), '#ffffff'); }
      F(x, E(11, 9, 4, 2.4, -.4), '#ffffff');
    });
    speckle(x, body, 18, '#e9e6d2', 5, 5, 4, 24, 24, .35);
    S(x, body, 'transparent');
    // あたまの 小さな 黄色い つぼみ
    for (let i = 0; i < 6; i++) { const r = i * 1.05; S(x, E(16 + Math.cos(r) * 1.6, 3.8 + Math.sin(r) * 1.1, 1.3, .8, r), '#ffd23f', .45); }
    S(x, C(16, 3.8, 1.1), '#ffb020', .45); leaf(x, 17, 5, 3.4, 1.3, -.5, G, GD, .45);
    // かお
    eye(x, 12.4, 16.6, 1.6, 2.1, '#6b8a4a'); eye(x, 18.2, 16.6, 1.6, 2.1, '#6b8a4a');
    S(x, P(c => { c.moveTo(13.4, 20); c.quadraticCurveTo(15.3, 20.6, 17.2, 20); c.quadraticCurveTo(16.8, 22.6, 15.3, 22.6); c.quadraticCurveTo(13.8, 22.6, 13.4, 20); c.closePath(); }), '#c9506a', .6);
    F(x, E(15.3, 22, 1.1, .5), '#ff8fa0');
    cheek(x, 9.8, 20.2); cheek(x, 21, 20.2);
  }

  // キノコロ（赤い きのこ）
  function kinoko(x) {
    const R = '#e8505b', RD = '#b83442', ST = '#f6ead0', SD = '#d9c3a0';
    // くつ
    for (const o of [11, 21]) { S(x, E(o, 29.8, 3.6, 1.8), '#9a6a3a', .9); F(x, E(o - 1.2, 29.2, 1.2, .5), '#c9935a'); }
    // じく（からだ）
    const st = P(c => { c.moveTo(8, 15); c.quadraticCurveTo(6.4, 27.6, 10.4, 28.6); c.lineTo(21.6, 28.6); c.quadraticCurveTo(25.6, 27.6, 24, 15); c.closePath(); });
    S(x, st, ST);
    shadeIn(x, st, () => { F(x, E(24, 24, 6, 9), SD + 'bb'); F(x, E(9.6, 22, 1.4, 4), '#ffffffaa'); for (const [a, b] of [[20, 26], [22, 22.4], [11.6, 27]]) F(x, C(a, b, .4), '#c9ad84'); });
    rim(x, st, '#ffffffaa', .7); S(x, st, 'transparent');
    // うで
    S(x, E(6.6, 22.4, 1.8, 2.6, .4), ST, .9); S(x, E(25.4, 22.4, 1.8, 2.6, -.4), ST, .9);
    // かさの うら（ひだ）
    const un = E(16, 16.2, 12.6, 2.6);
    S(x, un, '#efd9b0', .9); shadeIn(x, un, () => { for (let i = 0; i < 13; i++) L(x, '#c9a878', .4, 16, 15, 4 + i * 2, 18.8); });
    // かさ
    const cap = P(c => { c.moveTo(2.2, 15.6); c.quadraticCurveTo(1.6, 3, 16, 2.6); c.quadraticCurveTo(30.4, 3, 29.8, 15.6); c.quadraticCurveTo(16, 19.4, 2.2, 15.6); c.closePath(); });
    S(x, cap, R);
    shadeIn(x, cap, () => {
      F(x, E(23, 13, 11, 8), RD + '88'); F(x, E(9, 6.4, 4.6, 2.2, -.4), '#ffffff55');
      for (const [a, b, rx, ry] of [[8.6, 10, 2.6, 2], [16.4, 6, 2.2, 1.6], [23.6, 9.6, 3, 2.2], [13.4, 13.2, 1.6, 1.1], [28, 13.4, 1.3, 1.6], [4.4, 14.2, 1, 1.2], [19.6, 13.4, 1.2, .9]]) { F(x, E(a, b, rx, ry), '#fff6ea'); F(x, E(a + rx * .3, b + ry * .35, rx * .55, ry * .4), '#e8d8c8'); }
    });
    speckle(x, cap, 14, '#f47a82', 3, 2, 3, 28, 14, .35); rim(x, cap, '#ff9aa0', .8); S(x, cap, 'transparent');
    leaf(x, 17, 3, 4.6, 1.7, -.7, '#6dbb5a', '#3f8a3e', .5); leaf(x, 17, 3, 3.6, 1.3, -2.2, '#8fd06a', '#3f8a3e', .5);
    // かお
    eye(x, 12.4, 21.6, 1.4, 1.9, '#8a5a32'); eye(x, 17.4, 21.6, 1.4, 1.9, '#8a5a32');
    S(x, E(14.8, 25, 1.2, 1), '#c9506a', .55); F(x, E(14.8, 25.4, .7, .4), '#ff8fa0');
    cheek(x, 10.2, 24.2, 1.4); cheek(x, 19.6, 24.2, 1.4);
  }

  // テントン（てんとうむし）
  function tento(x) {
    const R = '#e8414b', RD = '#b52a36', BK = '#2f2b2c';
    // あし（6本のうち 見える 4本）
    for (const [a, b, c2] of [[13, 10.6, 9.6], [20, 18, 17.2], [27, 25.6, 25.2], [32, 32.6, 33.6]]) { L(x, OUT, 1.7, a, 22, b, 25.4, c2, 27.2); L(x, '#4a4344', .8, a, 22, b, 25.4, c2, 27.2); F(x, E(c2 - .2, 27.3, 1, .5), BK); }
    // おなか
    S(x, E(22, 22, 12.4, 3.6), '#4a4344', .9);
    // せなか（赤い からの はね）
    const sh = E(22.4, 14.6, 14, 11);
    S(x, sh, R);
    shadeIn(x, sh, () => {
      F(x, E(28, 20, 13, 10), RD + 'aa');
      for (const [a, b, rx, ry] of [[19.6, 8.6, 2.6, 2.2], [28.4, 7.8, 2.2, 1.9], [31.6, 15.4, 2.6, 2.4], [23.4, 17.4, 2.6, 2.3], [15.6, 16.6, 1.8, 1.6], [34.4, 9.6, 1.3, 1.3], [27, 23, 1.8, 1.2]]) { F(x, E(a, b, rx, ry), BK); F(x, E(a - rx * .35, b - ry * .4, rx * .3, ry * .22), '#ffffff40'); }
      F(x, E(16, 6.4, 5, 2, -.3), '#ffffff70');
    });
    speckle(x, sh, 16, '#f2646d', 9, 9, 4, 28, 20, .35);
    rim(x, sh, '#ff9aa0', .8);
    // はねの あわせめ
    x.strokeStyle = OUT; x.lineWidth = .8; x.beginPath(); x.moveTo(14.4, 4.6); x.quadraticCurveTo(26, 6, 34.8, 20.4); x.stroke();
    S(x, sh, 'transparent');
    F(x, C(17, 5.6, .7), '#ffffffcc'); F(x, C(19.2, 5, .4), '#ffffffcc');
    // あたま
    const hd = E(9.4, 18, 7, 6.4);
    S(x, hd, BK);
    shadeIn(x, hd, () => { F(x, E(6, 13.4, 3, 1.4, -.3), '#ffffff38'); F(x, E(14.4, 14.4, 2, 2.6), '#f6f0e6'); });
    // しょっかく
    for (const [a, b, c2, d] of [[6.6, 12.4, 4.6, 7.4], [10.6, 12, 12, 6.6]]) { Q(x, BK, .6, a, b, a - 1, (b + d) / 2, c2, d, .5); S(x, C(c2, d - .4, 1.1), BK, .5); F(x, C(c2 - .4, d - .8, .35), '#ffffffaa'); }
    // かお
    eyeW(x, 5.8, 17, 2.2, 2.6); eyeW(x, 10.8, 16.6, 2.1, 2.5);
    L(x, '#ff9aa0', .7, 5.6, 21, 7.2, 22, 8.8, 21);
    cheek(x, 3.6, 20, 1.3, '#ff9aa0'); cheek(x, 12.4, 20.4, 1.3, '#ff9aa0');
  }

  // ================= ささやきの森 =================
  // どんぐりん（どんぐりの せんし）
  function donguri(x) {
    const N = '#d39a58', ND = '#a8703a', CP = '#8a5a32';
    // 小えだの けん（右手）
    Q(x, '#b27a45', 1, 22.4, 25, 25, 17, 28.4, 9.6, .9); L(x, '#e0b07a', .35, 23, 23, 27, 12);
    leaf(x, 28.2, 10, 3.4, 1.3, -1.2, '#6dbb5a', '#3f8a3e', .45); leaf(x, 26, 14, 2.6, 1, -.2, '#8fd06a', '#3f8a3e', .45);
    // あし
    for (const [a, b] of [[11, 9.4], [19, 20.6]]) { L(x, OUT, 2.4, a, 28, b, 32.6); L(x, '#7a4a26', 1.4, a, 28, b, 32.6); S(x, E(b + (b < 15 ? -.6 : .6), 33, 2.4, 1.1), '#5e3b1d', .7); }
    // からだ（どんぐりの み）
    const nut = P(c => { c.moveTo(4, 15); c.quadraticCurveTo(3, 27, 12.6, 29.6); c.lineTo(15, 31.2); c.lineTo(17.4, 29.6); c.quadraticCurveTo(27, 27, 26, 15); c.closePath(); });
    S(x, nut, N);
    shadeIn(x, nut, () => { F(x, E(23, 24, 8, 10), ND + 'aa'); F(x, E(7.6, 21, 1.5, 5), '#ffffff55'); for (const a of [9, 15, 21]) L(x, '#c08548', .4, a, 17, a + (a - 15) * .15, 28); F(x, E(15, 30, 2, 1.4), '#8a5a32'); });
    rim(x, nut, '#f6c890', .7); S(x, nut, 'transparent');
    // ぼうし（かくと）
    const cap = P(c => { c.moveTo(2.4, 16.4); c.quadraticCurveTo(2, 6, 15, 5.4); c.quadraticCurveTo(28, 6, 27.6, 16.4); c.quadraticCurveTo(15, 19, 2.4, 16.4); c.closePath(); });
    S(x, cap, CP);
    shadeIn(x, cap, () => {
      F(x, E(22, 14, 9, 6), '#5e3b1d99');
      for (let i = -6; i < 14; i++) { L(x, '#6b4424', .45, i * 2.4, 19, i * 2.4 + 12, 4); L(x, '#6b4424', .45, i * 2.4, 4, i * 2.4 + 12, 19); }
      for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) F(x, C(5 + i * 2.8 + (j % 2) * 1.4, 9 + j * 2.8, .35), '#b88a58');
      F(x, E(8, 8.6, 3.6, 1.4, -.3), '#ffffff40');
    });
    rim(x, cap, '#b88a58', .7); S(x, cap, 'transparent');
    S(x, P(c => c.roundRect(13.6, 1.4, 2.6, 4.6, 1)), '#6b4424', .7); F(x, E(14.4, 2.6, .5, 1), '#a8784a');
    // うで
    S(x, E(3.4, 22, 1.6, 2.4, .3), N, .9); S(x, C(22.6, 24, 1.8), N, .9);
    // かお（まじめな まゆ）
    L(x, OUT, .8, 6.6, 18.4, 10, 19.4); L(x, OUT, .8, 13.4, 19.4, 16.8, 18.4);
    eye(x, 8.6, 21.8, 1.5, 2, '#8a5a32'); eye(x, 14.8, 21.8, 1.5, 2, '#8a5a32');
    S(x, P(c => { c.moveTo(9.6, 25); c.quadraticCurveTo(11.7, 24.4, 13.8, 25); c.quadraticCurveTo(13.2, 26.6, 11.7, 26.6); c.quadraticCurveTo(10.2, 26.6, 9.6, 25); c.closePath(); }), '#8a3a3a', .55);
    cheek(x, 5.8, 24.6, 1.4); cheek(x, 17.6, 24.6, 1.4);
    // ばんそうこう
    S(x, P(c => { c.save(); c.translate(20.4, 20); c.rotate(-.5); c.roundRect(-2.2, -.8, 4.4, 1.6, .7); c.restore(); }), '#ffe6b3', .45); F(x, C(20.4, 20, .4), '#e7c58a');
  }

  // カブトン（かぶとむし）
  function kabuto(x) {
    const B = '#7a4630', BD = '#4a2a1c', BL = '#b8774e';
    // あし
    for (const p of [[15, 23, 11.4, 27, 9.4, 31], [22, 24.6, 21, 28.4, 18.8, 31.2], [30, 24.4, 32.4, 28, 35, 31]]) { L(x, OUT, 1.8, ...p); L(x, '#3a2620', .9, ...p); for (const [dx] of [[-.9], [.9]]) L(x, '#3a2620', .5, p[4], p[5], p[4] + dx, p[5] + .4); }
    // はね（せなか）
    const el = E(27.4, 16, 13.6, 10.4, -.1);
    S(x, el, B);
    shadeIn(x, el, () => {
      F(x, E(31, 22, 13, 8), BD + 'aa'); F(x, E(22, 8.6, 7, 2.2, -.2), '#ffffff55'); F(x, E(34, 10, 3, 1.2, .3), '#ffffff35');
      L(x, '#ffffffaa', .6, 18, 9, 24, 7.4); L(x, BL, .5, 15.6, 15, 40, 13);
    });
    speckle(x, el, 20, '#6a3c28', 4, 14, 6, 28, 20, .35); rim(x, el, BL, .8); S(x, el, 'transparent');
    // むね
    const th = E(15.4, 16.4, 7.6, 7.2);
    S(x, th, '#6b3c28');
    shadeIn(x, th, () => { F(x, E(19, 21, 7, 5), BD + 'aa'); F(x, E(12.6, 11.6, 3, 1.4, -.3), '#ffffff66'); });
    rim(x, th, BL, .7); S(x, th, 'transparent');
    // むねの 小さな つの
    S(x, P(c => { c.moveTo(12.4, 10.6); c.quadraticCurveTo(10.6, 6.4, 7.4, 5.6); c.quadraticCurveTo(11.4, 4.4, 15.4, 10); c.closePath(); }), BD, .8);
    // あたま
    const hd = E(8.6, 20.2, 6, 5.4);
    S(x, hd, '#5e3424');
    // 大きな つの（先が ふたまた）
    const hn = P(c => { c.moveTo(4.6, 17.4); c.quadraticCurveTo(.8, 12, 2.2, 4.6); c.lineTo(.6, 1.6); c.lineTo(3.4, 3.2); c.lineTo(4.8, .8); c.lineTo(5.4, 4.8); c.quadraticCurveTo(5, 11, 9, 15.4); c.closePath(); });
    S(x, hn, BD, .9); shadeIn(x, hn, () => L(x, BL, .6, 3.4, 15, 2.8, 7));
    shadeIn(x, hd, () => { F(x, E(11, 24, 5, 3), BD + 'aa'); F(x, E(6.4, 16.6, 2.4, 1, -.3), '#ffffff50'); });
    // かお
    eyeW(x, 7, 20.4, 2.3, 2.5); eyeW(x, 11.2, 19.8, 1.7, 2);
    L(x, '#e8c8b0', .6, 4.2, 23.6, 5.8, 24.4, 7.4, 23.8);
    cheek(x, 9.8, 23.4, 1.2, '#ff9aa0');
  }

  // ホーホー（ふくろう）
  function fukurou(x) {
    const B = '#a8875e', BD = '#7a5c3a', BE = '#f2e2c2';
    // あし（オレンジの つめ）
    for (const o of [12.6, 20.6]) for (const k of [-1.3, 0, 1.3]) S(x, E(o + k, 34, .8, 1.4), '#f0a030', .5);
    // からだ
    const body = P(c => { c.moveTo(17, 7); c.quadraticCurveTo(30, 7, 29.8, 21); c.quadraticCurveTo(29.6, 33.6, 17, 33.6); c.quadraticCurveTo(4.4, 33.6, 4.2, 21); c.quadraticCurveTo(4, 7, 17, 7); c.closePath(); });
    S(x, body, B);
    shadeIn(x, body, () => {
      F(x, E(25, 26, 10, 12), BD + '99');
      F(x, E(15.6, 25.6, 7.6, 7.8), BE);
      for (let r = 0; r < 4; r++) for (let k = 0; k < 4 - (r % 2); k++) { const a = 11.6 + k * 2.6 + (r % 2) * 1.3, b = 21 + r * 2.6; L(x, '#c9a87a', .5, a - 1, b, a, b + .9, a + 1, b); }
      F(x, E(10, 10, 3, 1.4, -.4), '#ffffff40');
    });
    speckle(x, body, 18, '#8e6e48', 2, 4, 7, 26, 14, .4); rim(x, body, '#d4b58a', .8); S(x, body, 'transparent');
    // はね
    for (const sd of [-1, 1]) { const w = E(17 + sd * 12, 22.6, 3.4, 8, sd * -.25); S(x, w, '#8a6a44', .9); shadeIn(x, w, () => { for (let i = 0; i < 3; i++) L(x, '#6b4f30', .45, 17 + sd * (10.6 + i * .8), 18 + i * 3, 17 + sd * (13.4 + i * .3), 20 + i * 3); F(x, E(17 + sd * 11.4, 17.4, 1.2, 2.6), '#ffffff2a'); }); }
    // みみの はね
    for (const p of [[7.4, 11, 7.6, 4, 12, 8.6], [21.6, 8.6, 26, 3.8, 26.2, 11]]) S(x, poly(...p), B, .9);
    // かおの まる
    const fd = P(c => { c.arc(12, 15.4, 5.2, 0, 7); c.moveTo(25.2, 15.4); c.arc(20, 15.4, 5.2, 0, 7); });
    F(x, fd, '#e8d4a8'); rim(x, fd, '#fff4dc', .5);
    // 目
    for (const o of [12, 20]) { S(x, C(o, 15.4, 3.4), '#ffc23a', .8); F(x, C(o - .7, 15.6, 2), '#2b2422'); F(x, C(o - 1.4, 14.4, .8), '#fff'); F(x, C(o + .1, 16.6, .35), '#fff'); }
    // まゆ（ねむそう）
    L(x, BD, .6, 9, 11.4, 13.4, 11.8); L(x, BD, .6, 18.6, 11.8, 23, 11.4);
    // くちばし
    S(x, poly(14.4, 18.6, 17.6, 18.6, 16, 21.4), '#f0a030', .7);
    cheek(x, 8.2, 20, 1.3); cheek(x, 23.6, 20, 1.3);
    // あたまの はっぱ
    leaf(x, 16, 7.4, 4.4, 1.6, -1.1, '#6dbb5a', '#3f8a3e', .5); leaf(x, 16, 7.4, 3.4, 1.3, -2.4, '#8fd06a', '#3f8a3e', .5);
  }

  // ================= こだまの洞窟 =================
  // パタコウモリ
  function koumori(x) {
    const B = '#6b5b9a', BD = '#4a3d6e', WG = '#4f4180';
    // つばさ
    for (const sd of [-1, 1]) {
      const X = v => 22 + sd * v;
      const w = P(c => { c.moveTo(X(4.4), 12); c.quadraticCurveTo(X(11), 4.6, X(20.4), 5.4); c.quadraticCurveTo(X(19.4), 9.6, X(20.2), 13.6); c.quadraticCurveTo(X(17.2), 12.2, X(15.2), 15.4); c.quadraticCurveTo(X(12.8), 13.4, X(10.4), 17.4); c.quadraticCurveTo(X(8.2), 15.4, X(5.2), 19.4); c.closePath(); });
      S(x, w, WG);
      shadeIn(x, w, () => { F(x, E(X(12), 9, 8, 3.4), '#6a5aa0'); for (const [a, b] of [[20.2, 13.6], [15.2, 15.4], [10.4, 17.4]]) L(x, '#2f2648', .55, X(5), 12.4, X(a), b); L(x, '#2f2648', .5, X(5), 12, X(19.6), 6); });
      rim(x, w, '#8f80c4', .6);
      S(x, C(X(20.4), 5.4, .8), '#e8e4dc', .4);
    }
    // あし
    for (const o of [19.4, 24.4]) { L(x, OUT, 1.5, o, 22, o - .2, 27.6); L(x, B, .7, o, 22, o - .2, 27.6); for (const k of [-.7, 0, .7]) L(x, '#e8e4dc', .4, o - .2 + k * .4, 27.6, o - .2 + k, 29.2); }
    // みみ
    for (const p of [[16.6, 9.4, 15.6, 1.6, 20.6, 7.4], [23.4, 7.4, 28.2, 1.8, 27.6, 9.6]]) { S(x, poly(...p), B, .9); F(x, poly(p[0] + (p[2] - p[0]) * .2 + .6, p[1] - 1, p[2] + (p[0] < 20 ? .6 : 0), p[3] + 2, p[4] - (p[4] - p[2]) * .3, p[5] - .4), '#ff9ab0aa'); }
    // からだ
    const body = E(22, 15.6, 7.4, 7.8);
    S(x, body, B);
    shadeIn(x, body, () => { F(x, E(26, 19, 7, 6.6), BD + 'aa'); F(x, E(21.4, 19.6, 4.2, 3.6), '#9a8ac4'); F(x, E(18, 10.6, 2.6, 1.2, -.4), '#ffffff55'); for (const [a, b] of [[20, 19], [22.6, 20], [21.2, 21.4]]) L(x, '#7a6aae', .4, a - .6, b, a, b + .5, a + .6, b); });
    speckle(x, body, 10, '#7f6fb0', 8, 15, 8, 14, 10, .35); rim(x, body, '#9f90d4', .7); S(x, body, 'transparent');
    // かお
    eye(x, 19, 14.2, 1.6, 2.1, '#c98bff'); eye(x, 23.8, 14.2, 1.6, 2.1, '#c98bff');
    L(x, OUT, .6, 19.6, 17.8, 21.2, 18.4, 22.8, 17.8);
    S(x, poly(20.2, 18, 21.2, 18.2, 20.8, 19.6), '#ffffff', .4);
    cheek(x, 16.8, 17, 1.3); cheek(x, 26.2, 17, 1.3);
  }

  // ほうせきプルン（せなかに 水晶の スライム）
  function houseki(x) {
    const B = '#8ad3ec', BD = '#4f9cc6';
    // せなかの 水晶
    const crystal = (cx, by, w, h, rot, col) => {
      x.save(); x.translate(cx, by); x.rotate(rot);
      const p = poly(-w / 2, 0, w / 2, 0, w / 2, -h + w * .6, 0, -h, -w / 2, -h + w * .6);
      S(x, p, col, .8);
      shadeIn(x, p, () => { F(x, poly(0, -h, w / 2, -h + w * .6, w / 2, 0, w * .1, 0), '#00000025'); F(x, poly(-w / 2 + .5, -h + w * .6, -w * .1, -h * .8, -w * .15, -1, -w / 2 + .5, -1), '#ffffff66'); });
      L(x, '#ffffffcc', .35, -w * .2, -h * .3, -w * .2, -h * .65);
      x.restore();
    };
    crystal(28.4, 15.6, 4, 8, .8, '#ff9ad5'); crystal(24.6, 12.6, 5, 11.4, .32, '#c98bff'); crystal(19.4, 11, 3.6, 7, -.2, '#8fe3ff');
    // かがやき
    for (const [a, b, r] of [[26, 1.4, .8], [31.4, 6.4, .6], [15.6, 3.8, .5]]) star4(x, a, b, r, '#fff6c4');
    // からだ
    const body = P(c => { c.moveTo(3.4, 29); c.quadraticCurveTo(1, 26, 4.2, 21); c.quadraticCurveTo(8, 9.6, 18.6, 9.6); c.quadraticCurveTo(30, 9.6, 32.8, 21); c.quadraticCurveTo(35.4, 26, 32.8, 29); c.closePath(); });
    S(x, body, B);
    shadeIn(x, body, () => {
      F(x, E(27, 25, 12, 9), BD + 'aa'); F(x, E(18, 30, 16, 3), BD + '66');
      F(x, E(9.4, 14.4, 4, 1.8, -.6), '#ffffffbb'); F(x, C(13.6, 12.2, .7), '#ffffff');
      for (const [a, b, r] of [[25, 18, 1.2], [28.6, 23, .8], [6.4, 25, .7], [22, 24.6, .5]]) { x.strokeStyle = '#d8f4ff'; x.lineWidth = .35; x.beginPath(); x.arc(a, b, r, 0, 7); x.stroke(); F(x, C(a - r * .35, b - r * .35, r * .25), '#ffffff'); }
    });
    rim(x, body, '#d8f4ff', .8); S(x, body, 'transparent');
    // しずく
    S(x, P(c => { c.moveTo(31, 26); c.quadraticCurveTo(32.4, 28.6, 31.4, 29); c.quadraticCurveTo(30, 28.6, 31, 26); c.closePath(); }), B, .5);
    // 足もとの かけら
    for (const [a, b, s, col] of [[1.4, 29.2, .7, '#c98bff'], [34.6, 29.4, .6, '#ff9ad5']]) S(x, poly(a - 1.2 * s, b, a, b - 2.6 * s, a + 1.2 * s, b), col, .45);
    // かお
    eye(x, 10, 19.4, 1.8, 2.4, '#3a7ab8'); eye(x, 16.6, 19.4, 1.8, 2.4, '#3a7ab8');
    S(x, P(c => { c.moveTo(11.4, 23); c.quadraticCurveTo(13.3, 23.6, 15.2, 23); c.quadraticCurveTo(14.8, 25.8, 13.3, 25.8); c.quadraticCurveTo(11.8, 25.8, 11.4, 23); c.closePath(); }), '#2f4a7a', .55);
    F(x, E(13.3, 25.1, 1.1, .5), '#ff8fa0');
    cheek(x, 7.4, 22.6, 1.5); cheek(x, 19.4, 22.6, 1.5);
  }

  // ぽわムシ（しっぽが 光る いもむし）
  function pomushi(x) {
    const G = '#8fd36a', GL = '#b4e68a', GD = '#5e9a44';
    // しっぽの あかり
    F(x, C(36.4, 18.6, 7), '#fff36b33'); F(x, C(36.4, 18.6, 4.8), '#fff36b44');
    const bulb = E(36.4, 19.6, 4.2, 4.6);
    S(x, bulb, '#fff36b'); shadeIn(x, bulb, () => { F(x, E(37.6, 21.6, 3.6, 3), '#ffd23f'); F(x, E(35.4, 18.4, 1.8, 1.8), '#ffffff'); L(x, '#f2c94a', .4, 33, 18, 39.6, 18); L(x, '#f2c94a', .4, 33, 21.4, 39.8, 21.4); });
    for (const [a, b, r] of [[40.6, 12.6, .7], [33, 11.4, .5], [41.4, 25, .5]]) star4(x, a, b, r, '#fff6a0');
    // からだの ふし
    for (const [a, b, r, i] of [[30.2, 20, 4.8, 0], [24.2, 19.2, 5.2, 1], [18, 19.6, 5.4, 2]]) {
      for (const k of [-1.8, 1.8]) S(x, E(a + k, 26.6, 1.1, 1.2), GD, .5);
      const sg = C(a, b, r); S(x, sg, i % 2 ? GL : G);
      shadeIn(x, sg, () => { F(x, E(a + 2, b + 2.6, r, r * .7), GD + '77'); L(x, '#d8f4a8', .8, a - r * .5, b - r * .55, a + r * .4, b - r * .62); F(x, C(a - 1.4, b + 1, .5), '#6fb04a'); F(x, C(a + 1.4, b - .6, .4), '#6fb04a'); });
      rim(x, sg, '#e0f8c0', .6); S(x, sg, 'transparent');
    }
    // あたま
    for (const k of [-2.4, 2.4]) S(x, E(10 + k, 26.4, 1.2, 1.3), GD, .5);
    // しょっかく（先が 光る）
    for (const [a, b, c2, d] of [[7.6, 11, 4.6, 4.4], [12, 10.6, 13.6, 4.2]]) { Q(x, GD, .6, a, b, a + (c2 - a) * .2 - .6, (b + d) / 2, c2, d, .5); F(x, C(c2, d, 1.8), '#fff36b55'); S(x, C(c2, d, 1), '#fff36b', .45); }
    const hd = C(10, 17.4, 7.4);
    S(x, hd, GL);
    shadeIn(x, hd, () => { F(x, E(13, 22, 7, 5), GD + '66'); F(x, E(6.4, 12.4, 2.6, 1.3, -.4), '#ffffffaa'); });
    speckle(x, hd, 8, '#9fd87a', 12, 3, 10, 14, 14, .35); rim(x, hd, '#e0f8c0', .7); S(x, hd, 'transparent');
    // かお
    eye(x, 7.2, 17.4, 1.7, 2.2, '#4a8a3a'); eye(x, 12.4, 17.4, 1.7, 2.2, '#4a8a3a');
    L(x, OUT, .6, 8.4, 21, 9.8, 21.8, 11.2, 21);
    cheek(x, 4.8, 20.4, 1.4); cheek(x, 14.8, 20.4, 1.4);
  }

  // ================= こおりの山 =================
  // ゆきうさ（雪うさぎ）
  function yukiusa(x) {
    const W = '#f8fbff', WS = '#c9dcf0';
    // はっぱの みみ
    for (const [a, b, rot] of [[11, 12.6, -1.9], [15.4, 12, -1.35]]) { x.save(); x.translate(a, b); x.rotate(rot); const lf = P(c => { c.moveTo(0, 0); c.quadraticCurveTo(5, -2.8, 11, 0); c.quadraticCurveTo(5, 2.8, 0, 0); c.closePath(); }); S(x, lf, '#4fae64', .8); shadeIn(x, lf, () => F(x, E(6, 1.6, 6, 1.6), '#2f8a4a88')); L(x, '#2f7a40', .4, 1, 0, 9.6, 0); for (const k of [3, 5.4, 7.6]) { L(x, '#2f7a40', .3, k, 0, k + 1.2, -1.2); L(x, '#2f7a40', .3, k, 0, k + 1.2, 1.2); } x.restore(); }
    // しっぽ
    S(x, bumpy(34.4, 22, 2.2, 7, 1.2), W, .8);
    // からだ（雪の まんじゅう）
    const body = P(c => { c.moveTo(3.4, 28.6); c.quadraticCurveTo(.8, 13, 17, 11.6); c.quadraticCurveTo(33, 10.6, 35, 24); c.quadraticCurveTo(35.6, 28.6, 32, 28.6); c.closePath(); });
    S(x, body, W);
    shadeIn(x, body, () => { F(x, E(27, 24, 12, 8), WS + 'cc'); F(x, E(18, 29, 18, 2.6), '#b0c8e4aa'); F(x, E(9.6, 15.4, 4, 1.6, -.4), '#ffffff'); });
    speckle(x, body, 22, '#dce8f6', 6, 3, 11, 32, 18, .45); rim(x, body, '#ffffff', .8); S(x, body, 'transparent');
    for (const [a, b, r] of [[22, 16, .55], [27, 19, .45], [17, 25, .4]]) star4(x, a, b, r, '#9fd8ff');
    // まえあし（小さな 雪玉）
    S(x, E(7.4, 27.6, 2.6, 1.6), W, .8); S(x, E(13.4, 28, 2.6, 1.5), W, .8);
    // 南天の 赤い 目
    for (const o of [8.4, 14.2]) { S(x, C(o, 18.6, 1.9), '#e0414b', .7); F(x, C(o + .5, 19.2, .9), '#b52a36'); F(x, C(o - .6, 17.9, .6), '#ffffff'); }
    // はな・くち
    F(x, E(10.8, 21.6, .7, .5), '#ff8fa0');
    L(x, OUT, .55, 9.4, 22.6, 10.1, 23.2, 10.8, 22.4, 11.5, 23.2, 12.2, 22.6);
    cheek(x, 5.6, 22, 1.4); cheek(x, 16.6, 21.8, 1.4);
  }

  // こおりんぼ（こおりの けっしょう）
  function koorin(x) {
    const I = '#bfe9ff', ID = '#7fbfe6', IL = '#eefaff';
    // あし
    for (const o of [9.4, 17]) { const lg = P(c => c.roundRect(o, 30, 4, 6.6, 1.6)); S(x, lg, '#a9dcf5', .9); F(x, P(c => c.roundRect(o + .6, 30.6, 1, 5, .5)), '#ffffffaa'); }
    // かたの とげ
    S(x, poly(4.2, 13.4, .6, 8, 6.8, 11.4), I, .8); S(x, poly(25.8, 13.4, 29.6, 7.4, 23.2, 11.4), ID, .8);
    // つららの うで
    S(x, poly(3.8, 18, 3.8, 23, .6, 27.6), I, .8); S(x, poly(26.2, 18, 26.2, 23, 29.2, 27.4), ID, .8);
    // からだ（六角の けっしょう）
    const body = poly(15, 3, 26.2, 11.6, 26.2, 25.6, 15, 32.6, 3.8, 25.6, 3.8, 11.6);
    S(x, body, I);
    shadeIn(x, body, () => {
      F(x, poly(15, 3, 26.2, 11.6, 26.2, 25.6, 15, 32.6, 15, 20), ID + 'aa');
      F(x, poly(15, 3, 3.8, 11.6, 9, 13.4, 15, 9.6), '#ffffffcc');
      F(x, poly(3.8, 25.6, 15, 32.6, 15, 29, 7, 24.4), '#9fd2ee88');
      L(x, IL, .4, 15, 3, 15, 9.6); L(x, '#9fd2ee', .4, 9, 13.4, 9, 24); L(x, '#ffffff', .5, 6, 14, 6, 20);
      // 中の 雪のもよう
      x.save(); x.translate(20.6, 26.6); for (let i = 0; i < 3; i++) { x.rotate(Math.PI / 3); L(x, '#ffffffaa', .35, -2.2, 0, 2.2, 0); } x.restore();
    });
    rim(x, body, '#ffffff', .8); S(x, body, 'transparent');
    // あたまの つらら かんむり
    S(x, poly(12.6, 5, 13.4, .4, 15.2, 4), IL, .6); S(x, poly(16.2, 4.4, 17.8, 1.4, 18, 6), I, .6);
    // まわりの きらきら
    for (const [a, b, r] of [[2, 4, .7], [28.4, 2.6, .6], [28.4, 31, .5]]) star4(x, a, b, r, '#8fcbec');
    // かお
    eye(x, 11, 18.4, 1.6, 2.1, '#3a7ab8', '#243a5a'); eye(x, 16.6, 18.4, 1.6, 2.1, '#3a7ab8', '#243a5a');
    S(x, P(c => { c.moveTo(12.4, 21.8); c.quadraticCurveTo(13.8, 22.2, 15.2, 21.8); c.quadraticCurveTo(14.8, 23.8, 13.8, 23.8); c.quadraticCurveTo(12.8, 23.8, 12.4, 21.8); c.closePath(); }), '#4a6a9a', .5);
    cheek(x, 8.6, 21.4, 1.3); cheek(x, 19.2, 21.4, 1.3);
    // こおりの いき
    for (const [a, b, r] of [[9.4, 23.6, .8], [7.6, 25, .6], [6.2, 26.6, .4]]) { F(x, C(a, b, r), '#ffffffcc'); x.strokeStyle = '#9fd2ee'; x.lineWidth = .3; x.beginPath(); x.arc(a, b, r, 0, 7); x.stroke(); }
  }

  // ゆきだまる（ニットぼうの 雪だま）
  function yukidama(x) {
    const W = '#f8fbff', WS = '#c9dcf0', K = '#e0414b';
    // えだの うで
    for (const [p, q] of [[[6, 24, 1.6, 18.6], [3.2, 20.4, .6, 21.6]], [[26, 24, 30.6, 18.4], [29, 20.2, 31.6, 21.2]]]) { L(x, OUT, 1.6, ...p); L(x, '#8a5a32', .8, ...p); L(x, OUT, 1.2, ...q); L(x, '#8a5a32', .5, ...q); }
    // 足もとの 雪
    for (const [a, rx] of [[8, 3.4], [16, 4], [24.4, 3.2]]) S(x, E(a, 36.2, rx, 1.5), W, .7);
    // からだ
    const body = C(16, 24, 12.4);
    S(x, body, W);
    shadeIn(x, body, () => { F(x, E(21, 29, 12, 10), WS + 'cc'); F(x, E(8.6, 26, 1.8, 4), '#ffffff'); });
    speckle(x, body, 24, '#dce8f6', 13, 4, 12, 24, 24, .45); rim(x, body, '#ffffff', .8); S(x, body, 'transparent');
    // ニットぼう
    const hat = P(c => { c.moveTo(5.4, 16.4); c.quadraticCurveTo(5.6, 5, 16, 4.6); c.quadraticCurveTo(26.4, 5, 26.6, 16.4); c.closePath(); });
    S(x, hat, K);
    shadeIn(x, hat, () => {
      F(x, E(22, 12, 8, 7), '#b52a36aa');
      // ジグザグの もよう
      x.strokeStyle = '#ffffff'; x.lineWidth = .7; x.beginPath(); for (let i = 0; i <= 10; i++) x.lineTo(5 + i * 2.2, i % 2 ? 9.4 : 11); x.stroke();
      for (let i = 0; i < 10; i++) for (let j = 0; j < 2; j++) L(x, '#c9323c', .3, 6 + i * 2.2, 6 + j * 6.4, 6.6 + i * 2.2, 7.4 + j * 6.4);
    });
    rim(x, hat, '#ff8a8f', .6); S(x, hat, 'transparent');
    const brim = P(c => c.roundRect(4.4, 14.2, 23.2, 4.6, 2.2));
    S(x, brim, '#f6f0e6', .9); shadeIn(x, brim, () => { for (let i = 0; i < 12; i++) L(x, '#d9cdb8', .4, 5.6 + i * 1.9, 14.6, 5.6 + i * 1.9, 18.4); F(x, E(22, 18.4, 8, 1.6), '#d9cdb8aa'); });
    S(x, bumpy(16, 3.6, 2.2, 9, 1.2), '#f6f0e6', .8); F(x, C(15.2, 3, .8), '#ffffff');
    // にんじんの はな（左向き）
    S(x, P(c => { c.moveTo(13.6, 22.4); c.quadraticCurveTo(9, 23.4, 6.6, 24.4); c.quadraticCurveTo(9.6, 25, 13.6, 25.4); c.closePath(); }), '#ff9a3a', .7);
    for (const a of [9.4, 11.6]) L(x, '#d9701e', .35, a, 23.4, a + .3, 24.8);
    // すみの 目と くち
    for (const o of [12, 18.4]) { S(x, E(o, 20.6, 1.4, 1.7), '#2b2b30', .5); F(x, C(o - .5, 20, .5), '#fff'); }
    for (const [a, b] of [[12.4, 28.4], [14, 29.2], [15.8, 29.4], [17.6, 29], [19, 28.2]]) F(x, C(a, b, .55), '#3a3a40');
    cheek(x, 9, 26.6, 1.5); cheek(x, 21.4, 25.4, 1.5);
  }

  // ================= さざなみの海辺 =================
  // ふわクラゲ
  function kurage(x) {
    const B = '#ffb3d9', BD = '#e87fb4', BL = '#ffd9ec';
    // 細い しょくしゅ
    for (const [a, s] of [[6.6, 1], [11, -1], [21.4, 1], [25.6, -1]]) { x.lineCap = 'round'; for (const [cl, w] of [[OUT, 1.3], ['#ffc8e4', .6]]) { x.strokeStyle = cl; x.lineWidth = w; x.beginPath(); x.moveTo(a, 17); x.bezierCurveTo(a + 2 * s, 22, a - 2 * s, 27, a + s * .6, 33 - Math.abs(a - 16) * .2); x.stroke(); } }
    // ひらひらの うで
    for (const [a, s] of [[13.4, 1], [18.6, -1]]) {
      const arm = P(c => { c.moveTo(a - 1.6, 17); c.bezierCurveTo(a - 3 + s, 23, a + s * 2, 28, a - 1 + s, 37.2); c.quadraticCurveTo(a + .6 + s, 36.4, a + 1.6 + s, 37); c.bezierCurveTo(a + 3 + s * 2, 28, a + 1 + s, 23, a + 1.8, 17); c.closePath(); });
      S(x, arm, BL, .8); shadeIn(x, arm, () => { for (let i = 0; i < 6; i++) L(x, '#ffa8d0', .4, a - 2, 19 + i * 3, a + 2, 20 + i * 3); });
    }
    // かさ
    const bell = P(c => { c.moveTo(3, 17.4); c.quadraticCurveTo(2.6, 2.6, 16, 2.6); c.quadraticCurveTo(29.4, 2.6, 29, 17.4); for (let i = 0; i < 6; i++) { const a = 29 - i * 4.33; c.quadraticCurveTo(a - 2.16, 20.4, a - 4.33, 17.4); } c.closePath(); });
    S(x, bell, B);
    shadeIn(x, bell, () => {
      F(x, E(16, 11, 9.6, 6.6), BL);
      for (let i = 0; i < 4; i++) { const r = Math.PI * (.62 + i * .25); F(x, E(16 + Math.cos(r) * 4.4 + 4.4 * Math.cos(r) * 0, 7 + Math.sin(r) * 0 + 1, 1.4, .9, r), '#ff8fc455'); }
      F(x, E(23, 14, 8, 6), BD + '88');
      F(x, E(8.6, 6.6, 3, 1.4, -.5), '#ffffffcc'); F(x, C(12.2, 5, .5), '#ffffff');
      for (let i = 0; i < 6; i++) F(x, C(5 + i * 4.33, 17, .5), '#ffffffaa');
    });
    rim(x, bell, '#ffe6f2', .8); S(x, bell, 'transparent');
    // あわ
    for (const [a, b, r] of [[29.2, 3.6, 1.2], [31, 8.4, .8], [27, 1.2, .6]]) { S(x, C(a, b, r), '#e6f6ffaa', .45); F(x, C(a - r * .35, b - r * .35, r * .3), '#ffffff'); }
    // かお
    eye(x, 10.8, 12.4, 1.5, 2, '#c9506a'); eye(x, 16.2, 12.4, 1.5, 2, '#c9506a');
    S(x, E(13.4, 15.8, 1, .8), '#c9506a', .5);
    cheek(x, 8.2, 15.2, 1.4); cheek(x, 18.8, 15.2, 1.4);
  }

  // タコはち（はちまきの たこ）
  function tako(x) {
    const T = '#ff7a5a', TD = '#d9553e', TL = '#ffb39a';
    const tent = (p, col, w) => { for (const [cl, ww] of [[OUT, w + 1.1], [col, w]]) { x.strokeStyle = cl; x.lineWidth = ww; x.lineCap = 'round'; x.beginPath(); x.moveTo(p[0], p[1]); x.bezierCurveTo(p[2], p[3], p[4], p[5], p[6], p[7]); x.stroke(); } };
    // うしろの あし
    tent([13, 20, 9, 26, 5, 27, 4, 24.6], TD, 2.4); tent([25, 20, 29, 26, 33, 27, 34.4, 24.4], TD, 2.4);
    // まえの あし（くるん）
    for (const p of [[10, 21, 6, 27, 3, 30, 1.6, 27.6], [16, 22, 15, 28, 13, 30.6, 10.6, 29.6], [22, 22, 23, 28, 25, 30.6, 27.4, 29.6], [28, 21, 32, 27, 35, 30, 36.4, 27.6]]) {
      tent(p, T, 2.6);
      for (let t = .35; t < .95; t += .18) { const u = 1 - t, px = u * u * u * p[0] + 3 * u * u * t * p[2] + 3 * u * t * t * p[4] + t * t * t * p[6], py = u * u * u * p[1] + 3 * u * u * t * p[3] + 3 * u * t * t * p[5] + t * t * t * p[7]; F(x, C(px, py + .6, .45), '#ffe6d6'); }
    }
    // あたま
    const hd = P(c => { c.moveTo(7, 22); c.quadraticCurveTo(4, 4, 19, 3.4); c.quadraticCurveTo(34, 4, 31, 22); c.quadraticCurveTo(19, 25.4, 7, 22); c.closePath(); });
    S(x, hd, T);
    shadeIn(x, hd, () => { F(x, E(26, 17, 10, 10), TD + 'aa'); F(x, E(12, 6.4, 4, 2, -.4), '#ffffff66'); for (const [a, b, r] of [[22, 5.6, 1.2], [27, 8, .9], [9, 9.4, .8], [25, 19, 1], [28.6, 14, .7]]) F(x, C(a, b, r), TL + 'cc'); });
    rim(x, hd, '#ffc4b0', .8); S(x, hd, 'transparent');
    // はちまき
    const band = P(c => { c.moveTo(5.4, 10.6); c.quadraticCurveTo(19, 6.6, 32.8, 10.6); c.lineTo(32.6, 13.6); c.quadraticCurveTo(19, 9.6, 5.2, 13.6); c.closePath(); });
    S(x, band, '#f6f0e6', .9); shadeIn(x, band, () => { F(x, E(28, 12.6, 6, 2), '#d9cdb8'); L(x, '#4a7ad8', .5, 6, 12.2, 19, 8.4, 32.4, 12.2); });
    S(x, poly(32, 11, 36.6, 7.6, 35.4, 11.6), '#f6f0e6', .7); S(x, poly(32, 12.6, 36.6, 15, 35, 11.8), '#f6f0e6', .7); S(x, C(32.4, 12, 1.2), '#f6f0e6', .7);
    // かお
    eye(x, 12.4, 16.6, 1.6, 2.1, '#a8302a'); eye(x, 18.4, 16.6, 1.6, 2.1, '#a8302a');
    L(x, OUT, .6, 10.4, 13.4, 13.6, 14); L(x, OUT, .6, 16.6, 14, 19.8, 13.4);
    // とんがり口（左向き）
    S(x, P(c => c.roundRect(5.4, 18.6, 4.4, 3, 1.4)), '#ff9a7a', .7); F(x, E(5.9, 20.1, .7, .9), '#8a2a2a');
    cheek(x, 10.6, 20.4, 1.3); cheek(x, 22, 20, 1.4);
    // しお水の あわ
    for (const [a, b, r] of [[2.4, 15.6, .9], [1.2, 12.6, .6]]) { S(x, C(a, b, r), '#e6f6ffaa', .45); F(x, C(a - r * .3, b - r * .3, r * .3), '#fff'); }
  }

  // ヒトデン（ヒトデ）
  function hitode(x) {
    const O = '#ffa64d', OD = '#e07a2a', OL = '#ffd09a';
    const cx = 18, cy = 17.6, tips = [[-90, 16], [-14, 15.2], [56, 17.6], [124, 17.6], [194, 15.2]], r = 7.6;
    const pt = (deg, R) => [cx + Math.cos(deg * Math.PI / 180) * R, cy + Math.sin(deg * Math.PI / 180) * R];
    // 下の 2本が あし、まん中の 角度に くぼみ
    const inner = i => { const a = tips[i][0], b = tips[(i + 1) % 5][0] + (i === 4 ? 360 : 0); return pt((a + b) / 2, r); };
    const star = P(c => { const s = inner(4); c.moveTo(s[0], s[1]); for (let i = 0; i < 5; i++) { const [d, R] = tips[i], tc = pt(d, R * 1.62 - r * .7), e = inner(i); c.quadraticCurveTo(tc[0], tc[1], e[0], e[1]); } c.closePath(); });
    S(x, star, O);
    shadeIn(x, star, () => {
      F(x, E(25, 24, 12, 11), OD + '99');
      for (const [d, R] of tips) for (let k = 2; k < R - 2; k += 2.4) { const [a, b] = pt(d, k); F(x, C(a, b, .75 - k * .02), OL); }
      F(x, E(12, 8, 2.6, 1.2, -.5), '#ffffff66');
    });
    speckle(x, star, 26, '#ffbd73', 21, 0, 0, 36, 34, .4); rim(x, star, '#ffd6a8', .8); S(x, star, 'transparent');
    // かお（すこし 左）
    eye(x, 14.6, 16, 1.6, 2.1, '#a8501e'); eye(x, 20, 16, 1.6, 2.1, '#a8501e');
    S(x, P(c => { c.moveTo(15.4, 19.4); c.quadraticCurveTo(17.3, 20, 19.2, 19.4); c.quadraticCurveTo(18.8, 22, 17.3, 22); c.quadraticCurveTo(15.8, 22, 15.4, 19.4); c.closePath(); }), '#a83a2a', .55);
    F(x, E(17.3, 21.3, 1, .5), '#ff8fa0');
    cheek(x, 11.8, 19.4, 1.4); cheek(x, 22.8, 19.4, 1.4);
    // かいがらの かざり
    x.save(); x.translate(21.6, 3.8); x.rotate(.35); const sh = P(c => { c.moveTo(0, 2); c.lineTo(-2.4, -.6); c.quadraticCurveTo(0, -3, 2.4, -.6); c.closePath(); }); S(x, sh, '#fff0f6', .5); for (const k of [-1.2, 0, 1.2]) L(x, '#f0b8cc', .3, 0, 1.6, k, -1.6); x.restore();
  }

  // ================= まおうの城 =================
  // からっぽヨロイ
  function yoroi(x) {
    const M = '#b8c2cc', MD = '#8a94a0', ML = '#e3e9ef', G = '#ffcf3a';
    // やり（右手・うしろ）
    L(x, OUT, 1.8, 28, 37, 29.6, 7); L(x, '#8a5a32', .9, 28, 37, 29.6, 7);
    S(x, poly(28.2, 7.4, 29.8, .6, 31.2, 7.6), ML, .7); S(x, P(c => c.roundRect(27.6, 7.2, 3.8, 1.4, .6)), G, .5);
    S(x, poly(30.4, 9, 33.6, 10.4, 30.4, 12.4), '#d9404a', .5);
    // あし
    for (const o of [10.4, 18.4]) { const lg = P(c => c.roundRect(o, 29.6, 5.2, 7.4, 1.6)); S(x, lg, M, .9); shadeIn(x, lg, () => { F(x, P(c => c.rect(o + 3.2, 29, 3, 9)), MD + 'aa'); L(x, MD, .45, o, 33, o + 5.2, 33); }); }
    for (const o of [12.2, 21.6]) { S(x, E(o, 38.2, 3.8, 1.6), MD, .9); F(x, E(o - 1.2, 37.6, 1.2, .5), ML); }
    // どう
    const bd = P(c => c.roundRect(7, 18, 20.4, 13, 4));
    S(x, bd, M);
    shadeIn(x, bd, () => { F(x, E(25, 27, 8, 9), MD + 'aa'); F(x, E(11, 20.6, 3, 1.3), '#ffffffaa'); L(x, MD, .5, 17.2, 19, 17.2, 27.4); L(x, ML, .4, 16.4, 19.4, 16.4, 27); });
    rim(x, bd, ML, .7); S(x, bd, 'transparent');
    S(x, P(c => c.roundRect(7, 27, 20.4, 2.8, 1)), '#d9404a', .8); S(x, P(c => c.roundRect(15.6, 26.6, 3.4, 3.6, .8)), G, .6);
    // すきまから もれる けむり（なかは からっぽ）
    for (const [a, b, r] of [[26.4, 17.4, 1.3], [28.2, 15.4, 1], [29.4, 13.6, .7]]) { S(x, C(a, b, r), '#c9b8ec', .45); F(x, C(a - r * .3, b - r * .3, r * .35), '#efe8ff'); }
    // かぶと
    const hm = P(c => { c.moveTo(5, 18.4); c.quadraticCurveTo(4, 4.4, 17, 4.4); c.quadraticCurveTo(30, 4.4, 29, 18.4); c.quadraticCurveTo(17, 21.6, 5, 18.4); c.closePath(); });
    // とさか（赤い はね）
    const pl = P(c => { c.moveTo(14, 5.2); c.quadraticCurveTo(17, -.4, 25.6, .8); c.quadraticCurveTo(29.4, 1.6, 31, 5.4); c.quadraticCurveTo(26.4, 3.4, 22, 5.6); c.closePath(); });
    S(x, pl, '#d9404a', .9); shadeIn(x, pl, () => { for (let i = 0; i < 5; i++) L(x, '#a82e36', .4, 16 + i * 3, 4.6, 18 + i * 3, 1.6); F(x, E(20, 2, 4, .8), '#ff8a8f'); });
    S(x, hm, M);
    shadeIn(x, hm, () => { F(x, E(25, 15, 9, 8), MD + 'aa'); F(x, E(10, 7.6, 4, 1.8, -.4), '#ffffffcc'); L(x, MD, .5, 17, 4.6, 17, 10); });
    speckle(x, hm, 8, '#a4aeb8', 5, 5, 5, 24, 14, .3); rim(x, hm, ML, .8); S(x, hm, 'transparent');
    for (const [a, b] of [[6.6, 16.6], [27.4, 16.6], [17, 18.8], [9.4, 7.4], [24.6, 7.4]]) { F(x, C(a, b, .55), MD); F(x, C(a - .2, b - .2, .25), ML); }
    // まえの すきま（光る 目）
    S(x, P(c => c.roundRect(6.6, 10.6, 18.4, 5, 2.2)), '#2a2236', .8);
    for (const o of [11, 17]) { F(x, P(c => c.roundRect(o - 2.4, 11.8, 4.8, 2.6, 1.2)), '#ffd84a44'); F(x, P(c => c.roundRect(o - 1.7, 12.2, 3.4, 1.8, .9)), '#ffd84a'); F(x, P(c => c.roundRect(o - 1.3, 12.4, 1.2, .7, .35)), '#ffffff'); }
    // たて（まえ・アイアイの しるし）
    const shd = P(c => { c.moveTo(1.6, 19.4); c.lineTo(12, 19.4); c.lineTo(12, 25.4); c.quadraticCurveTo(12, 31, 6.8, 33.2); c.quadraticCurveTo(1.6, 31, 1.6, 25.4); c.closePath(); });
    S(x, shd, '#6b5b8a');
    shadeIn(x, shd, () => { F(x, E(10, 29, 5, 6), '#4a3d6eaa'); F(x, E(4.4, 21.4, 2, .8), '#ffffff55'); });
    x.save(); shd(x); x.strokeStyle = G; x.lineWidth = .7; x.translate(0, 0); x.clip(); shd(x); x.lineWidth = 1.6; x.stroke(); x.restore(); S(x, shd, 'transparent');
    mark(x, 6.8, 25.6, .62);
  }

  // こあくまン
  function koakuma(x) {
    const B = '#7a5aa8', BD = '#55407a', BL = '#b49ae0';
    // しっぽ
    Q(x, BD, .8, 21, 30.6, 29.6, 32, 29.4, 22.6, .9);
    S(x, P(c => { c.moveTo(29.4, 20); c.lineTo(31.4, 23.6); c.lineTo(29.4, 23); c.lineTo(27.4, 23.6); c.closePath(); }), '#e0414b', .6);
    // つばさ
    for (const sd of [-1, 1]) {
      const X = v => 16 + sd * v;
      const w = P(c => { c.moveTo(X(5), 18); c.quadraticCurveTo(X(9), 10, X(14.4), 9.6); c.quadraticCurveTo(X(13), 13, X(14), 15.6); c.quadraticCurveTo(X(11.6), 14.6, X(10.6), 17.4); c.quadraticCurveTo(X(8.6), 16.6, X(7), 20.6); c.closePath(); });
      S(x, w, '#3a2d5c', .9); shadeIn(x, w, () => { F(x, E(X(10), 13, 4, 2), '#56478a'); L(x, '#22193a', .45, X(5.4), 18, X(14), 15.6); });
    }
    // あし
    for (const [a, b] of [[12.4, 11.6], [18.8, 19.6]]) { L(x, OUT, 2.6, a, 29, b, 34); L(x, B, 1.6, a, 29, b, 34); S(x, E(b + (b < 16 ? -.6 : .6), 34.6, 2.4, 1.2), '#2f2648', .7); F(x, E(b - .6, 34.2, .8, .3), '#6a5a8a'); }
    // からだ
    const bd = E(16, 25.4, 7.6, 6.4);
    S(x, bd, B);
    shadeIn(x, bd, () => { F(x, E(20, 29, 7, 5), BD + 'aa'); F(x, E(15, 26.6, 4.6, 3.8), BL); });
    rim(x, bd, '#c4b0ec', .6); S(x, bd, 'transparent');
    mark(x, 15.2, 26.8, .5);
    // フォーク（左手・まえ）
    L(x, OUT, 1.6, 4.6, 34.6, 5.4, 11.4); L(x, '#8a6534', .8, 4.6, 34.6, 5.4, 11.4);
    S(x, P(c => { c.moveTo(2.4, 13); c.lineTo(2.2, 8.6); c.lineTo(3.2, 10.2); c.lineTo(3.4, 12.2); c.lineTo(5, 12.2); c.lineTo(5.2, 7.6); c.lineTo(6.4, 12.2); c.lineTo(7.4, 12.2); c.lineTo(7.8, 10); c.lineTo(8.6, 8.8); c.lineTo(8.6, 13.4); c.closePath(); }), '#c3cad3', .6);
    S(x, C(5.4, 23.6, 1.9), B, .8); S(x, C(25.4, 24.2, 1.7), B, .8);
    // つの
    S(x, poly(8.6, 8, 6.4, 1.2, 12, 5.6), '#f3e8d2', .8); S(x, poly(19.4, 5.6, 23.8, 1, 22.6, 7.8), '#f3e8d2', .8);
    // あたま
    const hd = C(15.4, 13.6, 9);
    S(x, hd, B);
    shadeIn(x, hd, () => { F(x, E(20, 18, 8, 6), BD + 'aa'); F(x, E(10.4, 8.6, 3, 1.4, -.5), '#ffffff55'); });
    speckle(x, hd, 8, '#8a6ab8', 4, 7, 5, 16, 16, .35); rim(x, hd, '#c4b0ec', .7); S(x, hd, 'transparent');
    // とがった みみ
    S(x, poly(6.8, 12, 3, 9.6, 6.8, 15.6), B, .8); S(x, poly(24, 12, 27.6, 9.4, 24, 15.6), B, .8);
    // かお（いたずら）
    eyeW(x, 11.6, 14, 2.4, 2.7, '#e0414b'); eyeW(x, 17.8, 14, 2.4, 2.7, '#e0414b');
    L(x, '#2b2440', .7, 9, 10.6, 13.4, 11.6); L(x, '#2b2440', .7, 20.4, 10.6, 16, 11.6);
    L(x, OUT, .7, 11.4, 18.6, 14.4, 19.6, 17.6, 18.4);
    S(x, poly(12.6, 18.9, 13.6, 19.2, 13, 20.6), '#ffffff', .4);
    cheek(x, 8.6, 17.6, 1.4); cheek(x, 20.6, 17.6, 1.4);
  }

  // ゆらろうそく（むらさきの 火の ろうそく）
  function rousoku(x) {
    const W = '#f6eedd', WS = '#d9ccb0', G = '#d9a84a';
    // ほのおの ひかり
    F(x, C(14.2, 7, 7.4), '#c98bff22'); F(x, C(14.2, 7, 5), '#c98bff33');
    // ろうそく立て（さら）
    S(x, C(24.2, 34.8, 2.2), 'transparent', 1.6); L(x, G, .8, 22.2, 35.4, 24.2, 32.6, 26.2, 34.4);
    x.strokeStyle = G; x.lineWidth = .8; x.beginPath(); x.arc(24.2, 34.8, 2.2, 0, 7); x.stroke();
    const dish = E(14, 36.2, 10.4, 1.7);
    S(x, dish, G, .9); shadeIn(x, dish, () => { F(x, E(14, 35.2, 8, .8), '#ffe08a'); F(x, E(20, 37, 6, 1), '#a8782a'); });
    // ろうの からだ
    const bd = P(c => { c.moveTo(6, 16); c.lineTo(6, 34); c.quadraticCurveTo(14, 36.4, 22, 34); c.lineTo(22, 16); c.quadraticCurveTo(14, 13.6, 6, 16); c.closePath(); });
    S(x, bd, W);
    shadeIn(x, bd, () => { F(x, P(c => c.rect(17, 12, 6, 26)), WS + 'bb'); F(x, P(c => c.rect(7.2, 18, 1.4, 14)), '#ffffffcc'); });
    rim(x, bd, '#ffffff', .6); S(x, bd, 'transparent');
    // ろうの たれ
    for (const [a, len] of [[8.4, 6.6], [12.6, 4.4], [18.6, 7.6]]) { const dr = P(c => { c.moveTo(a - 1.4, 15.4); c.lineTo(a - 1.2, 15 + len); c.arc(a, 15 + len, 1.2, Math.PI, 0, true); c.lineTo(a + 1.4, 15.2); c.closePath(); }); S(x, dr, '#fffaf0', .55); }
    S(x, E(14, 15.4, 8, 2.2), '#fffaf0', .8); F(x, E(14, 15.8, 6, 1), '#eee2c8');
    // しん
    L(x, OUT, .8, 14, 15, 14.4, 11.8);
    // ほのお
    const fl = P(c => { c.moveTo(14.4, 12.6); c.quadraticCurveTo(9.4, 10.6, 12.4, 5.4); c.quadraticCurveTo(13.4, 3.4, 13, .6); c.quadraticCurveTo(19, 5, 18, 9.4); c.quadraticCurveTo(17.4, 12.6, 14.4, 12.6); c.closePath(); });
    S(x, fl, '#c98bff', .8);
    shadeIn(x, fl, () => { F(x, E(14.6, 9.4, 2.4, 3), '#e6c8ff'); F(x, E(14.6, 10.4, 1.2, 1.6), '#ffffff'); F(x, E(17, 7, 1.4, 3), '#a86ae8'); });
    for (const [a, b, r] of [[19.4, 3.4, .6], [9, 4, .5], [21, 8.6, .4]]) { F(x, C(a, b, r + .5), '#c98bff44'); F(x, C(a, b, r), '#f3e0ff'); }
    // うで
    S(x, E(4.8, 25, 1.5, 2.6, .4), W, .8); S(x, E(23.2, 25, 1.5, 2.6, -.4), W, .8);
    // かお
    eye(x, 10.6, 23.4, 1.6, 2.1, '#8a5ac9'); eye(x, 15.8, 23.4, 1.6, 2.1, '#8a5ac9');
    L(x, OUT, .55, 11.4, 27, 12.3, 27.7, 13.2, 27, 14.1, 27.7, 15, 27);
    cheek(x, 8.4, 26.4, 1.3); cheek(x, 18.2, 26.4, 1.3);
  }

  window.MOB_ART = { tanpopo, kinoko, tento, donguri, kabuto, fukurou, koumori, houseki, pomushi, yukiusa, koorin, yukidama, kurage, tako, hitode, yoroi, koakuma, rousoku };
  window.MOB_SIZE = { tanpopo: [34, 36], kinoko: [32, 32], tento: [38, 28], donguri: [30, 34], kabuto: [42, 32], fukurou: [34, 36], koumori: [44, 30], houseki: [36, 30], pomushi: [42, 28], yukiusa: [38, 30], koorin: [30, 38], yukidama: [32, 38], kurage: [32, 38], tako: [38, 32], hitode: [36, 34], yoroi: [34, 40], koakuma: [32, 36], rousoku: [28, 38] };
  window.MOB_NAMES = { tanpopo: 'わたぽぽ', kinoko: 'キノコロ', tento: 'テントン', donguri: 'どんぐりん', kabuto: 'カブトン', fukurou: 'ホーホー', koumori: 'パタコウモリ', houseki: 'ほうせきプルン', pomushi: 'ぽわムシ', yukiusa: 'ゆきうさ', koorin: 'こおりんぼ', yukidama: 'ゆきだまる', kurage: 'ふわクラゲ', tako: 'タコはち', hitode: 'ヒトデン', yoroi: 'からっぽヨロイ', koakuma: 'こあくまン', rousoku: 'ゆらろうそく' };
  window.MOB_AREA = [['はじまりの草原', ['tanpopo', 'kinoko', 'tento']], ['ささやきの森', ['donguri', 'kabuto', 'fukurou']], ['こだまの洞窟', ['koumori', 'houseki', 'pomushi']], ['こおりの山', ['yukiusa', 'koorin', 'yukidama']], ['さざなみの海辺', ['kurage', 'tako', 'hitode']], ['まおうの城', ['yoroi', 'koakuma', 'rousoku']]];
})();
for (const k in window.MOB_ART) { const [w, h] = window.MOB_SIZE[k]; const [c, x] = mkHi(w, h); window.MOB_ART[k](x); SPR[k] = [c, whiteOf(c)]; }
for (const k of Object.keys(BOSS_ART)) { const [c, x] = mkHi(72, 72); BOSS_ART[k](x); SPR['b_' + k] = [c, whiteOf(c)]; }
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
// 雑魚敵を エリアに 足す（もとの まものも のこす）
window.MOB_AREA.forEach(([, ids], i) => { const A = AREAS[i]; A.mons = A.mons.concat(ids); A.names = { ...A.names }; ids.forEach(id => A.names[id] = window.MOB_NAMES[id]); });
const PERAREA = 6;
// 単語が 多い級は エリアが ふえる（6つの テーマを くりかえす）。強さは ゆるやかに 上がる
for (let i = AREAS.length; i < Math.ceil(STAGES.length / PERAREA); i++) { const B = AREAS[i % 6]; AREAS.push({ ...B, name: `${B.name} ${Math.floor(i / 6) + 1}`, th: i % 6 }); }
AREAS.forEach((A, i) => { if (A.th == null) A.th = i; });
// まおうの城の ボス：5・10・15…周目は アイアイ本人、ほかの周は てした4体が じゅんばんに
const MINIONS = [['b_dragon', 'ほのおドラゴン'], ['b_cyclops', 'サイクロプス'], ['b_golem', 'いわの ゴーレム'], ['b_ghost', 'もじくい ゴースト']];
AREAS.forEach((A, i) => { if (A.th !== 5) return; const lp = Math.floor(i / 6) + 1; if (lp % 5 === 0) { A.boss = 'aiai'; A.bossName = 'まおうアイアイ'; } else [A.boss, A.bossName] = MINIONS[lp % 5 - 1]; });
// さいごの 周の 城は かならず アイアイ本人（この あとは 時間が もどらない）
const LAST_CASTLE = AREAS.reduce((m, A, i) => A.th === 5 ? i : m, -1);
if (LAST_CASTLE >= 0) { AREAS[LAST_CASTLE].boss = 'aiai'; AREAS[LAST_CASTLE].bossName = 'まおうアイアイ'; }
const BOSS_LINES = {
  b_dragon: ['アイアイさまの 城には 一歩も 入れさせんぞ！　ことばごと もやしてやる！', 'ぐおお…　アイアイさまに しかられる…'],
  b_cyclops: ['おれの 目は ごまかせないぞ。まちがえた ことばは こんぼうで ぺしゃんこだ！', 'まいった…　おまえの ことば、よく 見えたよ…'],
  b_golem: ['ゴゴゴ…　シンニュウシャ ハッケン。コトバヲ ハイジョ スル。', 'ゴゴ…　キノウ テイシ…　ハナ ダケハ マモッテ…'],
  b_ghost: ['うふふ、おいしそうな ことば！　ぜーんぶ たべちゃうよ！', 'おなか いっぱい…　ことば、かえすね…'],
  aiai: ['ここまで 来たか、カエル…　こんどは わたしが あいてだ！', 'ふふ…　つよく なったな。また まなびに 来るがいい。']
};
const effA = a => a <= 5 ? a : 5 + Math.log2(a - 4) * 1.5;
const areaOf = s => Math.min(AREAS.length - 1, Math.floor(s / PERAREA));
const stagesIn = a => { const r = []; for (let s = 0; s < STAGES.length; s++) if (areaOf(s) === a && STAGES[s].length) r.push(s); return r; };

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
// ---------- 書き込みの 多い 絵（屋根がわら・木目・草・石） ----------
const DOT = (x, a, b, r, col) => { x.fillStyle = col; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); };
const LINE = (x, col, w, ...p) => { x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'round'; x.beginPath(); x.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.stroke(); x.lineCap = 'butt'; };
const blade = (x, a, b, h, d, col, w = .55) => { x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'round'; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a, b - h * .6, a + d, b - h); x.stroke(); x.lineCap = 'butt'; };
const tuft = (x, a, b, s, col) => { blade(x, a - .9 * s, b, 2.2 * s, -1 * s, col); blade(x, a, b, 3 * s, .1, col); blade(x, a + .9 * s, b, 2.3 * s, 1.1 * s, col); };
function flower(x, a, b, s, col, mid) { blade(x, a, b + 2.6 * s, 2.6 * s, 0, '#3f8f3c', .5); for (let i = 0; i < 5; i++) DOT(x, a + Math.cos(i * 1.257 - 1.57) * s, b + Math.sin(i * 1.257 - 1.57) * s, .72 * s, col); DOT(x, a, b, .6 * s, mid); }
function pebble(x, a, b, r, col) { x.fillStyle = '#2b1d3a44'; x.beginPath(); x.ellipse(a + .3, b + .4, r * 1.2, r * .8, 0, 0, 7); x.fill(); x.fillStyle = col; x.beginPath(); x.ellipse(a, b, r * 1.2, r * .8, 0, 0, 7); x.fill(); x.fillStyle = '#ffffff77'; x.beginPath(); x.ellipse(a - r * .3, b - r * .25, r * .45, r * .25, 0, 0, 7); x.fill(); }

// 道：ふち → 土 or 石だたみ → 小石・わだち → ふちに かかる 草
function dRoad(x, g, col, inset, stone, lv, R, grass) {
  const at = (a, b) => (g[b] || [])[a] === 1, path = pad => { const p = new Path2D(), i = inset - pad, w = TS - inset * 2 + pad * 2; for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) if (at(tx, ty)) { const px = tx * TS, py = MY + ty * TS; p.roundRect(px + i, py + i, w, w, 4); if (at(tx + 1, ty)) p.rect(px + 8, py + i, TS, w); if (at(tx, ty + 1)) p.rect(px + i, py + 8, w, TS); } return p; };
  x.fillStyle = shade(col, -95); x.fill(path(1)); const body = path(0); x.fillStyle = stone ? shade(col, -30) : col; x.fill(body);
  x.save(); x.clip(body);
  for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) if (at(tx, ty)) {
    const px = tx * TS, py = MY + ty * TS;
    if (stone) { for (let r = 0; r < 3; r++) for (let c = -1; c < 3; c++) { const w = 7.4, h = 4.8, a = px + c * 8 + (r % 2 ? 4 : 0) + .3, b = py + r * 5.33 + .3, k = (R() * 26 | 0) - 14; if (a < px - 4.1 || a > px + 12) continue; x.fillStyle = shade(col, k); x.beginPath(); x.roundRect(a, b, w, h, 1.5); x.fill(); x.fillStyle = '#ffffff55'; x.fillRect(a + 1.2, b + .5, w - 3, .5); if (lv > 1 && R() < .22) LINE(x, shade(col, -48), .3, a + 2, b + 1, a + 3.4, b + 2.4, a + 3, b + 3.8); } }
    else {
      for (let i = 0; i < 5; i++) { x.fillStyle = i % 2 ? shade(col, -12) : shade(col, 9); x.beginPath(); x.ellipse(px + R() * 16, py + R() * 16, 2 + R() * 3, 1 + R() * 1.4, 0, 0, 7); x.fill(); }
      for (let i = 0; i < (lv > 1 ? 9 : 4); i++) DOT(x, px + R() * 16, py + R() * 16, .3 + R() * .3, shade(col, -45));
      if (lv > 1) { const h = at(tx - 1, ty) || at(tx + 1, ty), v = at(tx, ty - 1) || at(tx, ty + 1); for (const o of [5.4, 10.4]) { if (h && !v) LINE(x, shade(col, -22), .7, px, py + o, px + 5 + R() * 5, py + o); if (v && !h) LINE(x, shade(col, -22), .7, px + o, py, px + o, py + 5 + R() * 5); } }
      if (R() < .5) pebble(x, px + 4 + R() * 8, py + 4 + R() * 8, .8 + R() * .6, shade(col, -28));
    }
  }
  x.restore();
  if (!grass) return;
  for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) if (at(tx, ty)) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!at(tx + dx, ty + dy)) for (let i = 0; i < (lv > 1 ? 5 : 2); i++) { const u = R() * TS, e = TS / 2 - inset + .8; tuft(x, tx * TS + (dx ? 8 + dx * e : u), MY + ty * TS + (dy ? 8 + dy * e : u) + 1, .75 + R() * .35, R() < .5 ? shade(grass, -26) : shade(grass, 12)); }
}
// 木：影・根もと・樹皮・葉の かたまり
function dTree(x, bx, by, s, lv, R) {
  const G = [['#26793f', '#3fae58', '#74d67c'], ['#2b7f38', '#54b04c', '#93dc6c'], ['#1f7048', '#36a062', '#6fd092']][R() * 3 | 0];
  x.fillStyle = '#1d3a2a44'; x.beginPath(); x.ellipse(bx + 1.5, by, 8.5 * s, 2.6 * s, 0, 0, 7); x.fill();
  toonShape(x, P(x => { x.moveTo(bx - 2 * s, by - 12 * s); x.quadraticCurveTo(bx - 1.6 * s, by - 3 * s, bx - 4.4 * s, by); x.lineTo(bx + 4.4 * s, by); x.quadraticCurveTo(bx + 1.6 * s, by - 3 * s, bx + 2 * s, by - 12 * s); x.closePath(); }), '#a0612b', 0, .8);
  LINE(x, '#6b3c18', .45, bx - .5 * s, by - 8 * s, bx - .9 * s, by - 1.5 * s); LINE(x, '#cf8d4e', .5, bx + .9 * s, by - 7 * s, bx + 1.1 * s, by - 3 * s);
  const B = [[0, -22, 7], [-6, -16.5, 6.2], [6, -16.5, 6.2], [0, -13.5, 6.4]].map(([a, b, r]) => [bx + (a + R() - .5) * s, by + b * s, (r + R() * .8) * s]);
  B.forEach(([a, b, r]) => DOT(x, a, b, r + .9, INK)); B.forEach(([a, b, r]) => DOT(x, a, b, r, G[0]));
  B.slice().reverse().forEach(([a, b, r]) => DOT(x, a - r * .1, b - r * .2, r * .8, G[1]));
  B.forEach(([a, b, r]) => { for (let i = 0; i < (lv > 1 ? 9 : 3); i++) { const t = Math.PI * (.95 + R() * .85), q = r * (.25 + R() * .5); x.fillStyle = G[2]; x.beginPath(); x.ellipse(a + Math.cos(t) * q, b + Math.sin(t) * q, .85, .5, t, 0, 7); x.fill(); } });
  if (lv > 1) { for (let i = 0; i < 9; i++) { const [a, b, r] = B[R() * 4 | 0], t = R() * 3; x.strokeStyle = '#175a2c'; x.lineWidth = .4; x.beginPath(); x.arc(a + Math.cos(t) * r * .5, b + Math.sin(t) * r * .5, .9, .2, 2.4); x.stroke(); } if (R() < .3) for (let i = 0; i < 3; i++) { const a = bx + (R() - .5) * 12 * s, b = by - (13 + R() * 8) * s; DOT(x, a, b, 1.15, INK); DOT(x, a, b, .8, '#ff5a4d'); DOT(x, a - .3, b - .3, .25, '#fff'); } }
}
// 家：lv で 量が かわる。kind で 店ごとの 小物が かわる
function dHouse(x, hx, kind, roof, label, lv, R, hy = 2) {
  const L = hx * TS + 1, w = 46, C = L + w / 2, bot = MY + (hy + 2) * TS - 2, top = bot - 33, rt = top - 17, wood = '#8a5228', wl = '#fff0cf';
  x.fillStyle = '#1d3a2a44'; x.beginPath(); x.ellipse(C + 3, bot + .5, w / 2 + 4, 3.5, 0, 0, 7); x.fill();
  // えんとつ
  toonShape(x, rrP(L + 34, rt - 2, 6, 14, .5), '#b8604a', .8, .8); for (let i = 0; i < 4; i++) { LINE(x, '#7d3a2c', .35, L + 34.5, rt + 1.5 + i * 2.6, L + 39.5, rt + 1.5 + i * 2.6); LINE(x, '#7d3a2c', .35, L + (i % 2 ? 36 : 38), rt - 1 + i * 2.6, L + (i % 2 ? 36 : 38), rt + 1.5 + i * 2.6); } toonShape(x, rrP(L + 33, rt - 3.5, 8, 2.4, .6), '#d98a6c', 0, .7);
  // かべ
  toonShape(x, rrP(L + 1, top, w - 2, bot - top, 1), wl, 1.2);
  x.save(); rrP(L + 1.6, top, w - 3.2, bot - top - .6, 1)(x); x.clip();
  for (let i = 0; i < (lv > 1 ? 34 : 12); i++) LINE(x, '#e3c795', .4, ...(() => { const a = L + R() * w, b = top + R() * 33; return [a, b, a + 1.5 + R() * 2.5, b]; })());
  x.fillStyle = '#00000022'; x.fillRect(L, top, w, 4.5);
  // 土台の 石
  for (let a = L; a < L + w; a += 5.2) { toonShape(x, rrP(a, bot - 5, 5, 4.8, 1.4), shade('#b0a6bd', (R() * 30 | 0) - 15), 0, .5); x.fillStyle = '#ffffff66'; x.fillRect(a + 1, bot - 4.2, 2, .5); }
  x.restore();
  const beam = (a, b, ww, hh) => { toonShape(x, rrP(a, b, ww, hh, .4), wood, 0, .6); if (lv > 1) { if (ww > hh) for (let i = 0; i < ww / 7; i++) { const u = a + 1 + R() * (ww - 6); LINE(x, '#5f3516', .3, u, b + hh * .5, u + 3, b + hh * .5); } else for (let i = 0; i < hh / 9; i++) { const u = b + 1 + R() * (hh - 5); LINE(x, '#5f3516', .3, a + ww / 2, u, a + ww / 2, u + 3); } } };
  beam(L + 1, top, 2.4, 28); beam(L + w - 3.4, top, 2.4, 28); beam(L + 1, top + 13.2, w - 2, 2.4);
  if (lv > 1) { for (const [a, b, c, d] of [[L + 3.5, top + 13, L + 7.5, top + 4], [L + w - 3.5, top + 13, L + w - 7.5, top + 4]]) { LINE(x, INK, 2.4, a, b, c, d); LINE(x, wood, 1.4, a, b, c, d); } }
  // まど（あかり・カーテン・花の はこ）
  const win = (a, b, ww, hh, box) => {
    toonShape(x, rrP(a - 1, b - 1, ww + 2, hh + 2, .8), '#b8783c', 0, .7); const gr = x.createLinearGradient(0, b, 0, b + hh); gr.addColorStop(0, '#fff3b0'); gr.addColorStop(1, '#ffc65c'); x.fillStyle = gr; x.fillRect(a, b, ww, hh);
    x.fillStyle = '#ffffffcc'; for (const m of [0, 1]) { x.beginPath(); x.moveTo(m ? a + ww : a, b); x.lineTo(a + ww / 2, b); x.quadraticCurveTo(m ? a + ww * .8 : a + ww * .2, b + hh * .3, m ? a + ww * .85 : a + ww * .15, b + hh * .8); x.lineTo(m ? a + ww : a, b + hh * .8); x.fill(); }
    LINE(x, '#7a4a20', .6, a + ww / 2, b, a + ww / 2, b + hh); LINE(x, '#7a4a20', .6, a, b + hh / 2, a + ww, b + hh / 2);
    if (lv > 1) for (const m of [a - 4, a + ww + 1]) { toonShape(x, rrP(m, b - .8, 3, hh + 1.6, .4), shade(roof, -18), 0, .55); for (let i = 1; i < 5; i++) LINE(x, shade(roof, -62), .3, m + .6, b - .8 + i * hh / 4.4, m + 2.4, b - .8 + i * hh / 4.4); }
    if (box) { toonShape(x, rrP(a - 1.6, b + hh + 1, ww + 3.2, 2.4, .5), '#a0612b', 0, .6); for (let i = 0; i < 6; i++) { const u = a - .8 + i * (ww + 1.6) / 5; DOT(x, u, b + hh + .6, 1.1, '#3f9a48'); DOT(x, u, b + hh - .2, .8, ['#ff7f9b', '#fff', '#ffd23f'][i % 3]); } }
  };
  win(L + 9, top + 5, 7, 6, lv > 1); win(L + w - 16, top + 5, 7, 6, lv > 1);
  win(L + 6.5, top + 18, 7, 6.5, 0); win(L + w - 13.5, top + 18, 7, 6.5, 0);
  // とびら・ひさし・石だん
  toonShape(x, P(x => { x.moveTo(C - 5, bot); x.lineTo(C - 5, bot - 10); x.arc(C, bot - 10, 5, Math.PI, 0); x.lineTo(C + 5, bot); x.closePath(); }), '#a0612b', .5, .9);
  for (const o of [-2.4, 0, 2.4]) LINE(x, '#6b3c18', .45, C + o, bot - 13.6 + Math.abs(o) * .4, C + o, bot - .6); LINE(x, '#4b4458', .9, C - 4.4, bot - 9.5, C - 1.4, bot - 9.5); LINE(x, '#4b4458', .9, C - 4.4, bot - 3, C - 1.4, bot - 3); DOT(x, C + 3.2, bot - 6, .75, '#ffd23f');
  toonShape(x, rrP(C - 7, bot - .6, 14, 2.6, .9), '#c3bccb', 0, .7); LINE(x, '#ffffff99', .5, C - 5.5, bot + .2, C + 4, bot + .2);
  // 屋根：かわらを 1まいずつ
  const RP = P(x => { x.moveTo(L - 4, top + 2.5); x.lineTo(L + 6, rt); x.lineTo(L + w - 6, rt); x.lineTo(L + w + 4, top + 2.5); x.closePath(); });
  toonShape(x, RP, roof, 1.3);
  x.save(); RP(x); x.clip(); const rows = lv > 1 ? 6 : 4, rh = 19.5 / rows;
  for (let r = 0; r < rows; r++) for (let a = L - 6 + (r % 2 ? 2.2 : 0); a < L + w + 6; a += 4.4) { const b = rt + r * rh; x.fillStyle = shade(roof, (R() * (lv > 1 ? 34 : 18) | 0) - 14); x.beginPath(); x.moveTo(a, b - 1); x.lineTo(a, b + rh * .5); x.quadraticCurveTo(a + 2.2, b + rh * 1.35, a + 4.4, b + rh * .5); x.lineTo(a + 4.4, b - 1); x.closePath(); x.fill(); x.strokeStyle = shade(roof, -75); x.lineWidth = .4; x.stroke(); if (lv > 1) LINE(x, '#ffffff55', .4, a + 1, b + .7, a + 1, b + rh * .5); }
  const sh = x.createLinearGradient(L, 0, L + w, 0); sh.addColorStop(0, '#ffffff30'); sh.addColorStop(.5, '#ffffff00'); sh.addColorStop(1, '#1a103038'); x.fillStyle = sh; x.fillRect(L - 6, rt, w + 12, 22); x.restore();
  RP(x); x.strokeStyle = INK; x.lineWidth = LW; x.stroke(); toonShape(x, rrP(L + 4.5, rt - 1.8, w - 9, 3, 1.4), shade(roof, 24), 0, .8);
  // 名前の 看板
  x.font = '900 6px "M PLUS Rounded 1c", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; const tw = x.measureText(label).width + 9, sy = top - 9.5;
  LINE(x, INK, .7, C - tw / 2 + 3, sy - 3, C - tw / 2 + 3, sy + 2); LINE(x, INK, .7, C + tw / 2 - 3, sy - 3, C + tw / 2 - 3, sy + 2);
  toonShape(x, rrP(C - tw / 2, sy, tw, 9.5, 1.6), '#f3cf8e', .8, .9); LINE(x, '#cf9f58', .35, C - tw / 2 + 2, sy + 1.6, C + tw / 2 - 4, sy + 1.6); LINE(x, '#cf9f58', .35, C - tw / 2 + 4, sy + 8, C + tw / 2 - 2, sy + 8); x.fillStyle = INK; x.fillText(label, C, sy + 5);
  // 小物
  const lamp = a => { const g = x.createRadialGradient(a, bot - 13, .5, a, bot - 13, 8); g.addColorStop(0, '#ffe58acc'); g.addColorStop(1, '#ffe58a00'); x.fillStyle = g; x.fillRect(a - 8, bot - 21, 16, 16); toonShape(x, rrP(a - 1.2, bot - 14.6, 2.4, 3.2, .7), '#ffe58a', 0, .6); LINE(x, INK, .6, a, bot - 16, a, bot - 14.8); };
  const barrel = a => { toonShape(x, rrP(a - 3, bot - 7, 6, 8, 1.6), '#b8783c', .5, .7); for (const o of [-5.4, -1.2]) LINE(x, '#5a5566', .7, a - 2.8, bot + o, a + 2.8, bot + o); for (const o of [-1, 1]) LINE(x, '#7d4a1e', .3, a + o, bot - 6.5, a + o, bot + .5); };
  const pot = (a, col) => { for (const [o, h] of [[-1.6, 5], [0, 6.4], [1.6, 5]]) { DOT(x, a + o, bot - h + 1.4, 1.5, '#3f9a48'); } for (const [o, h] of [[-1.6, 5], [0, 6.6], [1.6, 5.2]]) DOT(x, a + o, bot - h, .95, col); toonShape(x, P(x => { x.moveTo(a - 2.6, bot - 3); x.lineTo(a + 2.6, bot - 3); x.lineTo(a + 1.8, bot + 1); x.lineTo(a - 1.8, bot + 1); x.closePath(); }), '#d9774a', 0, .6); };
  lamp(C - 7.4); if (lv > 1) lamp(C + 7.4);
  if (kind === 'inn') { pot(L + 4, '#ff8fa3'); pot(L + w - 4, '#fff'); if (lv > 1) { barrel(L + w + 4); // ベッドの つるし看板
      LINE(x, INK, 1.1, L + 1, top + 17, L - 7, top + 17); toonShape(x, rrP(L - 9, top + 19, 9, 8, 1), '#f3cf8e', .6, .8); LINE(x, INK, .5, L - 7, top + 17, L - 7, top + 19); LINE(x, INK, .5, L - 2, top + 17, L - 2, top + 19); x.fillStyle = '#fff'; x.fillRect(L - 7.5, top + 22, 2.4, 2); x.fillStyle = '#4fa3e8'; x.fillRect(L - 5.2, top + 22.4, 4, 1.8); LINE(x, wood, .6, L - 7.8, top + 21.2, L - 7.8, top + 25.4); LINE(x, wood, .6, L - 7.8, top + 24.5, L - 1, top + 24.5, L - 1, top + 25.4); } }
  else if (kind === 'shop') { barrel(L + 4); if (lv > 1) { toonShape(x, rrP(L + w - 6, bot - 5, 8, 6, .6), '#c97f3c', .5, .7); for (let i = 0; i < 3; i++) { DOT(x, L + w - 4 + i * 2, bot - 5.4, 1.3, INK); DOT(x, L + w - 4 + i * 2, bot - 5.4, 1, i % 2 ? '#ffb03b' : '#ff5a4d'); } } }
  else if (kind === 'zk') { for (let i = 0; i < 4; i++) toonShape(x, rrP(L + 1 - (i % 2) * .6, bot - 2.4 - i * 2.2, 8 + (i % 2), 2.2, .5), ['#9b6fc4', '#e8505b', '#f2ead8', '#4fa3e8'][i], 0, .5); pot(L + w - 4, '#b9a2f2'); LINE(x, INK, 1.1, L + 1, top + 17, L - 7, top + 17); LINE(x, INK, .5, L - 8, top + 17, L - 8, top + 19); LINE(x, INK, .5, L - 2, top + 17, L - 2, top + 19); toonShape(x, P(x => { x.moveTo(L - 11, top + 20); x.quadraticCurveTo(L - 8, top + 18.6, L - 5, top + 20.4); x.quadraticCurveTo(L - 2, top + 18.6, L + 1, top + 20); x.lineTo(L + 1, top + 26); x.quadraticCurveTo(L - 2, top + 24.6, L - 5, top + 26.4); x.quadraticCurveTo(L - 8, top + 24.6, L - 11, top + 26); x.closePath(); }), '#fffaf0', .6, .8); LINE(x, '#9b6fc4', .6, L - 5, top + 20.4, L - 5, top + 26.4); for (const o of [-9, -3]) { LINE(x, '#b0a6bd', .35, L + o, top + 22, L + o + 3, top + 22); LINE(x, '#b0a6bd', .35, L + o, top + 23.6, L + o + 3, top + 23.6); } }
  else if (kind === 'smith') { barrel(L + 4); GLOW(x, L + w - 3, bot - 4, 7, '#ff8a3c', '66'); toonShape(x, P(x => { x.moveTo(L + w - 10, bot - 6); x.lineTo(L + w - 1, bot - 6); x.lineTo(L + w - 1, bot - 4.4); x.lineTo(L + w - 6, bot - 4.4); x.quadraticCurveTo(L + w - 9.4, bot - 4.6, L + w - 10, bot - 6); x.closePath(); }), '#6e6880', .4, .7); toonShape(x, rrP(L + w - 6.6, bot - 4.4, 3.4, 4.4, .4), '#5f5870', 0, .6); LINE(x, INK, 1.1, L + 1, top + 17, L - 7, top + 17); toonShape(x, rrP(L - 10, top + 19, 10, 8, 1), '#f3cf8e', .6, .8); LINE(x, INK, .5, L - 8, top + 17, L - 8, top + 19); LINE(x, INK, .5, L - 2, top + 17, L - 2, top + 19); LINE(x, '#8a5228', 1, L - 7.6, top + 25.4, L - 3, top + 21.6); toonShape(x, rrP(L - 4.6, top + 20, 3.6, 2.4, .5), '#6e6880', 0, .5); }
  else { pot(L + 4, '#b9a2f2'); if (lv > 1) pot(L + w - 4, '#ffd23f'); }
}
const ELL = (x, a, b, rx, ry, col, rot = 0) => { x.fillStyle = col; x.beginPath(); x.ellipse(a, b, rx, ry, rot, 0, 7); x.fill(); };
const GLOW = (x, a, b, r, col, al = 'aa') => { const g = x.createRadialGradient(a, b, .5, a, b, r); g.addColorStop(0, col + al); g.addColorStop(1, col + '00'); x.fillStyle = g; x.fillRect(a - r, b - r, r * 2, r * 2); };
const VGRAD = (x, y0, y1, cols) => { const g = x.createLinearGradient(0, y0, 0, y1); cols.forEach((c, i) => g.addColorStop(i / (cols.length - 1), c)); return g; };
const POLY = (...p) => P(x => { x.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.closePath(); });
// レンガ・石かべ
function bricks(x, X, Y, w, h, bw, bh, col, R, v = 24, line = INK, lw = .5) {
  x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip(); x.fillStyle = line; x.fillRect(X, Y, w, h);
  for (let r = 0, y = Y; y < Y + h; y += bh, r++) for (let a = X - (r % 2 ? bw / 2 : 0); a < X + w; a += bw) {
    x.fillStyle = shade(col, (R() * v | 0) - v / 2); x.beginPath(); x.roundRect(a + lw / 2, y + lw / 2, bw - lw, bh - lw, Math.min(2, bh * .22)); x.fill();
    x.fillStyle = '#ffffff24'; x.fillRect(a + bw * .12, y + lw + bh * .08, bw * .6, Math.max(.4, bh * .07)); x.fillStyle = '#00000022'; x.fillRect(a + bw * .12, y + bh - lw - bh * .12, bw * .76, Math.max(.4, bh * .07));
    if (R() < .16) LINE(x, shade(col, -45), .4, a + bw * .3, y + 1, a + bw * .42, y + bh * .45, a + bw * .36, y + bh * .8);
  }
  x.restore();
}
// 板（木目つき）
function planks(x, X, Y, w, h, ph, col, R, len = 44) {
  x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip();
  for (let y = Y, r = 0; y < Y + h; y += ph, r++) for (let a = X - R() * len; a < X + w; a += len) {
    x.fillStyle = shade(col, (R() * 22 | 0) - 11); x.fillRect(a, y, len, ph); x.fillStyle = '#ffffff22'; x.fillRect(a, y + .4, len, .5); x.fillStyle = shade(col, -52); x.fillRect(a, y + ph - .5, len, .6); x.fillRect(a, y, .6, ph);
    for (let i = 0; i < 3; i++) { const u = a + R() * len * .7, v = y + 1.5 + R() * (ph - 3); LINE(x, shade(col, -26), .35, u, v, u + 4 + R() * 9, v + (R() - .5) * .6); }
    if (R() < .25) { const u = a + 6 + R() * (len - 12), v = y + ph / 2; x.strokeStyle = shade(col, -34); x.lineWidth = .4; x.beginPath(); x.ellipse(u, v, 1.8, .9, 0, 0, 7); x.stroke(); }
    DOT(x, a + 1.8, y + ph / 2, .35, shade(col, -60)); DOT(x, a + len - 1.4, y + ph / 2, .35, shade(col, -60));
  }
  x.restore();
}
function mushroom(x, a, b, s, col) { toonShape(x, rrP(a - .7 * s, b - 1.6 * s, 1.4 * s, 2.4 * s, .6 * s), '#fff3dc', 0, .45); toonShape(x, P(x => { x.arc(a, b - 1.4 * s, 2 * s, Math.PI, 0); x.closePath(); }), col, 0, .5); DOT(x, a - .8 * s, b - 2.2 * s, .35 * s, '#ffffffcc'); DOT(x, a + .6 * s, b - 2.5 * s, .35 * s, '#ffffffcc'); }
function crystal(x, a, b, s, col) { GLOW(x, a, b - 2.5 * s, 7 * s, col, '55'); for (const [o, h, k] of [[-1.7, 3.6, -.9], [1.8, 3, 1], [0, 6, 0]]) { toonShape(x, POLY(a + (o - 1) * s, b, a + (o - 1 + k) * s, b - h * .7 * s, a + (o + k) * s, b - h * s, a + (o + 1 + k) * s, b - h * .7 * s, a + (o + 1) * s, b), col, 0, .5); LINE(x, '#ffffffcc', .4 * s, a + (o - .3 + k * .6) * s, b - 1 * s, a + (o - .3 + k * .9) * s, b - h * .7 * s); } }
// 地面の 小物（テーマごと）
function groundBit(x, th, a, b, s, R, base) {
  const k = R();
  if (th === 0) {
    if (k < .66) { const c = [['#fff', '#ffc93c'], ['#ffd95a', '#e08a2c'], ['#ff9db5', '#fff1a8'], ['#b9a2f2', '#fff1a8']][R() * 4 | 0], n = 1 + (R() * 4 | 0); for (let j = 0; j < n; j++) flower(x, a + (R() - .5) * 9 * s, b + (R() - .5) * 6 * s, (.75 + R() * .3) * s, c[0], c[1]); }
    else if (k < .9) { pebble(x, a, b, (.9 + R() * .9) * s, '#c3bccb'); if (R() < .5) pebble(x, a + 2.2 * s, b + .7 * s, .7 * s, '#aaa2b5'); } else mushroom(x, a, b, s, '#e8505b');
  } else if (th === 1) {
    if (k < .3) { mushroom(x, a, b, s, ['#e8505b', '#d99a4a', '#8f7be0'][R() * 3 | 0]); if (R() < .5) mushroom(x, a + 3 * s, b + .8 * s, .7 * s, '#d99a4a'); }
    else if (k < .6) { for (let i = -3; i <= 3; i++) { blade(x, a, b, (4.5 - Math.abs(i) * .6) * s, i * 1.4 * s, '#1f5a30', 1 * s); blade(x, a, b, (4.3 - Math.abs(i) * .6) * s, i * 1.35 * s, '#64b35c', .5 * s); } }
    else if (k < .85) for (let i = 0; i < 4; i++) ELL(x, a + (R() - .5) * 9 * s, b + (R() - .5) * 5 * s, 1.1 * s, .55 * s, ['#d98f3a', '#b9602f', '#c9b04a'][R() * 3 | 0], R() * 3); else pebble(x, a, b, (1 + R()) * s, '#8d9a8c');
  } else if (th === 2) {
    if (k < .2) crystal(x, a, b, s * .8, ['#8fd3ff', '#d59bff', '#7fe8c8'][R() * 3 | 0]);
    else if (k < .55) { pebble(x, a, b, (1 + R() * 1.2) * s, '#7f739e'); pebble(x, a + 2.6 * s, b + .8 * s, .8 * s, '#9a8fba'); }
    else if (k < .85) LINE(x, shade(base, -24), .6 * s, a, b, a + 2 * s, b + 1.4 * s, a + 4.4 * s, b + .8 * s, a + 6 * s, b + 2.4 * s); else mushroom(x, a, b, s * .9, '#5fd0c0');
  } else if (th === 3) {
    if (k < .5) { ELL(x, a + .6 * s, b + .7 * s, 4 * s, 1.7 * s, '#a9c6dd88'); ELL(x, a, b, 3.8 * s, 1.6 * s, '#ffffff'); }
    else if (k < .7) crystal(x, a, b, s * .6, '#9fe0ff'); else if (k < .88) { pebble(x, a, b, 1.5 * s, '#93a5ba'); ELL(x, a, b - .8 * s, 1.5 * s, .6 * s, '#fff'); }
    else { LINE(x, '#7a5a44', .6 * s, a, b, a + .6 * s, b - 4 * s); LINE(x, '#7a5a44', .5 * s, a + .3 * s, b - 2 * s, a + 2.2 * s, b - 3.8 * s); DOT(x, a + .6 * s, b - 4 * s, .7 * s, '#e8505b'); DOT(x, a + 2.2 * s, b - 3.8 * s, .7 * s, '#e8505b'); }
  } else if (th === 4) {
    if (k < .28) { toonShape(x, P(x => { x.moveTo(a, b + 1.4 * s); x.lineTo(a - 2 * s, b - .4 * s); x.quadraticCurveTo(a, b - 3 * s, a + 2 * s, b - .4 * s); x.closePath(); }), ['#ffb3c1', '#fff0dc', '#c9b2f0'][R() * 3 | 0], 0, .45); for (const o of [-1, 0, 1]) LINE(x, '#b8707f', .3, a, b + 1.1 * s, a + o * s, b - 1.1 * s); }
    else if (k < .42) toonShape(x, P(x => { for (let i = 0; i < 10; i++) { const t = -1.57 + i * .628, r = (i % 2 ? 1.1 : 2.7) * s; x.lineTo(a + Math.cos(t) * r, b + Math.sin(t) * r); } x.closePath(); }), '#ff8a5c', 0, .5);
    else if (k < .8) { x.strokeStyle = shade(base, -20); x.lineWidth = .6 * s; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(a - 6 * s, b + i * 1.8 * s); x.quadraticCurveTo(a - 2 * s, b - 1.4 * s + i * 1.8 * s, a + 1 * s, b + i * 1.8 * s); x.quadraticCurveTo(a + 4 * s, b + 1.2 * s + i * 1.8 * s, a + 7 * s, b + i * 1.8 * s); x.stroke(); } } else pebble(x, a, b, 1.2 * s, '#cfc3b4');
  } else {
    if (k < .5) LINE(x, shade(base, -26), .7 * s, a, b, a + 2 * s, b + 1.6 * s, a + 4 * s, b + .7 * s, a + 6 * s, b + 2.6 * s);
    else if (k < .7) { pebble(x, a, b, 1.3 * s, '#75586e'); pebble(x, a + 2.6 * s, b + .6 * s, .8 * s, '#8d6d85'); }
    else if (k < .85) { GLOW(x, a, b, 4 * s, '#ff6a3a', '66'); LINE(x, '#ff9a4a', .5 * s, a - 1.6 * s, b, a, b + .6 * s, a + 1.8 * s, b - .3 * s); }
    else for (const o of [-1, 0, 1]) { blade(x, a, b, 4 * s, o * 2.2 * s, INK, 1.1 * s); blade(x, a, b, 3.8 * s, o * 2.1 * s, '#a0406a', .5 * s); }
  }
}
// マップの 地面
function dGround(x, g, base, th, R) {
  x.fillStyle = base; x.fillRect(0, 0, MAPW, MAPH);
  for (let i = 0; i < 420; i++) ELL(x, R() * MAPW, R() * MAPH, 8 + R() * 18, 4 + R() * 8, i % 2 ? (th === 2 || th === 5 ? '#ffffff08' : '#ffffff12') : ['#1f5a2a14', '#0f3a2420', '#1a103020', '#7fa8c81c', '#a8783018', '#14061022'][th]);
  const free = (a, b) => (g[(b - MY) / TS | 0] || [])[a / TS | 0] === 0, n = [4200, 4200, 500, 260, 420, 500][th];
  const cols = th === 3 ? ['#c4dbec', '#b3cfe4', '#ffffff'] : th === 4 ? [shade(base, -22), '#9fb45a', shade(base, 14)] : [shade(base, -34), shade(base, -18), shade(base, 26), shade(base, 26)];
  for (let i = 0; i < n; i++) { const a = R() * MAPW, b = R() * MAPH; if (free(a, b)) tuft(x, a, b, .55 + R() * .5, cols[R() * cols.length | 0]); }
  for (let i = 0; i < (th < 2 ? 160 : 210); i++) { const a = R() * MAPW, b = R() * MAPH; if (free(a, b) && free(a + 6, b)) groundBit(x, th, a, b, 1, R, base); }
}
// 木・岩・やし・塔（s=1 で 高さ 約30）
function dDeco(x, type, bx, by, s, R) {
  if (type === 'tree') return dTree(x, bx, by, s, 2, R);
  ELL(x, bx + 1.5, by, 9 * s, 2.6 * s, '#1a103038');
  if (type === 'pine' || type === 'snowpine') {
    const sn = type === 'snowpine', g = sn ? ['#33766f', '#4f9f94', '#86cbbd'] : [['#1c5a3a', '#2f8152', '#5fb377'], ['#215f33', '#3a8a45', '#74bb63']][R() * 2 | 0];
    toonShape(x, POLY(bx - 1.6 * s, by - 8 * s, bx - 2.6 * s, by, bx + 2.6 * s, by, bx + 1.6 * s, by - 8 * s), '#7a4a2a', 0, .8); LINE(x, '#4f2c14', .4, bx - .4 * s, by - 5 * s, bx - .7 * s, by - 1 * s);
    for (let t = 3; t >= 0; t--) {
      const y0 = by - 31 * s + t * 6.2 * s, w = (4.6 + t * 2.3) * s, h = 9.4 * s, y1 = y0 + h, tier = P(x => { x.moveTo(bx, y0); x.quadraticCurveTo(bx + w * .4, y0 + h * .6, bx + w, y1); for (let i = 1; i <= 6; i++) { const u = bx + w - i * w / 3; x.quadraticCurveTo(u + w / 6, y1 + (i % 2 ? 2.4 : 1.6) * s, u, y1 + (i === 6 ? 0 : .5 * s)); } x.quadraticCurveTo(bx - w * .4, y0 + h * .6, bx, y0); x.closePath(); });
      toonShape(x, tier, g[1], 0, .9); x.save(); tier(x); x.clip(); x.fillStyle = g[0]; x.globalAlpha = .7; x.fillRect(bx + w * .12, y0, w, h + 3 * s); x.globalAlpha = 1;
      for (let i = 0; i < 11; i++) { const u = bx + (R() * 1.8 - .9) * w, v = y0 + h * (.45 + R() * .55); LINE(x, u < bx ? g[2] : g[1], .5, u, v, u + (u < bx ? -1 : 1) * 1.1 * s, v + 1.7 * s); }
      if (sn) { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(bx - w, y0 - 1); x.lineTo(bx - w, y1 - 1 * s); x.quadraticCurveTo(bx - w * .6, y1 - .5 * s, bx - w * .5, y0 + h * .55); x.quadraticCurveTo(bx - w * .2, y0 + h * .85, bx, y0 + h * .5); x.quadraticCurveTo(bx + w * .25, y0 + h * .8, bx + w * .4, y0 + h * .55); x.lineTo(bx + w, y1 - 2.5 * s); x.lineTo(bx + w, y0 - 1); x.closePath(); x.fill(); } x.restore(); tier(x); x.strokeStyle = INK; x.lineWidth = .8; x.stroke();
    }
  } else if (type === 'rock') {
    for (const [o, w, h, c] of [[-5, 4, 11, '#74679a'], [5.4, 3.6, 9, '#6c5f92'], [0, 5.4, 19, '#8a7bb0']]) { const X = bx + o * s, sh = POLY(X - w * s, by, X - w * .55 * s, by - h * .55 * s, X - .6 * s, by - h * s, X + w * .5 * s, by - h * .5 * s, X + w * s, by); toonShape(x, sh, c, 0, .9); x.fillStyle = '#1a103038'; POLY(X + .2 * s, by, X - .6 * s, by - h * s, X + w * .5 * s, by - h * .5 * s, X + w * s, by)(x); x.fill(); LINE(x, '#c4b8e4', .6, X - 1.2 * s, by - h * .85 * s, X - w * .45 * s, by - h * .5 * s, X - w * .6 * s, by - 2 * s); LINE(x, '#4f4472', .4, X, by - h * .5 * s, X + 1 * s, by - h * .3 * s, X + .4 * s, by - h * .15 * s); }
    if (R() < .45) crystal(x, bx + (R() < .5 ? -7 : 7) * s, by + .5, s * .9, ['#8fd3ff', '#d59bff', '#7fe8c8'][R() * 3 | 0]);
  } else if (type === 'palm') {
    const tx = bx + 2.5 * s, ty = by - 23 * s; x.lineCap = 'round'; for (const [c, w] of [[INK, 4.4], ['#b07a3a', 2.8]]) { x.strokeStyle = c; x.lineWidth = w * s + (c === INK ? .5 : 0); x.beginPath(); x.moveTo(bx, by - 1); x.quadraticCurveTo(bx + 5 * s, by - 12 * s, tx, ty); x.stroke(); } x.lineCap = 'butt';
    for (let i = 1; i < 11; i++) { const t = i / 11, q = 1 - t, X = q * q * bx + 2 * q * t * (bx + 5 * s) + t * t * tx, Y = q * q * by + 2 * q * t * (by - 12 * s) + t * t * ty; LINE(x, '#6f4418', .45, X - 1.3 * s, Y, X, Y + .7 * s, X + 1.3 * s, Y); LINE(x, '#dcab66', .4, X - 1 * s, Y - .8 * s, X - .2 * s, Y - .5 * s); }
    for (const [ex, ey] of [[-13, 3], [13, 4], [-11, -6], [11, -5], [-5, -9], [5, -9], [-7, 8], [8, 8]]) { const EX = tx + ex * s, EY = ty + ey * s, mx = tx + ex * .5 * s, my = ty + (ey * .5 - 4) * s; toonShape(x, P(x => { x.moveTo(tx, ty); x.quadraticCurveTo(mx, my - 2 * s, EX, EY); x.quadraticCurveTo(mx, my + 2.6 * s, tx, ty); }), ey > 5 ? '#27804a' : '#3fae58', 0, .8); x.strokeStyle = '#8fe08a'; x.lineWidth = .45; x.beginPath(); x.moveTo(tx, ty); x.quadraticCurveTo(mx, my, EX, EY); x.stroke(); for (let i = 2; i < 6; i++) { const t = i / 6, q = 1 - t, X = 2 * q * t * mx + q * q * tx + t * t * EX, Y = 2 * q * t * my + q * q * ty + t * t * EY; LINE(x, '#1c6636', .35, X, Y, X + Math.sign(ex) * .8 * s, Y + 1.3 * s); } }
    for (const o of [-1.6, 1.4]) { DOT(x, tx + o * s, ty + 1.8 * s, 1.7 * s, INK); DOT(x, tx + o * s, ty + 1.8 * s, 1.25 * s, '#8a5228'); DOT(x, tx + (o - .4) * s, ty + 1.4 * s, .35 * s, '#e0b080'); }
  } else if (type === 'tower') {
    toonShape(x, rrP(bx - 5.5 * s, by - 26 * s, 11 * s, 26 * s, .5), '#4a2440', 0, .9); bricks(x, bx - 5 * s, by - 25.5 * s, 10 * s, 25.2 * s, 3.4 * s, 2.2 * s, '#5c3350', R, 20, '#2b1428', .35); x.fillStyle = '#14061044'; x.fillRect(bx + 1.5 * s, by - 26 * s, 3.8 * s, 26 * s);
    for (const o of [-6.4, -2, 2.4]) toonShape(x, rrP(bx + o * s, by - 28.5 * s, 4 * s, 3.4 * s, .3), '#6d4060', 0, .7);
    const rf = POLY(bx - 7.5 * s, by - 28 * s, bx, by - 40 * s, bx + 7.5 * s, by - 28 * s); toonShape(x, rf, '#a8325a', 0, .9); x.save(); rf(x); x.clip(); for (let r = 0; r < 5; r++) for (let u = -8 + (r % 2); u < 8; u += 2) { x.strokeStyle = '#64173a'; x.lineWidth = .4; x.beginPath(); x.arc(bx + u * s, by - (38 - r * 2.3) * s, 1 * s, 0, Math.PI); x.stroke(); } x.restore();
    const on = R() > .35; if (on) GLOW(x, bx, by - 17 * s, 8 * s, '#ffb347', '77'); toonShape(x, P(x => { x.moveTo(bx - 1.8 * s, by - 13.5 * s); x.lineTo(bx - 1.8 * s, by - 17.5 * s); x.arc(bx, by - 17.5 * s, 1.8 * s, Math.PI, 0); x.lineTo(bx + 1.8 * s, by - 13.5 * s); x.closePath(); }), on ? '#ffc14d' : '#2b1d3a', 0, .6); LINE(x, INK, .4, bx, by - 19 * s, bx, by - 13.5 * s);
    LINE(x, INK, .5, bx, by - 40 * s, bx, by - 45 * s); toonShape(x, POLY(bx, by - 45 * s, bx + 5 * s, by - 43.5 * s, bx, by - 42 * s), '#e8433f', 0, .5);
  }
}
function dCloud(x, a, b, s, col = '#ffffff', sh = '#c9def2') { const B = [[-11, 1, 5], [-5, -4, 6.4], [3, -5.5, 7.2], [10, -1, 5.6], [15, 2.5, 3.6], [0, 2, 6]]; B.forEach(([u, v, r]) => DOT(x, a + u * s, b + v * s, r * s + .8, '#6f86b0')); B.forEach(([u, v, r]) => DOT(x, a + u * s, b + v * s, r * s, sh)); B.forEach(([u, v, r]) => DOT(x, a + (u - .8) * s, b + (v - 1.4) * s, r * .8 * s, col)); }
// 山なみ（面の かげ・雪・すじ）
function ridge(x, pts, bot, col, dark, snow, R) {
  toonShape(x, P(x => { x.moveTo(-6, bot); pts.forEach(([a, b]) => x.lineTo(a, b)); x.lineTo(W + 10, bot); x.closePath(); }), col, 0, .8);
  pts.forEach(([a, b], i) => { const n = pts[i + 1], p = pts[i - 1]; if (!n || !p || b > n[1] || b > p[1]) return;
    x.fillStyle = dark; x.beginPath(); x.moveTo(a, b); x.lineTo(n[0], n[1]); x.lineTo(n[0], bot); x.lineTo(a + 4, bot); x.lineTo(a - 3, b + 26); x.lineTo(a + 4, b + 15); x.closePath(); x.fill();
    for (let k = 0; k < 6; k++) { const u = a - 3 - R() * (a - p[0]) * .6, v = b + 12 + R() * 34; LINE(x, dark, .6, u, v, u - 2 - R() * 3, v + 5 + R() * 4); }
    if (snow) { const L = (a - p[0]) * .34, Q = (n[0] - a) * .34, hl = (p[1] - b) * .34, hr = (n[1] - b) * .34; x.fillStyle = '#fff'; x.beginPath(); x.moveTo(a, b); x.lineTo(a + Q, b + hr); x.lineTo(a + Q * .55, b + hr * .9 + 2); x.lineTo(a + Q * .3, b + hr + 6); x.lineTo(a, b + hr * .8 + 1); x.lineTo(a - L * .4, b + hl + 6); x.lineTo(a - L * .6, b + hl * .9 + 1); x.lineTo(a - L, b + hl); x.closePath(); x.fill(); x.fillStyle = '#b9d3ea99'; x.beginPath(); x.moveTo(a, b); x.lineTo(a + Q, b + hr); x.lineTo(a + Q * .55, b + hr * .9 + 2); x.lineTo(a + Q * .3, b + hr + 6); x.lineTo(a + 1, b + hr * .7); x.closePath(); x.fill(); } });
}
// 戦闘の 背景：空 → 遠景 → 中景 → 近景 → 地面
function toonBg(a) {
  const A = AREAS[a], th = A.th, [c, x] = mkHi(W, H), R = rng(a * 97 + 13), gt = 128, wave = (y, h, f, ph) => P(x => { x.moveTo(-5, gt + 2); for (let u = -5; u <= W + 10; u += 6) x.lineTo(u, y + Math.sin(u * f + ph) * h + Math.sin(u * f * 2.7 + ph) * h * .35); x.lineTo(W + 10, gt + 2); x.closePath(); }), ph = R() * 6;
  const treeline = (y, h, f, p, n, cols) => { for (let i = 0; i < n; i++) { const u = i * W / n + R() * 5, v = y + Math.sin(u * f + p) * h + Math.sin(u * f * 2.7 + p) * h * .35, r = 2.4 + R() * 2.6; DOT(x, u, v, r + .5, shade(cols[0], -30)); DOT(x, u, v, r, cols[R() * cols.length | 0]); DOT(x, u - r * .3, v - r * .35, r * .4, '#ffffff33'); } };
  x.fillStyle = VGRAD(x, 0, gt, th === 1 ? ['#2f6b52', '#4f9068', '#a9d08a'] : A.sky); x.fillRect(0, 0, W, gt);
  if (th === 0 || th === 3 || th === 4) {
    const sx = 262, sy = th === 3 ? 28 : 30; GLOW(x, sx, sy, 46, '#fff3b0', 'cc'); DOT(x, sx, sy, th === 3 ? 10 : 12, '#fff0a0'); DOT(x, sx - 2, sy - 2, th === 3 ? 7 : 8.5, '#fffbe0');
    dCloud(x, 56, 44, 1.15); dCloud(x, 186, 24, .85); dCloud(x, 128, 58, .55); if (th !== 4) dCloud(x, 300, 62, .75);
    if (th !== 3) for (const [u, v] of [[150, 34], [160, 38], [98, 26]]) { x.strokeStyle = '#4b5a80'; x.lineWidth = .7; x.beginPath(); x.moveTo(u - 3, v - 1); x.quadraticCurveTo(u - 1.2, v - 2.4, u, v); x.quadraticCurveTo(u + 1.2, v - 2.4, u + 3, v - 1); x.stroke(); }
  }
  if (th === 0) {
    ridge(x, [[-6, 92], [34, 68], [70, 90], [112, 58], [160, 88], [204, 64], [250, 90], [292, 70], [330, 92]], gt, '#a5c6e4', '#8db2d6', true, R);
    toonShape(x, wave(96, 6, .025, ph), '#7fc48a', 0, .7); treeline(96, 6, .025, ph, 46, ['#5fae74', '#6dbb7e']);
    toonShape(x, wave(109, 6, .034, ph * 2), '#66bb5c', 0, .8); for (let i = 0; i < 90; i++) { const u = R() * W, v = 116 + R() * 11; tuft(x, u, v, .6, R() < .5 ? '#4f9f4a' : '#8fd87c'); }
    // 風車と 遠くの 村
    const mx = 146, my = 105; toonShape(x, POLY(mx - 4, my, mx - 2.6, my - 14, mx + 2.6, my - 14, mx + 4, my), '#fff0d6', 0, .7); toonShape(x, POLY(mx - 3.6, my - 13.6, mx, my - 18, mx + 3.6, my - 13.6), '#d9574a', 0, .7); for (let i = 0; i < 4; i++) { const t = .5 + i * 1.571, u = Math.cos(t), v = Math.sin(t); toonShape(x, POLY(mx + u, my - 13 + v, mx + u * 10 - v * 1.4, my - 13 + v * 10 + u * 1.4, mx + u * 10 + v * 1.4, my - 13 + v * 10 - u * 1.4), '#fffaf0', 0, .5); } toonShape(x, rrP(mx - 1, my - 4, 2, 4, 1), '#8a5228', 0, .4);
    for (const [hx, hc] of [[170, '#e8505b'], [181, '#4fa3e8'], [191, '#d99a4a']]) { toonShape(x, rrP(hx, 103, 7, 5.5, .3), '#fff0d6', 0, .5); toonShape(x, POLY(hx - 1, 103.4, hx + 3.5, 99, hx + 8, 103.4), hc, 0, .5); x.fillStyle = '#ffd46e'; x.fillRect(hx + 1.4, 104.6, 1.6, 1.6); }
  } else if (th === 1) {
    for (let L = 0; L < 3; L++) { const col = ['#6fa578', '#3f7a58', '#28573f'][L], n = [16, 11, 8][L]; for (let i = 0; i < n; i++) { const u = i * W / n + R() * 14, w = 2.5 + L * 2 + R() * 2; x.fillStyle = col; x.beginPath(); x.moveTo(u - w * .7, -2); x.lineTo(u + w * .7, -2); x.quadraticCurveTo(u + w * .6, 90, u + w * 1.5, gt); x.lineTo(u - w * 1.5, gt); x.quadraticCurveTo(u - w * .6, 90, u - w * .7, -2); x.fill(); if (L) for (let k = 0; k < 5 * L; k++) { const v = R() * 115; LINE(x, L > 1 ? '#1b4030' : '#326548', .7, u + (R() - .5) * w, v, u + (R() - .5) * w, v + 6 + R() * 7); } if (L === 2 && R() < .7) { const v = 60 + R() * 40; for (let k = 0; k < 3; k++) ELL(x, u + w * .8, v + k * 4, 3, 1.1, '#c98f56'); } }
      for (let i = 0; i < 60; i++) { const u = R() * W, v = R() * (36 - L * 7), r = 5 + R() * 6; DOT(x, u, v - 6, r, shade(col, (R() * 20 | 0) - 6)); } if (L < 2) { x.fillStyle = '#d9f0a81c'; x.fillRect(0, 0, W, gt); } }
    for (const [u, w] of [[70, 18], [140, 26], [226, 20]]) { const g = x.createLinearGradient(0, 0, 0, gt); g.addColorStop(0, '#fff8b066'); g.addColorStop(1, '#fff8b000'); x.fillStyle = g; POLY(u, 0, u + w, 0, u + w - 26, gt, u - 44, gt)(x); x.fill(); }
    for (let i = 0; i < 34; i++) { const u = R() * W, r = 4 + R() * 4; DOT(x, u, gt + 1, r + .6, '#153a28'); DOT(x, u, gt + 1, r, '#2f7548'); for (let k = 0; k < 6; k++) ELL(x, u + (R() - .5) * r * 1.5, gt - R() * r * .8, .9, .5, '#6fb86a', R() * 3); }
  } else if (th === 2) {
    for (let i = 0; i < 170; i++) { const u = R() * W, v = R() * gt, r = 6 + R() * 12; x.fillStyle = shade('#40335f', (R() * 26 | 0) - 13); x.beginPath(); for (let k = 0; k < 6; k++) { const t = k * 1.047 + R() * .5; x.lineTo(u + Math.cos(t) * r, v + Math.sin(t) * r * .7); } x.closePath(); x.fill(); x.strokeStyle = '#2a204466'; x.lineWidth = .7; x.stroke(); LINE(x, '#6d5e9455', .7, u - r * .5, v - r * .4, u + r * .2, v - r * .5); }
    const cg = x.createRadialGradient(160, 96, 6, 160, 96, 90); cg.addColorStop(0, '#120b24'); cg.addColorStop(.45, '#1a1132cc'); cg.addColorStop(1, '#1a113200'); x.fillStyle = cg; x.fillRect(40, 10, 240, gt - 10);
    for (let i = 0; i < 26; i++) { const u = i * 13 + R() * 8, h = 10 + R() * 30, w = 4 + R() * 5; toonShape(x, P(x => { x.moveTo(u - w, -2); x.quadraticCurveTo(u - w * .3, h * .5, u, h); x.quadraticCurveTo(u + w * .3, h * .5, u + w, -2); x.closePath(); }), shade('#5f5288', (R() * 20 | 0) - 10), 0, .8); LINE(x, '#9f92c8', .5, u - w * .4, 1, u - w * .1, h * .6); }
    for (const [u, s, col] of [[34, 2.4, '#8fd3ff'], [104, 1.4, '#d59bff'], [214, 1.5, '#7fe8c8'], [288, 2.7, '#d59bff'], [18, 1.5, '#d59bff'], [302, 1.4, '#8fd3ff']]) { GLOW(x, u, gt - 8, 34, col, '66'); crystal(x, u, gt + 1, s, col); }
  } else if (th === 3) {
    ridge(x, [[-6, 80], [30, 50], [66, 82], [118, 36], [172, 80], [226, 42], [270, 78], [304, 58], [330, 80]], gt, '#a9c4e0', '#8aabd0', true, R);
    toonShape(x, wave(100, 5, .028, ph), '#dcebf7', 0, .7); for (let i = 0; i < 38; i++) { const u = i * 8.6 + R() * 5, v = 104 + R() * 5, h = 7 + R() * 5; x.fillStyle = '#6f9fae'; POLY(u - 2.8, v, u, v - h, u + 2.8, v)(x); x.fill(); x.fillStyle = '#ffffff'; POLY(u - 1.4, v - h * .5, u, v - h, u + 1.2, v - h * .55)(x); x.fill(); }
    toonShape(x, wave(114, 5, .04, ph * 2), '#f3f9fe', 0, .8); for (let i = 0; i < 26; i++) { x.strokeStyle = '#bfd7ea'; x.lineWidth = .7; const u = R() * W, v = 118 + R() * 8; x.beginPath(); x.moveTo(u, v); x.quadraticCurveTo(u + 6, v - 2, u + 13, v); x.stroke(); }
    toonShape(x, P(x => { x.arc(170, 112, 9, Math.PI, 0); x.closePath(); }), '#ffffff', 0, .7); for (const [u, v, w] of [[163, 109, 6], [170, 109, 6], [166, 105.4, 6]]) LINE(x, '#a9c6dd', .5, u, v, u + w, v); toonShape(x, P(x => { x.arc(170, 112, 3.4, Math.PI, 0); x.closePath(); }), '#4b5f86', 0, .6);
  } else if (th === 4) {
    x.fillStyle = VGRAD(x, 88, gt, ['#2f8fd0', '#4fb8ea', '#9fe6ee']); x.fillRect(0, 88, W, gt - 88); LINE(x, '#ffffffaa', .6, 0, 88, W, 88);
    toonShape(x, P(x => { x.moveTo(20, 89); x.quadraticCurveTo(36, 74, 52, 80); x.quadraticCurveTo(72, 68, 92, 89); x.closePath(); }), '#5fae7e', 0, .7); for (let i = 0; i < 20; i++) DOT(x, 28 + R() * 56, 82 + R() * 5, 1.6 + R(), ['#4b9a6c', '#7cc890'][i % 2]); x.fillStyle = '#e9d6a4'; x.fillRect(22, 87.4, 68, 1.6);
    const bx = 206, b = 100; toonShape(x, P(x => { x.moveTo(bx - 10, b); x.lineTo(bx + 11, b); x.quadraticCurveTo(bx + 7, b + 5, bx + 4, b + 5); x.lineTo(bx - 6, b + 5); x.closePath(); }), '#b5653a', 0, .7); LINE(x, INK, .8, bx, b, bx, b - 20); toonShape(x, P(x => { x.moveTo(bx + 1, b - 19); x.quadraticCurveTo(bx + 13, b - 9, bx + 10, b - 2); x.lineTo(bx + 1, b - 2); x.closePath(); }), '#fffaf0', 0, .7); toonShape(x, POLY(bx - 1, b - 17, bx - 8, b - 2, bx - 1, b - 2), '#ff8a80', 0, .7); LINE(x, '#ffffffcc', .8, bx - 14, b + 6, bx + 14, b + 6);
    for (let i = 0; i < 80; i++) { const u = R() * W, v = 91 + R() * R() * 32, w = 2 + (v - 88) * .22; x.strokeStyle = R() < .6 ? '#ffffffb0' : '#1f78b888'; x.lineWidth = .4 + (v - 88) * .015; x.beginPath(); x.moveTo(u, v); x.quadraticCurveTo(u + w / 2, v - 1.2, u + w, v); x.stroke(); }
  } else if (th === 5) {
    for (let i = 0; i < 40; i++) DOT(x, R() * W, R() * 60, R() * .7 + .3, '#ffffffbb'); GLOW(x, 60, 34, 34, '#ff9ab8', '77'); DOT(x, 60, 34, 12, '#ffd9e4'); for (const [u, v, r] of [[56, 31, 2.4], [64, 37, 3], [62, 28, 1.4]]) DOT(x, u, v, r, '#efb3c8');
    for (let i = 0; i < 9; i++) ELL(x, R() * W, 44 + R() * 46, 30 + R() * 40, 3 + R() * 4, '#7a2a4a33');
    toonShape(x, wave(110, 7, .05, ph), '#2a0d22', 0, .6);
    const tw = (u, y, w) => { bricks(x, u, y, w, gt - y, 6, 3.6, '#4a2440', R, 18, '#241020', .45); x.strokeStyle = INK; x.lineWidth = LW; x.strokeRect(u, y, w, gt - y); for (let k = -1; k < w; k += 5) toonShape(x, rrP(u + k, y - 4, 3.4, 5, .3), '#5c3350', 0, .7); };
    bricks(x, 34, 88, 252, 42, 9, 4.6, '#432039', R, 18, '#200d1c', .5); LINE(x, INK, LW, 34, 88, 286, 88); for (let u = 34; u < 284; u += 8) toonShape(x, rrP(u, 83.5, 5, 5.5, .3), '#5c3350', 0, .7);
    for (const [u, y, w] of [[44, 58, 18], [76, 42, 18], [204, 48, 18], [236, 32, 18], [264, 56, 18]]) { tw(u, y, w); const rf = POLY(u - 3, y - 3, u + w / 2, y - 22, u + w + 3, y - 3); toonShape(x, rf, '#7a1f45', 0, 1); x.save(); rf(x); x.clip(); for (let r = 0; r < 6; r++) for (let k = -4 + (r % 2) * 1.6; k < w + 4; k += 3.2) { x.strokeStyle = '#4a0f2a'; x.lineWidth = .5; x.beginPath(); x.arc(u + k, y - 19 + r * 3, 1.6, 0, Math.PI); x.stroke(); } x.restore(); GLOW(x, u + w / 2, y + 13, 12, '#ffb347', '66'); toonShape(x, rrP(u + w / 2 - 2.5, y + 8, 5, 9, 2.5), '#ffc14d', 0, .7); LINE(x, INK, .6, u + w / 2, y + 8, u + w / 2, y + 17); LINE(x, INK, .6, u + w / 2 - 2.5, y + 12.5, u + w / 2 + 2.5, y + 12.5); LINE(x, INK, .7, u + w / 2, y - 22, u + w / 2, y - 29); toonShape(x, POLY(u + w / 2, y - 29, u + w / 2 + 8, y - 26.5, u + w / 2, y - 24), '#e8433f', 0, .6); }
    toonShape(x, P(x => { x.moveTo(146, gt); x.lineTo(146, 106); x.arc(160, 106, 14, Math.PI, 0); x.lineTo(174, gt); x.closePath(); }), '#6d4060', 0, 1); toonShape(x, P(x => { x.moveTo(150, gt); x.lineTo(150, 106); x.arc(160, 106, 10, Math.PI, 0); x.lineTo(170, gt); x.closePath(); }), '#1a0a16', 0, .8); for (let u = 152.5; u < 170; u += 3.5) LINE(x, '#8a7a90', .8, u, 98, u, gt); for (const v of [106, 114, 122]) LINE(x, '#8a7a90', .8, 150.5, v, 169.5, v);
    for (const u of [128, 192]) { toonShape(x, POLY(u - 5, 94, u + 5, 94, u + 5, 114, u, 110, u - 5, 114), '#b3264a', 0, .7); DOT(x, u, 102, 2.4, '#ffd23f'); }
  }
  // 近景：まん中は あけて キャラを 見やすく
  for (let i = 0; i < 8; i++) { const bx = 6 + i * 43 + R() * 16 | 0; if (bx > 96 && bx < 216) continue; dDeco(x, A.deco, bx, gt + 3, (th === 5 ? .7 : 1) * (R() > .5 ? 1.25 : .95), R); }
  // 地面
  const gc = th === 5 ? '#4a2c42' : th === 2 ? '#574d6b' : A.ground[0]; x.fillStyle = VGRAD(x, gt, H, th === 4 ? ['#fff0c4', '#f0d9a0', '#e2c486'] : [shade(gc, 16), gc, shade(gc, -14)]); x.fillRect(0, gt, W, H - gt);
  if (th === 4) { x.fillStyle = '#9fe6ee'; wave(gt + 1.5, 1.6, .06, 1)(x); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 1.6; x.beginPath(); for (let u = -5; u <= W + 5; u += 5) x.lineTo(u, gt + 3 + Math.sin(u * .06 + 1) * 1.6); x.stroke(); }
  if (th === 2 || th === 5) { for (let r = 0, y = gt; y < H; r++) { const h = 7 + r * 3, w = 26 + r * 9; for (let u = -(r % 2) * w / 2; u < W; u += w) { x.fillStyle = shade(gc, (R() * 18 | 0) - 9); x.beginPath(); x.roundRect(u + .5, y + .5, w - 1, h - 1, 2); x.fill(); x.fillStyle = '#ffffff18'; x.fillRect(u + 3, y + 1.4, w * .6, .7); x.strokeStyle = shade(gc, -34); x.lineWidth = .7; x.stroke(); } y += h; } }
  else for (let i = 0; i < 50; i++) { const v = gt + 3 + R() * 48; ELL(x, R() * W, v, 10 + R() * 22, 1.6 + (v - gt) * .06, i % 2 ? '#ffffff1a' : (th === 3 ? '#9fc1db33' : th === 4 ? '#b8894022' : '#1f5a2a1c')); }
  LINE(x, INK, th === 4 ? 0.01 : .9, 0, gt, W, gt);
  if (th < 2) for (let i = 0; i < 460; i++) { const v = gt + 1 + R() * 52; tuft(x, R() * W, v, .6 + (v - gt) * .016, shade(gc, [-26, -14, 22][R() * 3 | 0])); }
  for (let i = 0; i < 34; i++) { const v = gt + 4 + R() * 46, u = R() * W; if (v > 138 && v < 158 && R() < .6) continue; groundBit(x, th, u, v, .8 + (v - gt) * .018, R, gc); }
  if (th < 2) { for (let u = 0; u < W; u += 2.4) { const h = 5 + R() * 6, d = (R() - .5) * 4; blade(x, u, H + 1, h + .6, d, shade(gc, -60), 1.8); blade(x, u, H + 1, h, d, shade(gc, [-16, 6, 26][R() * 3 | 0]), 1.1); } }
  return c;
}
// 草むらの 色（テーマ 0草原 1森 2洞窟 3雪 4海辺 5城）
function grassPal(th) { return [{ base: '#4e9a3a', leaf: '#3c8a2c', hi: '#86d063' }, { base: '#2c6431', leaf: '#3f8a3e', hi: '#6fc06a' }, { base: '#463c5e', leaf: '#5d4f7c', hi: '#9c8ccc' }, { base: '#c4dbec', leaf: '#9fc1db', hi: '#ffffff' }, { base: '#c2ad66', leaf: '#86a650', hi: '#b9d77a' }, { base: '#3a1f33', leaf: '#5e2c4b', hi: '#a0567c' }][th % 6]; }
// 1マスぶんの 草。sw = ゆれ（-1〜1）。場所ごとに いつも 同じ 形に なる
function grassTuft(x, px, py, th, sw) {
  const G = grassPal(th), R = rng((Math.round(px) * 73856093) ^ (Math.round(py) * 19349663)), dk = shade(G.leaf, th % 6 === 3 ? -46 : -34);
  if (th % 6 === 1) { // 森は しげみ
    for (const [ox, oy, r] of [[4, 6, 4.6], [12, 6.5, 4.6], [8, 9.5, 5], [2.6, 12, 4.2], [13.4, 12.4, 4.2]]) { const a = px + ox + sw * 1.6 * (oy < 8 ? 1.4 : 1), b = py + oy; DOT(x, a, b, r + .5, '#17402a'); DOT(x, a, b, r, '#2c6b36'); DOT(x, a - r * .12, b - r * .22, r * .78, G.leaf); for (let i = 0; i < 4; i++) ELL(x, a + (R() - .6) * r * 1.1, b - R() * r * .7, .9, .5, G.hi, R() * 3); }
    return;
  }
  for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) { const a = px + (i + R()) * 4, b = py + 5 + k * 3.7, h = 4.5 + R() * 2.6, d = (R() - .5) * 3 + sw * 3; blade(x, a, b, h + .5, d, dk, 1.5); blade(x, a, b, h, d, [G.leaf, shade(G.leaf, 14), G.hi][R() * 3 | 0], .9); }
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
  const A = AREAS[a], th = A.th % 6, [c, x] = mkHi(MAPW, MAPH), R = rng(a * 31 + 7), g = GRID[a];
  dGround(x, g, A.mapG, th, R);
  // つながった マスを まとめて ぬる（水・草むら）
  const patch = (v, col, pad, r) => { x.fillStyle = col; const on = (a, b) => (g[b] || [])[a] === v; for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) if (on(tx, ty)) { const l = on(tx - 1, ty) ? 5 : 0, q = on(tx + 1, ty) ? 5 : 0, u = on(tx, ty - 1) ? 5 : 0, d = on(tx, ty + 1) ? 5 : 0; x.beginPath(); x.roundRect(tx * TS - pad - l, MY + ty * TS - pad - u, TS + pad * 2 + l + q, TS + pad * 2 + u + d, r); x.fill(); } };
  patch(4, '#b98f52', 1.4, 6); patch(4, '#ffffff', .3, 6); patch(4, '#4fb0ec', -.9, 5);
  for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) if (g[ty][tx] === 4) { const px = tx * TS, py = MY + ty * TS; ELL(x, px + 8, py + 9, 5, 3.4, '#2f8fd055'); for (let i = 0; i < 3; i++) { const u = px + 3 + R() * 6, v = py + 4 + i * 3.6; x.strokeStyle = '#ffffffcc'; x.lineWidth = .7; x.beginPath(); x.moveTo(u, v); x.quadraticCurveTo(u + 2, v - 1.4, u + 4.4, v); x.stroke(); } }
  dRoad(x, g, A.mapP, 3, th === 2 || th === 5, 2, R, th < 2 ? A.mapG : null);
  const GP = grassPal(A.th); patch(3, shade(GP.leaf, th === 3 ? -46 : -34), .9, 5); patch(3, GP.base, 0, 5);
  for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) if (g[ty][tx] === 3) grassTuft(x, tx * TS, MY + ty * TS, A.th, 0);
  for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) if (g[ty][tx] === 2 || g[ty][tx] === 5) dDeco(x, A.deco, tx * TS + 8, MY + ty * TS + 15, th === 5 ? .5 : .6, R);
  // 村の 入り口（小さな 家）
  const bx = VILLAGE[0] * TS, by = MY + VILLAGE[1] * TS; toonShape(x, rrP(bx + 10.5, by - 5, 2.6, 6, .3), '#b8604a', 0, .6); toonShape(x, rrP(bx + 1.5, by + 4, 13, 11, .8), '#fff0cf', .8, .8); toonShape(x, rrP(bx + 1.5, by + 12.6, 13, 2.4, .6), '#b0a6bd', 0, .5); toonShape(x, rrP(bx + 3, by + 8, 3.4, 3.2, .4), '#ffd46e', 0, .6); LINE(x, '#7a4a20', .4, bx + 4.7, by + 8, bx + 4.7, by + 11.2); toonShape(x, rrP(bx + 8.6, by + 8.4, 4, 6.6, 1.6), '#a0612b', 0, .6);
  const rp = POLY(bx - 1, by + 6, bx + 4, by - 3, bx + 12, by - 3, bx + 17, by + 6); toonShape(x, rp, '#e8505b', .8, .8); x.save(); rp(x); x.clip(); for (let r = 0; r < 4; r++) for (let a = bx - 2 + (r % 2) * 1.2; a < bx + 18; a += 2.4) { x.strokeStyle = '#8f2438'; x.lineWidth = .35; x.beginPath(); x.arc(a, by - 2.4 + r * 2.3, 1.2, 0, Math.PI); x.stroke(); } if (th === 3) { x.fillStyle = '#fff'; x.fillRect(bx - 2, by - 4, 20, 3.4); } x.restore();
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
  else if (scene === 'guildin') drawGuildIn(t);
  else if (scene === 'room') drawRoom(t);
  else {
    if (scene === 'dungeon' || scene === 'dlist') drawDungeon(t); else if (scene === 'yatai') drawYatai(t); else { cx.drawImage(BG[area], 0, 0); ambient(t); }
    if (scene === 'battle' || scene === 'title' || scene === 'dungeon' || scene === 'yatai' || scene === 'talk') party().forEach((al, i) => { const sp = SPR[al.id]; if (sp) drawActor(sp[0], sp[1], al.comp ? Math.min(1, 34 / sp[0].height) : 1, hero.x - 30 - i * 22 + (al.dx || 0), 0, 1, (al.dy || 0) + (Math.sin(t / 300 + i) > 0 ? 0 : -1)); });
    if (scene === 'movie') drawMovie(t);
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
  if (scene === 'movie') drawMovieTop();
  if (world) cx.restore();
  drawBossFx(t);
  if (scene === 'map' || scene === 'town' || scene === 'shopin' || scene === 'guildin') fieldStatus();
  cx.restore();
  drawTrans();
}
function rbox(x, y, w, h) { cx.fillStyle = '#000'; cx.fillRect(x + 1, y, w - 2, h); cx.fillRect(x, y + 1, w, h - 2); cx.fillStyle = '#fff'; cx.fillRect(x + 2, y + 1, w - 4, 1); cx.fillRect(x + 2, y + h - 2, w - 4, 1); cx.fillRect(x + 1, y + 2, 1, h - 4); cx.fillRect(x + w - 2, y + 2, 1, h - 4); }
function bar(x, y, w, h, f, col, bg) { cx.beginPath(); cx.roundRect(x, y, w, h, h / 2); cx.fillStyle = bg; cx.fill(); if (f > 0) { cx.beginPath(); cx.roundRect(x, y, Math.max(h, w * Math.min(1, f)), h, h / 2); cx.fillStyle = col; cx.fill(); } cx.beginPath(); cx.roundRect(x, y, w, h, h / 2); cx.lineWidth = .9; cx.strokeStyle = INK; cx.stroke(); }
// マップ・村・店の 左上：つよさの まど（タップで くわしく）
const ST_BOX = { x: W - 78, y: 4, w: 74, h: 34 };
// 村では 家に かぶらないよう 左下
const stBox = () => scene === 'town' || scene === 'guildin' ? { x: 4, y: H - 38, w: 74, h: 34 } : ST_BOX;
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
  const W0 = gearW() || WEAPONS[me.st.wep], A0 = gearA() || ARMORS[me.st.arm], it = me.items || {};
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
function tileAt(x, y) { if (scene === 'guildin') return guildTile(x, y); if (x < 0 || y < 0 || x >= MW || y >= MH) return 2; return scene === 'town' ? TW().g[y][x] : GRID[area][y][x]; }
const spotIndex = (x, y) => scene === 'town' ? -1 : SPOTS.findIndex(([sx, sy], i) => sx === x && sy === y && i < stagesIn(area).length);
function drawMap(t) {
  cx.drawImage(MAPS[area], 0, 0);
  const ss = stagesIn(area), top = maxOpen();
  ss.forEach((s, i) => {
    const [tx, ty] = SPOTS[i], x = tx * TS + 8, y = MY + ty * TS + 10, done = save.cleared[s] > 0, open = s <= top;
    const hw = Math.max(7, String(s + 1).length * 2 + 4);
    // ステージの 入り口：石の 台と ふだ
    toonShape(cx, P(c => c.ellipse(x, y + 3.4, hw + 2.5, 3.2, 0, 0, 7)), '#b0a6bd', 0, .7); ELL(cx, x - 1, y + 2.6, hw, 1.8, '#d6cfe0');
    toonShape(cx, rrP(x - hw, y - 6, hw * 2, 9.5, 2.2), done ? '#ffd23f' : open ? ((t / 300 | 0) % 2 ? '#ff7a6b' : '#ffffff') : '#8f8fa2', .8, .9);
    cx.fillStyle = '#ffffff88'; cx.fillRect(x - hw + 2, y - 5, hw * 2 - 4, .8);
    cx.fillStyle = '#1a1426'; cx.font = '800 7px "M PLUS Rounded 1c", sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(String(s + 1), x, y - .9);
    if (done) { const fx0 = x + hw - 1, wv = Math.sin(t / 260) * .7; LINE(cx, INK, 1.1, fx0, y - 5, fx0, y - 17); toonShape(cx, P(c => { c.moveTo(fx0, y - 17); c.quadraticCurveTo(fx0 + 3, y - 18.4 + wv, fx0 + 6.5, y - 16.4 - wv); c.lineTo(fx0 + 6.5, y - 12.4 - wv); c.quadraticCurveTo(fx0 + 3, y - 14 + wv, fx0, y - 12.6); c.closePath(); }), '#ff4d5e', 0, .7); }
  });
  // 出口
  const canE = area < AREAS.length - 1 && areaOf(maxOpen()) > area, canW = area > OFF;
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
  bricks(x, 0, 0, W, 128, 28, 14, '#51457a', R, 22, '#241b3d', 1.1);
  // 柱
  for (const px of [6, 100, 200, 294]) { bricks(x, px, 0, 20, 128, 20, 12, '#6a5c94', R, 16, INK, 1); x.fillStyle = '#ffffff16'; x.fillRect(px + 2, 0, 4, 128); x.fillStyle = '#1a103040'; x.fillRect(px + 14, 0, 6, 128); toonShape(x, rrP(px - 3, 118, 26, 10, 1.5), '#7d6ea8', 0, 1); toonShape(x, rrP(px - 3, 0, 26, 7, 1.5), '#7d6ea8', 0, 1); }
  // つた・こけ
  for (const vx of [34, 92, 128, 190, 230, 316]) { let u = vx, v = 0; const n = 5 + R() * 9 | 0; for (let i = 0; i < n; i++) { const p = u + (R() - .5) * 5; LINE(x, '#2f6b42', .9, u, v, p, v + 6); u = p; v += 6; ELL(x, u - 2, v, 2.1, 1.2, '#4f9a58', .5); ELL(x, u + 2, v - 2.5, 2.1, 1.2, '#6fbd70', -.5); } }
  for (let i = 0; i < 70; i++) { const u = R() * W, v = 128 - R() * R() * 24; ELL(x, u, v, 2.4, 1.1, ['#4f8a58', '#5fa86a'][i % 2]); }
  // くさり・旗
  for (const u of [74, 246]) { for (let v = 0; v < 34; v += 4) { x.strokeStyle = '#a79bc4'; x.lineWidth = .9; x.beginPath(); x.ellipse(u, v + 2, v % 8 ? .6 : 1.5, 2.3, 0, 0, 7); x.stroke(); } x.strokeStyle = '#a79bc4'; x.lineWidth = 1.4; x.beginPath(); x.arc(u, 38, 4, 0, 7); x.stroke(); }
  // ゆか
  for (let r = 0, y = 128; y < H; r++) { const h = 8 + r * 3, w = 30 + r * 8; bricks(x, -(r % 2) * w / 2, y, W + w, h, w, h, '#766b8e', R, 16, '#3b3156', 1); y += h; }
  for (let i = 0; i < 16; i++) { const v = 132 + R() * 44, u = R() * W; if (R() < .5) pebble(x, u, v, 1 + R(), '#9a8fba'); else LINE(x, '#4b4166', .7, u, v, u + 4, v + 2, u + 8, v + 1); }
  x.strokeStyle = '#e9e2f2'; LINE(x, '#e9e2f2', 1.4, 20, 168, 29, 171); for (const [u, v] of [[19, 167], [19.6, 169.4], [30, 170], [29.4, 172.4]]) DOT(x, u, v, 1.2, '#e9e2f2');
  x.fillStyle = INK; x.fillRect(0, 127.4, W, LW);
  const vg = x.createRadialGradient(160, 90, 70, 160, 90, 210); vg.addColorStop(0, '#12082400'); vg.addColorStop(1, '#12082488'); x.fillStyle = vg; x.fillRect(0, 0, W, H);
  for (const tx of [40, 280]) { GLOW(x, tx, 56, 54, '#ffb347', '55'); toonShape(x, rrP(tx - 2, 62, 4, 16, 1.5), '#a0612b', 1); LINE(x, '#6b3c18', .5, tx - .6, 65, tx - .6, 76); toonShape(x, rrP(tx - 5, 60, 10, 4, 2), '#5a4d78', 1); toonShape(x, rrP(tx - 4, 69, 8, 2.4, 1), '#5a4d78', 0, .8); }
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
  $('coins').textContent = `コイン ${me.coins || 0}`; yakuRefresh();
  const busy = scene === 'battle' || scene === 'dungeon' || scene === 'movie' || D.yataiOnly; $('bMap').disabled = busy; $('bTitle').disabled = !!D.yataiOnly || scene === 'title' || scene === 'movie'; $('bTitle').hidden = !!D.yataiOnly && scene === 'title'; $('cardCount').hidden = !!D.yataiOnly; $('bZukan').disabled = busy;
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
const slotAlly = () => (me.ally && me.comp && me.comp[me.ally] && COMP[me.ally]) || ALLIES[0];
const party = () => [slotAlly(), ...ALLIES.slice(1).filter(a => areaDone(a.from))];
async function allyHop(al) { sfx('hop'); await anim(360, p => { al.dy = -Math.sin(p * Math.PI) * 12; al.dx = Math.sin(p * Math.PI) * 14; }); al.dy = 0; al.dx = 0; }

// ---------- ステータス（レベル・HP・MP・装備） ----------
// ---------- 道具屋の ぶき：エリアごとに 1つずつ 入荷（2周目以降も どんどん ふえる）----------
// つよさの めやす：その エリアの てきせいレベル（ふつうに すすめた ときの レベル）で、4れんぞく くらいの コンボなら ふつうの まものを 1発で たおせる
const WEP_NAMES = [
  ['きのえだ', 'かしの ぼう', 'どうの つるぎ', 'はがねの つるぎ', 'しんじゅの やり', 'くろがねの つるぎ'],
  ['ぎんの つるぎ', 'かぜの つるぎ', 'ほのおの つるぎ', 'いかずちの つるぎ', 'うみなりの やり', 'ほしの つるぎ'],
  ['つきの つるぎ', 'たいようの つるぎ', 'りゅうの つるぎ', 'てんくうの つるぎ', 'にじの やり', 'ことだまの つるぎ']
];
const WEAPONS = (() => {
  const need = lv => Math.round(8 * Math.pow(lv, 1.6)); let lv = 1, ex = 0; const gain = n => { ex += n; while (ex >= need(lv)) { ex -= need(lv); lv++; } };
  const list = [{ name: 'すで', atk: 0, price: 0 }]; let prev = 0;
  for (let k = 0; k < AREAS.length; k++) {
    const a = effA(k); let mid = 1;
    for (let p = 0; p < 6; p++) { const ap = a + p * .16; for (let i = 0; i < 5; i++) gain(Math.round(2 + ap)); for (let g = 0; g < 3; g++) gain(Math.round(2 + a)); gain(p < 5 ? Math.round(3 * (2 + ap)) : Math.round(10 + a * 5)); if (p === 2) mid = lv; }
    const hp = 5 + (a + .4) * 11, atk = Math.max(prev + 2, Math.ceil(hp / (1.45 * .92)) - (6 + (mid - 1)));
    prev = atk;
    const income = 15 * (1 + a * .5) + 10 * (1 + a) + 5 + 3 * a + 30 + 10 * (1 + a * .5);
    const lap = Math.floor(k / 6), nm = WEP_NAMES[Math.min(lap, 2)][k % 6] + (lap > 2 ? '＋' + (lap - 2) : '');
    list.push({ name: nm, atk, mid, a, price: k === 0 ? 15 : Math.round(income * .5 * (1 + k * .03)), mat: k === 0 ? null : [[(k % 6) + 'n', 3]].concat(k % 6 === 5 ? [[(k % 6) + 'r', 1]] : []), area: k });
  }
  return list;
})();
const wepOpenA = () => Math.max(me.wa || 0, areaOf(maxOpen0())); // ぶきが 入荷している いちばん先の エリア
// ぼうぐも エリアごとに 1つずつ 入荷。めやす：その エリアの てきせいレベルで、ふつうの まものの こうげきを 3わり へらせる（毎エリア +1 いじょう）
const ARM_NAMES = [
  ['かわの よろい', 'きのこの たて', 'いわの よろい', 'けがわの コート', 'かいがらの よろい', 'くろがねの よろい'],
  ['ぎんの よろい', 'かぜの マント', 'ほのおの よろい', 'いかずちの よろい', 'なみの よろい', 'ほしの よろい'],
  ['つきの よろい', 'たいようの よろい', 'りゅうの よろい', 'てんくうの よろい', 'にじの よろい', 'ことだまの よろい']
];
const ARMORS = (() => {
  const list = [{ name: 'ぬののふく', def: 0, price: 0 }]; let prev = 0;
  for (let k = 0; k < AREAS.length; k++) {
    const W = WEAPONS[k + 1], foeAtk = 3 + (W.a + .4) * 4 * (k === 0 ? .5 : 1), lvDef = 1 + Math.floor((W.mid - 1) / 2);
    const def = Math.max(prev + 1, k === 0 ? 2 : Math.round(foeAtk * .6 - lvDef)); prev = def;
    const lap = Math.floor(k / 6), nm = ARM_NAMES[Math.min(lap, 2)][k % 6] + (lap > 2 ? '＋' + (lap - 2) : '');
    list.push({ name: nm, def, price: k === 0 ? 20 : Math.round(W.price * 1.1), mat: k === 0 ? null : [[(k % 6) + 'n', 3]].concat(k % 6 === 5 ? [[(k % 6) + 'r', 1]] : []), area: k });
  }
  return list;
})();
const needExp = lv => Math.round(8 * Math.pow(lv, 1.6)); // つぎのレベルまでに いる経験値
function stats() { const s = me.st; MAXH = 24 + (s.lv - 1) * 5; MAXM = 8 + (s.lv - 1) * 2; }
const atkOf = () => 6 + (me.st.lv - 1) + (gearW() ? gearW().atk : WEAPONS[me.st.wep].atk);
const defOf = () => 1 + Math.floor((me.st.lv - 1) / 2) + (gearA() ? gearA().def : ARMORS[me.st.arm].def);
const rnd = (a, b) => a + Math.random() * (b - a);
function hurt(d) { hearts = Math.max(0, hearts - d); popNum(hero.x + hero.dx, GY - 40, d, '#ff6b6b'); hud(); store(); }
function heal(d, m) { hearts = Math.min(MAXH, hearts + d); if (m) mp = Math.min(MAXM, mp + m); if (d) popNum(hero.x, GY - 40, d, '#7dff9b'); hud(); store(); }
// どうぐを 自分で つかう：やくそう（戦い・マップ・村）、ひかりの石（問題の とちゅう）。つかっても 敵の 番には ならない
const YAKU_HP = 30, inFight = () => (scene === 'battle' || scene === 'dungeon') && !dojoOn;
const yakuOff = () => !(me.items && me.items.yaku > 0) || hearts >= MAXH || hearts <= 0;
const yakuText = () => `やくそう ×${(me.items && me.items.yaku) || 0}${hearts >= MAXH ? '（HPは まんたん）' : `（HP+${YAKU_HP}）`}`;
const yakuBtn = cls => `<button type="button" class="useYaku${cls ? ' ' + cls : ''}"${yakuOff() ? ' disabled' : ''}>${yakuText()}</button>`;
function yakuRefresh() { acts.querySelectorAll('.useYaku').forEach(b => { b.disabled = yakuOff(); b.textContent = yakuText(); }); }
function useYaku() {
  if (yakuOff()) return;
  const d = Math.min(YAKU_HP, MAXH - hearts), field = scene === 'map' || scene === 'town'; me.items.yaku--; hearts += d; sfx('card');
  const x = field ? pos.x * TS + 8 : hero.x, y = field ? MY + pos.y * TS : GY - 16;
  burst(x, y, ['#7dff9b', '#ffffff', '#b8ffcb'], 14); popNum(x, y - (field ? 10 : 24), d, '#7dff9b');
  me.st.hp = hearts; store(); hud(); toast(`やくそうで HPが ${d} かいふく！　のこり ${me.items.yaku}こ`);
}
acts.addEventListener('click', e => { const b = e.target.closest && e.target.closest('.useYaku'); if (b && !b.disabled) useYaku(); });
// 問題の どうぐボタン。glow = 正解の ボタンを 光らせる
function itemTools(box, glow) {
  if (!inFight()) return;
  box.insertAdjacentHTML('beforeend', yakuBtn('mini') + `<button type="button" class="mini useIshi"${me.items.ishi > 0 ? '' : ' disabled'}>ひかりの石 ×${me.items.ishi || 0}（こたえが 光る）</button>`);
  const b = box.querySelector('.useIshi');
  b.onclick = () => { if (b.disabled || !(me.items.ishi > 0)) return; me.items.ishi--; b.disabled = true; b.textContent = `ひかりの石 ×${me.items.ishi}（つかった）`; sfx('card'); store(); glow(); };
}
function comboFx(n) { parts.push({ num: n + 'れんぞく!', x: hero.x + 10, y: GY - 46, vy: -.5, life: 70, c: '#ff8a3d' }); }
function popNum(x, y, v, col) { parts.push({ num: String(v), x, y, vy: -1.2, life: 46, c: col }); }
async function gainExp(n) {
  if (hasAb('exp')) n = Math.round(n * 1.15);
  me.st.exp += n;
  while (me.st.exp >= needExp(me.st.lv)) {
    me.st.exp -= needExp(me.st.lv); const h0 = MAXH, m0 = MAXM; me.st.lv++; stats();
    hearts += MAXH - h0; mp += MAXM - m0; store(); hud(); sfx('lvup');
    burst(hero.x, GY - 20, ['#ffd23f', '#fff', '#7dff9b'], 30, 3);
    await say(`レベルが あがった！　Lv${me.st.lv}　さいだいHP +${MAXH - h0}　さいだいMP +${MAXM - m0}　ちから +1`); await sleep(500);
  }
  store();
}

// ---------- ゲームの流れ ----------
let miss = 0, stage = 0, got = [], stageWords = [];
const maxOpen0 = () => { let s = S0; while (save.cleared[s] > 0 && s < STAGES.length - 1) s++; return s; };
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
    if (timerOn() && sec && !noTimeNow()) {
      const bar = document.createElement('div'); bar.className = 'timer'; bar.innerHTML = `<i style="animation-duration:${sec}s"></i>`; acts.prepend(bar);
      to = setTimeout(() => fin(-1), sec * 1000);
    }
  }));
}
// コンボ：つづけて 正解すると こうげきが 強くなる（まちがえると 0に もどる）
let combo = 0, mpCount = 0, quizFlee = null;
function mpTick() { if (++mpCount >= 3) { mpCount = 0; if (mp < MAXM) { const n = Math.min(combo >= 10 ? 3 : combo >= 5 ? 2 : 1, MAXM - mp); mp += n; hud(); toast(`MPが ${n} かいふく！${combo >= 5 ? `（${combo}れんぞく ボーナス）` : ''}`); } } }
const comboMul = () => 1 + Math.min(Math.max(combo - 1, 0), 4) * .15;
function questionSec() { let s = 20; if (fx.freeze) s = 10; if (hasAb('time')) s += 3; if (fx.longT) { s += 5; fx.longT = false; } return s; }
// まものとの1問。kind 0=単語→意味 1=意味→単語 2=聞きとり
// ---------- 詠唱魔法：MPを 多めに つかって、ランダムに えらばれた ことばの 例文（短文）を ならべかえる。成功すると ダメージ 2ばい＋あいては 1回 うごけない ----------
const CHANT_MP = 5, CHANT_MUL = 2;
// 文を ならべかえの 札に わける。中国語は 分かち書きが ないので、ブラウザの 単語わけ（Intl.Segmenter）を つかう（句読点は 前に つける）
// 長い 文は、えらばれた ことばを ふくむ 一部分（はじめの 3エリアは 4まい・そのあと 6まいまで）だけ ならべる
function chantSentToks(w) {
  if (!w || w.free || !w.s || !w.a || w.s.split('＿＿').length !== 2) return null;
  const zh = D.lang === 'zh'; let t, at;
  if (!zh) { const [pre, post] = w.s.split('＿＿'); const P = pre.split(/\s+/).filter(Boolean), Q = post.split(/\s+/).filter(Boolean); const joinL = pre && !/\s$/.test(pre), joinR = post && !/^\s/.test(post); t = P.slice(); let mid = w.a; if (joinL && t.length) mid = t.pop() + mid; at = t.length; if (joinR && Q.length) mid += Q.shift(); t.push(mid, ...Q); }
  else {
    const [pre, post] = w.s.split('＿＿'); t = [];
    const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('zh', { granularity: 'word' }) : null;
    const chunk = str => { const parts = seg ? [...seg.segment(str)].map(x => x.segment) : (str.match(/.{1,2}/gu) || []); parts.forEach(p => { if (!p.trim()) return; if (/^[，。！？、；：,.!?]+$/.test(p) && t.length) t[t.length - 1] += p; else t.push(p); }); };
    chunk(pre); at = t.length; t.push(w.a); chunk(post);
  }
  if (t.length < 3) return null;
  const n = Math.min(t.length, area < 3 ? 4 : 6); let st = Math.max(0, Math.min(at - (Math.random() * n | 0), t.length - n));
  const mid = t.slice(st, st + n); if (new Set(mid).size < 2) return null;
  return { pre: t.slice(0, st), mid, post: t.slice(st + n), sep: zh ? '' : ' ' };
}
// 出す ことば：この エリアで 出会える ことば（さっきの 問題の ことばは さける）から ランダム
function chantPick(avoid) {
  let pool = playPool(area).filter(w => w.w !== avoid && chantSentToks(w));
  if (!pool.length) pool = STAGES.slice(0, maxOpen() + 1).flat().filter(w => w.w !== avoid && chantSentToks(w)); // 例文の ある ことばが 少ない 級は、ここまでの ことば 全部から
  return pool.length ? pick(pool) : null;
}
const canChant = () => !!chantPick();
const chantBtn = (id) => canChant() ? `<button type="button" class="mini chant" id="${id}"${mp >= CHANT_MP ? '' : ' disabled'}>詠唱魔法（MP${CHANT_MP}）</button>` : '';
async function chantCast(cur) {
  const w = chantPick(cur && cur.w) || chantPick(); if (!w) return false;
  const T = chantSentToks(w), sep = T.sep, full = T.pre.concat(T.mid, T.post).join(sep), part = T.pre.length + T.post.length > 0;
  mp -= CHANT_MP; hud(); sfx('appear');
  burst(hero.x, GY - 20, ['#b46aff', '#ffffff', '#7dd3ff'], 24, 2.5);
  msgEl.innerHTML = `詠唱魔法！　じゅもんの ことばは「${ko(w.w)}」（${esc(w.m)}）<span class="tr">${esc(w.t || '')}　←　この 文に なるように ならべて となえよう。</span>`;
  reorderFlee = false; const got0 = await reorderPick(T.mid, part ? `詠唱（＿＿の ところを ならべる）：${esc(T.pre.join(sep))} ＿＿ ${esc(T.post.join(sep))}` : `詠唱：「${esc(w.w)}」の じゅもん`, sep, w.t);
  const built = Array.isArray(got0) ? T.pre.concat(got0, T.post).join(sep) : '', ok = built === full;
  acts.innerHTML = `<div class="spell ko"><span class="lab">詠唱</span><span class="built${ok ? ' okk' : ''}">${esc(built)}</span></div>`;
  noteWord(w.w, ok); combo = ok ? combo + 1 : 0;
  if (ok) {
    dailyHit(); mpTick(); sfx('lvup'); shakeT = 18; foe.flash = performance.now() + 700;
    burst(foe.x, GY - 24, ['#b46aff', '#ffd23f', '#7dd3ff', '#ffffff'], 90, 4.2);
    fx.chant = true; fx.stun = true; speak(full);
    await say(`詠唱魔法が はつどう！　「${ko(full)}」――　じゅもんの ひかりが あいてを つつむ！`); await sleep(500);
  } else { sfx('miss'); await say(`詠唱は しっぱい…　正しくは「${ko(full)}」`); await sleep(1100); }
  return ok;
}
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
  acts.innerHTML = '<div class="choices">' + opts.map((o, k) => `<button type="button" data-k="${k}"${fx.gone && o[0] !== word.w && opts.filter(x => x[0] !== word.w).indexOf(o) < (fx.gone === 3 ? 3 : 2) ? ' disabled' : ''} class="${fx.glow && o[0] === word.w ? 'glowb' : ''}"><kbd>${k + 1}</kbd>${k === hideK ? '？？？' : showW ? ko(o[0]) : esc(o[1])}</button>`).join('') + '</div>';
  const sec = questionSec(); fx.hide = fx.freeze = fx.gone = fx.glow = false;
  // ヒント（MP2：まちがいを 2つ けす）・にげる
  const tools = document.createElement('div'); tools.className = 'row qtools';
  tools.innerHTML = `<button type="button" class="mini" id="qHint"${mp >= 2 && !fx.forget ? '' : ' disabled'}>${fx.forget ? 'ヒントは わすれさせられた' : 'ヒント（MP2）まちがいを 2つ けす'}</button>` + (inFight() ? chantBtn('qChant') : '') + (quizFlee ? `<button type="button" class="mini" id="qFlee">${quizFlee === 'stage' ? 'ステージから にげる' : 'にげる'}</button>` : '');
  itemTools(tools, () => { const b = acts.querySelectorAll('.choices button')[opts.findIndex(o => o[0] === word.w)]; if (b) { b.classList.add('glowb'); b.focus({ preventScroll: true }); } });
  acts.append(tools);
  const btns = [...acts.querySelectorAll('.choices button')];
  $('qHint').onclick = () => { if (mp < 2 || fx.forget) return; mp -= 2; hud(); sfx('card'); shuffle(btns.filter(b => b.dataset.k != null && opts[+b.dataset.k][0] !== word.w && !b.disabled)).slice(0, 2).forEach(b => { b.disabled = true; b.classList.add('gone'); }); $('qHint').disabled = true; };
  const chB = $('qChant'); if (chB) btns.push(chB);
  if (quizFlee) btns.push($('qFlee'));
  btns.find(b => !b.disabled)?.focus({ preventScroll: true });
  const k0 = await timedPick(btns, sec); tools.remove();
  if (quizFlee && k0 === btns.length - 1) return 'flee';
  if (chB && k0 === btns.indexOf(chB)) return chantCast(word);
  const k = k0; if (quizFlee) btns.pop(); if (chB) btns.pop();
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
// ボスと つよい まものは 強め（草むらで すこし レベルを 上げてから いどむ くらい）
const BOSS_UP = 1.35, STRONG_UP = 1.25;
function makeFoe(boss, field) {
  const a = foeA() + (field || ura ? 0 : stagePos * .16), nm = ura ? 'かげのアイアイ' : boss ? AREAS[area].bossName : ((AREAS[area].names || {})[foe.id] || 'まもの');
  const r = x => Math.round(x * tf());
  const lv = Math.max(1, Math.round(1 + a * 3 * (1 + TIER * .3) + (me.hard || 0) * 3));
  return boss ? { name: nm, hp: 0, atk: r((2 + a * 5) * BOSS_UP), exp: r(10 + a * 5), gold: r(5 + a * 3), boss: true, lv: lv + 4 }
    : { name: nm, hp: r(5 + a * 11), atk: r(3 + a * 4), exp: r(2 + a), gold: Math.random() < .5 ? r(1 + a * .5) : 0, lv };
}
// 主人公のこうげき。fixed があればその量（ボスは問題数で割る）
async function heroHit(E, fixed, crit) {
  let d = fixed ?? Math.round(atkOf() * rnd(.85, 1.15));
  const kai = crit || Math.random() < (hasAb('crit') ? .2 : 1 / 12), S1 = party()[0]; let extra = '';
  if (kai) d = Math.round(d * (fixed == null ? 1.8 : 1.5));
  if (fixed == null && combo >= 2) d = Math.round(d * comboMul());
  if (fixed == null && S1.id === 't_taiko' && combo >= 3) { d = Math.round(d * 1.25); extra += '太鼓の リズム！　'; }
  if (fixed == null && S1.id === 't_kanmuri' && mp >= 1 && Math.random() < .3) { mp--; hud(); d = Math.round(d * 1.5); extra += '犬の 家来が ついげき！　'; }
  me.bestCombo = Math.max(me.bestCombo || 0, combo);
  if (fx.power) { d = fixed == null ? d * 2 : d; fx.power = false; }
  if (fx.shell && fixed == null) { if (!hasAb('shell')) d = Math.ceil(d / 2); fx.shell = false; }
  if (fx.chant) { d *= CHANT_MUL; fx.chant = false; fx.shell = false; }
  await heroAttack(E.boss ? 100 : 118);
  if (E.boss && E.hp - d < 0) d = E.hp;
  E.hp = Math.max(0, E.hp - d); if (foe.max) foeShow(E.grp || E);
  if (E.boss && E.hp <= 0) await finishFx();
  popNum(foe.x + foe.dx, GY - (foe.s ? foe.s.height : 30) - 4, d, combo >= 2 ? '#ffd23f' : '#ffffff');
  if (combo >= 2) { sfx('card'); comboFx(combo); }
  if (hasAb('heal') && Math.random() < .25 && hearts < MAXH) { heal(3); extra += 'HP+3　'; }
  if (hasAb('mp') && Math.random() < .2 && mp < MAXM) { mp++; hud(); extra += 'MP+1　'; }
  await say(`${combo >= 2 ? `<b class="combo">${combo}れんぞく！</b>　` : ''}${kai ? 'かいしんの いちげき！　' : ''}${extra}${esc(E.name)}に ${d}の ダメージ！`);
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
  if (fx.stun) { fx.stun = false; await sleep(200); await say(`${esc(E.name)}は 詠唱の ひかりで うごけない！`); await sleep(400); return true; }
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
      if (q.fx === 'forget' && (hasAb('forget') || bufEf('guard'))) { await say('…しかし わすれの じゅもんは はねかえされた！'); await sleep(300); } else if (q.fx) fx[q.fx] = true;
      if (q.twice) times = 2; else if (!q.hit) return true;
    }
  }
  for (let i = 0; i < times; i++) {
    if (fx.cheer > 0) { fx.cheer--; await foeAttack(); sfx('appear'); await say('村の みんなが たてに なって まもってくれた！'); await sleep(350); continue; }
    if (fx.float) { fx.float = false; await foeAttack(); sfx('hop'); await say('風船で ふわっと かわした！'); await sleep(350); continue; }
    if (hasAb('dodge') && Math.random() < .15) { await foeAttack(); sfx('hop'); await say('木の葉の マントで ひらりと かわした！'); await sleep(350); continue; }
    await foeAttack();
    const d = Math.max(1, Math.round((E.atk * mult * (area === 0 && !ura ? .5 : 1) * (bufEf('guard') ? .7 : 1) - defOf() / 2) * rnd(.8, 1.2)));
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
    if (al('t_kirin') && mp >= 2) { mp -= 2; hud(); await allyHop(al('t_kirin')); sfx('card'); const d = Math.round(MAXH * .35); heal(d); fx.longT = true; await say(`キリンの バスで ひとやすみ！　HPが ${d} かいふく。つぎの 問題は 時間が のびる。`); await sleep(350); }
    else if (al('kumaki') && mp >= 5) { mp -= 5; hud(); await allyHop(al('kumaki')); sfx('card'); const d = Math.round(MAXH * .6); heal(d); await say(`クマの おひるね…　いっしょに ねたら HPが ${d} かいふくした。`); await sleep(350); }
    else if (al('megane') && mp >= 3) { mp -= 3; hud(); await allyHop(al('megane')); sfx('card'); burst(hero.x, GY - 16, ['#7dff9b', '#ffffff', '#ffb3c7'], 16); const d = Math.round(MAXH * .45); heal(d); await say(`メガネザルの いやし！　HPが ${d} かいふくした。`); await sleep(350); }
    else if (me.items.yaku > 0) { me.items.yaku--; sfx('card'); heal(30); store(); await say('ピンチ！　やくそうを つかった。HPが 30 かいふくした。'); await sleep(350); }
  }
  if (E.tried && !E.lastOk) {
    if (al('yonin') && mp >= 3) { mp -= 3; hud(); await allyHop(al('yonin')); fx.gone = 3; sfx('appear'); await say('イチ・ニッ・サン！　4人が まちがいを 3つ けした！'); await sleep(300); }
    else if (al('t_fusen') && mp >= 2 && !fx.float) { mp -= 2; hud(); await allyHop(al('t_fusen')); fx.float = true; sfx('appear'); await say('風船リスが 風船を くれた！　つぎの こうげきを 1回 かわせる。'); await sleep(300); }
    else if (al('megane') && mp >= 2) { mp -= 2; hud(); await allyHop(al('megane')); fx.gone = true; sfx('appear'); await say('メガネザルが 見ぬいた！　まちがいが 2つ きえる。'); await sleep(300); }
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
  const pool = stagesIn(area).filter(s => s <= maxOpen()).flatMap(SW).filter(w => !not.some(x => x.w === w.w));
  return pool.length ? reviewPick(pool) : null;
}
async function encounter(word, i, n, field) {
  const rq0 = (save.rv || {})[word.w], revIn = rq0 && rq0.rq != null && rq0.rq <= (save.qn || 0); // 逆向きの 復習：答えの 韓国語は かくす
  // ふだの なまえは たおすまで「？」（名前を 見て 答えが わからないように）
  let kd0 = revIn ? 1 : save.cards[word.w] && word.s && Math.random() < .35 ? 3 : 0;
  const fw = revIn ? `「${esc(word.m)}」の ` : '';
  acts.innerHTML = ''; await foeIn(false); tagAt('？');
  const E = makeFoe(false, field); const pv = save.prev && save.prev[word.w]; if (pv) { delete save.prev[word.w]; E.hp = Math.ceil(E.hp * .6); } E.max = E.hp; foeShow(E);
  await say((field ? `${esc(E.name)}が ${fw}ふだを持って とびだしてきた！` : `まもの ${i + 1}/${n}：${esc(E.name)}が ${fw}ふだを持って あらわれた！`) + (revIn ? '<span class="tr">前に 正解した ことばの ふくしゅう！</span>' : ''));
  await sleep(300);
  let first = true, round = 0, orig = word;
  if (pv) { sfx('appear'); await say('予習した ことばの ふだだ！　まものは ひるんで いる。<span class="tr">まものの HPが へった。いきなり おそってこない。</span>'); await sleep(400); }
  else if (Math.random() < .2) { await say(`${esc(E.name)}は いきなり おそいかかってきた！`); if (!await enemyTurn(E)) return false; }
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
          me.cnt.kill = (me.cnt.kill || 0) + 1; await dropMat(E);
          await say(`${esc(E.name)}を たおした！　「${ko(word.w)}」${word.p ? `（${esc(word.p)}）` : ''}＝ ${esc(word.m)}${first ? '　★' : ''}　けいけんち ${E.exp}${E.gold ? "・コイン " + E.gold : ""}`);
          await sleep(400); await gainExp(E.exp);
          return true;
        }
        kd0 = word.s && !word.free && Math.random() < .5 ? 3 : 2; // まだ たおれていない：同じ ことばを 例文か 聞きとりで（ふだは かくす）
      } else {
        miss++; combo = comboAfterMiss(); await say('カエルの こうげきは はずれた…'); await sleep(300);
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
  const bl = !ura && BOSS_LINES[foe.id], storyLast = (area === 5 || area === LAST_CASTLE) && !ST().end[area];
  if (bl) { await say(`<b>${esc(AREAS[area].bossName)}</b>「${bl[0]}」`); await sleep(1100); }
  const old = Object.keys(save.cards).filter(w => !words.some(x => x.w === w) && byW[w]).map(w => byW[w]);
  const qs = shuffle(words.slice()); let review = null;
  if (old.length) { review = pick(old); qs.push(review); }
  const decoys = shuffle(old.filter(x => x !== review)).slice(0, review ? 2 : 3);
  const linked = words.filter(w => !w.free);
  let hand = shuffle(linked.concat(review && !review.free ? [review] : [], decoys.filter(d => !d.free)));
  if (hand.length < 4) hand = shuffle(hand.concat(words.filter(w => w.free)).slice(0, 4));
  const E = makeFoe(true); E.hp = E.max = Math.round(qs.length * (12 + foeA() * 14) * tf()); foeShow(E);
  { const nc = !ura && (AREAS[area].th || 0) % 6 === 5 ? [0, 1, 2, 3, 4, 5].filter(t => genLv(t) >= 3).length : 0; if (nc) { fx.cheer = nc; heal(MAXH, nc * 3); sfx('lvup'); await say(`元気に なった 村の みんなが 応援に かけつけた！（${nc}つの 村）<span class="tr">HPが ぜんぶ もどり、MP+${nc * 3}。敵の こうげきを ${nc}回 まもってくれる。</span>`); await sleep(900); } }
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
        else { miss++; combo = comboAfterMiss(); if (!q.free) noteWord(q.w, false); sfx('miss'); await say(`ちがう じゅんばんだ…　正しくは「${ko(q.s.replace('＿＿', q.a))}」`); await sleep(900); if (qs.length - qi > 1) { qs.push(q); later = true; } } // 答えを 見たので、この じゅもんは あとまわし
      }
      else if (c === 'fight') {
        const gone = new Set(fx.gone ? shuffle(H.filter(x => !right(x))).slice(0, fx.gone === 3 ? 3 : 2) : []), hint = fx.hint && !fx.forget, glow = fx.glow;
        const hideK = fx.hide ? Math.random() * H.length | 0 : -1; const sec = fx.freeze ? 12 : 25, forgot = fx.forget;
        fx.gone = fx.hint = fx.glow = fx.hide = fx.freeze = fx.forget = false;
        acts.innerHTML = spellHTML(q).replace('</div>', hint ? `<span class="tr">ヒント：${esc(q.t)}</span></div>` : '</div>') + '<div class="hand">' + H.map((c, k) => `<button type="button" class="card${c.opt ? ' opt' : ''}${save.cards[c.w]?.lv === 2 ? ' lv2' : ''}${c.opt || words.includes(c) ? '' : ' old'}${glow && right(c) ? ' glow' : ''}" data-k="${k}"${gone.has(c) ? ' disabled' : ''}><span class="ko">${k === hideK ? '？？？' : esc(c.w)}</span>${c.m && k !== hideK ? `<small>${esc(c.m)}</small>` : ''}</button>`).join('') + '</div>';
        msgEl.innerHTML = q.free ? 'ボスが ことばの札を ばらまいた！　空欄に合う札は どれ？' : q === review ? '前に手に入れたカードの出番だ！' : 'どのカードを出す？';
        // ヒント（MP2：まちがいを 2まい けして 訳を 見せる）・にげる
        const tools = document.createElement('div'); tools.className = 'row qtools';
        tools.innerHTML = `<button type="button" class="mini" id="bHint"${mp >= 2 && !forgot ? '' : ' disabled'}>${forgot ? 'ヒントは わすれさせられた' : 'ヒント（MP2）まちがいを 2まい けす・訳'}</button>${chantBtn('bChant')}<button type="button" class="mini" id="bFlee">ステージから にげる</button>`;
        itemTools(tools, () => { const b = acts.querySelectorAll('.card')[H.findIndex(right)]; if (b) { b.classList.add('glow'); b.focus({ preventScroll: true }); } });
        acts.append(tools);
        const btns = [...acts.querySelectorAll('.card')];
        $('bHint').onclick = () => { if (mp < 2 || forgot) return; mp -= 2; hud(); sfx('card'); shuffle(btns.slice(0, H.length).filter((b, i) => !right(H[i]) && !b.disabled)).slice(0, 2).forEach(b => { b.disabled = true; b.classList.add('gone'); }); if (q.t) acts.querySelector('.spell').insertAdjacentHTML('beforeend', `<span class="tr">ヒント：${esc(q.t)}</span>`); $('bHint').disabled = true; };
        const chB = $('bChant'); if (chB) btns.push(chB);
        btns.push($('bFlee'));
        btns.find(b => !b.disabled)?.focus({ preventScroll: true });
        const k0 = await timedPick(btns, sec); tools.remove();
        if (chB && k0 === btns.length - 2) {
          if (await chantCast(q)) { ok = true; E.lastOk = true; const left = qs.length - qi; await heroHit(E, Math.ceil(E.hp / left), false); }
          else miss++;
          if (E.hp <= 0) break;
          if (!await enemyTurn(E)) return false;
          continue;
        }
        if (chB) btns.splice(btns.length - 2, 1);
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
          miss++; combo = comboAfterMiss(); if (!q.free) noteWord(q.w, false); if (k >= 0) btns[k].classList.add('shake'); sfx('miss');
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
  if (bl && !storyLast) { await say(`<b>${esc(AREAS[area].bossName)}</b>「${bl[1]}」`); await sleep(1100); }
  await foeOut(true);
  me.coins = (me.coins || 0) + E.gold; store(); hud();
  me.cnt.kill = (me.cnt.kill || 0) + 1; if (!ura) await dropMat(E, 'boss');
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
  const pool = stagesIn(area).flatMap(SW).concat(STAGES[stage + 1] || []);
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
  const mk2 = (n2, share) => { const E = makeFoe(false); E.name = n2; E.lv = base.lv + 2; E.atk = Math.round(base.atk * (kind === 'twin' ? .8 : 1.25) * STRONG_UP); E.hp = E.max = Math.round(base.hp * 2.4 * share); E.exp = Math.round(base.exp * 3 * share); E.gold = Math.round((1 + foeA()) * 2 * share); return E; };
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
      miss++; combo = comboAfterMiss(); await say('カエルの こうげきは はずれた…'); await sleep(300);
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
  me.coins = (me.coins || 0) + gold; me.cnt.kill = (me.cnt.kill || 0) + units.length; store(); hud(); await dropMat(units[0], 'strong');
  await say(`${esc(nm)}を たおした！　けいけんち ${exp}・コイン ${gold}`); await sleep(400);
  await gainExp(exp);
  return true;
}
// フィールドの道中で、手に入れたカードの まものが出る（ふりかえり）
async function toStage(s) { return startStage(s); }
async function startStage(s) { try { return await startStage0(s); } finally { stageBuff = null; } }
async function startStage0(s) {
  stage = s; area = areaOf(s); stagePos = Math.max(0, stagesIn(area).indexOf(s)); scene = 'battle'; miss = 0; got = []; fx = {};
  hero.vis = true; hero.dx = 0; hero.dy = 0; foe.vis = false; amb.length = 0; parts.length = 0; acts.innerHTML = ''; clearOv(); hud(); bgm(fieldSong());
  await say(`ステージ ${s + 1}　${esc(AREAS[area].name)}`);
  await sleep(300); await eatMeal();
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
  else if (midEvent(area, stagePos) && !ST().ev[area + '-' + stagePos]) { await say('ステージクリア！'); await sleep(600); await storyMid(); }
  await storyFinal();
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
  me.pos = { a: area, x: VILLAGE[0], y: VILLAGE[1], v: 1, t: TW().innFront }; store(); return goMap();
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
    intro: [[null, '', 'まおうの城。くらい 空に いなずまが はしる。'], ['megane', 'メガネザル', 'さいごの かけらは まおうアイアイが もっている。'], ['tori', 'とり', '城の おくは アイアイの てした、ほのおドラゴンが まもってるって うわさだよ。'], ['tori', 'とり', 'まずは 門に いる 忍者だね。']],
    npc: { ninja: ['忍者', '…この 門を 通りたくば、この ことばを 見やぶれ。', '…見事。通るがよい。'] },
    end: [['b_dragon', 'ほのおドラゴン', 'ぐおお…　アイアイさま、もうしわけ ありません…'], [null, '', 'そのとき、城の おくから まおうアイアイが あらわれた！'], ['aiai', 'まおうアイアイ', 'わたしの いちばんの てしたを たおすとは…'], ['aiai', 'まおうアイアイ', 'なぜだ…　なぜ おまえは ことばを すてない…'], ['aiai', 'まおうアイアイ', 'わたしは むかし、ことばを まちがえて わらわれた。だから ことばなんて きらいだった…'], ['megane', 'メガネザル', 'まちがえても いいんだよ。カエルだって たくさん まちがえて ここまで きたんだから。'], ['aiai', 'まおうアイアイ', '…まちがえても、いいのか…'], [null, '', 'ことばの石の かけらが 6つ そろった！　石が ひかり、国じゅうに ことばが もどっていく。'], ['aiai', 'アイアイ', `…わたしも、もういちど ${LN}を まなんでみるよ。`], [null, '', 'ことばの冒険　おしまい。'], [null, '', 'せかいの石碑で 世界レベルを かえると、べつの ことばで 冒険を つづけられるよ。']] }
];
const SPEAK_NAME = { hero: 'カエル', megane: 'メガネザル', tori: 'とり' };
const ST = () => { const s = me.story = me.story || {}; s.intro = s.intro || {}; s.talk = s.talk || {}; s.end = s.end || {}; s.ev = s.ev || {}; return s; };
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
// ---------- ムービー（エリアの はじめ・2ステージごとの イベント・まきもどり） ----------
// せりふ：[id, 名前, 文]　うごき：['@in', id, x] など（@で はじまる）
const MV = { cast: [], bars: 0, white: 0, dark: 0, title: '', tA: 0, stone: null, skip: false };
const LEFT_IDS = new Set(['hero', 'megane', 'tori']);
const COLORS = [['あか', '#ff5a6a'], ['だいだい', '#ff9a3c'], ['き', '#ffd23f'], ['みどり', '#5fd36a'], ['あお', '#4aa8ff'], ['あい', '#6a6aff'], ['むらさき', '#b46aff']];
const loopOf = a => Math.floor(a / 6) + 1, colOf = lp => COLORS[(lp - 1) % COLORS.length];
const mvActor = id => MV.cast.find(c => c.id === id);
const homeX = id => ({ hero: 120, megane: 88, tori: 60 })[id] ?? 230;
function castAdd(id, x, o = {}) {
  let c = mvActor(id);
  if (!c) { const L = LEFT_IDS.has(id) && o.side !== 'R'; c = { id, x, dy: 0, a: 1, flip: L ? false : (FACE_RIGHT.has(id) ? true : LEFT_IDS.has(id)), z: L ? 1 : 0, L }; MV.cast.push(c); }
  Object.assign(c, { x }, o); return c;
}
async function walkTo(c, x, ms) { const x0 = c.x; c.walk = true; await anim(ms ?? Math.min(900, 200 + Math.abs(x - x0) * 4), p => c.x = x0 + (x - x0) * p); c.walk = false; }
async function mvLeave(id) { const c = mvActor(id); if (!c) return; await walkTo(c, c.L ? -40 : W + 40, 450); MV.cast.splice(MV.cast.indexOf(c), 1); }
async function mvEnter(id, x, o = {}) {
  const L = LEFT_IDS.has(id) && o.side !== 'R';
  const c = castAdd(id, L ? -30 : W + 34, o); c.a = o.a ?? 1; sfx('step');
  await walkTo(c, x ?? (L ? homeX(id) : 230));
}
function drawMovie(t) {
  for (const c of MV.cast.slice().sort((a, b) => a.z - b.z)) {
    const sp = SPR[c.id]; if (!sp || c.a <= 0) continue;
    const bob = c.dy + (c.walk ? -Math.abs(Math.sin(t / 90)) * 2 : (Math.sin(t / 300 + c.x) > 0 ? 0 : -1));
    drawActor(sp[0], sp[1], c.sc || 1, c.x, 0, c.a, bob, c.flip);
    if (c.id === 'hero') drawAcc(c.x, GY - sp[0].height + bob + 3, 2);
  }
  const S0 = MV.stone; if (!S0) return;
  const r = 9, p = .5 + Math.sin(t / 240) * .5, y = S0.y + Math.sin(t / 500) * 1.5, sp = S0.split || 0;
  cx.save(); cx.translate(S0.x, y); cx.globalAlpha = S0.a ?? 1;
  const g = cx.createRadialGradient(0, 0, 1, 0, 0, r * 2.8); g.addColorStop(0, (S0.rainbow ? '#ffffff' : S0.col) + 'aa'); g.addColorStop(1, (S0.rainbow ? '#ffffff' : S0.col) + '00');
  cx.globalAlpha *= .55 + p * .35; cx.fillStyle = g; cx.beginPath(); cx.arc(0, 0, r * 2.8, 0, 7); cx.fill(); cx.globalAlpha = S0.a ?? 1;
  for (let i = 0; i < 6; i++) {
    const a0 = i / 6 * Math.PI * 2 - Math.PI / 2, a1 = (i + 1) / 6 * Math.PI * 2 - Math.PI / 2, am = (a0 + a1) / 2, mx = Math.cos(am) * sp, my = Math.sin(am) * sp;
    cx.beginPath(); cx.moveTo(mx, my); cx.lineTo(mx + Math.cos(a0) * r, my + Math.sin(a0) * r * 1.25); cx.lineTo(mx + Math.cos(a1) * r, my + Math.sin(a1) * r * 1.25); cx.closePath();
    cx.fillStyle = S0.rainbow ? COLORS[i][1] : i < S0.n ? S0.col : '#4a4466'; cx.fill(); cx.strokeStyle = '#34302f'; cx.lineWidth = .8; cx.stroke();
  }
  cx.fillStyle = '#ffffffcc'; cx.fillRect(-3, -8, 2, 2); cx.fillRect(-1, -6, 1, 1);
  cx.restore();
}
function drawMovieTop() {
  if (MV.dark > 0) { cx.fillStyle = `rgba(10,6,20,${MV.dark})`; cx.fillRect(0, 0, W, H); }
  if (MV.white > 0) { cx.fillStyle = `rgba(255,255,255,${MV.white})`; cx.fillRect(0, 0, W, H); }
  if (MV.bars > 0) { cx.fillStyle = '#000'; cx.fillRect(0, 0, W, 14 * MV.bars); cx.fillRect(0, H - 14 * MV.bars, W, 14 * MV.bars); }
  if (MV.tA > 0 && MV.title) {
    cx.globalAlpha = MV.tA; cx.font = '800 15px "M PLUS Rounded 1c", sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    cx.fillStyle = '#2b1d3a'; [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]].forEach(([a, b]) => cx.fillText(MV.title, W / 2 + a, 70 + b));
    cx.fillStyle = '#fff6d0'; cx.fillText(MV.title, W / 2, 70); cx.globalAlpha = 1;
  }
}
async function mvLine([id, name, text]) {
  if (id && SPR[id] && !mvActor(id)) {
    if (!LEFT_IDS.has(id)) for (const o of MV.cast.filter(o => !o.L)) mvLeave(o.id); // 右がわは 1人ずつ
    await mvEnter(id);
  }
  const c = id && mvActor(id); if (c) anim(260, p => c.dy = -Math.sin(p * Math.PI) * 3);
  await say(name ? `<b>${esc(name)}</b>「${text}」` : text);
  if ((await buttons(['▶ つぎへ', 'スキップ ▶▶'])) === 1) MV.skip = true;
}
async function mvStep(st) {
  const [k, a, b, c] = st;
  if (k === '@in') return mvEnter(a, b, c);
  if (k === '@on') { castAdd(a, b, c); return; }
  if (k === '@go') { const o = mvActor(a); if (o) await walkTo(o, b, c); return; }
  if (k === '@off') return mvLeave(a);
  if (k === '@fade') { const o = mvActor(a); if (o) { const a0 = o.a; await anim(b ?? 500, p => o.a = a0 + (c - a0) * p); } return; }
  if (k === '@hop') { const o = mvActor(a); if (o) { sfx('hop'); await anim(360, p => o.dy = -Math.sin(p * Math.PI) * 10); o.dy = 0; } return; }
  if (k === '@shake') { shakeT = a || 14; sfx('dmg'); await sleep(300); return; }
  if (k === '@flash') { sfx('appear'); await anim(380, p => MV.white = 1 - p); MV.white = 0; return; }
  if (k === '@white') { sfx('appear'); await anim(a ?? 900, p => MV.white = p); return; }
  if (k === '@whiteon') { MV.white = 1; return; }
  if (k === '@unwhite') { await anim(a ?? 800, p => MV.white = 1 - p); MV.white = 0; return; }
  if (k === '@dark') { const d0 = MV.dark; await anim(b ?? 500, p => MV.dark = d0 + (a - d0) * p); return; }
  if (k === '@title') { MV.title = a; sfx('card'); await anim(400, p => MV.tA = p); await sleep(b ?? 1100); await anim(400, p => MV.tA = 1 - p); MV.tA = 0; return; }
  if (k === '@stone') { MV.stone = { x: 160, y: 58, n: 6, col: '#fff3a0', ...a, a: 0 }; sfx('appear'); await anim(500, p => MV.stone.a = p); return; }
  if (k === '@stoneoff') { if (MV.stone) await anim(400, p => MV.stone.a = 1 - p); MV.stone = null; return; }
  if (k === '@shatter') {
    const S0 = MV.stone; if (!S0) return; sfx('poof'); shakeT = 12;
    burst(S0.x, S0.y, [S0.col, '#ffffff', '#ffd23f'], 50, 3.5);
    await anim(700, p => { S0.split = p * 60; S0.a = 1 - p; }); MV.stone = null; return;
  }
  if (k === '@getshard') { // かけらが カエルの ところへ
    const h = mvActor('hero'), fromX = 230, toX = h ? h.x : 120; sfx('card');
    const sh = { x: fromX, y: GY - 30 }; MV.stone = { x: fromX, y: GY - 30, n: 1, col: a || '#fff3a0', a: 1 };
    await anim(700, p => { MV.stone.x = fromX + (toX - fromX) * p; MV.stone.y = sh.y - Math.sin(p * Math.PI) * 30; });
    burst(toX, GY - 24, [a || '#fff3a0', '#ffffff', '#ffd23f'], 30, 3); MV.stone = null; await sleep(200); return;
  }
  if (k === '@wait') return sleep(a);
  if (k === '@sfx') { sfx(a); return; }
}
async function movie(steps) {
  const sc0 = scene; scene = 'movie';
  MV.cast = []; MV.stone = null; MV.white = MV.dark = MV.tA = 0; MV.skip = false; MV.title = '';
  hero.vis = false; foe.vis = false; foe.twin = null; clearOv(); acts.innerHTML = ''; parts.length = 0;
  if (!steps.some(s => s[0] === '@nohero')) castAdd('hero', 120);
  if (steps[0] && steps[0][0] === '@whiteon') MV.white = 1;
  await anim(350, p => MV.bars = p);
  for (const st of steps) {
    if (MV.skip) break;
    if (typeof st[0] === 'string' && st[0][0] === '@') await mvStep(st); else await mvLine(st);
  }
  MV.white = MV.dark = MV.tA = 0; await anim(300, p => MV.bars = 1 - p); MV.bars = 0;
  MV.cast = []; MV.stone = null; hero.vis = true; hero.dx = 0; hero.dy = 0;
  scene = sc0 === 'movie' ? 'battle' : sc0;
}
// かけらを 取りもどした・石が そろった 文の 前に 演出を 入れる
function decorate(lines, col) {
  const out = [];
  for (const l of lines) {
    const t = l[2] || '';
    if (/取りもどした/.test(t)) out.push(['@getshard', col]);
    if (/あらわれた/.test(t)) out.push(['@flash']);
    out.push(l);
  }
  return out;
}

// ---------- 1しゅうめ：エリアの はじめの ムービー ----------
const INTRO1 = [
  [['@nohero'], ['@stone', { x: 160, y: 56 }],
    [null, '', 'むかし、ことばの国には「ことばの石」が あった。石が ひかっている かぎり、だれもが ことばを つかえた。'],
    ['@in', 'aiai', 236], ['aiai', 'まおうアイアイ', 'この石は いただく！　ことばなんて ぜんぶ きえてしまえ！'],
    ['@shake', 16], ['@shatter'],
    [null, '', '石は 6つに われて、まものたちの 手に わたった。国じゅうの ことばが すこしずつ きえていく…'],
    ['@off', 'aiai'], ['@in', 'hero'], ['@in', 'megane'],
    ['megane', 'メガネザル', `カエル、たいへん！　村の みんなの ${LN}が きえかけてる！`],
    ['megane', 'メガネザル', 'かけらを 6つ ぜんぶ とりもどせば、ことばも もどるはず。'],
    ['megane', 'メガネザル', 'もぐらの 畑の ことばも きえたって。まずは 村の みんなに 話を きいてみよう！'],
    ['@hop', 'hero'], ['@title', 'はじまりの草原']],
  [['@title', 'ささやきの森'],
    [null, '', 'ささやきの森。木が ざわざわと ささやいている。'],
    ['@in', 'megane'], ['megane', 'メガネザル', 'この森は イチ・ニッ・サン・シーの 4人が 道を まよわせてる。'],
    ['yonin', 'イチ・ニッ・サン・シー', 'イチ「ここから 先は」ニッ「ことばが」サン「わからないと」シー「通れないよ！」'],
    ['megane', 'メガネザル', '森の おくに、2つめの かけらが あるはず。4人に 話しかけてみよう。']],
  [['@title', 'こだまの洞窟'], ['@dark', .35, 500],
    [null, '', 'こだまの洞窟。…しーん。声が ひびかない。'],
    ['karasu', 'からす', 'カァ！　この 洞窟の 声は ぜんぶ もらったぞ！'], ['@off', 'karasu'],
    ['@in', 'megane'], ['megane', 'メガネザル', 'からすが 洞窟の 声を うばっているんだって。'],
    ['megane', 'メガネザル', '奥で とりが つかまってるらしい。たすけに いこう。'], ['@dark', 0, 400]],
  [['@title', 'こおりの山'],
    [null, '', 'こおりの山。ふぶきの 中に、こおりついた 屋台が ある。'],
    ['@in', 'megane'], ['megane', 'メガネザル', 'この屋台…　くまきの 屋台だ！'],
    ['@in', 'tori'], ['tori', 'とり', 'くまきは ことばを なくして、山の 上で こおってしまったらしいよ。'],
    ['megane', 'メガネザル', '4つめの かけらも、きっと 山の 上だ。']],
  [['@title', 'さざなみの海辺'],
    [null, '', 'さざなみの海辺。まおうの城は 海の むこうだ。'],
    ['@in', 'megane'], ['@in', 'tori'],
    ['megane', 'メガネザル', 'えびも かにも かいかむりも、こわくて 貝に とじこもってるみたい。'],
    ['same', 'サメ', 'この 海を わたりたければ、おれを たおすんだな！'], ['@off', 'same'],
    ['tori', 'とり', '話しかけて、出てきて もらおう。']],
  [['@title', 'まおうの城'], ['@flash'], ['@shake', 8],
    [null, '', 'まおうの城。くらい 空に いなずまが はしる。'],
    ['@in', 'megane'], ['@in', 'tori'],
    ['megane', 'メガネザル', 'さいごの かけらは この 城の おくに ある。'],
    ['b_dragon', 'ほのおドラゴン', 'アイアイさまの 城に 来るとは いい どきょうだ。おくで まっているぞ！'], ['@off', 'b_dragon'],
    ['tori', 'とり', 'まずは 門に いる 忍者だね。']]
];
// ---------- 1しゅうめ：2ステージめ・4ステージめの あとの イベント ----------
const MID1 = [
  [{ l: [['saboten', 'サボテン', 'この 草原の ことばは ぜんぶ おれの もんだ！　ちかづくと トゲトゲだぞ！'], ['@off', 'saboten'],
      ['@in', 'megane'], ['megane', 'メガネザル', 'あれが かけらを もってる サボテン…！　草原の おくに いるみたい。'],
      ['megane', 'メガネザル', 'ステージに 出てこない ことばは、草むらの まものが もってるよ。草むらでも きたえよう！']] },
    { l: [['mogura', 'もぐら', '畑の ことばが すこし もどってきたよ！　おれいに これ どうぞ。'], [null, '', 'やくそうを 2こ もらった！'],
      [null, '', 'どこからか 小さな 声が きこえた…「…まだ…たりない…」'],
      ['@in', 'megane'], ['megane', 'メガネザル', 'いまの 声、なんだろう？　かけらを あつめれば わかるかも。']], g: { yaku: 2 } }],
  [{ l: [['fukurou', 'ホーホー', 'ホー。森の おくで タマリンが かけらで ひげを みがいておる。'],
      ['@in', 'megane'], ['megane', 'メガネザル', 'かけらで ひげを ぴかぴかに…！？　はやく とりかえそう。']] },
    { l: [['tamarin', 'エンペラータマリン', 'わたしの ひげに ふさわしいのは この かけらだけ。だれにも わたさぬ！'], ['@off', 'tamarin'],
      [null, '', 'そのとき、森の おくが 一しゅん ひかって 声が した。「…まだ…たりない…」'], [null, '', 'ひかりの石を 1こ ひろった！']], g: { ishi: 1 } }],
  [{ l: [['koumori', 'パタコウモリ', 'パタパタ…　声の ない 洞窟は くらくて こわいよ…'],
      ['@in', 'megane'], ['megane', 'メガネザル', 'ことばを とりもどせば、声も もどるはず！']] },
    { l: [['@dark', .3, 300], [null, '', '洞窟の おくから 小さな 声が きこえた。'],
      ['@in', 'tori', 230, { side: 'R' }], ['tori', 'とり', 'だれか…！　ワニが 出口を ふさいでるの！'], ['@off', 'tori'], ['@dark', 0, 300],
      ['@in', 'megane'], ['megane', 'メガネザル', 'とりの 声だ！　いそごう！'], [null, '', 'やくそうを 1こ ひろった！']], g: { yaku: 1 } }],
  [{ l: [['yukiusa', 'ゆきうさ', 'ぴょこ…　ふぶきが つよくて、ことばが こおっちゃう…'],
      ['@in', 'tori'], ['tori', 'とり', 'くまきの 屋台の かんばんも こおってた。はやく とかしてあげよう！']] },
    { l: [['@on', 'kumaki', 230, { a: .45 }], [null, '', '山の 上に、こおりついた くまの すがたが 見えた。'],
      ['kumaki', 'くまき', '…ことば…　あった…かい…'],
      ['@in', 'megane'], ['megane', 'メガネザル', 'くまきだ！　あと すこし！'], [null, '', 'コインを 20まい ひろった！']], g: { coins: 20 } }],
  [{ l: [['kani', 'かに', 'チョキ…　サメが 船で 海を とおせんぼ してるんだ。'],
      ['@in', 'tori'], ['tori', 'とり', 'サメを たおせば、城まで わたれるね！']] },
    { l: [['same', 'サメ', 'この 船は アイアイさまの ものだ。かけらと いっしょに しずめてやる！'], ['@off', 'same'],
      ['@stone', { n: 4, x: 200, y: 56 }], [null, '', 'あつめた かけらが ざわざわと ふるえている…「…ひかりが…あふれる…」'], ['@stoneoff'],
      ['@in', 'megane'], ['megane', 'メガネザル', 'かけらが ふえるほど、石が さわがしく なってる…？'], [null, '', 'ひかりの石を 1こ ひろった！']], g: { ishi: 1 } }],
  [{ l: [['ninja', '忍者', '…この 先で ほのおドラゴンが まっている。ことばを もやされるな。'],
      ['@in', 'tori'], ['tori', 'とり', 'あつい 風が ふいてくる…！']] },
    { l: [['@on', 'aiai', 230, { a: .6 }], ['aiai', 'まおうアイアイ', 'ここまで 来たか、カエル。…なぜ ことばを あきらめない？'], ['@fade', 'aiai', 600, 0],
      ['@in', 'megane'], ['megane', 'メガネザル', 'アイアイ、なんだか かなしそうだった…'], [null, '', 'やくそうが 2こ おいてあった。だれかが そっと おいていったみたい。']], g: { yaku: 2 } }]
];

// ---------- 2しゅうめから（まきもどった あと）。周ごとに すこしずつ ちがう ----------
const V = (arr, lp) => arr[((lp - 2) % arr.length + arr.length) % arr.length];
const MEGANE_LP = { 2: 'カエル…？　なんだか 前にも こんな 朝が あった 気が する。', 3: 'また この 草原…。こんどは わたし、すこし おぼえてるよ！', 4: 'くりかえす たびに、石の 色が ふえてる。きっと 意味が あるんだ。', 5: 'こんどの 城には、アイアイ本人が いる 気が する…。', 6: 'いっしょに おぼえた ことば、ぜんぶ むねの 中に のこってるね。', 7: 'のこりの 色も あと すこし！' };
const MEGANE_LPX = ['カエル、また この 朝だね。でも、おぼえた ことばは ちゃんと のこってる！', 'くりかえす たびに、カエルの ことばが ふえてる。', '石が ぜんぶの 色で ひかるまで、がんばろう！'];
const AIAI_LP = { 2: 'また 会ったな、カエル。…ふしぎだ。おまえの かおを 知っている 気が する。', 3: 'ゆめの 中で、おまえと わらっていた…。あれは なんだったんだ？', 4: 'わかってきた。この 世界は なんども くりかえしている。石が、ことばを ほしがっているんだ。', 5: 'ためしたかったんだ。おまえが ほんとうに ことばを すてないか。…まけたよ。', 6: 'こんどは わたしも おぼえていた。いっしょに 石を ことばで みたそう。', 7: 'あと すこしで、石が にじいろに なる…' };
const AIAI_LPX = ['また 会えたな、カエル。こんども ことばを とどけに 来たのか。', 'おまえの ことばは、くりかえす たびに ふかく なる。', 'わたしも まなんでいるぞ。こんど 勝負しよう…ことばで。'];
const INTRO2 = [
  (a, lp, C) => [['@whiteon'], ['@nohero'], [null, '', 'まぶしい ひかりが すこしずつ きえていく…'], ['@unwhite', 900], ['@in', 'hero'],
    [null, '', `カエルは はじまりの草原で 目を さました。${lp}しゅうめの 朝だ。…でも、おぼえた ことばは むねの 中に のこっている。`],
    ['@in', 'megane'], ['megane', 'メガネザル', MEGANE_LP[lp] || V(MEGANE_LPX, lp)],
    ['@in', 'tori'], ['tori', 'とり', `ことばの石は また 6つに われてる！　こんどの かけらは ${C}いろに ひかってるよ。`],
    ...V([[['saboten', 'サボテン', 'ここの かけらは おれが もらった！　…なんだ、その「また か」って かおは！'], ['@off', 'saboten']],
      [['megane', 'メガネザル', 'ステージで 出ない ことばは、草むらの まものが もってるよ。']],
      [['mogura', 'もぐら', 'おや、はじめて 会う カエルだね。…はじめて だよね？'], ['@off', 'mogura']]], lp),
    ['@title', `${lp}しゅうめ　はじまりの草原`]],
  (a, lp, C) => [['@title', AREAS[a].name], ...V([
    [[null, '', 'ささやきの森。木が「また 来たね」と ささやいた。'], ['@in', 'megane'], ['megane', 'メガネザル', 'この森の かけらは、エンペラータマリンが もってるよ。']],
    [[null, '', 'ささやきの森が いつもより しずかだ…'], ['@in', 'tori'], ['tori', 'とり', 'ことばが きえて、木も ささやけないんだ。']],
    [[null, '', `ささやきの森。木の 葉が ${C}いろに そまっている。`], ['@in', 'megane'], ['megane', 'メガネザル', 'かけらの ひかりだね。おくへ すすもう。']]], lp)],
  (a, lp, C) => [['@title', AREAS[a].name], ...V([
    [['@dark', .35, 500], [null, '', 'こだまの洞窟。また 声が きえている。'], ['@dark', 0, 400], ['@in', 'tori'], ['tori', 'とり', 'ぼくが つかまってた 場所…。こんどは だいじょうぶ！']],
    [[null, '', 'こだまの洞窟。おくで ワニの いびきが ひびく。'], ['@in', 'megane'], ['megane', 'メガネザル', 'ねてる すきに、ことばを とりもどそう。']],
    [[null, '', `こだまの洞窟。かべの 石が ${C}いろに ひかっている。`], ['@in', 'tori'], ['tori', 'とり', 'きれい…　でも、ことばの ない 洞窟は さみしいね。']]], lp)],
  (a, lp, C) => [['@title', AREAS[a].name], ...V([
    [[null, '', 'こおりの山。また ふぶきが ふいている。'], ['@in', 'megane'], ['megane', 'メガネザル', 'くまきは また こおっているはず。たすけに いこう。']],
    [[null, '', 'こおりの山。屋台の のれんが こおって かたまっている。'], ['@in', 'tori'], ['tori', 'とり', 'くまきの 屋台、また ひらいてほしいな…']],
    [[null, '', `こおりの山。雪の 中で ${C}いろの ひかりが ちらちら している。`], ['@in', 'megane'], ['megane', 'メガネザル', 'てっぺんまで のぼろう！']]], lp)],
  (a, lp, C) => [['@title', AREAS[a].name], ...V([
    [[null, '', 'さざなみの海辺。波の 音が なつかしい。'], ['@in', 'tori'], ['tori', 'とり', 'みんな また 貝に とじこもってるのかな。']],
    [[null, '', 'さざなみの海辺。海の むこうに、まおうの城が かすんで 見える。'], ['@in', 'megane'], ['megane', 'メガネザル', 'サメの 船が ないと わたれないね。']],
    [[null, '', `さざなみの海辺。波が ${C}いろに きらきら している。`], ['@in', 'tori'], ['tori', 'とり', 'かけらが 海の 中で ひかってるんだ！']]], lp)],
  (a, lp, C) => { const B = AREAS[a].boss, BN = AREAS[a].bossName, self = B === 'aiai'; return [['@title', AREAS[a].name], ['@flash'],
    [null, '', 'まおうの城。くらい 空に いなずまが はしる。'], ['@in', 'megane'], ['@in', 'tori'],
    [B, BN, self ? 'こんどは わたしが 自分で あいてを する。おくで まっているぞ、カエル。' : `アイアイさまの 城は この ${BN}が まもる！`], ['@off', B],
    ['tori', 'とり', self ? 'アイアイが 自分で まってる…！' : `こんどは ${BN}が 城を まもってるんだって。`],
    ['megane', 'メガネザル', V(['さいごの かけらも、きっと おくだ。', 'アイアイ、こんどは 話を きいてくれるかな。', '石の 声が、だんだん 大きく なってる…'], lp)]]; }
];
// 2しゅうめからの イベント（[テーマ][1つめ・2つめ][ちがい]）。2つめは コインが もらえる
const MID2 = [
  [[(a, lp, C) => [['mogura', 'もぐら', 'あれ？　カエル、前にも 畑を たすけてくれなかった？'], ['@in', 'megane'], ['megane', 'メガネザル', 'もぐらも すこし おぼえてるみたい…！']],
    (a, lp, C) => [['tanpopo', 'わたぽぽ', 'ふわ～。わたげに のって、ことばが とんでいっちゃった！'], ['@in', 'tori'], ['tori', 'とり', '草むらで まものを つかまえれば、ことばも もどってくるよ。']],
    (a, lp, C) => [['saboten', 'サボテン', 'また おまえか！　なんで おれの 名前を 知ってるんだ！？'], ['@off', 'saboten'], ['@in', 'megane'], ['megane', 'メガネザル', 'くりかえしに 気づいてるのは、カエルだけ なんだね。']]],
   [(a, lp, C, n) => [['inu', 'いぬ', `宿屋の かんばん、こんどは ${C}いろに ひかってるんだ。ふしぎだね。　これ、とっといて。`], [null, '', `コインを ${n}まい もらった！`]],
    (a, lp, C, n) => [['kinoko', 'キノコロ', `ころころ…　この 先に ${C}いろの かけらが おちてたよ！　サボテンが ひろう 前に いそいで！`], [null, '', `コインを ${n}まい ひろった！`]],
    (a, lp, C, n) => [['kawauso', 'カワウソ', 'ずかんに、知らない ページが ふえてる…。カエルが おぼえた ことばかな？'], [null, '', `コインを ${n}まい もらった！`]]]],
  [[(a, lp, C) => [['yonin', 'イチ・ニッ・サン・シー', 'イチ「また」ニッ「あの」サン「カエル」シー「だ！」'], ['@in', 'megane'], ['megane', 'メガネザル', '4人とも、なんとなく おぼえてるみたい。']],
    (a, lp, C) => [['donguri', 'どんぐりん', 'ころん！　森の 木の みが ぜんぶ ことばに なっちゃった！'], ['@in', 'tori'], ['tori', 'とり', 'ひろって あつめれば、ことばが もどるかも！']],
    (a, lp, C) => [['@dark', .25, 400], [null, '', '森に きりが かかった。ことばが まいごに なっている…'], ['@dark', 0, 400], ['@in', 'megane'], ['megane', 'メガネザル', 'きりの 中の まものも、ことばを もってるよ。']]],
   [(a, lp, C, n) => [['tamarin', 'エンペラータマリン', `この ${C}いろの かけら、わたしの ひげに よく にあう…`], ['@off', 'tamarin'], [null, '', `コインを ${n}まい ひろった！`]],
    (a, lp, C, n) => [['fukurou', 'ホーホー', 'ホー。くりかえす 森で、おまえだけが まえへ すすんでおる。'], [null, '', `コインを ${n}まい もらった！`]],
    (a, lp, C, n) => [['kabuto', 'カブトン', 'ブーン！　つのに ひっかかってた コイン、あげる！'], [null, '', `コインを ${n}まい もらった！`]]]],
  [[(a, lp, C) => [['karasu', 'からす', 'カァ！　…あれ、おまえの 声、どこかで きいたぞ？'], ['@in', 'tori'], ['tori', 'とり', 'こんどは ぼくも いっしょだよ！']],
    (a, lp, C) => [['houseki', 'ほうせきプルン', `ぷるん…　${C}いろの ひかりが、洞窟の おくに すいこまれていくの。`], ['@in', 'megane'], ['megane', 'メガネザル', 'ワニの ところだね。']],
    (a, lp, C) => [['@dark', .35, 300], [null, '', '…ことばが こだまして かえってくる。「まだ…たりない…」'], ['@dark', 0, 300], ['@in', 'tori'], ['tori', 'とり', '石の 声だ…！　ここまで ひびいてる。']]],
   [(a, lp, C, n) => [['pomushi', 'ぽわムシ', 'ぽわ～。しっぽの あかりで てらしたら、コインが おちてたよ。'], [null, '', `コインを ${n}まい みつけた！`]],
    (a, lp, C, n) => [['wani', 'ワニ', 'ガブ…　また ことばを 食べに きたな？　…あれ、ぎゃくか？'], ['@off', 'wani'], [null, '', `コインを ${n}まい ひろった！`]],
    (a, lp, C, n) => [['koumori', 'パタコウモリ', 'パタパタ！　出口の ちかくに、だれかの わすれものが あったよ。'], [null, '', `コインを ${n}まい もらった！`]]]],
  [[(a, lp, C) => [['shiro', 'しろい3人', 'また 会ったわね。こんどは こおる 前に 来てくれたのね。'], ['@in', 'megane'], ['megane', 'メガネザル', 'くまきを はやく たすけよう！']],
    (a, lp, C) => [['yukidama', 'ゆきだまる', 'ころころ…　ことばを まきこんで、こんなに 大きく なっちゃった！'], ['@in', 'tori'], ['tori', 'とり', 'たおせば ことばが ぽろぽろ 出てくるね！']],
    (a, lp, C) => [['@shake', 8], [null, '', 'ゴゴゴ…　なだれの 音が ひびいた。'], ['@in', 'megane'], ['megane', 'メガネザル', 'いそがないと、くまきが また 雪の 下に…！']]],
   [(a, lp, C, n) => [['@on', 'kumaki', 230, { a: .5 }], ['kumaki', 'くまき', '…カエル…？　ゆめで…　いっしょに 屋台を…'], [null, '', `コインを ${n}まい ひろった！`]],
    (a, lp, C, n) => [['koorin', 'こおりんぼ', `カチン！　${C}いろの かけらは、山の てっぺんで こおってるよ。`], [null, '', `コインを ${n}まい もらった！`]],
    (a, lp, C, n) => [['yukiusa', 'ゆきうさ', 'ぴょこ！　あったかい ことば、ありがとう。おれいだよ。'], [null, '', `コインを ${n}まい もらった！`]]]],
  [[(a, lp, C) => [['ebi', 'えび', 'ぴょん！　こんどは こわくないよ。カエルが 来るって わかってたから！'], ['@in', 'megane'], ['megane', 'メガネザル', 'みんな、すこしずつ おぼえてるね。']],
    (a, lp, C) => [['kurage', 'ふわクラゲ', `ふわふわ…　海の そこで ${C}いろの ひかりが ゆれてたの。`], ['@in', 'tori'], ['tori', 'とり', 'サメが もってるんだ！']],
    (a, lp, C) => [['tako', 'タコはち', '8本の 足で ことばを 8こ にぎってたら、ぜんぶ わすれちゃった！'], ['@in', 'megane'], ['megane', 'メガネザル', 'たおして、ことばを はなしてもらおう。']]],
   [(a, lp, C, n) => [['same', 'サメ', 'また 来たのか。…おれの 船、こんども のっていくんだろ？'], ['@off', 'same'], [null, '', `コインを ${n}まい もらった！`]],
    (a, lp, C, n) => [['hitode', 'ヒトデン', 'キラッ！　すなはまで ひろった コイン、あげる！'], [null, '', `コインを ${n}まい もらった！`]],
    (a, lp, C, n) => [['kaika', 'かいかむり', '貝の 中で、だれかの ゆめを 見たわ。アイアイが ないていたの。'], [null, '', `コインを ${n}まい もらった！`]]]],
  [[(a, lp, C) => [['ninja', '忍者', `…また 来たな。この 先で ${AREAS[a].bossName}が まっている。`], ['@in', 'tori'], ['tori', 'とり', `こんどの 相手は ${AREAS[a].bossName}か…！`]],
    (a, lp, C) => [['yoroi', 'からっぽヨロイ', 'ガシャン…　中に だれも いないのに、ことばだけ おぼえてる…'], ['@in', 'megane'], ['megane', 'メガネザル', 'この 城にも、くりかえしの きおくが のこってるんだ。']],
    (a, lp, C) => [['koakuma', 'こあくまン', `アイアイさまは さいきん、${LN}の 本を こっそり 読んでるんだって！`], ['@in', 'tori'], ['tori', 'とり', 'えっ、アイアイが？']]],
   [(a, lp, C, n) => [['@on', 'aiai', 230, { a: .6 }], ['aiai', 'まおうアイアイ', '…カエル。なぜだ。おまえの かおを 見ると、むねが いたい。'], ['@fade', 'aiai', 600, 0], [null, '', `コインを ${n}まい ひろった！`]],
    (a, lp, C, n) => [['rousoku', 'ゆらろうそく', 'ゆらゆら…　この あかりで、おくの へやまで てらしてあげる。'], [null, '', `コインを ${n}まい もらった！`]],
    (a, lp, C, n) => [['@stone', { n: 5, col: colOf(lp)[1], x: 200, y: 56 }], [null, '', `あつめた ${C}いろの かけらが ひかっている。あと 1つだ！`], ['@stoneoff'], [null, '', `コインを ${n}まい ひろった！`]]]]
];
const BOSS_END2 = {
  saboten: ['うう…　なんだか 前にも まけた 気が する…', 'トゲトゲ…　かけらは かえすよ。', 'つぎは まけないぞ…　たぶん。'],
  tamarin: ['ひげより りっぱな ことば…　また 見せられたな。', 'この かけらは、ひげには にあわなかったか…', 'おぼえておれ、カエル…'],
  wani: ['ガブ…　また まけた…', 'ことばは やっぱり 食べものじゃ なかった…', 'おなかが すいた…'],
  kumaki: ['…はっ！　また こおってたのか、おれ！', 'ありがとな、カエル。また 屋台に 来いよ！', 'あったけえ…　ことばって あったけえな。'],
  same: ['まけたよ。船に のりな。', 'また おまえか。…まあ いい、城まで つれてってやる。', 'ふん、つよく なったな。']
};
// 石が あふれて 時間が まきもどる（城を クリアした あと、つぎの エリアが あるとき）
const rewindLines = lp => { const [C, hex] = colOf(lp); return [
  ['@stone', { n: 6, col: hex }],
  [null, '', `ことばの石に ${C}いろの ひかりが ともった。…でも、ほかの 色は まだ ねむっている。`],
  ['@shake', 18], [null, 'ことばの石', '…まだ たりない…　もっと ふかい ことばを…'],
  lp === 1 ? ['aiai', 'アイアイ', 'いけない！　石の 力が あふれる…！'] : ['aiai', 'アイアイ', V(['石が また あふれる…！　カエル、たのむ…！', 'わたしも、つぎは おぼえていたい…！', 'まだ…たりないのか…！'], lp)],
  ['@white', 1000],
  [null, '', 'あふれた ひかりが 国じゅうを つつみ、時間が まきもどっていく…'],
  lp === 1 ? ['megane', 'メガネザル', 'カエル！　おぼえた ことばは きえないよ！　わすれないで…！'] : ['megane', 'メガネザル', V(['また まきもどる…！　でも、もう こわくない！', 'つぎの 色を あつめに いこう！', 'カエル、つぎの 朝で 会おうね！'], lp)],
  ['@title', `${lp + 1}しゅうめへ`]]; };
const finalLines = () => [
  ['@stone', { n: 6, rainbow: true }],
  [null, '', 'さいごの ことばが 石に もどった。'],
  [null, '', 'ことばの石が にじいろに かがやいた！　もう 時間は まきもどらない。'],
  ['@in', 'megane'], ['@in', 'tori'],
  ['aiai', 'アイアイ', `ありがとう、カエル。わたしも ${LN}を まなびつづけるよ。`],
  ['megane', 'メガネザル', 'この 国の ことば、ぜんぶ カエルの なかまに なったね！'],
  ['tori', 'とり', 'おめでとう、カエル！'],
  ['@title', 'ことばの冒険　おしまい'],
  [null, '', 'せかいの石碑で 世界レベルを かえると、べつの ことばで 冒険を つづけられるよ。']];
const moreAreas = a => a + 1 < AREAS.length && stagesIn(a + 1).length > 0;
// ---------- さいごの 城の あと（エピローグ）：時間は もどらない。のこりの ことばを あつめる ----------
const isEpi = a => LAST_CASTLE >= 0 && a > LAST_CASTLE;
const lastCastleEnd = (a, lp, hex) => (lp === 1 ? decorate(CH[5].end.slice(3, -2), '#fff3a0') : [
    ['aiai', 'まおうアイアイ', '…まけたよ、カエル。もう にげない。'],
    ['aiai', 'アイアイ', 'なんども くりかえす うちに わかったんだ。ことばは まちがえながら おぼえる ものだって。'],
    ['@getshard', hex], [null, '', `${colOf(lp)[0]}いろの かけらが 6つ そろった！`]])
  .concat([['@stone', { n: 6, rainbow: true }], [null, '', 'ことばの石が ぜんぶの 色で かがやいた。もう 時間は まきもどらない。']])
  .concat(moreAreas(a) ? [
    ['aiai', 'アイアイ', `わたしも、もう いちど ${LN}を まなぶよ。…ありがとう、カエル。`], ['@stoneoff'],
    [null, '', 'カエルたちは サメの 船で、はじまりの草原へ かえった。'],
    ['@title', 'エピローグ'],
    ['megane', 'メガネザル', '…あれ？　石の すみっこが、まだ すこし くもってる。'],
    ['tori', 'とり', '草原に、まだ もどってない ことばが のこってるみたい！'],
    ['megane', 'メガネザル', 'もう 時間は もどらない。のこりの ことばを ゆっくり あつめよう！']] : []);
const EPI_IN = [
  a => [['@title', AREAS[a].name], [null, '', 'はじまりの草原。もう 時間は まきもどらない。'], ['mogura', 'もぐら', 'カエル、おかえり！　でも 畑に、まだ 読めない ことばが すこし あるんだ。'], ['@off', 'mogura'], ['@in', 'megane'], ['megane', 'メガネザル', 'のこりの ことばを あつめよう。草むらにも かくれてるよ。']],
  a => [['@title', AREAS[a].name], [null, '', 'ささやきの森。木が「ありがとう」と ささやいた。'], ['@in', 'tori'], ['tori', 'とり', 'でも、まだ ささやけない ことばが あるみたい。']],
  a => [['@title', AREAS[a].name], [null, '', 'こだまの洞窟。声は もどったけれど、ところどころ こだまが ぬけている。'], ['@in', 'megane'], ['megane', 'メガネザル', 'ぬけた ことばを うめていこう。']],
  a => [['@title', AREAS[a].name], [null, '', 'こおりの山。くまきの 屋台から いい においが する。'], ['kumaki', 'くまき', 'おう、カエル！　メニューの 字が まだ いくつか きえてるんだ。たのむよ！'], ['@off', 'kumaki']],
  a => [['@title', AREAS[a].name], [null, '', 'さざなみの海辺。波の 上で、のこりの ことばが きらきら ゆれている。'], ['@in', 'tori'], ['tori', 'とり', 'あと すこしで ぜんぶ そろうね！']]
];
const EPI_MID = [
  [n => [['tanpopo', 'わたぽぽ', 'ふわ～。わたげに のこってた ことば、見つけたよ！'], ['@in', 'megane'], ['megane', 'メガネザル', '草むらの まものも、ことばを もってるね。']],
   n => [['inu', 'いぬ', '宿屋は いつでも あいてるよ。これ、おうえんの きもち！'], [null, '', `コインを ${n}まい もらった！`]]],
  [n => [['yonin', 'イチ・ニッ・サン・シー', 'イチ「もう」ニッ「まよわせ」サン「ないよ」シー「たぶん！」']],
   n => [['tamarin', 'エンペラータマリン', 'ふむ。ひげの 手入れより、ことばの 手入れだな。これを やろう。'], [null, '', `コインを ${n}まい もらった！`]]],
  [n => [['karasu', 'からす', 'カァ…　うばった 声、ほんとに ぜんぶ かえしたかな…'], ['@in', 'tori'], ['tori', 'とり', 'のこりは ぼくたちが さがすよ！']],
   n => [['wani', 'ワニ', 'ガブ…　こんどは ことばを 食べないで、おぼえてるんだ。'], [null, '', `コインを ${n}まい もらった！`]]],
  [n => [['shiro', 'しろい3人', 'あったかい ことばの おかげで、山も すこし あったかいわ。']],
   n => [['kumaki', 'くまき', '屋台の メニュー、あと すこしで ぜんぶ 読めるぞ！　これ、おれい！'], [null, '', `コインを ${n}まい もらった！`]]],
  [n => [['kani', 'かに', 'チョキ！　すなはまに ことばが うちあげられてたよ。']],
   n => [['same', 'サメ', '城まで のせる ひつようは もう ないな。…かわりに これ やるよ。'], [null, '', `コインを ${n}まい もらった！`]]]
];
const epiEnd = a => { const B = AREAS[a].boss; return [[B, AREAS[a].bossName, V(BOSS_END2[B] || ['まいった…'], loopOf(a))], ['@getshard', '#ffffff'],
  [null, '', `${AREAS[a].name}の のこりの ことばが 石に もどった！`], ['megane', 'メガネザル', moreAreas(a) ? 'つぎの エリアにも、まだ のこってるよ。' : 'これで ぜんぶ…かな？']]; };
// 1しゅうめの 城が さいごの 城（単語の 少ない 級）のときは、ドラゴンの かわりに アイアイ
const bossFix = (lines, a) => AREAS[a].boss === 'b_dragon' ? lines : lines.map(l => l[0] === 'b_dragon' ? ['aiai', 'まおうアイアイ', 'よく 来たな、カエル。わたしは 城の おくで まっている。'] : typeof l[2] === 'string' ? [l[0], l[1], l[2].replace('ほのおドラゴンが まっている。ことばを もやされるな。', `${AREAS[a].bossName}が まっている。`)] : l).map(l => l[1] === '@off' ? l : l).map(l => l[0] === '@off' && l[1] === 'b_dragon' ? ['@off', 'aiai'] : l);
function introMovie(a) {
  const lp = loopOf(a), th = AREAS[a].th;
  if (isEpi(a)) return EPI_IN[th] ? EPI_IN[th](a) : null;
  if (lp === 1) return th === 5 ? bossFix(INTRO1[5], a) : INTRO1[th];
  return INTRO2[th](a, lp, colOf(lp)[0]);
}
function endMovie(a) {
  const lp = loopOf(a), th = AREAS[a].th, [C, hex] = colOf(lp), more = moreAreas(a);
  if (isEpi(a)) return epiEnd(a);
  if (a === LAST_CASTLE) return lastCastleEnd(a, lp, hex);
  if (lp === 1) {
    if (th !== 5) return decorate(CH[th].end, '#fff3a0');
    return decorate(CH[5].end.slice(0, -2), '#fff3a0').concat(more ? rewindLines(1) : []);
  }
  if (th !== 5) {
    const B = AREAS[a].boss;
    return [[B, AREAS[a].bossName, V(BOSS_END2[B] || ['まいった…'], lp)], ['@getshard', hex],
      [null, '', `${C}いろの かけら（${th + 1}つめ）を 取りもどした！`],
      ['megane', 'メガネザル', th === 4 ? 'のこりは 城の 1つだけ！' : `のこりは ${5 - th}つ！`]];
  }
  const self = AREAS[a].boss === 'aiai';
  return [...(self ? [['aiai', 'まおうアイアイ', AIAI_LP[lp] || V(AIAI_LPX, lp)]] : [['@flash'], [null, '', 'そのとき、城の おくから まおうアイアイが あらわれた！'], ['aiai', 'まおうアイアイ', AIAI_LP[lp] || V(AIAI_LPX, lp)]]),
    ['@getshard', hex], [null, '', `${C}いろの かけらが 6つ そろった！`],
    ...(more ? rewindLines(lp) : [])];
}
// 2ステージめ（pos 1）・4ステージめ（pos 3）の あと
function midEvent(a, pos) {
  const k = pos === 1 ? 0 : pos === 3 ? 1 : -1; if (k < 0) return null;
  const lp = loopOf(a), th = AREAS[a].th;
  if (isEpi(a)) { const n = 15 + lp * 5, f = (EPI_MID[th] || [])[k]; return f ? { l: f(n), g: k === 1 ? { coins: n } : null } : null; }
  if (lp === 1) { const e = MID1[th][k]; return { l: th === 5 ? bossFix(e.l, a) : e.l, g: e.g }; }
  const n = 15 + lp * 5, f = V(MID2[th][k], lp + th); // テーマごとに ずらして、同じ周でも ばらばらに
  return { l: f(a, lp, colOf(lp)[0], n), g: k === 1 ? { coins: n } : null };
}
async function giveReward(g) {
  if (!g) return; me.items = me.items || {};
  if (g.yaku) me.items.yaku = (me.items.yaku || 0) + g.yaku;
  if (g.ishi) me.items.ishi = (me.items.ishi || 0) + g.ishi;
  if (g.coins) me.coins = (me.coins || 0) + g.coins;
  store(); hud(); sfx('card');
}
// エリアに はじめて 来たとき
async function storyIntro() {
  if (ST().intro[area] || !stagesIn(area).length) return false;
  const sc = introMovie(area); if (!sc) return false;
  ST().intro[area] = 1; store();
  await movie(sc);
  renderMap(); return true;
}
// エリアの ボスを はじめて たおしたとき
async function storyEnd() {
  if (ST().end[area] || stagesIn(area).at(-1) !== stage) return;
  const sc = endMovie(area); if (!sc) return;
  ST().end[area] = 1; store();
  await movie(sc);
  scene = 'battle'; foe.vis = false;
}
// とちゅうの イベント（ステージを クリアした あと）
async function storyMid() {
  const key = area + '-' + stagePos, ev = midEvent(area, stagePos);
  if (!ev || ST().ev[key]) return false;
  ST().ev[key] = 1; store();
  await movie(ev.l); await giveReward(ev.g);
  scene = 'battle'; foe.vis = false; return true;
}
// さいごの ステージを クリアしたとき（エンディング）
async function storyFinal() {
  if (ST().fin || stage !== STAGES.length - 1) return;
  ST().fin = 1; store();
  await movie(finalLines());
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
  const ok = await quizWord(reviewPick(pool.length ? pool : STAGES[S0]), 0);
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
const npcAt = (x, y) => scene === 'guildin' ? (guildF(x, y) || {}).k : scene === 'town' ? (townF(x, y) || {}).k : Object.keys(NPCPOS[area] || {}).find(id => npcHere(id) && NPCPOS[area][id][0] === x && NPCPOS[area][id][1] === y);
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
  { spr: 't_hari', nm: 'ハリネズミ', ev: 'lost', hi: 'きょろきょろ なにかを さがしている。' },
  { spr: 't_pug', nm: 'パグ', ev: 'riddle', hi: 'しっぽを ふって まっている。' },
  { spr: 't_pen', nm: 'ものしりペンギン', ev: 'scholar', hi: 'むずかしい かおで 考えごとを している。' },
  { spr: 't_hamu', nm: 'ハムスター', ev: 'lost', hi: 'ほっぺを ふくらませて こまっている。' }
];
const FOLK_COL = ['#ffd6a5', '#caffbf', '#9bf6ff', '#bdb2ff', '#ffc6ff', '#fdffb6', '#ffadad'];
// まめの 形の からだ＋役の 小物（ユーザーの 絵ではない、コードで かく 汎用キャラ）
function folkArt(x, k, body) {
  const S = (p, col, o = .6, lw = .9) => toonShape(x, p, col, o, lw), dk = shade(body, -46), li = shade(body, 22), R = rng(k.length * 37 + 3);
  const stick = (w, col, ...p) => { LINE(x, INK, w + 1, ...p); LINE(x, col, w, ...p); };
  x.save(); if (k === 'kodomo') { x.translate(11, 25); x.scale(.86, .86); x.translate(-11, -25); }
  // うしろの もちもの
  if (k === 'shounin') { S(rrP(.8, 9.6, 9.6, 12.4, 2.6), '#a0612b'); S(rrP(.8, 9.6, 9.6, 4.6, 1.8), '#c07c3e', 0, .7); LINE(x, '#6b3c18', .4, 2, 17, 5, 17); S(rrP(2.6, 13, 1.8, 2.2, .4), '#ffd23f', 0, .5); S(rrP(.2, 6.8, 9.8, 3.2, 1.6), '#7fb8ff', 0, .8); for (const o of [2.4, 7]) LINE(x, '#3f74b8', .6, o, 7.2, o, 9.6); }
  if (k === 'obaa') { x.lineCap = 'round'; for (const [c, w] of [[INK, 2], ['#a0612b', 1.1]]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(19, 25); x.lineTo(19, 13); x.quadraticCurveTo(19, 10.4, 16.8, 11); x.stroke(); } x.lineCap = 'butt'; }
  if (k === 'tabibito') { stick(1.1, '#c48a52', 19.4, 25.4, 20, 8); LINE(x, '#7d4c24', .35, 19.6, 21, 19.8, 14); S(P(c => { c.moveTo(20, 8); c.quadraticCurveTo(23.4, 8.4, 22.6, 12); c.quadraticCurveTo(20, 13.4, 18.4, 11.4); c.closePath(); }), '#f0c070', 0, .7); DOT(x, 21, 10.6, .5, '#c0392b'); }
  if (k === 'kodomo') { x.strokeStyle = INK; x.lineWidth = .5; x.beginPath(); x.moveTo(17, 18.6); x.quadraticCurveTo(20.6, 13, 19, 8); x.stroke(); S(P(c => c.ellipse(19, 4.4, 3.2, 3.8, 0, 0, 7)), '#ff6b8a', 0, .9); S(POLY(18.2, 9, 19, 7.8, 19.8, 9), '#ff6b8a', 0, .5); ELL(x, 17.9, 3, .8, 1.3, '#ffffffcc', .4); }
  // くつ
  for (const o of [8.2, 13.8]) { S(P(c => c.ellipse(o, 24.6, 2.6, 1.5, 0, 0, 7)), { kodomo: '#e8505b', gakusha: '#5a4636', obaa: '#9b6fc4', shounin: '#7a4a26', gakushi: '#4f86d0', tabibito: '#7a4a26' }[k] || dk, .3, .8); LINE(x, '#ffffff88', .5, o - 1.2, 23.9, o + .4, 23.7); }
  // からだ（丸い 形は そのまま、光と かげ・ふくの がら）
  const B = P(c => c.ellipse(11, 17.5, 6.8, 7.1, 0, 0, 7)); S(B, body, .8, 1.1);
  x.save(); B(x); x.clip(); ELL(x, 13, 20, 7, 7.6, dk + '30'); ELL(x, 10, 16.4, 6.2, 6.6, body); ELL(x, 8.4, 13, 3.4, 2, li);
  const cloth = (y, col) => { x.fillStyle = col; x.beginPath(); x.moveTo(3, y); x.quadraticCurveTo(11, y + 2.6, 19, y); x.lineTo(19, 26); x.lineTo(3, 26); x.closePath(); x.fill(); x.strokeStyle = INK; x.lineWidth = .7; x.beginPath(); x.moveTo(3, y); x.quadraticCurveTo(11, y + 2.6, 19, y); x.stroke(); };
  if (k === 'kodomo') { cloth(19.4, '#4fa3e8'); for (let i = 0; i < 3; i++) { x.strokeStyle = '#fff'; x.lineWidth = .8; x.beginPath(); x.moveTo(3, 21 + i * 1.7); x.quadraticCurveTo(11, 23.6 + i * 1.7, 19, 21 + i * 1.7); x.stroke(); } }
  if (k === 'gakusha') { cloth(19.6, '#6b7fb0'); x.fillStyle = '#fff'; POLY(8.6, 20.6, 11, 26, 13.4, 20.6)(x); x.fill(); S(POLY(10.3, 21.4, 11.7, 21.4, 12, 24.6, 11, 25.4, 10, 24.6), '#e8505b', 0, .4); }
  if (k === 'obaa') { cloth(19.2, '#9b6fc4'); for (let i = 0; i < 9; i++) { const a = 4.6 + R() * 13, b = 21.4 + R() * 3; for (let j = 0; j < 4; j++) DOT(x, a + Math.cos(j * 1.57) * .5, b + Math.sin(j * 1.57) * .5, .35, '#ffd9ec'); DOT(x, a, b, .3, '#ffd23f'); } }
  if (k === 'shounin') { cloth(19.4, '#e0a05c'); x.fillStyle = '#fff3d6'; x.beginPath(); x.roundRect(7.4, 20.4, 7.2, 6, 1); x.fill(); x.strokeStyle = INK; x.lineWidth = .5; x.stroke(); x.strokeRect(9, 22.4, 4, 2); }
  if (k === 'gakushi') { cloth(19.4, '#5a4a9a'); for (let i = 0; i < 6; i++) { DOT(x, 5 + i * 2.4, 21.6 + (i % 2) * 1.8, .45, '#ffd23f'); } }
  if (k === 'tabibito') { cloth(19.8, '#5f8f5a'); LINE(x, '#7a4a26', 1.4, 4, 22.8, 18, 22.8); S(rrP(10, 21.9, 2, 1.9, .3), '#ffd23f', 0, .4); LINE(x, '#7a4a26', 1.1, 5, 19, 14, 23); }
  x.restore(); B(x); x.strokeStyle = INK; x.lineWidth = 1.1; x.stroke();
  // 小さな 手
  for (const o of [4.6, 17.4]) S(P(c => c.ellipse(o, 19.6, 1.5, 1.7, 0, 0, 7)), body, 0, .8);
  if (k === 'tabibito') { S(P(c => { c.moveTo(4.8, 18.4); c.quadraticCurveTo(11, 21.8, 17.2, 18.4); c.lineTo(17, 20.2); c.quadraticCurveTo(11, 23.4, 5, 20.2); c.closePath(); }), '#e8505b', 0, .8); S(POLY(6.2, 20.4, 8.4, 21.2, 7.4, 24.4, 5.2, 23.6), '#e8505b', 0, .7); LINE(x, '#ff9a9f', .5, 7, 20.2, 13, 21); }
  // かお：目の 光・まつげ・ほっぺ
  for (const o of [8.7, 13.3]) { if (k === 'obaa') { x.strokeStyle = INK; x.lineWidth = .8; x.lineCap = 'round'; x.beginPath(); x.arc(o, 16.8, 1.1, Math.PI + .3, -.3); x.stroke(); x.lineCap = 'butt'; } else { ELL(x, o, 16, .95, 1.2, INK); DOT(x, o - .3, 15.5, .4, '#fff'); DOT(x, o + .3, 16.5, .2, '#fff'); } }
  for (const o of [6.8, 15.2]) { ELL(x, o, 18, 1.4, .85, '#ff8fa388'); for (const d of [-.4, .4]) LINE(x, '#ff6f8a', .25, o + d, 17.7, o + d - .2, 18.3); }
  if (k === 'kodomo' || k === 'gakushi') { x.fillStyle = '#8f2438'; x.beginPath(); x.arc(11, 17.5, 1.2, 0, Math.PI); x.closePath(); x.fill(); x.strokeStyle = INK; x.lineWidth = .5; x.stroke(); ELL(x, 11, 18.3, .6, .3, '#ff8fa3'); } else { x.strokeStyle = INK; x.lineWidth = .6; x.lineCap = 'round'; x.beginPath(); x.arc(11, 17.4, 1.1, .3, Math.PI - .3); x.stroke(); x.lineCap = 'butt'; }
  // 役の 小物
  if (k === 'gakusha') { for (const o of [8.7, 13.3]) { DOT(x, o, 16, 2.1, '#dff3ff55'); x.strokeStyle = INK; x.lineWidth = .7; x.beginPath(); x.arc(o, 16, 2.1, 0, 7); x.stroke(); LINE(x, '#ffffffcc', .4, o - 1.2, 15.4, o - .5, 14.6); } LINE(x, INK, .6, 10.8, 15.8, 11.2, 15.8); S(POLY(4.4, 9.6, 11, 6.6, 17.6, 9.6, 11, 12.4), '#3f4a7a', 0, .8); S(P(c => { c.moveTo(7.2, 11); c.quadraticCurveTo(11, 14, 14.8, 11); c.lineTo(14.8, 12.6); c.quadraticCurveTo(11, 14.8, 7.2, 12.6); c.closePath(); }), '#333d68', 0, .7); LINE(x, '#ffd23f', .6, 11, 9.5, 17, 10.2, 17, 13.4); DOT(x, 17, 13.8, .7, '#ffd23f'); S(rrP(14.4, 18.8, 6.4, 5.8, .8), '#4fa3e8', 0, .8); x.fillStyle = '#fff'; x.fillRect(15.6, 23.2, 4.8, .8); LINE(x, '#ffd23f', .5, 16.4, 20.4, 19.4, 20.4); LINE(x, '#ffd23f', .4, 17, 21.6, 18.8, 21.6); }
  if (k === 'obaa') { S(P(c => { c.moveTo(4.8, 14.6); c.quadraticCurveTo(4.6, 9, 11, 9); c.quadraticCurveTo(17.4, 9, 17.2, 14.6); c.quadraticCurveTo(14.6, 11.4, 11, 11.8); c.quadraticCurveTo(7.4, 11.4, 4.8, 14.6); }), '#e4dfee', 0, .8); S(circleP(11, 7.6, 2.9), '#e4dfee', 0, .9); for (const r of [.9, 1.8]) { x.strokeStyle = '#b3aac6'; x.lineWidth = .4; x.beginPath(); x.arc(11, 7.6, r, .4, 5); x.stroke(); } for (const p of [[7, 11.8, 8.4, 10], [14, 10.2, 15.4, 11.8]]) LINE(x, '#b3aac6', .4, ...p); LINE(x, '#e8505b', 1, 8, 5.4, 14, 8.4); DOT(x, 14.4, 8.6, 1, '#ffd23f'); }
  if (k === 'kodomo') { const C = P(c => { c.moveTo(4.4, 13); c.quadraticCurveTo(5, 5.6, 11, 5.6); c.quadraticCurveTo(17, 5.6, 17.6, 13); c.closePath(); }); S(C, '#e8505b', 0, .9); x.save(); C(x); x.clip(); x.fillStyle = '#ffd23f'; POLY(9, 5, 13, 5, 14.4, 13.4, 7.6, 13.4)(x); x.fill(); ELL(x, 7, 8, 1.2, 2.2, '#ffffff55', .5); x.restore(); C(x); x.strokeStyle = INK; x.lineWidth = .9; x.stroke(); S(P(c => c.ellipse(13.6, 12.8, 6, 1.3, 0, 0, 7)), '#c0392b', 0, .8); DOT(x, 11, 5.4, 1, '#fff'); for (const o of [5.2, 6.6]) LINE(x, '#6b3c18', .9, o, 13.2, o - .3, 14.8); }
  if (k === 'shounin') { S(P(c => { c.moveTo(4.6, 12.8); c.quadraticCurveTo(4, 6, 11, 5.8); c.quadraticCurveTo(18, 6, 17.4, 12.8); c.quadraticCurveTo(11, 10, 4.6, 12.8); }), '#6ab04c', 0, .9); for (const p of [[6.4, 10.6, 10, 6.4], [9.6, 10.4, 12, 6], [13, 10.6, 14.6, 7]]) LINE(x, '#3f7a30', .5, ...p); LINE(x, '#b4e08a', .5, 6, 9.4, 8, 7.2); S(circleP(11, 9, 1.4), '#ff5a7a', 0, .6); DOT(x, 10.6, 8.6, .4, '#fff'); x.strokeStyle = '#5a3a20'; x.lineWidth = .9; x.lineCap = 'round'; for (const m of [-1, 1]) { x.beginPath(); x.moveTo(11, 17.4); x.quadraticCurveTo(11 + m * 1.6, 16.4, 11 + m * 2.6, 17.4); x.stroke(); } x.lineCap = 'butt'; S(P(c => { c.moveTo(16.6, 19.6); c.quadraticCurveTo(14.8, 24, 17.8, 24); c.quadraticCurveTo(20.8, 24, 19, 19.6); c.closePath(); }), '#ffd98a', 0, .7); LINE(x, '#a0612b', .7, 16.6, 20, 19, 20); DOT(x, 17.8, 22.2, .8, '#c98a2c'); }
  if (k === 'gakushi') { S(P(c => { c.moveTo(3.4, 12.6); c.quadraticCurveTo(6, 5.6, 12, 6); c.quadraticCurveTo(18, 6.6, 18.6, 12.6); c.quadraticCurveTo(11, 10.4, 3.4, 12.6); }), '#9b6fc4', 0, .9); LINE(x, '#c9a6ff', .6, 6, 10, 9, 7.6); S(P(c => { c.moveTo(3.4, 12.6); c.quadraticCurveTo(11, 10, 18.6, 12.6); c.lineTo(18.2, 13.6); c.quadraticCurveTo(11, 11.4, 3.8, 13.6); c.closePath(); }), '#ffd23f', 0, .6); S(P(c => { c.moveTo(13.6, 9.6); c.quadraticCurveTo(19, 7, 21.4, 1.4); c.quadraticCurveTo(14.6, 2.6, 13.6, 9.6); }), '#ff8f5a', 0, .7); LINE(x, '#fff', .4, 14.4, 8.8, 19.6, 3); stick(1, '#8a5228', 16.6, 20.4, 21.6, 14.4); S(P(c => c.ellipse(15.4, 21.4, 3.6, 2.8, -.6, 0, 7)), '#f0a050', 0, .8); DOT(x, 15.2, 21.4, 1, '#5a2f14'); LINE(x, '#fff', .3, 14, 22.6, 21, 14.8); LINE(x, '#ffd9a0', .5, 13, 21, 14.4, 19.8); for (const o of [0, 1.2]) DOT(x, 20.6 + o, 14.2 + o, .4, '#ffd23f'); }
  if (k === 'tabibito') { S(P(c => c.ellipse(11, 12, 9.4, 2.3, 0, 0, 7)), '#b5713a', 0, .9); LINE(x, '#e0a870', .5, 4, 11.4, 8, 10.6); S(P(c => { c.moveTo(6.2, 11.8); c.quadraticCurveTo(6.6, 5, 9.4, 5.2); c.quadraticCurveTo(11, 6.4, 12.8, 5.2); c.quadraticCurveTo(15.4, 5, 15.8, 11.8); c.quadraticCurveTo(11, 13.2, 6.2, 11.8); }), '#c98a52', 0, .9); LINE(x, '#7a3a20', 1.3, 6.6, 10.6, 11, 11.4, 15.4, 10.6); S(P(c => { c.moveTo(14.4, 10.6); c.quadraticCurveTo(18.6, 7, 17.6, 3); c.quadraticCurveTo(13.8, 5.4, 14.4, 10.6); }), '#7dd3a0', 0, .6); LINE(x, '#fff', .35, 14.8, 9.6, 17, 4.6); }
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
  const pool = playPool(a), w = reviewPick(pool.length ? pool : STAGES[S0]);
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
  const pool = playPool(a), w = reviewPick(pool.length ? pool : STAGES[S0]);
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
  for (const o of [1.2, 11.7]) for (let k = 0; k < 4; k++) { LINE(cx, '#7a6a9e', .4, x + o, y + k * 4, x + o + 3, y + k * 4); LINE(cx, '#e0d8f4', .4, x + o + .3, y + k * 4 + .8, x + o + 1.6, y + k * 4 + .8); }
  toonShape(cx, rrP(x - .5, y - 6, 17, 4, 1.5), '#8a7bb0', .8, .9); for (const o of [2, 6, 10, 14]) LINE(cx, '#5f5288', .4, x + o, y - 5.4, x + o, y - 2.6); for (const [u, v] of [[.6, -2], [1.6, 1], [.8, 4], [14.8, -1.6], [14, 2]]) ELL(cx, x + u, y + v, 1.3, .8, '#4fa85a', u);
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
  const r = await encounter(pick(STAGES[S0]), 0, 1, true);
  if (r === false) { hearts = MAXH; mp = MAXM; }
  // 3. そのほか
  await cutscene([U(r === true ? 'やったね！　たおした まものは カードに なるよ。' : 'だいじょうぶ、何度でも ちょうせん できるよ。'),
    U('ボスには、例文の 空欄に 合う カードを 出して たたかう。まものの ことばを おぼえておこう。'),
    U('HPが へると、わたしが MPを つかって じどうで かいふく するよ。まちがえた あとは、なかまが ヒントを くれることも。'),
    U('けいけんちが たまると レベルアップ。村の 店で ぶきや ぼうぐも 買えるよ。'),
    U('村には 宿屋・店・図書館・かじや・ギルドが あるよ。ギルドでは なかまの へんせいや ミッション・おつかいが できるよ。'),
    U('マップで「！」が 出ている 人には 話しかけてね。ストーリーが すすむよ。'),
    U(again ? 'あそびかたは いつでも 村で 見られるよ。' : 'あそびかたは 村で もう一度 見られるよ。さあ、出発だ！')]);
  ST().tut = 1; store();
}
async function prologue() {
  ST().tut = 1; store();
  msgEl.innerHTML = 'はじめての ぼうけん！<span class="tr">プロローグ（お話）と チュートリアル（あそびかた）を 見ますか？</span>';
  const k = await buttons(['見る', 'スキップする']);
  ST().intro[0] = 1; store();
  if (k === 0) { await movie(INTRO1[0]); await tutorial(); }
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
  const ss = stagesIn(a); let p = ss.filter(s => s <= maxOpen()).flatMap(SW);
  if (p.length < minN) p = ss.flatMap(SW);
  if (p.length < minN) p = STAGES.slice(0, Math.max(maxOpen() + 1, S0 + Math.ceil(minN / PER))).flat();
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
  { id: 'hero', t: 'ことばの勇者', acc: 'crown', need: 'まおうの城で 物語を おえる', ok: () => !!(me.story && me.story.end && me.story.end[5]) }
];
const curTitle = () => TITLES.find(x => x.id === me.title && x.ok()) || TITLES[0];
function checkTitles() {
  me.titles = me.titles || {};
  for (const x of TITLES) if (x.id !== 'new' && x.ok() && !me.titles[x.id]) { me.titles[x.id] = 1; toast(`称号「${x.t}」を 手に入れた！　へやの「きがえ」で つけられるよ`); }
  store();
}
let accDebug = null; // 確認用（localhost の wqV.acc）
function drawAcc(x, top, u) {
  const co = me.cos && COSTUME.find(c => c.id === me.cos && (me.cos_have || {})[c.id]), a = accDebug || (co ? co.acc : curTitle().acc); if (!a) return;
  // 背景・キャラと 同じ タッチ（ふち線・ずらし影・グラデーション・ハイライト・質感）で かく。単位は u（戦闘=2・マップ=1）
  const X = cx; X.save(); X.translate(x, top); X.scale(u, u);
  const T = (path, fill, sh = .45, lw = .5) => toonShape(X, path, fill, sh, lw);
  const L = (col, w, ...p) => LINE(X, col, w, ...p);
  const G = (y0, y1, cols) => VGRAD(X, y0, y1, cols);
  const D = (a0, b0, r, c) => DOT(X, a0, b0, r, c);
  const clip = (path, fn) => { X.save(); path(X); X.clip(); fn(); X.restore(); };
  if (a === 'leaf') {
    L(INK, 1.1, 0, 0, .3, -3, -.6, -5); L('#5a3a1e', .55, 0, 0, .3, -3, -.6, -5);
    const lf = P(x => { x.moveTo(-.6, -5); x.bezierCurveTo(-2, -8.6, -6.4, -8.4, -7.6, -6.2); x.bezierCurveTo(-5.6, -4.2, -2.6, -3.8, -.6, -5); });
    T(lf, G(-8.5, -4, ['#9af07a', '#5fd35a', '#3c9a3a']));
    clip(lf, () => { L('#2f7a2e', .35, -.6, -5, -4, -6.3, -7.4, -6.3); for (const t of [.25, .45, .65]) { const px = -.6 - 6.8 * t, py = -5 - 1.3 * t; L('#2f7a2e', .25, px, py, px - 1, py - 1.4); L('#2f7a2e', .2, px, py, px - .6, py + .9); } ELL(X, -3.6, -7.4, 1.6, .45, '#ffffff88', -.25); });
    D(-6.6, -7.2, .3, '#ffffffcc');
  }
  if (a === 'ribbon') {
    const col = ['#ff8aa3', '#ff4d6d', '#c9184a'];
    T(P(x => { x.moveTo(-.6, -1.6); x.lineTo(-2.6, 1.8); x.lineTo(-1.8, 1.4); x.lineTo(-1.4, 2.3); x.lineTo(.2, -1.2); x.closePath(); }), '#d6335a');
    T(P(x => { x.moveTo(.6, -1.6); x.lineTo(2.8, 1.8); x.lineTo(2, 1.4); x.lineTo(1.6, 2.3); x.lineTo(-.2, -1.2); x.closePath(); }), '#d6335a');
    const loopL = P(x => { x.moveTo(-.8, -2.4); x.bezierCurveTo(-3, -5.4, -6.2, -4.6, -5.6, -2.4); x.bezierCurveTo(-5.2, -.6, -2.6, -.6, -.8, -1.6); x.closePath(); });
    const loopR = P(x => { x.moveTo(.8, -2.4); x.bezierCurveTo(3, -5.4, 6.2, -4.6, 5.6, -2.4); x.bezierCurveTo(5.2, -.6, 2.6, -.6, .8, -1.6); x.closePath(); });
    T(loopL, G(-5, -.6, col)); T(loopR, G(-5, -.6, col));
    for (const s of [-1, 1]) { L('#a0143c', .3, s * 1.4, -2.1, s * 3.4, -3.2, s * 4.6, -3.3); L('#a0143c', .25, s * 1.4, -1.9, s * 3.6, -1.6); ELL(X, s * 3.6, -3.8, 1, .35, '#ffffffaa', s * .3); D(s * 4.8, -2.4, .18, '#ffd6e0'); D(s * 3, -2.7, .15, '#ffd6e0'); }
    T(rrP(-1.2, -2.9, 2.4, 2, .8), G(-2.9, -.9, ['#ff6f8c', '#c9184a'])); L('#ffffffaa', .3, -.6, -2.4, .4, -2.4);
  }
  if (a === 'hat') {
    const brim = P(x => x.ellipse(0, -1.2, 8, 2, 0, 0, 7));
    T(brim, G(-3.2, .8, ['#f4cf72', '#d9a441', '#a87628']));
    clip(brim, () => { for (let i = -7; i <= 7; i += 1.2) L('#a87628', .18, i, -2.8, i * 1.08, .6); L('#ffffff66', .35, -6, -2.2, 0, -2.9, 6, -2.2); });
    const crown = P(x => { x.moveTo(-4.6, -1.6); x.bezierCurveTo(-4.8, -5.4, -3.6, -7, 0, -7); x.bezierCurveTo(3.6, -7, 4.8, -5.4, 4.6, -1.6); x.quadraticCurveTo(0, -.6, -4.6, -1.6); x.closePath(); });
    T(crown, G(-7, -1.4, ['#ffe08a', '#f0c35a', '#c8962e']));
    clip(crown, () => { L('#b88a2a', .3, 0, -7, 0, -4.6); L('#b88a2a', .22, -2, -6.7, -1.2, -4.8); L('#b88a2a', .22, 2, -6.7, 1.2, -4.8); ELL(X, -2.4, -5.6, .9, 1.4, '#ffffff66', .3); });
    T(P(x => { x.moveTo(-4.7, -3.6); x.quadraticCurveTo(0, -2.6, 4.7, -3.6); x.lineTo(4.65, -2); x.quadraticCurveTo(0, -1, -4.65, -2); x.closePath(); }), G(-3.6, -1, ['#e8505b', '#a52430']), .2, .4);
    for (let i = -4; i <= 4; i += 1) D(i, -2.35 + Math.abs(i) * .02, .12, '#ffd9a0');
    const fe = P(x => { x.moveTo(3.2, -2.8); x.bezierCurveTo(5.6, -5, 7.4, -8.2, 6.4, -9.2); x.bezierCurveTo(5, -8, 3.6, -5.4, 3.2, -2.8); });
    T(fe, G(-9.2, -2.8, ['#7dd3ff', '#2f8fd0', '#1f5a8a']), .3, .4);
    clip(fe, () => { L('#ffffffaa', .25, 3.3, -3, 5.4, -6.4, 6.3, -9); for (let k = 1; k < 6; k++) L('#1f5a8a', .15, 3.5 + k * .5, -3.4 - k, 4.6 + k * .5, -3.6 - k * 1.1); });
  }
  if (a === 'band') {
    const tail1 = P(x => { x.moveTo(5.6, .6); x.bezierCurveTo(7.6, .2, 9, 1.4, 10.4, .6); x.lineTo(10, 2.2); x.bezierCurveTo(8.6, 2.6, 7.4, 1.8, 5.8, 2.6); x.closePath(); });
    const tail2 = P(x => { x.moveTo(5.8, 1.6); x.bezierCurveTo(7.4, 2.8, 8.2, 4.6, 9.8, 4.6); x.lineTo(8.8, 5.8); x.bezierCurveTo(7.2, 5.4, 6.4, 3.8, 5.4, 2.8); x.closePath(); });
    T(tail2, G(1.6, 5.8, ['#4f86ff', '#1c44b8'])); T(tail1, G(.2, 2.6, ['#6a9bff', '#2f6bff']));
    L('#1c3a9a', .22, 6.4, 1.4, 9.6, 1.2); L('#1c3a9a', .22, 6.2, 2.6, 8.6, 4.6);
    const band = P(x => { x.moveTo(-6.6, .4); x.quadraticCurveTo(0, -.8, 6.6, .4); x.lineTo(6.6, 2.6); x.quadraticCurveTo(0, 1.4, -6.6, 2.6); x.closePath(); });
    T(band, G(-.6, 2.6, ['#7aa6ff', '#2f6bff', '#1c44b8']));
    clip(band, () => { for (let i = -6; i <= 6; i += .9) L('#ffffff55', .18, i, .9 - Math.abs(i) * .02, i + .4, 1.1); L('#ffffffaa', .3, -5.6, .5, 0, -.3, 5.6, .5); for (let i = -6; i < 6; i += 1.1) L('#1c3a9a', .18, i, 2.1 - (6 - Math.abs(i)) * .05, i + .6, 2.1 - (6 - Math.abs(i)) * .05); });
    T(circleP(5.9, 1.5, 1.1), G(.4, 2.6, ['#6a9bff', '#1c44b8']), .2, .4); D(5.6, 1.2, .3, '#ffffffaa');
    T(P(x => x.roundRect(-1.4, -.3, 2.8, 2, .5)), G(-.3, 1.7, ['#fff7d6', '#e8d9a0']), .15, .35); L('#e8505b', .4, -.6, .7, .6, .7); L('#e8505b', .4, 0, .1, 0, 1.3);
  }
  if (a === 'star') {
    const st = (r1, r2, cy) => P(x => { for (let i = 0; i < 10; i++) { const r = i % 2 ? r2 : r1, an = -Math.PI / 2 + i * Math.PI / 5; i ? x.lineTo(Math.cos(an) * r, cy + Math.sin(an) * r) : x.moveTo(Math.cos(an) * r, cy + Math.sin(an) * r); } x.closePath(); });
    L(INK, .9, 0, -1.2, .4, .6); L('#c9c4d8', .45, 0, -1.2, .4, .6);
    GLOW(X, 0, -5, 6, '#ffd23f', '55');
    const S = st(4.2, 1.9, -5); T(S, G(-9.2, -1, ['#fff2a8', '#ffd23f', '#f0a020']));
    clip(S, () => { for (let i = 0; i < 5; i++) { const an = -Math.PI / 2 + i * Math.PI * 2 / 5; L('#d98a10', .22, 0, -5, Math.cos(an) * 4.2, -5 + Math.sin(an) * 4.2); } X.fillStyle = '#ffffff55'; X.beginPath(); X.moveTo(0, -5); X.lineTo(0, -9.2); X.lineTo(-1.8, -5.6); X.closePath(); X.fill(); X.beginPath(); X.moveTo(0, -5); X.lineTo(-4, -6.3); X.lineTo(-1.8, -5.6); X.closePath(); X.fill(); });
    T(st(1.5, .7, -5), '#fff7cf', 0, .25);
    const tw = (performance.now() / 500) % 1;
    for (const [sx, sy, k] of [[-5.2, -8, 0], [4.8, -8.6, .33], [5.2, -2.6, .66]]) { const s2 = .5 + Math.sin((tw + k) * Math.PI * 2) * .35; L('#fff7cf', .3, sx - s2 * 1.4, sy, sx + s2 * 1.4, sy); L('#fff7cf', .3, sx, sy - s2 * 1.4, sx, sy + s2 * 1.4); }
  }
  if (a === 'flower') {
    const vine = P(x => { x.moveTo(-6.2, -.6); x.quadraticCurveTo(0, -3.4, 6.2, -.6); x.lineTo(6, .6); x.quadraticCurveTo(0, -2.2, -6, .6); x.closePath(); });
    T(vine, G(-3, .6, ['#8ee07a', '#4fae5c', '#2f7a3a']));
    clip(vine, () => { for (let i = -6; i < 6; i += .8) L('#2f6b2a', .2, i, -1.6 + Math.abs(i) * .12, i + .6, -.6 + Math.abs(i) * .12); });
    const leaf = (lx, ly, r) => { const p = P(x => { x.save(); x.translate(lx, ly); x.rotate(r); x.moveTo(0, 0); x.quadraticCurveTo(1.2, -1.2, 2.6, 0); x.quadraticCurveTo(1.2, 1, 0, 0); x.restore(); }); T(p, '#5fd35a', .2, .35); };
    leaf(-5, -1.2, -2.6); leaf(-2.6, -2.2, -2.2); leaf(2.6, -2.2, -.9); leaf(5, -1.2, -.4); leaf(.6, -2.6, -1.6);
    const fl = (fx0, fy, r, c, c2) => { for (let i = 0; i < 5; i++) { const an = i * Math.PI * 2 / 5 - Math.PI / 2; T(circleP(fx0 + Math.cos(an) * r, fy + Math.sin(an) * r, r * .72), G(fy - r * 2, fy + r, [c2, c]), .15, .35); } T(circleP(fx0, fy, r * .55), G(fy - r, fy + r, ['#fff3a0', '#f0b020']), 0, .3); D(fx0 - r * .2, fy - r * .2, r * .2, '#ffffffcc'); for (let i = 0; i < 5; i++) { const an = i * Math.PI * 2 / 5 - Math.PI / 2 + .6; L(shade(c, -50), .15, fx0 + Math.cos(an) * r * .6, fy + Math.sin(an) * r * .6, fx0 + Math.cos(an) * r * 1.1, fy + Math.sin(an) * r * 1.1); } };
    fl(-4.4, -2.2, 1.1, '#ff7fa8', '#ffd1e0'); fl(0, -3.6, 1.35, '#ffffff', '#ffffff'); fl(4.4, -2.2, 1.1, '#b48cff', '#e6d9ff'); fl(-2, -3.1, .8, '#ffd23f', '#fff3b0'); fl(2.1, -3.1, .8, '#7dd3ff', '#d9f3ff');
  }
  if (a === 'acorn') {
    L(INK, 1.1, 0, -5.6, .6, -7.6); L('#5f3516', .6, 0, -5.6, .6, -7.6);
    T(P(x => { x.moveTo(.6, -7.2); x.quadraticCurveTo(2.6, -8.6, 3.6, -7); x.quadraticCurveTo(2, -6.4, .6, -7.2); }), '#6fcf5a', .2, .35);
    const cap = P(x => { x.moveTo(-5.6, -.8); x.bezierCurveTo(-5.8, -4.8, -3, -6.2, 0, -6.2); x.bezierCurveTo(3, -6.2, 5.8, -4.8, 5.6, -.8); x.quadraticCurveTo(0, .6, -5.6, -.8); x.closePath(); });
    T(cap, G(-6.2, .2, ['#c98a4a', '#8a5228', '#5f3516']));
    clip(cap, () => { for (let r = 0; r < 5; r++) for (let c = -6; c <= 6; c++) { const sx = c * 1.1 + (r % 2) * .55, sy = -5.6 + r * 1.15; X.strokeStyle = '#4a2810'; X.lineWidth = .22; X.beginPath(); X.moveTo(sx - .55, sy); X.quadraticCurveTo(sx, sy + .8, sx + .55, sy); X.stroke(); D(sx, sy + .2, .14, '#d8a066aa'); } ELL(X, -2.4, -4.4, 1.6, .7, '#ffffff44', -.3); });
    L('#3a1e0a', .35, -5.4, -.9, 0, .2, 5.4, -.9);
  }
  if (a === 'lamp') {
    const strap = P(x => { x.moveTo(-6.6, .2); x.quadraticCurveTo(0, -1.4, 6.6, .2); x.lineTo(6.6, 2); x.quadraticCurveTo(0, .4, -6.6, 2); x.closePath(); });
    T(strap, G(-1.4, 2, ['#5a5a70', '#35354a']));
    clip(strap, () => { for (let i = -6; i <= 6; i += .8) L('#24243a', .18, i, -.6, i + .3, 2); L('#8a8aa8aa', .25, -5.6, .2, 0, -.7, 5.6, .2); });
    const t = performance.now(); const fl = .85 + Math.sin(t / 160) * .08;
    X.save(); X.globalAlpha = .28 * fl; X.fillStyle = '#fff3a0'; X.beginPath(); X.moveTo(1.6, -3.6); X.lineTo(12, -7.4); X.lineTo(12, .6); X.lineTo(1.6, -1.2); X.closePath(); X.fill(); X.restore();
    T(rrP(-2.6, -4.2, 5.2, 4.2, 1.2), G(-4.2, 0, ['#8e8ea8', '#55556e', '#35354a']));
    L('#c9c4d8aa', .3, -1.8, -3.6, 1.6, -3.6); D(-1.9, -.8, .22, '#c9c4d8'); D(1.9, -.8, .22, '#c9c4d8');
    GLOW(X, .4, -2.2, 4.2 * fl, '#ffd23f', '99');
    T(circleP(.4, -2.2, 1.55), G(-3.8, -.6, ['#ffffff', '#ffe680', '#f0b020']), 0, .4);
    D(0, -2.7, .5, '#ffffff'); X.strokeStyle = '#d98a10'; X.lineWidth = .18; X.beginPath(); X.arc(.4, -2.2, 1, 0, 7); X.stroke();
  }
  if (a === 'knit') {
    const body = P(x => { x.moveTo(-5.4, -1.4); x.bezierCurveTo(-5.6, -5.6, -2.8, -7.2, 0, -7.2); x.bezierCurveTo(2.8, -7.2, 5.6, -5.6, 5.4, -1.4); x.closePath(); });
    T(body, G(-7.2, -1.4, ['#ff7a82', '#e8505b', '#b8323c']));
    clip(body, () => { for (let r = 0; r < 6; r++) for (let c = -5; c <= 5; c++) { const vx = c * 1.05, vy = -6.8 + r * .95; L('#a8262f', .2, vx - .45, vy, vx, vy + .6, vx + .45, vy); L('#ff9aa0aa', .14, vx - .4, vy - .1, vx, vy + .4); } for (let c = -5; c <= 5; c++) D(c * 1.05 + .5, -3.6, .22, '#ffffff'); ELL(X, -2.6, -5.4, 1.2, .6, '#ffffff44', -.4); });
    const rib = rrP(-5.9, -2.2, 11.8, 2.6, 1);
    T(rib, G(-2.2, .4, ['#ffffff', '#e6e0ef']), .3);
    clip(rib, () => { for (let i = -5.6; i <= 5.6; i += .7) L('#c9c0d8', .22, i, -2, i, .2); });
    const pom = circleP(0, -8, 1.9); T(pom, G(-9.9, -6.1, ['#ffffff', '#ece6f4']), .3);
    for (let k = 0; k < 14; k++) { const an = k / 14 * Math.PI * 2; L('#d8d0e4', .22, Math.cos(an) * 1.1, -8 + Math.sin(an) * 1.1, Math.cos(an) * 1.9, -8 + Math.sin(an) * 1.9); } D(-.6, -8.6, .45, '#ffffff');
  }
  if (a === 'straw') {
    const brim = P(x => x.ellipse(0, -.9, 8.8, 2.3, 0, 0, 7));
    T(brim, G(-3.2, 1.4, ['#f8e2a0', '#e9c46a', '#c89a3c']));
    clip(brim, () => { for (let r = 1; r < 5; r++) { X.strokeStyle = '#b88a2a'; X.lineWidth = .16; X.beginPath(); X.ellipse(0, -.9, 8.8 - r * 1.2, 2.3 - r * .3, 0, 0, 7); X.stroke(); } for (let i = 0; i < 36; i++) { const an = i / 36 * Math.PI * 2; L('#d8b05a', .14, Math.cos(an) * 5, -.9 + Math.sin(an) * 1.3, Math.cos(an) * 8.8, -.9 + Math.sin(an) * 2.3); } L('#ffffff88', .35, -6.8, -2.1, 0, -3, 6.8, -2.1); });
    for (let i = -8; i <= 8; i += 2.2) L('#c89a3c', .22, i, .9 + (8.8 - Math.abs(i)) * .02, i + .3, 1.6);
    const crown = P(x => { x.moveTo(-4.6, -1.4); x.bezierCurveTo(-4.8, -5, -3.4, -5.8, 0, -5.8); x.bezierCurveTo(3.4, -5.8, 4.8, -5, 4.6, -1.4); x.quadraticCurveTo(0, -.4, -4.6, -1.4); x.closePath(); });
    T(crown, G(-5.8, -1, ['#fbe9b0', '#f4d58d', '#d4a84a']));
    clip(crown, () => { for (let r = 0; r < 6; r++) L('#c8983e', .2, -5, -5.4 + r * .8, 0, -5.6 + r * .8 + .3, 5, -5.4 + r * .8); for (let c = -5; c <= 5; c++) for (let r = 0; r < 6; r++) if ((c + r) % 2) L('#fff3cf99', .18, c * .9, -5.2 + r * .8, c * .9 + .5, -5.2 + r * .8); });
    T(P(x => { x.moveTo(-4.7, -3); x.quadraticCurveTo(0, -2.1, 4.7, -3); x.lineTo(4.65, -1.6); x.quadraticCurveTo(0, -.7, -4.65, -1.6); x.closePath(); }), G(-3, -.8, ['#ff6f78', '#c2303b']), .2, .4);
    T(P(x => { x.moveTo(3, -2.3); x.lineTo(5.6, -3.8); x.lineTo(5.4, -1.2); x.closePath(); }), '#e8505b', .2, .35); T(P(x => { x.moveTo(3, -2.3); x.lineTo(5.8, -.4); x.lineTo(3.8, -.3); x.closePath(); }), '#c2303b', .2, .35); T(circleP(3, -2.3, .7), '#ff6f78', .1, .35);
  }
  if (a === 'horn') {
    for (const s of [-1, 1]) {
      const h = P(x => { x.moveTo(s * 3.2, -.6); x.bezierCurveTo(s * 3.4, -3.6, s * 5.4, -5.4, s * 7.6, -8.6); x.bezierCurveTo(s * 7.4, -5.6, s * 7, -2.6, s * 5.8, -.2); x.closePath(); });
      T(h, G(-8.6, 0, ['#c9b0e8', '#8a6aa8', '#4a2c66']));
      clip(h, () => { for (let k = 0; k < 6; k++) { const yy = -1.2 - k * 1.2, xx = s * (3.6 + k * .62); L('#3a2050', .28, xx - s * .3, yy + .5, xx + s * 2.3, yy - .4); L('#e0d0f4aa', .16, xx - s * .2, yy + .15, xx + s * 2, yy - .7); } L('#ffffff88', .35, s * 4, -1.4, s * 5.6, -5, s * 7.2, -8); });
      T(P(x => x.ellipse(s * 4.5, -.4, 1.8, .7, 0, 0, 7)), '#3a2050', .15, .35);
    }
    D(-7.4, -8.2, .25, '#ff4d6d'); D(7.4, -8.2, .25, '#ff4d6d');
  }
  if (a === 'crown') {
    const body = P(x => { x.moveTo(-5.4, 0); x.lineTo(-5.8, -5.2); x.lineTo(-3, -3); x.lineTo(0, -6.8); x.lineTo(3, -3); x.lineTo(5.8, -5.2); x.lineTo(5.4, 0); x.quadraticCurveTo(0, .8, -5.4, 0); x.closePath(); });
    T(body, G(-6.8, .6, ['#fff2a0', '#ffd23f', '#e0a020', '#b87a10']));
    clip(body, () => { X.fillStyle = '#ffffff55'; X.beginPath(); X.moveTo(-5.6, -4.6); X.lineTo(-3.2, -2.6); X.lineTo(-2.6, -1.6); X.lineTo(-5.4, -1.8); X.closePath(); X.fill(); L('#b87a10', .25, -5.5, -1.6, 0, -1, 5.5, -1.6); for (let i = -4.5; i <= 4.5; i += 1.5) D(i, -.55 + Math.abs(i) * -.02, .2, '#fff7cf'); L('#b87a10', .2, -2.4, -2.4, -1.6, -3.4); L('#b87a10', .2, 2.4, -2.4, 1.6, -3.4); });
    for (const [px, py] of [[-5.8, -5.2], [0, -6.8], [5.8, -5.2]]) { T(circleP(px, py - .6, .75), G(py - 1.4, py, ['#ffffff', '#e6e0ef']), .15, .35); D(px - .25, py - .85, .2, '#ffffff'); }
    const gem = (gx, gy, r, c) => { T(P(x => { x.moveTo(gx, gy - r); x.lineTo(gx + r * .8, gy); x.lineTo(gx, gy + r); x.lineTo(gx - r * .8, gy); x.closePath(); }), G(gy - r, gy + r, [shade(c, 60), c, shade(c, -50)]), .1, .3); D(gx - r * .25, gy - r * .35, r * .25, '#ffffffdd'); };
    gem(0, -3.2, 1.2, '#ff4d5e'); gem(-3.4, -1.8, .8, '#3fa0ff'); gem(3.4, -1.8, .8, '#3fd08a');
    const tw = (performance.now() / 700) % 1; if (tw < .3) { const s2 = Math.sin(tw / .3 * Math.PI) * 1.4; L('#ffffff', .3, 2.2 - s2, -4.6, 2.2 + s2, -4.6); L('#ffffff', .3, 2.2, -4.6 - s2, 2.2, -4.6 + s2); }
  }
  X.restore();
}
async function kigae(inRoom) {
  checkTitles();
  msgEl.innerHTML = `いまの 称号：${esc(curTitle().t)}<span class="tr">称号を えらぶと、カエルの 頭の かざりも かわるよ。</span>`;
  const list = TITLES.map(x => x.ok() ? `${esc(x.t)}${x.id === curTitle().id ? '（いま）' : ''}` : `？？？<small class="lvinfo">${esc(x.need)}</small>`);
  const cos = COSTUME.filter(c => (me.cos_have || {})[c.id]);
  const k0 = await buttons(list.concat(cos.map(c => `衣装：${esc(c.j)}${me.cos === c.id ? '（いま）' : ''}`), cos.length ? ['衣装を はずす'] : [], ['もどる']), 'row lvs');
  if (k0 >= TITLES.length && k0 < TITLES.length + cos.length) { me.cos = cos[k0 - TITLES.length].id; store(); sfx('card'); await say(`${esc(cos[k0 - TITLES.length].j)}を つけた！`); await sleep(600); return kigae(inRoom); }
  if (cos.length && k0 === TITLES.length + cos.length) { me.cos = null; store(); sfx('sel'); return kigae(inRoom); }
  const k = k0 >= TITLES.length ? TITLES.length : k0;
  if (k < TITLES.length && TITLES[k].ok()) { me.title = TITLES[k].id; me.cos = null; store(); hud(); sfx('card'); await say(`称号を「${esc(TITLES[k].t)}」に した！`); await sleep(600); return kigae(inRoom); }
  if (k < TITLES.length) { sfx('miss'); return kigae(inRoom); }
  return inRoom ? myRoom() : village();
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
const chestAt = (x, y) => scene === 'town' || scene === 'guildin' ? -1 : (CHESTS[area] || []).findIndex(c => c.x === x && c.y === y);
const chestOpen = (a, i) => !!(me.chest && me.chest[a + '-' + i]);
async function openChest(i) {
  const a = area, c = CHESTS[a][i]; walkQueue = [];
  if (chestOpen(a, i)) { await say('からっぽの 宝箱だ。'); renderMap(true); return; }
  scene = 'map';
  await say(c.hidden ? 'ひみつの 宝箱だ！　ことばの かぎが かかっている。' : '宝箱だ！　ことばの かぎが かかっている。'); await sleep(400);
  const pool = playPool(a);
  const ok = await quizWord(reviewPick(pool.length ? pool : STAGES[S0]), 1);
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
    ELL(cx, x + 5.5, y + 10, 7, 1.8, '#1a103044');
    toonShape(cx, rrP(x, y + 3, 10, 7, .8), open ? '#7d4c24' : '#b06c30', .6, .8); LINE(cx, '#6b3c18', .35, x + 1, y + 6.8, x + 9, y + 6.8);
    if (open) { toonShape(cx, rrP(x, y - 3.4, 10, 4.6, 1.6), '#8f5729', 0, .8); cx.fillStyle = '#1a1006'; cx.fillRect(x + .8, y + 1.4, 8.4, 2.2); }
    else { toonShape(cx, P(c => { c.moveTo(x, y + 4); c.lineTo(x, y + 2); c.quadraticCurveTo(x, y - 1.4, x + 3, y - 1.4); c.lineTo(x + 7, y - 1.4); c.quadraticCurveTo(x + 10, y - 1.4, x + 10, y + 2); c.lineTo(x + 10, y + 4); c.closePath(); }), '#c97f3c', 0, .8); LINE(cx, '#ffffff66', .5, x + 2.6, y - .4, x + 7, y - .4); }
    cx.fillStyle = '#ffd23f'; for (const o of [1.4, 7.4]) cx.fillRect(x + o, open ? y + 3.4 : y - 1, 1.2, open ? 6.2 : 10.6); if (!open) toonShape(cx, rrP(x + 3.8, y + 2.8, 2.4, 3, .6), '#ffd23f', 0, .5);
    if (!open && c.hidden && (t / 500 | 0) % 3 === 0) { LINE(cx, '#fff', .5, x + 8.5, y - 2, x + 8.5, y + 1); LINE(cx, '#fff', .5, x + 7, y - .5, x + 10, y - .5); }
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
      acts.innerHTML = `<div class="spell ko"><span class="lab">${label}</span><div class="slots">${built.map((x, i) => `<button type="button" class="chip ko" data-i="${i}">${esc(x.t)}</button>`).join('') || '<span class="slothint">ここに ならべる（ドラッグで 入れかえ）</span>'}</div></div><div class="tiles">${pool.map((x, k) => `<button type="button" class="tile ko${x.used ? ' used' : ''}" data-k="${k}"${x.used ? ' disabled aria-hidden="true" tabindex="-1"' : ''}>${esc(x.t)}</button>`).join('')}</div><div class="row"><button type="button" id="okR" class="${full ? 'primary' : ''}"${full ? '' : ' disabled'}>けってい</button><button type="button" id="undo"${built.length ? '' : ' disabled'}>ひとつ もどす</button><button type="button" id="hintR"${mp >= 2 && !fx.forget ? '' : ' disabled'}>${fx.forget ? 'ヒントは わすれさせられた' : 'ヒント（MP2）'}</button><button type="button" id="hintT">訳を見る</button>${inFight() ? yakuBtn() : ''}${reorderFlee ? '<button type="button" id="fleeR">ステージから にげる</button>' : ''}</div>`;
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
  await say(`つりざおを かりた！　うきが しずんだら、${me.tts ? '聞こえた' : '出てきた'} ことばの 意味を えらぼう。（やめるまで 何回でも）`);
  let got = 0, coins = 0;
  for (let i = 0; ; i++) {
    fishState.bite = 0; fishState.cast = 0;
    if (await buttons(['つりざおを なげる', i ? 'もう やめる' : 'やめておく']) === 1) break;
    fishState.cast = 1; sfx('hop'); await say(`ぽちゃん！　${i + 1}回目…　しーん…`); await sleep(700 + Math.random() * 900);
    fishState.bite = 1; sfx('appear'); await say('うきが しずんだ！'); await sleep(400);
    const w = reviewPick(pool), ok = await quizWord(w, me.tts ? 2 : 0);
    fishState.bite = 0;
    if (ok) { const big = save.cards[w.w]?.lv === 2 ? 1 : 0, sz = 10 + (Math.random() * 30 | 0) + big * 15, c = 1 + (sz / 20 | 0); got++; coins += c; sfx('card'); await say(`つれた！　${ko(w.w)}（${esc(w.m)}）の さかな　${sz}cm　コイン +${c}`); me.fishBest = Math.max(me.fishBest || 0, sz); }
    else await say('にげられた…');
    await sleep(500);
  }
  const fx1 = got && genLv(thNow()) >= 2 ? 1 : 0; foodAdd('fish', got + fx1); if (got) addGen(1);
  me.coins = (me.coins || 0) + coins; me.cnt.fish = (me.cnt.fish || 0) + got; store(); hud(); sfx('win');
  await say(`${got}ひき つれた！　食材の 魚 +${got + fx1}${fx1 ? '（元気な 村の おまけ）' : ''}　コイン +${coins}　（いちばん 大きいのは ${me.fishBest || 0}cm）`); await buttons(['村にもどる']);
  hero.dx = 0; fishState.cast = 1; return goVil();
}
const fishState = { bite: 0, cast: 1 };
let _pondBg = null; const pondBg = () => {
  const [c, x] = mkHi(W, H), R = rng(41), sh = P(x => { x.moveTo(150, H + 4); x.quadraticCurveTo(138, 160, 154, 146); x.quadraticCurveTo(170, 137, 206, 139); x.quadraticCurveTo(264, 133, W + 6, 138); x.lineTo(W + 6, H + 4); x.closePath(); });
  toonShape(x, sh, '#3f9fdc', 0, 2.6); x.save(); sh(x); x.clip(); x.fillStyle = VGRAD(x, 136, H, ['#7fd0f2', '#3f9fdc', '#2b78bd']); x.fillRect(130, 130, 200, 60); for (let i = 0; i < 40; i++) { const u = 150 + R() * 170, v = 140 + R() * 40; x.strokeStyle = '#ffffff77'; x.lineWidth = .6; x.beginPath(); x.moveTo(u, v); x.quadraticCurveTo(u + 4, v - 1.6, u + 8, v); x.stroke(); }
  for (const [u, v, s] of [[262, 152, 7], [282, 158, 5], [236, 172, 8]]) { ELL(x, u + .8, v + 1, s, s * .4, '#1f5a8a66'); toonShape(x, P(x => { x.moveTo(u, v); x.ellipse(u, v, s, s * .4, 0, .4, 6); x.closePath(); }), '#4fae5c', 0, .7); LINE(x, '#a4e39a', .5, u, v, u - s * .7, v - s * .1); LINE(x, '#a4e39a', .5, u, v, u - s * .2, v - s * .3); if (s > 6) for (const o of [-1.5, 0, 1.5]) toonShape(x, P(x => x.ellipse(u + o - 1, v - 2, 1, 2.2, o * .4, 0, 7)), '#ff9db5', 0, .5); } x.restore();
  for (const [u, v, s] of [[152, 150, 3.4], [148, 162, 4], [164, 141.5, 3], [150, 175, 3.6], [180, 138.6, 2.6]]) { toonShape(x, P(x => x.ellipse(u, v, s * 1.3, s * .85, 0, 0, 7)), '#b0a6bd', .5, .8); ELL(x, u - s * .3, v - s * .3, s * .6, s * .25, '#ffffff77'); }
  for (let i = 0; i < 16; i++) { const u = 292 + R() * 26, h = 14 + R() * 14, d = (R() - .5) * 6; blade(x, u, 146, h, d, '#24532a', 1.9); blade(x, u, 146, h, d, '#5fb35a', 1.1); if (i % 3 === 0) { toonShape(x, rrP(u + d - 1, 146 - h - 4, 2, 6, 1), '#8a5228', 0, .6); } }
  return c;
};
function drawFish(t) {
  const hx = hero.x - 40 + 14, hy = GY - 30, bx = 200, by = 156 + (fishState.bite ? 4 + Math.sin(t / 60) * 2 : Math.sin(t / 400));
  cx.drawImage(_pondBg || (_pondBg = pondBg()), 0, 0);
  for (let i = 0; i < 2; i++) { const u = 176 + ((t / (90 + i * 40) + i * 60) % 120), v = 160 + i * 10 + Math.sin(t / 700 + i) * 2; ELL(cx, u, v, 6, 1.8, '#1f4f8a55'); cx.fillStyle = '#1f4f8a55'; cx.beginPath(); cx.moveTo(u - 5, v); cx.lineTo(u - 9, v - 2); cx.lineTo(u - 9, v + 2); cx.fill(); }
  if (!fishState.cast) { LINE(cx, INK, 2.6, hx + 1, hy + 2, hx + 7, hy - 22); LINE(cx, '#b5713a', 1.4, hx + 1, hy + 2, hx + 7, hy - 22); toonShape(cx, circleP(hx + 2.4, hy - 3, 2), '#c9c4d8', 0, .7); cx.strokeStyle = '#ffffffcc'; cx.lineWidth = .7; cx.beginPath(); cx.moveTo(hx + 7, hy - 22); cx.lineTo(hx + 7, hy - 12); cx.stroke(); toonShape(cx, circleP(hx + 7, hy - 10, 2.2), '#fff', 0, .8); return; } // なげる 前は、うきを さおの 先に ぶらさげて おく
  const rp = (t / 1400) % 1; cx.strokeStyle = `rgba(255,255,255,${.7 * (1 - rp)})`; cx.lineWidth = .8; cx.beginPath(); cx.ellipse(bx, by + 1, 3 + rp * 10, 1 + rp * 3.2, 0, 0, 7); cx.stroke();
  LINE(cx, INK, 2.6, hx + 1, hy + 2, hx + 7, hy - 22); LINE(cx, '#b5713a', 1.4, hx + 1, hy + 2, hx + 7, hy - 22); toonShape(cx, circleP(hx + 2.4, hy - 3, 2), '#c9c4d8', 0, .7);
  cx.strokeStyle = '#ffffffcc'; cx.lineWidth = .7; cx.beginPath(); cx.moveTo(hx + 7, hy - 22); cx.quadraticCurveTo((hx + bx) / 2, hy - 38, bx, by - 5); cx.stroke();
  toonShape(cx, circleP(bx, by - 2, 2.8), '#fff', 0, .8); cx.fillStyle = '#ff4d5e'; cx.beginPath(); cx.arc(bx, by - 2, 2.4, Math.PI, 0); cx.fill(); LINE(cx, INK, .8, bx, by - 4.8, bx, by - 7);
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
  save.prev = save.prev || {};
  let pre = SW(maxOpen()).filter(x => !save.cards[x.w] && !save.prev[x.w]);
  if (pre.length) { msgEl.innerHTML = `修練場へ ようこそ！<span class="tr">予習：つぎの ステージ（${maxOpen() + 1}）の ことばを 先に 練習できる。予習した ことばの まものは ひるんで 弱くなるよ。</span>`; if (await buttons([`予習する（のこり ${pre.length}語）`, 'ふつうの 練習'], 'row') !== 0) pre = []; }
  await say(pre.length ? '予習を はじめよう！<span class="tr">正解した ことばは 予習ずみに なる。やめるときは「やめる」。</span>' : '修練場へ ようこそ！　ことばの 4択を どんどん とこう。<span class="tr">まちがえた ことばは また 出てくるよ。やめるときは「やめる」。</span>'); await sleep(500);
  while (true) {
    pre = pre.filter(x => !save.prev[x.w]);
    if (pre.length) w = pick(pre.filter(x => x !== w).length ? pre.filter(x => x !== w) : pre); else w = dojoPick(w);
    const isPre = pre.includes(w);
    const r = Math.random(), kind = w.s && !w.free && r < .2 ? 3 : me.tts && r < .3 ? 2 : r < .65 ? 0 : 1;
    const mp0 = mp; // 修練場では MPは かいふく しない（宿屋の かわりに ならないように）
    const res = await quizWord(isPre ? w : w, isPre ? (Math.random() < .5 ? 0 : 1) : kind); mp = mp0; hud();
    if (isPre && res) { save.prev[w.w] = 1; me.cnt.prev = (me.cnt.prev || 0) + 1; toast(`予習ずみ：${w.w}`); if (!pre.some(x => !save.prev[x.w])) { store(); sfx('win'); await say('予習 かんりょう！　つぎの ステージで まものが ひるむよ。<span class="tr">このあとは ふつうの 練習に なる。</span>'); await sleep(800); } }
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
  me.cnt.match = (me.cnt.match || 0) + 1; const coins = Math.max(2, 12 - turns); me.coins = (me.coins || 0) + coins; foodAdd('veg', 2); addGen(1); store(); hud(); sfx('win');
  await say(`ぜんぶ そろった！　${turns}回で クリア。コイン +${coins}　やさい +2`); await buttons(['村にもどる']);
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
  if (scene === 'guildin') return guildMove(dx, dy);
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
  if (d < 0 && area <= OFF) return false;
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
  if (!tutWait && party().length && ++chatSteps >= 50 && Math.random() < .3) { chatSteps = 0; walkQueue = []; await allyChat(); return false; } // なかまの おしゃべり：前の 半分くらい
  return true;
}
// 草むらの まもの（手に入れたカード、なければ ひらいている ステージの単語）
async function fieldFight() {
  const owned = Object.keys(save.cards).filter(w => byW[w]);
  const pool = owned.length ? owned.map(w => byW[w]) : stagesIn(area).filter(s => s <= maxOpen()).flatMap(SW);
  const qn0 = save.qn || 0, rv0 = save.rv || {};
  const reqs = (save.req || []).filter(r => !reqDone(r) && byW[r.w] && !(rv0[r.w] && rv0[r.w].last != null && qn0 - rv0[r.w].last < 8)).map(r => byW[r.w]);
  // 草むら：復習と 新しい ことばを まぜる（新しいのは 5わり。草むらでしか 出ない ことばを 先に）
  const isFresh = x => !(save.rv || {})[x.w] && !save.cards[x.w], opened = stagesIn(area).filter(s => s <= maxOpen());
  const freshF = opened.flatMap(s => FIELD[s] || []).filter(isFresh), fresh = freshF.length ? freshF : opened.flatMap(SW).filter(isFresh);
  const w = reqs.length && Math.random() < .3 ? pick(reqs) : fresh.length && (Math.random() < .5 || !owned.length) ? pick(fresh) : reviewPick(pool), rr = (save.rv || {})[w.w];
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
const WALK = () => (scene === 'map' || scene === 'town' || scene === 'guildin') && !chatAlly && !goLock;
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
  if ((scene === 'map' || scene === 'town' || scene === 'shopin' || scene === 'guildin') && me.st) { const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H; const b = stBox(); if (x >= b.x - 2 && x <= b.x + b.w + 2 && y >= b.y - 2 && y <= b.y + b.h + 2) { e.preventDefault(); showStatus(); return; } }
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
  scene = 'map'; foe.vis = false; parts.length = 0; amb.length = 0; clearOv(); bgm('map'); fx = {}; if (walk === 'map') guildBack = false;
  // 村に いたなら 村に もどる（マップボタンで 出たときは walk === 'map'）
  if (focus == null && walk !== 'map' && me.pos && me.pos.v && me.pos.a >= OFF && me.pos.a <= areaOf(maxOpen()) && ST().tut) {
    area = me.pos.a; townPos = me.pos.t || null; scene = 'map'; return village();
  }
  if (focus == null) {
    if (me.pos && me.pos.a >= OFF && me.pos.a <= areaOf(maxOpen())) { area = me.pos.a; pos.x = me.pos.x; pos.y = me.pos.y; }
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
  acts.innerHTML = `<div class="mapui"><div class="pad"><button type="button" data-d="0,-1" aria-label="うえ">▲</button><button type="button" data-d="-1,0" aria-label="ひだり">◀</button><button type="button" data-d="1,0" aria-label="みぎ">▶</button><button type="button" data-d="0,1" aria-label="した">▼</button></div><div class="row"><button type="button" id="aIn" class="primary" hidden>入る</button><button type="button" id="aGo">いちばん先の ステージへ</button><button type="button" id="aVil">村へ もどる</button>${yakuBtn()}<button type="button" id="aMis">ミッション</button>${areaOf(maxOpen()) > 0 ? '<button type="button" id="aFly">ひとっとび</button>' : ''}</div></div>`;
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
  const open = STAGES.slice(0, maxOpen() + 1).map((_, s) => SW(s)).flat(), have = new Set(save.req.map(r => r.w));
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
    me.coins = (me.coins || 0) + coins; me.cnt.req = (me.cnt.req || 0) + 1; addGen(3); store(); hud(); sfx('win');
    await say(`${esc(r.who)}「ありがとう！」　コイン ${coins}`); await gainExp(Math.round(4 + effA(area) * 3)); checkMissions(); fillReq(); await sleep(500);
  }
}
async function villageMenu() {
  checkTitles();
  msgEl.innerHTML = `${esc(AREAS[area].name)}の 村。<span class="tr">称号：${esc(curTitle().t)}　コイン ${me.coins || 0}まい　${esc(dailyText())}${(CHESTS[area] || []).some((c, i) => c.hidden && !chestOpen(area, i)) ? '<br>うわさ：この あたりの 木の あいだに すきまが あるらしい…' : ''}</span>`;
  const list = [['shop', 'もぐらの道具屋'], ['inn', 'いぬの宿屋'], ['zk', 'カワウソの図書館'], ['guild', 'ギルド（なかま・いらい・おつかい）'], ['room', 'カエルの へや'], ['fish', 'つり（聞き取り）'], ['dojo', '修練場（単語の 4択）']];
  if ((window.WQ_STORY || []).length) list.push(['dun', '物語ダンジョン']);
  if (window.WQ_YATAI) list.push(['yat', WQ_YATAI.stall]);
  list.splice(2, 0, ['smith', 'かじや（素材で 作る）']);
  if (lastDone()) list.push(['ura', 'かげの塔（うらボス）']);
  list.push(['out', '村の マップに もどる']);
  const i = await buttons(list.map(x => esc(x[1])), 'row town');
  return villageGo(list[i][0]);
}
async function villageGo(k) {
  if (k === 'shop') return shop(); if (k === 'inn') return inn(); if (k === 'zk') return kawauso();
  if (k === 'world') return pickWorld(); if (k === 'mis') return showMissions(true);
  if (k === 'kigae') return kigae();
  if (k === 'smith') return smith(); if (k === 'party') return partySwap();
  if (k === 'guild') { guildPos = null; return guild(); }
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
  if (!(await chooseCarry(IX[k]))) return pickWorld();
  try { localStorage.setItem('wq_sel', IX[k].lang + '-' + IX[k].id); } catch (e) {}
  bgm(null); msgEl.textContent = 'せかいが かわっていく…'; acts.innerHTML = ''; location.reload();
}
// 同じ 言語で 級を かえるとき：世界（エリア・周・ストーリー）を ひきつぐか、はじまりの草原から に するか
async function chooseCarry(x) {
  if (x.yataiOnly) return true;
  const k = 'wq_' + x.lang + '_' + x.id + '_v1', J = key => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; } };
  const h = J('wq_' + x.lang + '_hero_v1'), sv = J(k), wa = (h && h.wa) || 0, mode = m => { try { localStorage.setItem('wq_mode', JSON.stringify({ k, m })); } catch (e) {} return true; };
  if (!wa) return mode('carry');
  const nm = AREAS[wa % 6].name + (wa >= 6 ? ` ${Math.floor(wa / 6) + 1}` : ''), had = sv && sv.cleared && Object.keys(sv.cleared).length;
  msgEl.innerHTML = `${esc(lvName(x))}に かえるよ。世界は どうする？<span class="tr">カエルの レベル・そうび・コイン・カードは どちらでも そのまま。</span>`;
  const c = await buttons([`ひきつぐ<small class="lvinfo">世界は いまの「${esc(nm)}」から・ことばは この級の ${had ? 'つづき' : 'はじめ'}から</small>`,
    `さいしょから<small class="lvinfo">はじまりの草原から（ストーリーも もう一度）・ことばも この級の はじめから</small>`, 'もどる'], 'row lvs');
  return c === 2 ? false : mode(c === 0 ? 'carry' : 'fresh');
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
  if (!(last && last.id === lv[k].id) && !(await chooseCarry(lv[k]))) return pickLang();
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
const SHOPIN = { kajiya: { wall: '#d9c6b0', wall2: '#cbb59c', sign: 'かじや', col: '#e0702a' }, mogura: { wall: '#f6d9a8', wall2: '#efc98c', sign: 'どうぐや', col: '#e8505b' }, inu: { wall: '#cfe6fb', wall2: '#b9d9f5', sign: 'やどや', col: '#4fa3e8' }, kawauso: { wall: '#e6d7f5', wall2: '#d8c3ef', sign: 'としょかん', col: '#9b6fc4' } };
const bottle = (x, a, b, col, s = 1) => { toonShape(x, P(x => { x.moveTo(a - 1.2 * s, b - 9 * s); x.lineTo(a - 1.2 * s, b - 6.4 * s); x.quadraticCurveTo(a - 4 * s, b - 5 * s, a - 3.6 * s, b - 1.4 * s); x.quadraticCurveTo(a - 3.4 * s, b, a, b); x.quadraticCurveTo(a + 3.4 * s, b, a + 3.6 * s, b - 1.4 * s); x.quadraticCurveTo(a + 4 * s, b - 5 * s, a + 1.2 * s, b - 6.4 * s); x.lineTo(a + 1.2 * s, b - 9 * s); x.closePath(); }), '#eaf6ff', 0, .8); x.fillStyle = col; x.beginPath(); x.ellipse(a, b - 2.6 * s, 3 * s, 2.2 * s, 0, 0, 7); x.fill(); toonShape(x, rrP(a - 1.4 * s, b - 10.6 * s, 2.8 * s, 2 * s, .5), '#b5814a', 0, .6); LINE(x, '#ffffffdd', .7 * s, a - 2 * s, b - 4.6 * s, a - 2.4 * s, b - 2.6 * s); };
const books = (x, X, Y, w, h, R) => { let a = X; while (a < X + w - 3) { const bw = 3 + R() * 3, bh = h * (.68 + R() * .3), col = ['#e8505b', '#4fa3e8', '#ffd23f', '#6ab04c', '#9b6fc4', '#ff9f43', '#f2ead8', '#8a5a3a', '#2f6b5a'][R() * 9 | 0]; if (a + bw > X + w) break; const top = Y + h - bh;
  toonShape(x, rrP(a, top, bw, bh, .5), col, 0, .6);
  const gr = x.createLinearGradient(a, 0, a + bw, 0); gr.addColorStop(0, '#ffffff40'); gr.addColorStop(.35, '#ffffff00'); gr.addColorStop(1, '#2b1d3a44'); x.fillStyle = gr; x.fillRect(a + .3, top + .3, bw - .6, bh - .6);
  const gold = R() < .5, bandC = gold ? '#e8c560' : '#ffffffaa'; x.fillStyle = bandC; x.fillRect(a + .5, top + 1.6, bw - 1, .55); x.fillRect(a + .5, top + 2.6, bw - 1, .3); x.fillRect(a + .5, Y + h - 2.6, bw - 1, .55);
  if (bw > 4 && bh > 8) { x.fillStyle = R() < .5 ? '#f7ecd0' : shade(col, -40); x.fillRect(a + 1, top + bh * .38, bw - 2, bh * .22); x.fillStyle = gold ? '#c9a03b' : '#2b1d3a55'; for (let k = 0; k < 2; k++) x.fillRect(a + 1.5, top + bh * .43 + k * 1.4, bw - 3, .35); }
  for (let k = 0; k < 3; k++) DOT(x, a + R() * bw, top + R() * bh, .22, '#ffffff55');
  LINE(x, shade(col, -60), .25, a + bw - .4, top + .8, a + bw - .4, Y + h - .8);
  a += bw + .3; } };
const wallLamp = (x, a, b) => { GLOW(x, a, b, 30, '#ffe08a', '88'); toonShape(x, rrP(a - 1, b + 4, 2, 6, .5), '#7a6a50', 0, .6); toonShape(x, POLY(a - 3, b + 4, a - 4, b - 3, a + 4, b - 3, a + 3, b + 4), '#fff1b8', 0, .8); };
const _shopBg = {};
function shopBg(id) {
  if (_shopBg[id]) return _shopBg[id];
  const S = SHOPIN[id], [c, x] = mkHi(W, H), R = rng(id.length * 91 + 5);
  // かべ紙・腰板・はり
  x.fillStyle = S.wall; x.fillRect(0, 0, W, 108); for (let u = 0; u < W; u += 24) { x.fillStyle = S.wall2; x.fillRect(u, 0, 12, 108); for (let v = 12; v < 84; v += 14) { DOT(x, u + 6, v, 1.1, '#ffffffaa'); for (const o of [-2.2, 2.2]) { DOT(x, u + 6 + o, v, .6, '#ffffff88'); DOT(x, u + 6, v + o, .6, '#ffffff88'); } } }
  for (let u = 0; u < W; u += 16) { toonShape(x, rrP(u, 88, 16, 20, .5), '#b5814a', 0, .5); x.strokeStyle = '#8a5a2e'; x.lineWidth = .6; x.strokeRect(u + 3, 92, 10, 12); LINE(x, '#d9aa70', .5, u + 3.6, 92.8, u + 12.4, 92.8); } toonShape(x, rrP(-2, 85.5, W + 4, 3.5, 1), '#c9935a', 0, .7);
  planks(x, 0, 0, W, 7, 7, '#8a5a2e', R, 80); LINE(x, INK, 1, 0, 7, W, 7);
  // ゆか・じゅうたん
  planks(x, 0, 108, W, H - 108, 12, '#c4935a', R, 58); LINE(x, INK, LW, 0, 108, W, 108); x.fillStyle = VGRAD(x, 108, 122, ['#2b1d3a44', '#2b1d3a00']); x.fillRect(0, 108, W, 14);
  toonShape(x, P(x => x.ellipse(160, 162, 92, 14, 0, 0, 7)), S.col, 0, 1); for (const [k, col] of [[.9, '#ffffff'], [.84, S.col], [.5, '#fff3cf'], [.44, S.col]]) ELL(x, 160, 162, 92 * k, 14 * k, col); for (let i = 0; i < 26; i++) { const q = i / 26 * 6.283; DOT(x, 160 + Math.cos(q) * 62, 162 + Math.sin(q) * 9.4, .9, '#fff3cf'); }
  texRoomBase(x, id, R);
  // かんばん
  LINE(x, INK, 1, W / 2 - 26, 6, W / 2 - 26, 12); LINE(x, INK, 1, W / 2 + 26, 6, W / 2 + 26, 12); toonShape(x, rrP(W / 2 - 36, 10, 72, 19, 5), '#a0612b', 1.2); toonShape(x, rrP(W / 2 - 33, 12.4, 66, 14.2, 4), S.col, 0, .8); x.fillStyle = '#ffffff44'; x.fillRect(W / 2 - 29, 13.6, 58, 1.4); x.fillStyle = '#fff'; x.font = '800 11px "M PLUS Rounded 1c", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(S.sign, W / 2, 20);
  wallLamp(x, 100, 40); wallLamp(x, 220, 40);
  if (id === 'mogura') {
    for (const sx of [14, 242]) { toonShape(x, rrP(sx, 26, 64, 62, 2), '#8a5a2e', 1.2); x.fillStyle = '#5f3a1c'; x.fillRect(sx + 3, 29, 58, 56); for (let r = 0; r < 3; r++) { const y = 46 + r * 19; toonShape(x, rrP(sx + 2, y, 60, 2.6, .5), '#b5814a', 0, .7);
      for (let k = 0; k < 6; k++) { const u = sx + 9 + k * 9.4, q = (k + r * 2 + (sx > 99 ? 1 : 0)) % 4; if (q === 0) bottle(x, u, y, ['#5fd08a', '#ff7f9b', '#7fb8ff'][(r + k) % 3]); else if (q === 1) { toonShape(x, P(x => x.ellipse(u, y - 3.4, 3.6, 3.4, 0, 0, 7)), '#d9a86a', 0, .7); LINE(x, '#8a5228', .7, u - 2, y - 6.4, u + 2, y - 6.4); } else if (q === 2) { toonShape(x, rrP(u - 3.4, y - 7.6, 6.8, 7.6, .8), ['#ffd23f', '#9fd8f6', '#f2a0b5'][r], 0, .7); x.fillStyle = '#ffffffcc'; x.fillRect(u - 2.4, y - 5.6, 4.8, 2.6); } else crystal(x, u, y, 1.1, ['#8fd3ff', '#ffd76a', '#d59bff'][r]); } } }
    // かべの 武器と たて
    LINE(x, INK, 3, 88, 78, 88, 54); LINE(x, '#dfe6f2', 1.9, 88, 74, 88, 55); LINE(x, '#b07a2c', 2.2, 84.6, 75, 91.4, 75); toonShape(x, P(x => { x.moveTo(226, 56); x.lineTo(240, 56); x.quadraticCurveTo(241, 70, 233, 76); x.quadraticCurveTo(225, 70, 226, 56); x.closePath(); }), '#4fa3e8', 0, 1); LINE(x, '#ffd23f', 1.6, 233, 58, 233, 73); LINE(x, '#ffd23f', 1.6, 228, 63, 238.4, 63);
    toonShape(x, rrP(272, 112, 26, 24, 2), '#b5713a', 1.2); for (const v of [118, 130]) LINE(x, '#5a5566', 1.4, 272.6, v, 297.4, v); for (const [u, col] of [[278, '#ff5a4d'], [285, '#ffb03b'], [292, '#ff5a4d']]) toonShape(x, circleP(u, 111, 4), col, 0, .8);
    toonShape(x, P(x => { x.moveTo(12, 134); x.quadraticCurveTo(6, 118, 16, 114); x.lineTo(26, 114); x.quadraticCurveTo(36, 118, 30, 134); x.closePath(); }), '#d9b98a', 1, 1); LINE(x, '#8a5228', 1, 15, 114.6, 27, 114.6);
  } else if (id === 'kajiya') {
    // 左：石の かまど（火が ゆれるのは drawShopIn で）
    toonShape(x, rrP(12, 30, 70, 78, 4), '#8a8296', 1.4); for (let r = 0; r < 7; r++) for (let k = 0; k < 5; k++) { const u = 14 + k * 14 + (r % 2) * 7, v = 32 + r * 11; if (u < 78) toonShape(x, rrP(u, v, 12.5, 9.6, 2), shade('#a49cb0', (R() * 30 | 0) - 15), 0, .5); }
    toonShape(x, P(x => { x.moveTo(26, 108); x.lineTo(26, 80); x.quadraticCurveTo(47, 58, 68, 80); x.lineTo(68, 108); x.closePath(); }), '#2b1d2a', 1); toonShape(x, rrP(30, 14, 30, 18, 1.5), '#8a8296', 1); LINE(x, '#6e6880', .8, 30, 22, 60, 22);
    // 右：かべの 道具（ハンマー・やっとこ）と 剣の たな
    for (const [u, rot] of [[232, -.2], [252, .15]]) { x.save(); x.translate(u, 40); x.rotate(rot); toonShape(x, rrP(-1.4, 0, 2.8, 26, .8), '#8a5228', 0, .8); toonShape(x, rrP(-6, -4, 12, 7, 1.5), '#6e6880', .6, .9); x.restore(); }
    LINE(x, INK, 2.6, 272, 34, 280, 66); LINE(x, '#8a8fa8', 1.4, 272, 34, 280, 66); LINE(x, INK, 2.6, 284, 34, 276, 66); LINE(x, '#8a8fa8', 1.4, 284, 34, 276, 66); DOT(x, 278, 50, 1.6, '#5f5870');
    toonShape(x, rrP(226, 74, 74, 5, 1), '#8a5228', .8); for (let k = 0; k < 5; k++) { const u = 234 + k * 14; LINE(x, INK, 2.8, u, 100, u, 70); LINE(x, ['#dfe6f2', '#ffd23f', '#9fe8ff', '#dfe6f2', '#ff9a9f'][k], 1.6, u, 98, u, 71); LINE(x, '#8a5228', 2.2, u - 3.4, 92, u + 3.4, 92); }
    // ゆかの 大きな かなとこ・みずおけ
    toonShape(x, P(x => { x.moveTo(250, 124); x.lineTo(290, 124); x.lineTo(290, 130); x.lineTo(262, 130); x.quadraticCurveTo(252, 129, 250, 124); x.closePath(); }), '#6e6880', 1); toonShape(x, rrP(262, 130, 18, 10, 1), '#5f5870', .8); toonShape(x, rrP(256, 140, 30, 5, 1.5), '#4f4a60', .8); LINE(x, '#ffffffaa', .6, 253, 125, 289, 125);
    toonShape(x, rrP(14, 122, 28, 20, 3), '#a0612b', 1); ELL(x, 28, 123, 12, 3, '#5fb8f0'); for (const v of [128, 136]) LINE(x, '#5a5566', 1.2, 14.6, v, 41.4, v);
    // ── かきこみ ──
    // かまどの すす・えんとつの パイプ・ふいご
    GLOW(x, 47, 30, 30, '#2b1d2a', '44'); toonShape(x, rrP(38, 7, 18, 9, 1), '#6e6880', .8); for (const v of [9.5, 13]) LINE(x, '#4f4a60', .6, 38.5, v, 55.5, v);
    for (let i = 0; i < 10; i++) DOT(x, 30 + R() * 34, 60 + R() * 14, .5 + R() * .7, '#4f4a6088');
    toonShape(x, P(x => { x.moveTo(84, 100); x.quadraticCurveTo(80, 92, 88, 88); x.lineTo(100, 92); x.lineTo(100, 100); x.closePath(); }), '#a0612b', .8); for (const a of [86, 90, 94]) LINE(x, '#6b3c18', .5, a, 90, a + 1, 99); LINE(x, '#8a5228', 1.6, 100, 96, 106, 96); toonShape(x, rrP(80, 86, 4, 3, .6), '#8a8fa8', 0, .6);
    // かべの まるい たて 2つ
    for (const [u, c1, c2] of [[106, '#c94a4a', '#ffd23f'], [206, '#3f6fb0', '#e8e8f0']]) { toonShape(x, circleP(u, 60, 10), '#8a8fa8', 1); toonShape(x, circleP(u, 60, 8), c1, 0, .7); toonShape(x, P(x => { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 1.8 : 4.4; x.lineTo(u + Math.cos(a) * r, 60 + Math.sin(a) * r); } x.closePath(); }), c2, 0, .5); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; DOT(x, u + Math.cos(a) * 9, 60 + Math.sin(a) * 9, .7, '#dfe6f2'); } LINE(x, '#ffffffaa', .7, u - 5, 54, u - 2, 52); }
    // ていてつ（かべの くぎに 3つ）
    for (let k = 0; k < 3; k++) { const u = 94 + k * 9, v = 80; DOT(x, u, v - 4, .8, INK); toonShape(x, P(x => { x.arc(u, v, 3.4, Math.PI * .15, Math.PI * .85, true); x.arc(u, v, 1.8, Math.PI * .85, Math.PI * .15); x.closePath(); }), '#9a9aab', 0, .5); }
    for (let k = 0; k < 3; k++) { const u = 196 + k * 9; LINE(x, '#6e6880', .8, u, 76, u, 86); toonShape(x, rrP(u - 2.2, 84, 4.4, 5, 1), ['#c98a3c', '#8a8fa8', '#b8604a'][k], 0, .5); }
    // はりから つるした くさりと かぎ
    for (let v = 8; v < 30; v += 2.6) toonShape(x, P(x => x.ellipse(122, v, 1.2, 1.6, 0, 0, 7)), '#8a8fa8', 0, .4); LINE(x, INK, 1.6, 122, 30, 122, 34); toonShape(x, P(x => { x.arc(122, 37, 3, -Math.PI / 2, Math.PI * .9); }), 'transparent', 0, .9);
    for (let v = 8; v < 24; v += 2.6) toonShape(x, P(x => x.ellipse(198, v, 1.2, 1.6, 0, 0, 7)), '#8a8fa8', 0, .4); toonShape(x, rrP(193, 24, 10, 8, 1.2), '#5f5870', .6); GLOW(x, 198, 30, 8, '#ffb347', '77'); DOT(x, 198, 29, 1.6, '#ffe08a');
    // 道具の いたかべ（やすり・のこぎり・ものさし）
    toonShape(x, rrP(292, 30, 24, 40, 1), '#c48a52', .8); for (let i = 0; i < 12; i++) DOT(x, 295 + (i % 4) * 6, 34 + (i / 4 | 0) * 12, .5, '#7a4a20');
    LINE(x, INK, 2, 297, 36, 297, 62); LINE(x, '#b0b0c0', 1.1, 297, 36, 297, 60); toonShape(x, rrP(295.6, 58, 2.8, 6, .6), '#8a5228', 0, .5);
    toonShape(x, POLY(302, 36, 308, 36, 308, 58, 302, 52), '#cfd6e0', 0, .7); for (let v = 38; v < 54; v += 2) LINE(x, '#8a8fa8', .4, 302, v, 303.2, v + .8); toonShape(x, rrP(302, 58, 6, 5, 1), '#a0612b', 0, .5);
    toonShape(x, rrP(310, 34, 3.4, 30, .5), '#ffd23f', 0, .6); for (let v = 36; v < 62; v += 3) LINE(x, INK, .4, 310, v, 311.6, v);
    // かべの 注文メモ
    for (const [u, v, r, c] of [[136, 44, -.1, '#fffaf0'], [176, 46, .08, '#fff3b0']]) { x.save(); x.translate(u, v); x.rotate(r); toonShape(x, rrP(-6, -7, 12, 14, .6), c, .5, .7); for (let k = 0; k < 4; k++) LINE(x, '#a89a80', .5, -4, -3 + k * 3, 4 - (k % 2) * 2, -3 + k * 3); DOT(x, 0, -6, .9, '#e8505b'); x.restore(); }
    // ゆか：炭の おけ・といし・てつの インゴット・素材の はこ
    toonShape(x, rrP(50, 120, 20, 14, 2), '#6e6880', 1); for (let k = 0; k < 7; k++) DOT(x, 53 + R() * 14, 120 + R() * 2, 1.6 + R(), k % 3 ? '#2b2b33' : '#4a4a55'); DOT(x, 61, 119, 1, '#ff7a2a'); LINE(x, '#8a8fa8', .8, 50.6, 126, 69.4, 126);
    toonShape(x, rrP(298, 136, 4, 10, .6), '#8a5228', .5); toonShape(x, rrP(310, 136, 4, 10, .6), '#8a5228', .5); toonShape(x, circleP(306, 126, 10), '#b0a6bd', 1); toonShape(x, circleP(306, 126, 7), '#c3bccb', 0, .6); DOT(x, 306, 126, 1.6, '#6e6880'); LINE(x, '#ffffff88', .6, 300, 120, 303, 118); LINE(x, '#8a5228', 1.4, 306, 126, 316, 118);
    for (const [u, v] of [[240, 152], [250, 152], [245, 147.5]]) { toonShape(x, POLY(u - 5, v + 4, u + 5, v + 4, u + 3.6, v, u - 3.6, v), '#a8a8b8', .4, .6); LINE(x, '#ffffffaa', .4, u - 3, v + .8, u + 3, v + .8); }
    toonShape(x, rrP(286, 150, 28, 18, 1.5), '#c48a52', 1); for (const v of [156, 162]) LINE(x, '#8a5228', .6, 286.6, v, 313.4, v); for (let k = 0; k < 6; k++) { const u = 290 + k * 4; GLOW(x, u, 149, 4, MATS[k].c, '88'); toonShape(x, POLY(u - 1.6, 151, u, 145.6 - (k % 2) * 1.5, u + 1.6, 151), MATS[k].c, 0, .4); }
  } else if (id === 'inu') {
    // まど
    toonShape(x, rrP(238, 26, 46, 40, 2), '#a0612b', 1.2); x.fillStyle = VGRAD(x, 30, 62, ['#24345f', '#4f6fa8']); x.fillRect(241, 29, 40, 34); DOT(x, 271, 38, 4, '#fff3b0'); for (let i = 0; i < 12; i++) DOT(x, 243 + R() * 36, 31 + R() * 18, .5, '#fff'); x.fillStyle = '#1d3a4a'; x.beginPath(); x.moveTo(241, 63); for (let u = 241; u <= 281; u += 4) x.lineTo(u, 56 - R() * 4); x.lineTo(281, 63); x.fill(); LINE(x, '#a0612b', 1.6, 261, 29, 261, 63); LINE(x, '#a0612b', 1.6, 241, 46, 281, 46);
    for (const m of [0, 1]) { const e = m ? 288 : 234, i0 = m ? 272 : 250; toonShape(x, P(x => { x.moveTo(e, 24); x.lineTo(i0, 24); x.quadraticCurveTo(i0 + (m ? 4 : -4), 44, e + (m ? -4 : 4), 50); x.lineTo(e + (m ? -1 : 1), 70); x.lineTo(e + (m ? 3 : -3), 70); x.closePath(); }), '#ff9db5', 0, .9); for (let k = 1; k < 4; k++) LINE(x, '#d8708c', .6, e + (i0 - e) * k / 4, 26, e + (i0 - e) * k / 6, 42); } LINE(x, '#7a4a20', 2, 230, 23.5, 292, 23.5);
    // ベッド
    toonShape(x, rrP(14, 42, 5, 50, 2), '#a0612b', 1); toonShape(x, rrP(92, 58, 5, 34, 2), '#a0612b', 1); toonShape(x, rrP(17, 48, 6, 30, 1), '#c48a52', 0, .8); toonShape(x, rrP(18, 72, 76, 14, 2), '#8a5228', .8); toonShape(x, rrP(19, 62, 75, 14, 4), '#fffaf0', 0, 1); toonShape(x, rrP(22, 55, 20, 11, 5), '#fff', 0, .9); LINE(x, '#cfd6e6', .7, 26, 60, 34, 61);
    const q = rrP(42, 59, 53, 18, 4); toonShape(x, q, '#7fb8ee', 0, 1); x.save(); q(x); x.clip(); for (let u = 0; u < 7; u++) for (let v = 0; v < 3; v++) { x.fillStyle = [['#9fd0ff', '#fff3cf'], ['#ffb3c1', '#7fb8ee']][(u + v) % 2][u % 2]; x.fillRect(48 + u * 8, 60 + v * 6.4, 7.4, 5.8); } x.restore();
    woodGrain(x, 14, 42, 5, 50, '#a0612b', R, 2.5, true); woodGrain(x, 92, 58, 5, 34, '#a0612b', R, 2.5, true); woodGrain(x, 17, 48, 6, 30, '#c48a52', R, 2.5, true); woodGrain(x, 18, 76, 76, 10, '#8a5228', R, 1.6); DOT(x, 16.5, 44, 1.2, '#c9a03b'); DOT(x, 94.5, 60, 1.2, '#c9a03b');
    x.save(); rrP(19, 62, 75, 14, 4)(x); x.clip(); for (let u = 19; u < 94; u += 1.1) LINE(x, '#d8dce8', .18, u, 62, u, 76); for (let v = 62; v < 76; v += 1.1) LINE(x, '#d8dce8', .18, 19, v, 94, v); x.restore();
    x.save(); rrP(22, 55, 20, 11, 5)(x); x.clip(); for (let u = 22; u < 42; u += 1.1) LINE(x, '#e0e4ee', .18, u, 55, u, 66); x.fillStyle = VGRAD(x, 55, 66, ['#ffffff00', '#c9d0e244']); x.fillRect(22, 55, 20, 11); x.restore(); for (const [u0, v0, u1, v1] of [[24, 63, 30, 62], [36, 57, 39, 60], [23, 58, 26, 57]]) LINE(x, '#c9d0e2', .5, u0, v0, u1, v1);
    for (const [u0, v0, c1, c2, u1, v1] of [[20, 70, 26, 67, 33, 71], [28, 74, 32, 72, 38, 74]]) { x.strokeStyle = '#d0d6e6'; x.lineWidth = .5; x.beginPath(); x.moveTo(u0, v0); x.quadraticCurveTo(c1, c2, u1, v1); x.stroke(); }
    x.save(); q(x); x.clip(); for (let i = 0; i < 260; i++) DOT(x, 42 + R() * 53, 59 + R() * 18, .22, R() < .5 ? '#ffffff55' : '#2b1d3a18'); x.setLineDash([.8, .7]); x.strokeStyle = '#ffffffcc'; x.lineWidth = .3; for (let u = 0; u < 8; u++) { x.beginPath(); x.moveTo(47.7 + u * 8, 59); x.lineTo(47.7 + u * 8, 77); x.stroke(); } for (let v = 0; v < 4; v++) { x.beginPath(); x.moveTo(42, 59.7 + v * 6.4); x.lineTo(95, 59.7 + v * 6.4); x.stroke(); } x.setLineDash([]); x.fillStyle = VGRAD(x, 59, 77, ['#ffffff33', '#ffffff00', '#2b1d3a30']); x.fillRect(42, 59, 53, 18); x.restore();
    for (let k = 0; k < 9; k++) { const u = 44 + k * 6; LINE(x, '#7fb8ee', .6, u, 77, u + .4, 79.4); }
    // 絵・かぎ かけ
    toonShape(x, rrP(34, 18, 34, 22, 1.5), '#c9a03b', .8); x.fillStyle = '#bfe6ff'; x.fillRect(37, 21, 28, 16); x.save(); x.beginPath(); x.rect(37, 21, 28, 16); x.clip(); ELL(x, 46, 38, 13, 7, '#6ab04c'); ELL(x, 60, 39, 10, 7, '#4f9a3c'); x.restore(); x.fillStyle = '#6ab04c'; x.fillRect(37, 34, 28, 3); DOT(x, 60, 25, 2.4, '#ffd23f'); x.strokeStyle = '#c9a03b'; x.lineWidth = 2.4; x.strokeRect(36, 20, 30, 18);
    toonShape(x, rrP(108, 48, 24, 20, 1.5), '#b5814a', .8); for (let i = 0; i < 6; i++) { const u = 113 + i % 3 * 7, v = 52 + (i / 3 | 0) * 8; DOT(x, u, v, .8, INK); if (i !== 4) { x.strokeStyle = '#ffd23f'; x.lineWidth = .9; x.beginPath(); x.arc(u, v + 2, 1.2, 0, 7); x.stroke(); LINE(x, '#ffd23f', .9, u, v + 3.2, u, v + 6, u + 1.2, v + 6); } }
    toonShape(x, POLY(286, 122, 306, 122, 303, 142, 289, 142), '#d9774a', 1); for (const [ex, ey] of [[-13, -12], [-7, -20], [0, -24], [7, -20], [12, -11]]) { toonShape(x, P(x => { x.moveTo(296, 122); x.quadraticCurveTo(296 + ex * .2, 122 + ey, 296 + ex, 122 + ey); x.quadraticCurveTo(296 + ex, 122 + ey * .4, 296, 122); }), '#4fa85a', 0, .8); }
  } else {
    // 図書館：左右に 天じょうまでの 本だな、まんなかに 高い まど
    for (const [sx, sw] of [[4, 92], [224, 92]]) {
      toonShape(x, rrP(sx, 12, sw, 96, 1.5), '#7a4a26', 1.4); x.fillStyle = '#3f2410'; x.fillRect(sx + 3, 17, sw - 6, 88);
      toonShape(x, rrP(sx - 2, 9, sw + 4, 6, 1), '#8a5228', 1); woodGrain(x, sx - 2, 9, sw + 4, 6, '#8a5228', R, 2);
      for (let r = 0; r < 5; r++) {
        const y0 = 17 + r * 17.6;
        x.fillStyle = VGRAD(x, y0, y0 + 15, ['#1e1008', '#3f2410']); x.fillRect(sx + 3, y0, sw - 6, 15);
        if (r === 2 && sx < 100) { books(x, sx + 4, y0 + 1, 40, 14, R); toonShape(x, circleP(sx + 60, y0 + 9, 5.4), '#4fa3e8', .6, .8); ELL(x, sx + 58, y0 + 8, 2.4, 3, '#6ab04c'); ELL(x, sx + 63, y0 + 11, 1.6, 1.2, '#6ab04c'); LINE(x, '#c9a03b', .8, sx + 54, y0 + 9, sx + 66, y0 + 9); toonShape(x, rrP(sx + 57, y0 + 14, 6, 1.6, .4), '#c9a03b', 0, .5); books(x, sx + 70, y0 + 1, sw - 76, 14, R); }
        else if (r === 1 && sx > 100) { books(x, sx + 4, y0 + 1, 30, 14, R); for (let k = 0; k < 4; k++) toonShape(x, rrP(sx + 36, y0 + 11.6 - k * 2.6, 16 - k, 2.6, .5), ['#e8505b', '#f2ead8', '#4fa3e8', '#6ab04c'][k], 0, .5); books(x, sx + 56, y0 + 1, sw - 62, 14, R); }
        else if (r === 3 && sx > 100) { books(x, sx + 4, y0 + 1, 50, 14, R); toonShape(x, rrP(sx + 60, y0 + 6, 11, 9, 1), '#fffaf0', .5, .7); ELL(x, sx + 65.5, y0 + 10, 3, 2.2, '#9bd6a8'); LINE(x, INK, .5, sx + 60, y0 + 6, sx + 71, y0 + 6); books(x, sx + 74, y0 + 1, sw - 80, 14, R); }
        else books(x, sx + 4, y0 + 1, sw - 8, 14, R);
        toonShape(x, rrP(sx + 1, y0 + 15, sw - 2, 2.6, .4), '#a0612b', 0, .6); woodGrain(x, sx + 1, y0 + 15, sw - 2, 2.6, '#a0612b', R, 2);
      }
      woodGrain(x, sx, 12, 3, 96, '#7a4a26', R, 2, true); woodGrain(x, sx + sw - 3, 12, 3, 96, '#7a4a26', R, 2, true);
      // ぶらさがる 本の 名ふだ
      for (let k = 0; k < 3; k++) { const u = sx + 14 + k * (sw - 28) / 2; toonShape(x, rrP(u - 5, 104, 10, 4, .6), '#f2e2b8', 0, .5); LINE(x, '#8a6a40', .4, u - 3, 106, u + 3, 106); }
    }
    // スライドする はしご（左の たな）
    LINE(x, '#6b3c18', 1, 8, 11, 96, 11); for (const u of [74, 90]) { LINE(x, INK, 2.8, u + 6, 12, u, 108); LINE(x, '#c9935a', 1.6, u + 6, 12, u, 108); } for (let i = 0; i < 9; i++) { const v = 20 + i * 10, o = (v - 12) / 96 * 6; LINE(x, INK, 2.4, 80 - o, v, 96 - o, v); LINE(x, '#c9935a', 1.4, 80 - o, v, 96 - o, v); } DOT(x, 80, 12, 1.4, '#c9a03b'); DOT(x, 96, 12, 1.4, '#c9a03b');
    // 高い まど 2つ（光の すじ）
    for (const u of [108, 194]) {
      toonShape(x, P(x => { x.moveTo(u, 84); x.lineTo(u, 40); x.arc(u + 9, 40, 9, Math.PI, 0); x.lineTo(u + 18, 84); x.closePath(); }), '#8a5228', 1.2);
      x.save(); P(x => { x.moveTo(u + 2, 82); x.lineTo(u + 2, 40); x.arc(u + 9, 40, 7, Math.PI, 0); x.lineTo(u + 16, 82); x.closePath(); })(x); x.clip(); x.fillStyle = VGRAD(x, 30, 82, ['#bfe6ff', '#fff6d8']); x.fillRect(u, 30, 18, 54); ELL(x, u + 12, 70, 10, 5, '#a8d88a'); x.restore();
      LINE(x, '#8a5228', 1.2, u + 9, 33, u + 9, 82); LINE(x, '#8a5228', 1.2, u + 2, 58, u + 16, 58); toonShape(x, rrP(u - 2, 82, 22, 3, .8), '#a0612b', 0, .7);
      x.fillStyle = '#fff6d81c'; x.beginPath(); x.moveTo(u + 2, 82); x.lineTo(u + 16, 82); x.lineTo(u + 34, 108); x.lineTo(u + 4, 108); x.closePath(); x.fill();
    }
    // かべの 「しずかに」の かんばん（文字の かわりに 口に 指の マーク）と とけい
    toonShape(x, rrP(134, 34, 14, 10, 1.5), '#f2e2b8', .6, .7); DOT(x, 141, 39, 2.6, '#ffd6a5'); LINE(x, INK, .6, 139.6, 39.6, 142.4, 39.6); LINE(x, '#e8a070', 1, 141, 36, 141, 41);
    toonShape(x, circleP(178, 40, 7), '#a0612b', .8); toonShape(x, circleP(178, 40, 5.4), '#fffaf0', 0, .6); LINE(x, INK, .7, 178, 40, 178, 36.4); LINE(x, INK, .7, 178, 40, 180.6, 41);
    // 手前：地球ぎ（左）と 読書づくえ（右）
    toonShape(x, rrP(14, 146, 14, 3, 1), '#8a5228', .6); LINE(x, '#8a5228', 1.6, 21, 146, 21, 136); toonShape(x, circleP(21, 128, 9), '#4fa3e8', 1); for (const [u, v, rx, ry] of [[18, 124, 4, 3], [25, 131, 3, 2.4], [16, 132, 2, 1.6]]) ELL(x, u, v, rx, ry, '#6ab04c'); x.strokeStyle = '#c9a03b'; x.lineWidth = 1; x.beginPath(); x.arc(21, 128, 11, -1.9, 1.9, true); x.stroke(); LINE(x, '#ffffff88', .6, 16, 122, 19, 120);
    toonShape(x, rrP(268, 118, 48, 5, 1.2), '#a0612b', 1); woodGrain(x, 268, 118, 48, 5, '#a0612b', R, 2); for (const u of [272, 308]) { toonShape(x, rrP(u, 123, 4, 22, .8), '#8a5228', .6); woodGrain(x, u, 123, 4, 22, '#8a5228', R, 2, true); }
    toonShape(x, P(x => { x.moveTo(278, 118); x.quadraticCurveTo(284, 114, 290, 117); x.quadraticCurveTo(296, 114, 302, 118); x.closePath(); }), '#fffaf0', .5, .7); LINE(x, '#8a8a9a', .4, 281, 116.6, 288, 116.2); LINE(x, '#8a8a9a', .4, 292, 116.2, 299, 116.6); LINE(x, '#c9a03b', .5, 290, 117, 290, 121);
    GLOW(x, 308, 104, 14, '#ffe08a', '88'); LINE(x, '#c9a03b', 1, 308, 118, 308, 108); toonShape(x, P(x => { x.moveTo(302, 108); x.quadraticCurveTo(308, 100, 314, 108); x.closePath(); }), '#3f9a48', .5, .7); toonShape(x, rrP(304, 116, 8, 2.4, .6), '#c9a03b', 0, .5);
    for (let i = 0; i < 4; i++) toonShape(x, rrP(270 - (i % 2), 113.6 - i * 3, 12 + (i % 2) * 2, 3, .6), ['#9b6fc4', '#e8505b', '#f2ead8', '#4fa3e8'][i], 0, .5);
    // 本の カート（手前 まんなか 右）
    toonShape(x, rrP(236, 146, 30, 14, 1.5), '#a0612b', 1); woodGrain(x, 236, 146, 30, 14, '#a0612b', R, 2); books(x, 238, 133, 26, 13, R); for (const u of [240, 262]) toonShape(x, circleP(u, 162, 2.6), '#4a4458', .5, .7);
  }
  // カウンター（店の人の 手前に かさねる）
  const [k, y] = mkHi(W, H); toonShape(y, rrP(76, 104, 168, 34, 2), '#9a6a3a', 1.4); planks(y, 77, 105, 166, 32, 33, '#9a6a3a', R, 24); for (let u = 82; u < 240; u += 27) { y.strokeStyle = '#6b431f'; y.lineWidth = .9; y.strokeRect(u, 113, 21, 19); LINE(y, '#c9935a', .6, u + 1, 114, u + 20, 114); DOT(y, u + 10.5, 122.5, 2.2, '#c9935a'); DOT(y, u + 10.5, 122.5, 1.2, '#7a4f28'); } toonShape(y, rrP(70, 96, 180, 11, 3), '#c08a50', 1.4); LINE(y, '#e6bd86', .9, 73, 98, 246, 98); for (let i = 0; i < 14; i++) { const u = 76 + R() * 160, v = 100 + R() * 5; LINE(y, '#946234', .4, u, v, u + 6 + R() * 8, v); }
  if (id === 'kajiya') texSoot(x, R);
  if (SHOPIN[id] && id === 'mogura') for (const sx of [14, 242]) { woodGrain(x, sx, 26, 3, 62, '#8a5a2e', R, 2, true); woodGrain(x, sx + 61, 26, 3, 62, '#8a5a2e', R, 2, true); woodGrain(x, sx, 26, 64, 3, '#8a5a2e', R, 2); for (let r = 0; r < 3; r++) woodGrain(x, sx + 2, 46 + r * 19, 60, 2.6, '#b5814a', R, 2); }
  texCounter(y, id, R);
  if (id === 'mogura') { bottle(y, 92, 97, '#5fd08a', 1.2); bottle(y, 103, 97, '#ff7f9b', 1); LINE(y, '#8a8fa8', 1.4, 222, 97, 222, 84); LINE(y, '#8a8fa8', 1.2, 212, 85, 232, 85); for (const u of [213, 231]) { LINE(y, INK, .4, u, 85, u - 3, 91); LINE(y, INK, .4, u, 85, u + 3, 91); toonShape(y, P(x => { x.arc(u, 91, 4, 0, Math.PI); x.closePath(); }), '#ffd23f', 0, .7); } for (let i = 0; i < 3; i++) toonShape(y, P(x => x.ellipse(118, 96 - i * 1.7, 4, 1.5, 0, 0, 7)), '#ffd23f', 0, .6); }
  if (id === 'kajiya') { toonShape(y, P(x => { x.moveTo(206, 97); x.lineTo(232, 97); x.lineTo(232, 92); x.lineTo(212, 92); x.quadraticCurveTo(207, 92.5, 206, 97); x.closePath(); }), '#6e6880', .6, .9); LINE(y, '#8a5228', 1.8, 96, 97, 106, 86); toonShape(y, rrP(102, 82, 9, 5, 1), '#5f5870', 0, .8); for (let k = 0; k < 3; k++) toonShape(y, rrP(124 + k * 9, 92, 7, 5, 1.2), ['#7bd35a', '#9fdcff', '#ffb6c8'][k], 0, .7); }
  if (id === 'inu') { toonShape(y, P(x => { x.arc(222, 95, 6, Math.PI, 0); x.closePath(); }), '#ffd23f', .5, .9); toonShape(y, rrP(214, 94.6, 16, 2.6, 1), '#8a5228', 0, .7); DOT(y, 222, 88, 1.2, INK); LINE(y, '#fff8d0', .9, 218.6, 93, 219.6, 90.6); toonShape(y, rrP(90, 91, 22, 5.6, .8), '#e8505b', 0, .8); toonShape(y, POLY(89, 92, 101, 90, 113, 92, 113, 95, 101, 93.4, 89, 95), '#fffaf0', 0, .7); LINE(y, INK, .7, 114, 94, 120, 85); toonShape(y, P(x => { x.moveTo(119, 87); x.quadraticCurveTo(119, 80, 125, 78); x.quadraticCurveTo(125, 84, 119, 87); }), '#fff', 0, .6); }
  if (id === 'kawauso') { toonShape(y, P(x => { x.moveTo(104, 97); x.lineTo(104, 87); x.quadraticCurveTo(96, 83, 88, 86); x.lineTo(88, 96); x.quadraticCurveTo(96, 93, 104, 97); x.quadraticCurveTo(112, 93, 120, 96); x.lineTo(120, 86); x.quadraticCurveTo(112, 83, 104, 87); }), '#fffaf0', 0, .8); LINE(y, INK, .5, 104, 87, 104, 97); for (let i = 0; i < 3; i++) { LINE(y, '#b5a9c9', .5, 91, 88 + i * 2, 101, 89 + i * 2); LINE(y, '#b5a9c9', .5, 107, 89 + i * 2, 117, 88 + i * 2); } y.strokeStyle = INK; y.lineWidth = 3; y.beginPath(); y.arc(222, 88, 5.6, 0, 7); y.stroke(); DOT(y, 222, 88, 5.4, '#dff3ff'); y.strokeStyle = '#c9a03b'; y.lineWidth = 1.6; y.beginPath(); y.arc(222, 88, 5.6, 0, 7); y.stroke(); LINE(y, '#8a5228', 2.2, 226, 92.4, 231, 96); LINE(y, '#fff', 1, 219.4, 87, 221, 85); }
  return _shopBg[id] = { bg: c, front: k };
}
function drawShopIn(t) {
  const id = SHOPIN[shopId] ? shopId : 'mogura', B = shopBg(id);
  cx.drawImage(B.bg, 0, 0);
  for (const a of [100, 220]) GLOW(cx, a, 40, 20 + Math.sin(t / 300 + a) * 2, '#ffe9a0', '44');
  // 店の人（カウンターの うしろ）
  if (id === 'kajiya') { const f = .75 + Math.sin(t / 90) * .12 + Math.sin(t / 37) * .06; GLOW(cx, 47, 96, 34 * f, '#ff7a2a', '66'); for (let k = 0; k < 5; k++) { const e = (t / 500 + k / 5) % 1, u = 40 + k * 3.6 + Math.sin(t / 120 + k) * 1.5; toonShape(cx, P(x => { x.moveTo(u - 4, 107); x.quadraticCurveTo(u - 3, 98 - e * 6, u, 90 - f * 8); x.quadraticCurveTo(u + 3, 98 - e * 6, u + 4, 107); x.closePath(); }), k % 2 ? '#ffd23f' : '#ff7a2a', 0, .5); } for (let k = 0; k < 4; k++) { const e = (t / 900 + k / 4) % 1; DOT(cx, 44 + Math.sin(k * 3 + e * 6) * 8, 90 - e * 40, 1 - e * .6, `rgba(255,200,80,${1 - e})`); } const sp2 = (t % 1600) / 1600; if (sp2 < .35) { const q = sp2 / .35; for (let k = 0; k < 7; k++) { const a = -Math.PI * (.15 + k * .1), r = q * 16; DOT(cx, 270 + Math.cos(a) * r, 123 + Math.sin(a) * r + q * q * 8, 1.1 * (1 - q) + .3, `rgba(255,${180 + k * 10},60,${1 - q})`); } GLOW(cx, 270, 123, 8 * (1 - q), '#ffcf5a', '88'); } }
  const sk = shopId === 'kajiya' ? 't_cheeta' : shopId, sp = SPR[sk] && SPR[sk][0];
  if (sp && (shopId === 'kajiya' || met(shopId))) { const sc = Math.min(1.5, 54 / sp.height), w = sp.width * sc, h = sp.height * sc, bob = Math.sin(t / 420) * 1; cx.drawImage(sp, W / 2 - w / 2, 96 + h * .28 - h + bob, w, h); }
  cx.drawImage(B.front, 0, 0);
  // カエル（手前）
  const hs = SPR.hero && SPR.hero[0];
  if (hs) { const sc = 1.15, w = hs.width * sc, h = hs.height * sc; ELL(cx, 56, 172, 14, 3, '#2b1d3a33'); cx.drawImage(hs, 56 - w / 2, 172 - h + Math.sin(t / 300) * .6, w, h); }
}
async function shop() {
  if (!await enterTown('mogura')) return;
  await say('もぐら「いらっしゃい。ぶきも ぼうぐも あるよ。」');
  while (true) {
    const st = me.st, wi = Math.min(WEAPONS.length - 1, wepOpenA() + 1), wn = wi > st.wep ? WEAPONS[wi] : null, ai = Math.min(ARMORS.length - 1, wepOpenA() + 1), an = ai > st.arm ? ARMORS[ai] : null, wNext = WEAPONS[wi + 1];
    msgEl.innerHTML = `もぐら「コインは ${me.coins || 0}まい だね。」<span class="tr">ぶき：${(gearW() || WEAPONS[st.wep]).name}（ちから+${(gearW() || WEAPONS[st.wep]).atk}）・ ぼうぐ：${(gearA() || ARMORS[st.arm]).name}（まもり+${(gearA() || ARMORS[st.arm]).def}）・ やくそう ${me.items.yaku}こ ・ ひかりの石 ${me.items.ishi}こ</span>`;
    const dc = genLv(thNow()) >= 2 ? .8 : 1, goods = [['yaku', 'やくそう', Math.round(5 * dc), 'HPを 30 かいふく'], ['ishi', 'ひかりの石', Math.round(8 * dc), 'こたえが 光る']];
    if (wn) goods.push(['wep', wn.name, wn.price, `ぶき　ちから+${wn.atk}（いまの ぶき +${(gearW() || WEAPONS[st.wep]).atk}）${wn.mat ? `<br>素材：${matTxt(wn.mat)}` : ''}`, wn.mat]);
    if (!wn && !an) msgEl.innerHTML += `<span class="tr">もぐら「${wNext ? `つぎの ぶき・ぼうぐは、${esc(AREAS[wNext.area].name)}まで 行けるように なったら 入荷するよ。` : 'いまの ぶきが いちばん いい ものだよ。'}」</span>`;
    if (an) goods.push(['arm', an.name, an.price, `ぼうぐ　まもり+${an.def}（いまの ぼうぐ +${(gearA() || ARMORS[st.arm]).def}）${an.mat ? `<br>素材：${matTxt(an.mat)}` : ''}`, an.mat]);
    const i = await buttons(goods.map(g => `${g[1]}（${g[2]}コイン）<small>${g[3]}</small>`).concat(['村にもどる']), 'skills');
    if (i === goods.length) return goVil();
    const [k, nm, cost, , mat] = goods[i];
    if ((me.coins || 0) < cost) { sfx('miss'); await say('もぐら「コインが たりないみたい。まものを たおして あつめてね。」'); await sleep(700); continue; }
    if (!matOk(mat)) { sfx('miss'); await say(`もぐら「これを 作るには 素材が いるんだ。まものが おとすよ。」<span class="tr">${esc(matTxt(mat))}</span>`); await sleep(1100); continue; }
    me.coins -= cost; matPay(mat);
    if (k === 'wep') { st.wep = wi; me.gear.w = null; } else if (k === 'arm') { st.arm = ai; me.gear.a = null; } else me.items[k]++;
    store(); hud(); sfx('card');
    await say(`もぐら「まいど！」　${nm}を ${k === 'wep' || k === 'arm' ? 'そうびした！' : '手に入れた。'}`); await sleep(500);
  }
}
const innPrice = () => Math.round((6 + (me.st ? me.st.lv : 1) * 2) * (genLv(thNow()) >= 1 ? .5 : 1));
async function inn() {
  if (!await enterTown('inu')) return;
  await say(`いぬ「いらっしゃい。ゆっくり やすんでいってね。」<span class="tr">HP ${hearts}/${MAXH}　MP ${mp}/${MAXM}</span>`);
  const price = innPrice();
  const c0 = await buttons([`やすむ（${price}コイン・HPと MPが ぜんぶ もどる）`, 'うろ覚えカードの ふりかえり', `料理を たのむ<small>食材：${foodTxt()}</small>`, '村にもどる']);
  if (c0 === 2) { await cooking(); return inn(); }
  const c = c0 === 3 ? 2 : c0;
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
  await say(`カワウソ「ククク…図書館へ ようこそ。きみの ことばの ずかんも ここに しまってあるよ。カードは ${Object.keys(save.cards).length}まい。」`);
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
  x.fillStyle = VGRAD(x, 0, 128, ['#1c1840', '#2f2866', '#5a4488', '#8a5a94']); x.fillRect(0, 0, W, 128);
  for (let i = 0; i < 60; i++) DOT(x, R() * W, R() * 60, R() * .7 + .25, '#ffffffcc'); GLOW(x, 40, 24, 32, '#fff3b0', '77'); DOT(x, 40, 24, 10, '#fff6c4'); for (const [u, v, r] of [[37, 21, 2], [43, 27, 2.6], [42, 19, 1.2]]) DOT(x, u, v, r, '#e8d99a');
  // 遠くの ビル → 近くの 店
  for (let b = -6; b < W;) { const w = 14 + R() * 18, h = 44 + R() * 40; x.fillStyle = '#4a3d7c'; x.fillRect(b, 128 - h, w, h); for (let v = 128 - h + 4; v < 120; v += 5) for (let u = b + 2; u < b + w - 2; u += 4) if (R() < .4) { x.fillStyle = '#ffd98a99'; x.fillRect(u, v, 1.8, 2.4); } b += w + 1; }
  for (let b = -8; b < W;) { const w = 34 + R() * 20 | 0, h = 40 + R() * 22 | 0, y = 128 - h, col = ['#574a86', '#6a4a7a', '#4a5a8a', '#7a5068'][R() * 4 | 0]; toonShape(x, rrP(b, y, w, h + 4, .5), col, 0, .9); bricks(x, b + .6, y + .6, w - 1.2, h, 7, 3.6, col, R, 12, shade(col, -26), .4); toonShape(x, rrP(b - 1.5, y - 2, w + 3, 3.6, .6), shade(col, 26), 0, .8);
    for (let u = b + 5; u < b + w - 8; u += 11) { const on = R() < .75; if (on) GLOW(x, u + 3, y + 11, 9, '#ffcf70', '55'); toonShape(x, rrP(u, y + 7, 6.4, 8, .5), on ? '#ffd98a' : '#2f2a52', 0, .8); LINE(x, INK, .5, u + 3.2, y + 7, u + 3.2, y + 15); LINE(x, INK, .5, u, y + 11, u + 6.4, y + 11); if (R() < .4) { toonShape(x, rrP(u - .8, y + 15.4, 8, 2, .4), '#a0612b', 0, .5); for (let k = 0; k < 4; k++) DOT(x, u + k * 2.1, y + 15, 1, ['#6fbd70', '#ff8fa3'][k % 2]); } }
    const ac = ['#e8505b', '#4fa3e8', '#ffb03b', '#6ab04c'][R() * 4 | 0], ay = 108; x.fillStyle = '#ffdf9a'; x.fillRect(b + 4, ay + 4, w - 8, 16); for (let k = 0; k < w - 10; k += 6) toonShape(x, rrP(b + 5 + k, ay + 13 - R() * 3, 4, 7, 1), ['#d9774a', '#7dd3a0', '#c9a6ff'][R() * 3 | 0], 0, .5); for (let k = 0, n = Math.ceil((w - 4) / 6); k < n; k++) { x.fillStyle = k % 2 ? '#fff4e0' : ac; const u = b + 2 + k * (w - 4) / n, q = (w - 4) / n; x.beginPath(); x.moveTo(u, ay); x.lineTo(u + q, ay); x.lineTo(u + q, ay + 5); x.arc(u + q / 2, ay + 5, q / 2, 0, Math.PI); x.closePath(); x.fill(); x.strokeStyle = INK; x.lineWidth = .5; x.stroke(); } b += w + 2; }
  for (let r = 0, y = 128; y < H; r++) { const h = 6 + r * 2.4, w = 15 + r * 4; bricks(x, -(r % 2) * w / 2, y, W + w, h, w, h, '#625687', R, 18, '#352c58', .9); y += h; } for (const u of [60, 150, 230]) { x.save(); x.scale(1, .25); GLOW(x, u, 158 * 4, 46, '#ffcf70', '33'); x.restore(); }
  x.fillStyle = INK; x.fillRect(0, 127.4, W, LW);
  // 街灯・たる
  LINE(x, INK, 3.2, 14, 142, 14, 78); LINE(x, '#5a5570', 1.8, 14, 142, 14, 78); GLOW(x, 14, 72, 22, '#ffe08a', '99'); toonShape(x, POLY(9.5, 68, 18.5, 68, 17, 78, 11, 78), '#fff1b8', 0, .8); toonShape(x, POLY(8, 68, 14, 63, 20, 68), '#5a5570', 0, .8);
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
  { const g = cx.createLinearGradient(0, 38, 0, 62); g.addColorStop(0, '#ffffff33'); g.addColorStop(.5, '#ffffff00'); g.addColorStop(1, '#2b1d3a33'); cx.fillStyle = g; cx.fill(); } for (const u of [169.4, 299.4]) for (let k = 0; k < 4; k++) LINE(cx, '#5f3516', .4, u + k % 2, 68 + k * 14, u + k % 2, 76 + k * 14);
  toonShape(cx, rrP(198, 20, 68, 19, 4), '#fff4e0', 1.4); cx.strokeStyle = '#e0b478'; cx.lineWidth = .8; rrP(200.4, 22.4, 63.2, 14.2, 2.6)(cx); cx.stroke();
  cx.fillStyle = '#c0282c'; cx.font = (YT.signFont || '13px "Do Hyeon", sans-serif'); cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(YT.sign, 232, 30);
  const o = SPR[YT.owner]; if (o) { const b = Math.sin(t / 300) * .8 - ystate.bounce; cx.drawImage(o[0], 236 - o[0].width / 2, 126 - o[0].height * .78 + b); }
}
function drawCounter(t) {
  toonShape(cx, rrP(160, 118, 144, 34, 2), '#a8683c', 1.6);
  toonShape(cx, rrP(156, 112, 152, 8, 3), '#c97f3c', 1);
  cx.fillStyle = '#8a5228'; for (let i = 172; i < 300; i += 14) cx.fillRect(i, 123, .9, 26);
  for (let i = 0; i < 10; i++) { LINE(cx, '#8a5228', .4, 164 + i * 14, 127 + i * 7 % 18, 169 + i * 14, 127 + i * 7 % 18); LINE(cx, '#d99a5c', .4, 163 + i * 14, 124.5, 171 + i * 14, 124.5); LINE(cx, '#9a5a28', .4, 160 + i * 15, 115 + i % 3, 168 + i * 15, 115 + i % 3); } LINE(cx, '#eab27a', .8, 159, 113.6, 304, 113.6);
  bottle(cx, 168, 112.6, '#ff5a4d', 1); bottle(cx, 177, 112.6, '#ffd23f', .85); toonShape(cx, rrP(292, 104, 8, 8.6, 1), '#fff3d6', 0, .8); for (const [u, d] of [[294, -1.4], [296, 0], [298, 1.6]]) LINE(cx, '#c9935a', .9, u, 104, u + d, 96);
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
// 屋台の 代金：宿屋（6+Lv×2）と 同じ くらい。おべんとう（HP・MP ぜんぶ かいふく）の ねだん
const yataiFee = () => 6 + (me.st ? me.st.lv : 1) * 2;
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
  // 挑戦するときに 代金を はらう（タガログ語の 屋台だけの ときは ただ）。できた 料理は おべんとうに なる
  const fee = D.yataiOnly ? 0 : yataiFee();
  acts.innerHTML = memoHTML() + `<div class="row"><button type="button" data-i="0">ちゅうもんする${fee ? `（${fee}コイン）` : ''}</button>${fee ? `<button type="button" data-i="1">${D.yataiOnly ? 'タイトルにもどる' : '村にもどる'}</button>` : ''}</div>`;
  if (fee) msgEl.innerHTML += `<span class="tr">代金は ${fee}コイン（いま ${me.coins || 0}まい）。ちゅうもんが できたら おべんとうに して、次の ステージの はじめに HPと MPが ぜんぶ もどる。</span>`;
  const go = await Q(new Promise(r => acts.querySelectorAll('button').forEach(b => b.onclick = () => r(+b.dataset.i)))); sfx('sel');
  if (go === 1) return home();
  if (fee) {
    if ((me.coins || 0) < fee) { sfx('miss'); await say(`${esc(YT.ownerName)}「……」　コインが たりない。（${fee}コイン いる・いま ${me.coins || 0}まい）`); await buttons(['村にもどる']); return home(); }
    me.coins -= fee; store(); hud();
  }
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
  me.yatai = (me.yatai || 0) + 1; if (D.yataiOnly) me.coins = (me.coins || 0) + 3; if (!D.yataiOnly) { addGen(2); me.meal = { id: 'yatai', j: food.m, ef: 'full', t: 'ステージの はじめに HPと MPが ぜんぶ もどる' }; } store(); hud(); bgm(null); sfx('win');
  burst(200, 100, ['#ffd23f', '#ff5a2a', '#fff'], 22);
  await say(`${food.m}を ${cnt[1]}つ 手に入れた！　ちゅうもん せいこう。${D.yataiOnly ? "コイン +3" : ""}${D.yataiOnly ? '' : '<span class="tr">おべんとうに した。次の ステージの はじめに HPと MPが ぜんぶ もどる。</span>'}`);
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
  const [c, x] = mkHi(W, H), R = rng(63);
  x.fillStyle = '#ffeccc'; x.fillRect(0, 0, W, 136); for (let i = 0; i < W; i += 20) { x.fillStyle = '#ffe0b3'; x.fillRect(i, 0, 10, 136); LINE(x, '#f2c98f', .4, i, 0, i, 128); LINE(x, '#f2c98f', .4, i + 10, 0, i + 10, 128); for (let v = 14; v < 108; v += 18) { const u = i + 5, w = v + (i / 20 % 2) * 9; ELL(x, u - 1.6, w + 1.6, 1.5, .7, '#a9cf8a', .6); ELL(x, u + 1.6, w + 1.6, 1.5, .7, '#a9cf8a', -.6); for (let k = 0; k < 5; k++) DOT(x, u + Math.cos(k * 1.257) * 1.1, w + Math.sin(k * 1.257) * 1.1, .8, '#ffb9a6'); DOT(x, u, w, .6, '#ffe27a'); } }
  planks(x, 0, 0, W, 8, 8, '#a8743f', R, 90); LINE(x, INK, 1, 0, 8, W, 8); for (const u of [30, 158, 286]) { toonShape(x, rrP(u, 0, 8, 12, .6), '#8a5a2e', 0, .8); LINE(x, '#5f3a1c', .4, u + 3, 1, u + 3, 10); }
  for (let u = 0; u < W; u += 20) { toonShape(x, rrP(u, 116, 20, 14, .4), '#e6bd86', 0, .5); x.strokeStyle = '#c08a50'; x.lineWidth = .6; x.strokeRect(u + 3, 118.6, 14, 7); } toonShape(x, rrP(-2, 113.6, W + 4, 3, .8), '#d9a86a', 0, .7); toonShape(x, rrP(-2, 128, W + 4, 8, .4), '#d9a86a', 0, 1); LINE(x, '#f2cf9c', .8, 0, 130, W, 130);
  planks(x, 0, 136, W, H - 136, 11, '#c08a52', R, 52); x.fillStyle = VGRAD(x, 136, 148, ['#2b1d3a3a', '#2b1d3a00']); x.fillRect(0, 136, W, 12);
  return c;
})();
function drawFurn(f, t) {
  if (f.draw) { f.draw(f.r, t); return; }
  const [X, Y, w, h] = f.r, x = cx, S = (p, col, sh = 0, lw = 1) => toonShape(x, p, col, sh, lw), B = (a, b, c, d, r = 1.5) => rrP(X + a, Y + b, c, d, r), grain = (a, b, len, n, gap, col = '#7d4c24') => { for (let i = 0; i < n; i++) LINE(x, col, .4, X + a + (i * 5 % 7), Y + b + i * gap, X + a + len - (i * 3 % 8), Y + b + i * gap); };
  if (f.id === 'rug') { for (let i = 0; i < 9; i++) for (const s of [0, 1]) LINE(x, '#fff3cf', .8, X + (s ? w - 1 : 1), Y + 3 + i * 1.8, X + (s ? w + 3 : -3), Y + 3 + i * 1.8); S(B(0, 0, w, h, 4), '#d0485a'); x.strokeStyle = '#f4c95d'; x.lineWidth = 1.2; rrP(X + 4, Y + 3, w - 8, h - 6, 2.5)(x); x.stroke(); for (let i = 0; i < 5; i++) { const a = X + 14 + i * 16, b = Y + h / 2; x.fillStyle = i % 2 ? '#f4c95d' : '#fff3cf'; POLY(a - 6, b, a, b - 4.4, a + 6, b, a, b + 4.4)(x); x.fill(); x.fillStyle = '#8f2438'; POLY(a - 2.6, b, a, b - 2, a + 2.6, b, a, b + 2)(x); x.fill(); } }
  if (f.id === 'window') {
    S(B(-1, -1, w + 2, h + 2), '#b5814a', 1); x.save(); x.beginPath(); x.rect(X + 2, Y + 2, w - 4, h - 4); x.clip(); x.fillStyle = VGRAD(x, Y, Y + h, ['#6cbcff', '#dff4ff']); x.fillRect(X, Y, w, h); const cl = (t / 120) % 64; for (const [o, s] of [[0, 1], [30, .7]]) { const u = X - 8 + (cl + o) % 64; for (const [a, b, r] of [[-3, 0, 2], [0, -1.4, 2.8], [3.4, 0, 2.2]]) DOT(x, u + a * s, Y + 11 + o * .2 + b * s, r * s, '#fff'); } ELL(x, X + 12, Y + h - 1, 20, 9, '#7cc46f'); ELL(x, X + 38, Y + h, 18, 8, '#5aa555'); DOT(x, X + 34, Y + h - 10, 3, '#3f8f4a'); LINE(x, '#7a4a2a', 1, X + 34, Y + h - 8, X + 34, Y + h - 4); x.restore();
    LINE(x, '#b5814a', 2, X + w / 2, Y + 1, X + w / 2, Y + h - 1); LINE(x, '#b5814a', 2, X + 1, Y + h / 2, X + w - 1, Y + h / 2);
    for (const m of [0, 1]) { const e = m ? X + w + 4 : X - 4, i0 = m ? X + w - 11 : X + 11; S(P(x => { x.moveTo(e, Y - 3); x.lineTo(i0, Y - 3); x.quadraticCurveTo(i0 + (m ? 5 : -5), Y + 18, e + (m ? -4 : 4), Y + 25); x.lineTo(e + (m ? -2 : 2), Y + h + 3); x.lineTo(e + (m ? 2 : -2), Y + h + 3); x.closePath(); }), '#e8606e'); for (let k = 1; k < 4; k++) LINE(x, '#a8324a', .5, e + (i0 - e) * k / 4, Y - 1, e + (i0 - e) * k / 7, Y + 17); LINE(x, '#ffd23f', 1.4, e + (m ? -5 : -2), Y + 25.5, e + (m ? 2 : 5), Y + 25.5); }
    S(rrP(X - 8, Y - 5.4, w + 16, 2.8, 1.4), '#8a5a30', 0, .8); S(circleP(X - 8, Y - 4, 2), '#ffd23f', 0, .7); S(circleP(X + w + 8, Y - 4, 2), '#ffd23f', 0, .7); S(rrP(X - 3, Y + h, w + 6, 3, .8), '#d9a86a', 0, .8);
  }
  if (f.id === 'plant') { ELL(x, X + 9, Y + h, 8, 1.8, '#2b1d3a33'); for (const [ex, ey] of [[-8, -9], [8, -10], [-6, -16], [6, -17], [0, -21], [-9, -3], [9, -4]]) { S(P(x => { x.moveTo(X + 9, Y + 22); x.quadraticCurveTo(X + 9 + ex * .1, Y + 22 + ey, X + 9 + ex, Y + 22 + ey); x.quadraticCurveTo(X + 9 + ex, Y + 22 + ey * .35, X + 9, Y + 22); }), ey < -12 ? '#5fbd5a' : '#3f9a48', 0, .8); LINE(x, '#b4e89a', .4, X + 9 + ex * .2, Y + 22 + ey * .4, X + 9 + ex * .8, Y + 22 + ey * .9); } S(POLY(X + 3, Y + 22, X + 15, Y + 22, X + 13.4, Y + 34, X + 4.6, Y + 34), '#d9774a'); S(B(2, 20.4, 14, 3.6, 1), '#e8926a', 0, .9); LINE(x, '#fff3cf', .8, X + 5, Y + 28, X + 7, Y + 26.6, X + 9, Y + 28, X + 11, Y + 26.6, X + 13, Y + 28); }
  if (f.id === 'clock') { const a = X + 10, b = Y + 10; S(circleP(a, b, 10), '#a0612b', 1); S(circleP(a, b, 7.8), '#fff6e0', 0, .7); for (let i = 0; i < 12; i++) { const q = i * .5236, r = i % 3 ? 6.6 : 5.8; LINE(x, INK, i % 3 ? .4 : .8, a + Math.cos(q) * r, b + Math.sin(q) * r, a + Math.cos(q) * 7, b + Math.sin(q) * 7); } const s = (t / 1000) % 60 / 60 * 6.283; LINE(x, INK, 1.2, a, b, a + 3.2, b - 1.8); LINE(x, INK, .9, a, b, a - 1, b - 5.4); LINE(x, '#e8606e', .5, a, b, a + Math.sin(s) * 6, b - Math.cos(s) * 6); DOT(x, a, b, .9, '#e8606e'); }
  if (f.id === 'chair') { ELL(x, X + 9, Y + h, 10, 1.8, '#2b1d3a33'); S(B(2, 16, 2.6, 14, .6), '#a0612b', 0, .8); S(B(13.4, 17, 2.6, 13, .6), '#a0612b', 0, .8); LINE(x, '#7d4c24', 1.4, X + 4.6, Y + 25, X + 13.4, Y + 25); S(B(1.4, 0, 3, 17, 1), '#b5713a', 0, .8); S(B(1.4, 0, 12.4, 3.4, 1.4), '#c97f3c', 0, .8); S(B(1.4, 6, 11, 2.6, .8), '#c97f3c', 0, .7); S(B(11, 2, 2.4, 13, .8), '#b5713a', 0, .7); S(B(1, 13.6, 16, 3.6, 1.4), '#c97f3c', 0, .9); S(B(2, 11.6, 14, 3.2, 1.6), '#7dd3a0', 0, .8); LINE(x, '#c9f2d8', .6, X + 4, Y + 12.6, X + 12, Y + 12.6); }
  if (f.id === 'picture') { LINE(x, INK, .5, X + 7, Y, X + w / 2, Y - 5, X + w - 7, Y); S(B(0, 0, w, h, 1), '#c9a03b', 1); S(B(2.4, 2.4, w - 4.8, h - 4.8, .4), '#8fd0ff', 0, .6); x.save(); x.beginPath(); x.rect(X + 2.8, Y + 2.8, w - 5.6, h - 5.6); x.clip(); x.fillStyle = '#a5c6e4'; POLY(X + 2, Y + 14, X + 9, Y + 6, X + 15, Y + 13, X + 20, Y + 8, X + 29, Y + 15)(x); x.fill(); ELL(x, X + 9, Y + h, 13, 7, '#6ab04c'); ELL(x, X + 24, Y + h, 10, 6, '#4f9a3c'); DOT(x, X + 23, Y + 6, 2.2, '#ffd23f'); LINE(x, '#7a4a2a', .8, X + 9, Y + 16, X + 9, Y + 13); DOT(x, X + 9, Y + 12, 2.2, '#2f7a3a'); x.restore(); for (const [a, b] of [[1.2, 1.2], [w - 1.2, 1.2], [1.2, h - 1.2], [w - 1.2, h - 1.2]]) DOT(x, X + a, Y + b, .8, '#ffe9a0'); }
  if (f.id === 'lamp') { GLOW(x, X + 6, Y + 6, 24, '#ffe08a', (t / 700 | 0) % 6 ? '77' : '99'); S(B(5, 8, 2, 8, .6), '#8a7a60', 0, .7); S(B(1.6, 15, 8.8, 3, 1.2), '#a0612b', 0, .8); S(POLY(X + 3, Y, X + 9, Y, X + 12, Y + 8.6, X, Y + 8.6), '#ffe9a0', 0, .9); LINE(x, '#e0a84a', .8, X + .8, Y + 7.2, X + 11.2, Y + 7.2); for (const o of [4.4, 7.6]) LINE(x, '#e8c268', .4, X + o, Y + 1, X + 6 + (o - 6) * 2, Y + 6.6); LINE(x, '#fff', .5, X + 9.6, Y + 9, X + 9.6, Y + 12); }
  if (f.id === 'desk') { ELL(x, X + w / 2, Y + h, w / 2 + 2, 2, '#2b1d3a33'); S(B(2, 6, 4, 30, .6), '#a0612b', 0, .9); S(B(w - 18, 6, 16, 30, .8), '#a0612b', 0, .9); for (const b of [8, 17, 26]) { S(B(w - 16.4, b, 12.8, 8, .8), '#c08048', 0, .7); LINE(x, '#8a5228', .4, X + w - 15, Y + b + 2, X + w - 6, Y + b + 2); S(circleP(X + w - 10, Y + b + 4.4, 1.1), '#ffd23f', 0, .5); } S(B(-1, 0, w + 2, 6, 1.4), '#c97f3c'); LINE(x, '#e8b478', .7, X + 1, Y + 1.4, X + w - 1, Y + 1.4); grain(2, 3, w - 6, 2, 1.4); S(B(27, -2.6, 11, 3, .5), '#e8505b', 0, .6); S(B(28, -4.8, 9, 2.4, .5), '#4fa3e8', 0, .6); }
  if (f.id === 'shelf') { S(B(0, 0, w, h, 1.5), '#a0612b', 1.2); x.fillStyle = '#5f3a1c'; x.fillRect(X + 2.4, Y + 3, w - 4.8, h - 6); const R = rng(17); for (let s = 0; s < 4; s++) { const y = Y + 4 + s * 19.4; if (s === 2) { books(x, X + 3, y, 12, 14.6, R); S(circleP(X + 20, y + 10.4, 3.8), '#5fb8f0', 0, .7); ELL(x, X + 19, y + 9.6, 1.7, 1.2, '#6ab04c'); LINE(x, INK, .8, X + 17.6, y + 14.6, X + 22.4, y + 14.6); } else books(x, X + 3, y, w - 6, 14.6, R); S(rrP(X + 1.6, y + 14.8, w - 3.2, 2.6, .4), '#c08048', 0, .7); } S(rrP(X - 1, Y - 2, w + 2, 3.4, 1), '#b5713a', 0, .9); }
  if (f.id === 'sofa') { ELL(x, X + w / 2, Y + h, w / 2 + 3, 2, '#2b1d3a33'); for (const a of [6, w - 9]) S(B(a, h - 4, 3, 4, .5), '#7a4a26', 0, .7); S(B(5, 0, w - 10, 18, 5), '#4f86d0', 1); for (const a of [w * .3, w * .5, w * .7]) { DOT(x, X + a, Y + 7, 1, '#2f5a9a'); for (const o of [-1, 1]) LINE(x, '#3a6ab0', .4, X + a, Y + 7, X + a + o * 5, Y + 3); } S(B(8, 13, w / 2 - 8, 9, 2.5), '#6fa8ea', 0, .9); S(B(w / 2, 13, w / 2 - 8, 9, 2.5), '#6fa8ea', 0, .9); S(B(6, 20, w - 12, 5, 1.4), '#4477bd', 0, .8); S(B(0, 7, 10, h - 10, 4), '#5a92dc'); S(B(w - 10, 7, 10, h - 10, 4), '#5a92dc'); LINE(x, '#a8d0ff', .7, X + 3, Y + 9.6, X + 7, Y + 9); LINE(x, '#a8d0ff', .7, X + w - 7, Y + 9.6, X + w - 3, Y + 9); x.save(); x.translate(X + 17, Y + 10); x.rotate(-.2); S(rrP(-5, -5, 10, 10, 2.4), '#ffd23f', 0, .8); DOT(x, 0, 0, 1.8, '#fff'); x.restore(); }
  if (f.id === 'bed') { ELL(x, X + w / 2, Y + h, w / 2 + 2, 2, '#2b1d3a33'); S(B(4, h - 9, w - 6, 6, .8), '#a0612b', 0, .9); grain(8, h - 7, w - 16, 2, 2); S(B(5, 11, w - 8, 15, 3), '#fffaf0', 0, .9); S(B(7, 6.6, 19, 10, 4.4), '#ffffff', 0, .9); LINE(x, '#cfd6e6', .6, X + 11, Y + 11, X + 18, Y + 12); const q = B(24, 9, w - 27, 18, 4); S(q, '#ff8fa3'); x.save(); q(x); x.clip(); for (let a = 0; a < 7; a++) for (let b = 0; b < 3; b++) { x.fillStyle = (a + b) % 2 ? '#ffb3c1' : '#ff9fb2'; x.fillRect(X + 30 + a * 7, Y + 9 + b * 6, 6.6, 5.6); if ((a + b) % 2) DOT(x, X + 33.3 + a * 7, Y + 11.8 + b * 6, 1, '#fff'); } x.fillStyle = '#fff'; x.fillRect(X + 24, Y + 8, 4.6, 20); x.restore(); q(x); x.strokeStyle = INK; x.lineWidth = 1; x.stroke(); S(B(0, -3, 5.6, h + 3, 2.4), '#b5713a', 0, 1); S(B(w - 5, 6, 5, h - 6, 2.2), '#b5713a', 0, 1); DOT(x, X + 2.8, Y + 3, .9, '#ffd23f'); }
  if (f.id === 'closet') { ELL(x, X + w / 2, Y + h, w / 2 + 2, 2, '#2b1d3a33'); S(B(0, 0, w, h, 1.6), '#c08048', 1.2); S(B(-1.6, -2.6, w + 3.2, 5, 1.6), '#d99a5c', 0, .9); for (const m of [0, 1]) { const a = m ? w / 2 + .5 : 2.4; S(B(a, 5, w / 2 - 3, h - 22, .8), '#d0905a', 0, .8); for (const [b, d] of [[8, 16], [27, 19]]) { x.strokeStyle = '#8a5228'; x.lineWidth = .7; rrP(X + a + 2.4, Y + b, w / 2 - 7.8, d, 1)(x); x.stroke(); LINE(x, '#f0c090', .5, X + a + 3, Y + b + .9, X + a + w / 2 - 6.4, Y + b + .9); } S(circleP(X + w / 2 + (m ? 3 : -3), Y + 26, 1.2), '#ffd23f', 0, .5); } S(B(2.4, h - 15, w - 4.8, 11, .8), '#d0905a', 0, .8); grain(5, h - 12.6, w - 12, 2, 5.6); S(circleP(X + w / 2 - 6, Y + h - 9.6, 1.2), '#ffd23f', 0, .5); S(circleP(X + w / 2 + 6, Y + h - 9.6, 1.2), '#ffd23f', 0, .5); }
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
    const k = await buttons(['かぐや（家具を 買う）', 'きがえ（称号・衣装）', '村にもどる']);
    if (k === 2) { roomTag = null; return goVil(); }
    if (k === 1) return kigae(true);
    await furnShop();
  }
}
async function furnShop() {
  const left = FURN.filter(f => !roomHas(f.id) && f.craft == null);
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
// エリアの テーマ（6つ）ごとに 村の 形が ちがう。建物の しゅるいは どの 村も 同じ
const HOUSE_INFO = { guild: ['#3f7a5a', 'ギルド'], smith: ['#6e6880', 'かじや'], shop: ['#e8505b', 'どうぐや'], inn: ['#4fa3e8', 'やどや'], zk: ['#9b6fc4', 'としょかん'], room: ['#6ab04c', 'カエルのへや'] };
const FAC = {
  smith: { door: 1, t: 'かじや' }, guild: { door: 1, t: 'ギルド' },
  shop: { door: 1, t: 'もぐらの道具屋' }, inn: { door: 1, t: 'いぬの宿屋' }, zk: { door: 1, t: 'カワウソの図書館' }, room: { door: 1, t: 'カエルの へや' },
  mis: { ic: 'board', t: 'ミッション' }, req: { ic: 'post', t: 'おつかい' }, world: { ic: 'stone', t: 'せかいの石碑' }, kigae: { ic: 'tent', t: 'きがえ' },
  match: { ic: 'table', t: 'カードあわせ' }, tut: { ic: 'sign', t: 'あそびかた' }, fish: { ic: 'dock', t: 'つり' }, dojo: { ic: 'dojo', t: '修練場' },
  yat: { ic: 'stall', t: () => (window.WQ_YATAI || {}).stall || '屋台', if: () => !!window.WQ_YATAI },
  dun: { ic: 'cave', t: '物語ダンジョン', if: () => (window.WQ_STORY || []).length > 0 },
  ura: { ic: 'tower', t: 'かげの塔', if: () => lastDone() }, hard: { ic: 'star', t: 'つよさの ほし', if: () => lastDone() }
};
// ギルドの 中に うつした もの（村の 外には おかない）
const GUILD_IN = ['mis', 'req', 'world', 'kigae', 'match', 'tut', 'hard'];
// 村の 住人（話しかけると 一言。1日1回 単語の クイズ）。spr=ユーザーの 絵、folk=丸い キャラ
const RESIDENTS = [
  [{ spr: 't_kanmuri', nm: '王さまごっこの 子', lines: ['ぼくは この 村の 王さま…の つもり！ 犬が 家来だよ。', 'お店の もぐらさんは、ぼくの 王国で いちばん えらいんだ。', 'カエルくん、ステージを 3つ すすめたら きみも 王さまだね！'] },
   { spr: 't_fusen', nm: '風船リス', lines: ['風船で とんでたら、この 村に ついちゃった。', '上から 見ると、この 村は 道が まっすぐで わかりやすいよ。', 'もっと 高く とんだら、こおりの 山まで 見えるかな？'] },
   { folk: 'obaa', ci: 2, nm: '村の おばあさん', lines: ['宿屋の いぬは、むかしは もっと 小さかったのよ。', 'つかれたら 宿屋で やすむのが いちばんよ。', '池の さかなは、ことばを よく 聞いて いるらしいわ。'] },
   { folk: 'shounin', ci: 4, nm: '村の 八百屋', lines: ['草原の やさいは、ことばを かけると よく 育つんだ。', 'ぶどうの まものは、ほんとは あまずっぱい だけさ。', 'まいにち 10問 せいかいすると、いい ことが あるらしいぞ。'] }],
  [{ spr: 'yonin', nm: '森の 4人ぐみ', lines: ['イチ！ ニッ！ サン！ シー！ …ぼくたち、村では いい子だよ。', '4人で ならぶと、ことばも 4つ おぼえられるんだ。', '森の 道は くねくね。まよったら 広場に もどろう。'] },
   { folk: 'gakusha', ci: 1, nm: '森の 学者', lines: ['森の 木は、ことばを ささやく と いわれて いる。', '例文で おぼえた ことばは わすれにくい。ためして みたまえ。', 'この 村は 木の 輪の なかに ある。めずらしい だろう？'] },
   { folk: 'kodomo', ci: 3, nm: '森の 子ども', lines: ['きのこを さがしてたら、森の 学者さんに おこられた。', 'ほたるが ひかると、もう 夜なんだよ。', 'ねえ、かげの塔って ほんとに あるの？'] }],
  [{ spr: 'karasu', nm: 'ほら穴の からす', lines: ['カア。ここの からすは、あばれないよ。カア。', 'ひかる 石が すきでね。ひかりの石は 道具屋で 買えるよ。', '洞窟の 村は、まんなかの 広場から 4方向に 道が あるんだ。'] },
   { folk: 'tabibito', ci: 0, nm: 'ほら穴の 旅人', lines: ['この 村は 上の 出口から 出入り するんだ。', '地底湖の さかなは 目が 大きいぞ。', 'こだまが かえって くる ほど、ことばは 遠くまで とどく。'] },
   { folk: 'gakushi', ci: 5, nm: '地下の 楽師', lines: ['洞窟は 音が ひびいて いい 場所だ。', 'きみも 聞きとりの 練習を してみない？ つりで できるよ。', 'ワニの 歌は ひくくて こわいんだ。'] }],
  [{ spr: 't_kirin', nm: 'バスの キリン', lines: ['山の 上まで バスで 来たよ。さむい さむい。', 'この 村は 坂の 村。上の 家ほど ながめが いいよ。', 'こおった 湖でも つりが できるって ほんと？'] },
   { folk: 'obaa', ci: 0, nm: '山の おばあさん', lines: ['雪の 日は、ことばも 白く 見えるねえ。', 'あたたかい 宿屋で ひと休み していきなさい。', 'くまきは こわいけど、ほんとは さむがり なのよ。'] },
   { folk: 'kodomo', ci: 5, nm: '雪あそびの 子', lines: ['雪だるまを 3つ 作ったら、しろい3人に にてた！', 'この 坂を そりで すべると はやいよ。', 'てぶくろ、どこかで おとしちゃった…'] }],
  [{ spr: 'kumaki', nm: 'のんびり クマ', lines: ['海の 風は きもちいいなあ。', 'ここの 村は 浜べに そって ながーい んだ。', 'サメには 気をつけてね。かみつかれるよ。'] },
   { folk: 'shounin', ci: 1, nm: '浜の 魚屋', lines: ['けさ とれた さかな、ぴちぴち だよ！', 'さん橋の 先で つりを すると よく つれるぞ。', 'かには よこに 歩く。ことばは まっすぐ おぼえよう。'] },
   { folk: 'gakushi', ci: 3, nm: '浜の 楽師', lines: ['波の 音に あわせて 歌うのが すきなんだ。', '貝がらを 耳に あてると、ことばが 聞こえる 気が する。', '海の むこうに 城が 見える。あそこは こわいよ。'] }],
  [{ spr: 't_taiko', nm: '太鼓の どうぶつ', lines: ['ドン！ ドン！ 城の まちは いつも にぎやか！', 'この まちは まんなかの 大通りが 自まんなんだ。', '太鼓の リズムで ことばを おぼえると たのしいよ。'] },
   { folk: 'gakusha', ci: 4, nm: '城下の 学者', lines: ['城の 本だなには、ふるい ことばが ならんでいる。', '石の 力の ことを しらべて いるのだが…', 'さいごまで あきらめない ものが、ことばの 勇者だ。'] },
   { folk: 'tabibito', ci: 2, nm: '城下の 旅人', lines: ['まおうの 城の すぐ そばに 村が あるなんてね。', 'この まちは 左右 そっくりに 作られて いるんだ。', 'ここまで 来たなら、あと ひといき だよ。'] }]
];
const TOWN_SPECS = [
  // 0 はじまりの草原：上に 家が ならび、まんなかに 広場、右下に 池
  { roads: [[2, 6, 37, 6], [20, 6, 20, 21], [6, 13, 34, 13], [6, 6, 6, 13], [34, 6, 34, 13], [6, 4, 6, 6], [14, 4, 14, 6], [25, 4, 25, 6], [32, 4, 32, 6]], houses: { shop: [5, 2], inn: [13, 2], zk: [24, 2], room: [31, 2] }, pond: [27, 15, 8, 4],
    trees: [[3, 17, 2.5, 2.5], [11, 18, 3, 1.6], [16, 9.5, 2, 1.4], [26, 10, 2.4, 1.4], [37, 17, 2, 3], [37, 2.5, 1.5, 1.5], [2, 2.5, 1.2, 1.5], [9, 9.5, 1.5, 1.2]],
    at: { mis: [10, 8], req: [13, 8], world: [23, 9], kigae: [4, 11], match: [12, 15], tut: [18, 18], fish: [26, 16], dojo: [31, 14], yat: [23, 15], dun: [3, 8], ura: [36, 9], hard: [37, 11] },
    res: [[10, 4], [28, 8], [16, 15], [23, 18]], exit: [20, 21], start: [20, 19] },
  // 1 ささやきの森：木の 輪の なかの 村。家は 輪の 上と なかに ちらばる。右から 出る
  { roads: [[3, 8, 34, 8], [34, 8, 34, 15], [8, 15, 34, 15], [8, 8, 8, 15], [34, 11, 39, 11], [5, 6, 5, 8], [14, 6, 14, 8], [20, 13, 20, 15], [27, 13, 27, 15]],
    houses: { shop: [4, 4], inn: [13, 4], zk: [19, 11], room: [26, 11] }, pond: [12, 17, 8, 3], trees: 15,
    at: { mis: [10, 9], req: [12, 9], world: [24, 6], kigae: [30, 6], match: [24, 17], tut: [35, 13], fish: [11, 18], dojo: [30, 18], yat: [35, 9], dun: [6, 11], ura: [12, 12], hard: [15, 12] },
    res: [[31, 11], [4, 17], [22, 6]], exit: [39, 11], start: [37, 11] },
  // 2 こだまの洞窟：まんなかの 大広場から 4方向に 道。上から 出る。地底湖は 右上
  { roads: [[15, 8, 25, 13], [20, 0, 20, 8], [4, 10, 15, 10], [25, 10, 36, 10], [20, 13, 20, 18], [8, 18, 32, 18], [4, 8, 4, 10], [33, 8, 33, 10], [10, 16, 10, 18], [29, 16, 29, 18]],
    houses: { shop: [3, 6], inn: [32, 6], zk: [9, 14], room: [28, 14] }, pond: [24, 2, 8, 4], trees: 10,
    at: { mis: [14, 7], req: [26, 7], world: [18, 15], kigae: [13, 12], match: [27, 12], tut: [6, 12], fish: [23, 4], dojo: [35, 13], yat: [16, 20], dun: [3, 15], ura: [36, 4], hard: [34, 3] },
    res: [[12, 5], [31, 20], [17, 3]], exit: [20, 0], start: [20, 2] },
  // 3 こおりの山：坂の 村。下から 上へ だんだんに 家が ある。こおった 湖。右下から 出る
  { roads: [[3, 18, 36, 18], [36, 18, 36, 21], [5, 12, 5, 18], [5, 12, 30, 12], [30, 6, 30, 12], [10, 6, 30, 6], [8, 16, 8, 18], [21, 16, 21, 18], [14, 10, 14, 12], [23, 4, 23, 6]],
    houses: { shop: [7, 14], inn: [20, 14], zk: [13, 8], room: [22, 2] }, pond: [31, 14, 6, 3], trees: 11,
    at: { mis: [12, 17], req: [15, 17], world: [26, 11], kigae: [3, 10], match: [18, 10], tut: [33, 19], fish: [30, 15], dojo: [11, 4], yat: [27, 7], dun: [34, 4], ura: [3, 4], hard: [3, 6] },
    res: [[17, 4], [26, 15], [2, 15]], exit: [36, 21], start: [36, 19] },
  // 4 さざなみの海辺：浜べに そった 長い 道。下は 海、さん橋で つり。左から 出る
  { roads: [[0, 9, 37, 9], [5, 6, 5, 9], [11, 13, 14, 13], [14, 9, 14, 13], [23, 5, 23, 9], [31, 13, 34, 13], [34, 9, 34, 13], [20, 9, 20, 15]],
    houses: { shop: [4, 4], inn: [10, 11], zk: [22, 3], room: [30, 11] }, pond: [2, 17, 36, 3], trees: 9,
    at: { mis: [8, 8], req: [10, 8], world: [27, 8], kigae: [17, 11], match: [25, 12], tut: [36, 7], fish: [20, 16], dojo: [6, 14], yat: [27, 15], dun: [2, 13], ura: [33, 4], hard: [36, 4] },
    res: [[17, 5], [24, 15], [9, 15]], exit: [0, 9], start: [2, 9] },
  // 5 まおうの城：左右 そっくりの 城下町。まんなかの 大通りと 広場、上に お堀
  { roads: [[20, 13, 20, 21], [14, 8, 26, 12], [6, 10, 14, 10], [26, 10, 34, 10], [6, 4, 6, 10], [34, 4, 34, 10], [6, 16, 34, 16], [10, 14, 10, 16], [30, 14, 30, 16]],
    houses: { shop: [5, 2], inn: [9, 12], zk: [29, 12], room: [33, 2] }, pond: [16, 3, 9, 3], trees: 8,
    at: { mis: [13, 7], req: [27, 7], world: [18, 14], kigae: [12, 18], match: [27, 18], tut: [23, 19], fish: [20, 6], dojo: [3, 13], yat: [36, 13], dun: [3, 7], ura: [36, 7], hard: [37, 5] },
    res: [[16, 18], [24, 14], [9, 6]], exit: [20, 21], start: [20, 19] }
];
const ROAD4 = (g, x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => (g[y + dy] || [])[x + dx] === 1);
function makeTown(th) {
  const S = TOWN_SPECS[th], g = Array.from({ length: MH }, () => Array(MW).fill(0));
  const road = (x0, y0, x1, y1) => { for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) g[y][x] = 1; };
  const HOUSES = Object.entries(S.houses).map(([k, [hx, hy]]) => [hx, k, HOUSE_INFO[k][0], HOUSE_INFO[k][1], hy]);
  S.roads.forEach(r => road(...r));
  for (const [hx, , , , hy] of HOUSES) for (let y = hy; y <= hy + 1; y++) for (let x = hx; x < hx + 3; x++) g[y][x] = 2;
  const [px, py, pw, ph] = S.pond; for (let y = py; y < py + ph; y++) for (let x = px; x < px + pw; x++) g[y][x] = 4;
  { // かじやの 家：入り口の 前が 道、まわり 1マスに ほかの 家・池・村の ものが ない ところ
    const sh = HOUSES.find(h => h[1] === 'shop'), spots = [...Object.values(S.at), ...S.res, S.start, S.exit]; let best = null, bd = 1e9;
    for (let hy = 2; hy < MH - 4; hy++) for (let hx = 2; hx < MW - 5; hx++) {
      if (g[hy + 2][hx + 1] !== 1) continue; let ok = true;
      for (let y = hy; y <= hy + 1 && ok; y++) for (let x = hx; x < hx + 3; x++) if (g[y][x] !== 0) { ok = false; break; }
      for (let y = hy - 1; y <= hy + 2 && ok; y++) for (let x = hx - 1; x <= hx + 3; x++) if (g[y][x] === 2 || g[y][x] === 4) { ok = false; break; }
      if (!ok || spots.some(([x, y]) => x >= hx - 1 && x <= hx + 3 && y >= hy - 1 && y <= hy + 2)) continue;
      const d = Math.abs(hx - sh[0]) + Math.abs(hy - sh[4]); if (d < bd) { bd = d; best = [hx, hy]; }
    }
    if (best) { const [hx, hy] = best; HOUSES.push([hx, 'smith', HOUSE_INFO.smith[0], HOUSE_INFO.smith[1], hy]); for (let y = hy; y <= hy + 1; y++) for (let x = hx; x < hx + 3; x++) g[y][x] = 2; }
  }
  { // ギルド：5×3マスの 大きい たてもの。入り口（下の まんなか）の 前が 道。もとの けいじばんの ちかく
    const spots = [...Object.entries(S.at).filter(([k]) => !GUILD_IN.includes(k)).map(([, q]) => q), ...S.res, S.start, S.exit], aim = S.at.mis; let best = null, bd = 1e9;
    for (let hy = 2; hy < MH - 5; hy++) for (let hx = 2; hx < MW - 7; hx++) {
      if (g[hy + 3][hx + 2] !== 1) continue; let ok = true;
      for (let y = hy; y <= hy + 2 && ok; y++) for (let x = hx; x < hx + 5; x++) if (g[y][x] !== 0) { ok = false; break; }
      for (let y = hy - 1; y <= hy + 3 && ok; y++) for (let x = hx - 1; x <= hx + 5; x++) if (g[y][x] === 2 || g[y][x] === 4) { ok = false; break; }
      if (!ok || spots.some(([x, y]) => x >= hx - 1 && x <= hx + 5 && y >= hy - 1 && y <= hy + 3)) continue;
      const d = Math.abs(hx + 2 - aim[0]) + Math.abs(hy + 2 - aim[1]); if (d < bd) { bd = d; best = [hx, hy]; }
    }
    if (best) { const [hx, hy] = best; HOUSES.push([hx, 'guild', HOUSE_INFO.guild[0], HOUSE_INFO.guild[1], hy, 5, 3]); for (let y = hy; y <= hy + 2; y++) for (let x = hx; x < hx + 5; x++) g[y][x] = 2; }
  }
  // ふちの 木（出口は あける）
  for (let x = 0; x < MW; x++) { g[0][x] = 2; g[MH - 1][x] = 2; } for (let y = 0; y < MH; y++) { g[y][0] = 2; g[y][MW - 1] = 2; }
  g[S.exit[1]][S.exit[0]] = 1;
  const F = HOUSES.map(([hx, k, , , hy, hw = 3, hh = 2]) => ({ x: hx + (hw >> 1), y: hy + hh - 1, k, ...FAC[k] }));
  for (const [k, [x, y]] of Object.entries(S.at)) if (!GUILD_IN.includes(k)) F.push({ x, y, k, ...FAC[k] });
  RESIDENTS[th].forEach((r, i) => { const [x, y] = S.res[i]; F.push({ x, y, k: 'res', id: th * 10 + i, ...r, t: r.nm }); });
  // 木立ち（道・池・建物・村人から はなれた ところ）
  const R = rng(9 + th * 17), near = (x, y, d) => {
    for (let yy = y - d; yy <= y + d; yy++) for (let xx = x - d; xx <= x + d; xx++) { const t = (g[yy] || [])[xx]; if (t === 1 || t === 4) return true; }
    return F.some(f => Math.abs(f.x - x) <= 1 && Math.abs(f.y - y) <= 1) || HOUSES.some(([hx, , , , hy, hw = 3, hh = 2]) => y >= hy - 1 && y <= hy + hh && x >= hx - 1 && x <= hx + hw) || (Math.abs(x - S.start[0]) <= 1 && Math.abs(y - S.start[1]) <= 1);
  };
  let cl = S.trees; if (typeof cl === 'number') { const n = cl; cl = []; for (let k = 0; k < 400 && cl.length < n; k++) { const x = 2 + R() * (MW - 4), y = 2 + R() * (MH - 4); if (!near(x | 0, y | 0, 1)) cl.push([x, y, 1.2 + R() * 1.8, 1 + R() * 1.4]); } }
  const keep = th === 0 ? (x, y) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => (g[y + dy] || [])[x + dx] === 1 || (g[y + dy] || [])[x + dx] === 4) || F.some(f => f.k === 'res' && Math.abs(f.x - x) + Math.abs(f.y - y) <= 1) : (x, y) => near(x, y, 0) || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const t = (g[y + dy] || [])[x + dx]; return t === 1 || t === 4; }) || F.some(f => Math.abs(f.x - x) + Math.abs(f.y - y) <= 1);
  for (const [cx0, cy0, rx, ry] of cl) for (let y = 1; y < MH - 1; y++) for (let x = 1; x < MW - 1; x++) if (((x - cx0) / rx) ** 2 + ((y - cy0) / ry) ** 2 <= 1 && g[y][x] === 0 && !keep(x, y) && R() < .85) g[y][x] = 2;
  // 入り口は 歩けない ふつうの マス（ぶつかると 入る）
  for (const [hx, , , , hy, hw = 3, hh = 2] of HOUSES) g[hy + hh - 1][hx + (hw >> 1)] = 0;
  F.forEach(f => { if (!f.door) g[f.y][f.x] = 0; });
  const inn = HOUSES.find(h => h[1] === 'inn'), ex = S.exit, dir = ex[1] === MH - 1 ? 'down' : ex[1] === 0 ? 'up' : ex[0] === 0 ? 'left' : 'right';
  return { th, g, F, HOUSES, pond: S.pond, start: S.start, exit: ex, dir, innFront: [inn[0] + 1, inn[4] + 2] };
}
const TOWNS = TOWN_SPECS.map((_, th) => makeTown(th));
const TW = () => TOWNS[((AREAS[area] || AREAS[0]).th || 0) % 6];
// 村の 中で 歩いて 行ける マス（村の ものの ところで 止まる）
function townReach(T) {
  const stop = new Set(T.F.map(f => f.x + ',' + f.y)), seen = new Set([T.start.join()]), q = [T.start];
  while (q.length) { const [x, y] = q.shift(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, k = nx + ',' + ny, t = (T.g[ny] || [])[nx]; if (t == null || seen.has(k) || t === 2 || t === 4) continue; seen.add(k); if (!stop.has(k)) q.push([nx, ny]); } }
  return seen;
}
// 確認用：全部の 村で 建物・村人・出口に 行けるか
window.wqTownCheck = () => TOWNS.map(T => { const rs = townReach(T), miss = T.F.filter(f => !rs.has(f.x + ',' + f.y)).map(f => f.k + '@' + f.x + ',' + f.y); if (!rs.has(T.exit.join())) miss.push('exit'); if (!rs.has(T.innFront.join())) miss.push('innFront'); return { th: T.th, ok: !miss.length, miss }; });
const TOWN_ASK = {
  smith: null, fish: 'つりを する？（聞き取り）', match: 'カードあわせを する？', dojo: '修練場で 4択の 練習を する？', yat: '屋台で ちゅうもんの 練習を する？', dun: '物語ダンジョンに 入る？', ura: 'かげの塔に いどむ？', hard: 'つよさの ほしを しらべる？', tut: 'あそびかたを 見る？' };
const townF = (x, y) => TW().F.find(f => f.x === x && f.y === y && (!f.if || f.if()));
const fTitle = f => typeof f.t === 'function' ? f.t() : f.t || (TW().F.find(o => o.k === f.k && o.t) || {}).t;
let townPos = null;
const _townBg = {}; const makeTownBg = T => {
  const th = T.th, A = AREAS[th] || AREAS[0], [c, x] = mkHi(MAPW, MAPH), g = T.g, R = rng(5 + th * 13), base = th === 0 ? '#8bd873' : A.mapG;
  dGround(x, g, base, th, R);
  // 池：岸の 石・さざなみ・はす・あし（大きさに あわせて ちらす）
  const [qx, qy, qw, qh] = T.pond, X = qx * TS + 1, Y = MY + qy * TS + 1, pw = qw * TS - 2, ph = qh * TS - 2, sx = pw / 126, sy = ph / 62, pd = rrP(X, Y, pw, ph, 14);
  const W = th === 3 ? ['#7fc4e8', '#a8dcf2', '#d4f0fa'] : th === 2 ? ['#2f6fb0', '#3f8fcc', '#5fb0e0'] : ['#3f9fdc', '#5fc0f2', '#8fdcf6'];
  toonShape(x, rrP(X - 2, Y - 2, pw + 4, ph + 4, 16), th === 3 ? '#dfe9f2' : th === 4 ? '#f3e2b0' : '#c9b07a', 0, 1); toonShape(x, pd, W[1], 0, 1); x.save(); pd(x); x.clip(); x.fillStyle = VGRAD(x, Y, Y + ph, W); x.fillRect(X, Y, pw, ph);
  for (let i = 0; i < 46 * sx * sy; i++) { const u = X + R() * pw, v = Y + 4 + R() * (ph - 6); x.strokeStyle = R() < .7 ? '#ffffffaa' : '#2b78bd66'; x.lineWidth = .6; x.beginPath(); x.moveTo(u, v); x.quadraticCurveTo(u + 3, v - 1.4, u + 6, v); x.stroke(); }
  if (th === 3) for (let i = 0; i < 8; i++) { const u = X + 6 + R() * (pw - 12), v = Y + 6 + R() * (ph - 12); LINE(x, '#ffffffcc', .5, u, v, u + 5 + R() * 6, v + (R() - .5) * 5); }
  if (th < 2) for (const [u, v, s] of [[78, 16, 5], [90, 22, 4], [104, 44, 5.4], [58, 48, 4.4], [34, 14, 4]]) { const U = X + u * sx, V = Y + v * sy; ELL(x, U + .6, V + .8, s, s * .5, '#1f5a8a55'); toonShape(x, P(x => { x.moveTo(U, V); x.ellipse(U, V, s, s * .5, 0, .4, 6); x.closePath(); }), '#4fae5c', 0, .6); LINE(x, '#a4e39a', .4, U, V, U - s * .6, V - .6); if (s > 4.6) for (const o of [-1, 0, 1]) toonShape(x, P(x => x.ellipse(U + o * 1.2, V - 1.8, .8, 1.7, o * .4, 0, 7)), '#ff9db5', 0, .4); }
  x.restore();
  const nPeb = Math.round(44 * Math.max(1, sx)); for (let i = 0; i < nPeb; i++) { const q = i / nPeb, side = q < .5 ? 0 : 1, u = X + 8 + (q * 2 % 1) * (pw - 16), v = side ? Y + ph + .6 : Y - .6; if (R() < .72) pebble(x, u, v, 1.6 + R() * 1.2, ['#b0a6bd', '#c3bccb', '#9d93ab'][i % 3]); }
  if (th < 2 || th === 5) for (const [u, v] of [[118, 6], [122, 12], [6, 52], [112, 58]]) for (let k = 0; k < 5; k++) { const a = X + u * sx + (R() - .5) * 7, h = 6 + R() * 6; blade(x, a, Y + v * sy + 4, h, (R() - .5) * 3, '#24532a', 1.4); blade(x, a, Y + v * sy + 4, h, (R() - .5) * 3, '#5fb35a', .8); }
  if (th === 0) dRoad(x, g, '#ecd6a4', 2, true, 2, R, base); else dRoad(x, g, shade(A.mapP, th === 2 || th === 5 ? 18 : 8), 2, true, 2, R, th < 2 ? base : null);
  const inH = (tx, ty) => T.HOUSES.some(([hx, , , , hy, hw = 3, hh = 2]) => ty >= hy && ty < hy + hh && tx >= hx && tx < hx + hw);
  for (let ty = 0; ty < MH; ty++) { T.HOUSES.forEach(([hx, k, roof, label, hy, hw]) => { if (hw === 5) { if (hy + 1 === ty) dGuild(x, hx, hy, R); } else if (hy === ty) dHouse(x, hx, k, roof, label, 2, R, hy); }); for (let tx = 0; tx < MW; tx++) if (g[ty][tx] === 2 && !inH(tx, ty)) { if (th === 0) dTree(x, tx * TS + 8, MY + ty * TS + 15, .62, 2, R); else dDeco(x, A.deco, tx * TS + 8, MY + ty * TS + 15, th === 5 ? .5 : .6, R); } }
  // 出口の 矢印
  const ex = T.exit[0] * TS + 8, ey = MY + T.exit[1] * TS + 6, d = T.dir, lx = d === 'left' ? ex + 22 : d === 'right' ? ex - 22 : ex, ly = d === 'up' ? ey + 10 : d === 'left' || d === 'right' ? ey - 13 : ey, s = { down: '▼', up: '▲', left: '◀', right: '▶' }[d] + ' 村を出る';
  x.font = '900 7px "M PLUS Rounded 1c", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; toonShape(x, rrP(lx - 25, ly - 5.5, 50, 11, 3), '#f3cf8e', .8, .9); x.fillStyle = INK; x.fillText(s, lx, ly + .4);
  return c;
};
// えんとつの けむり
function townSmoke(t) { for (const [hx, , , , hy, hw] of TW().HOUSES) for (let k = 0; k < 4; k++) { const e = (t / 3600 + k / 4 + hx * .13) % 1; DOT(cx, hx * TS + (hw === 5 ? 64 : 38) + Math.sin(e * 5) * 2 + e * 3, 12 + (hy - 2) * TS + (hw === 5 ? 7 : 0) - e * 13, 1.2 + e * 2.4, `rgba(255,255,255,${.75 * (1 - e)})`); } }
function drawTownIcon(f, t) {
  const c0 = f.x * TS + 8, by = MY + f.y * TS + 15, S = (p, col, o = 0, lw = .8) => toonShape(cx, p, col, o, lw), wood = '#8a5228';
  ELL(cx, c0 + 1, by, 8, 2, '#1d3a2a44');
  if (f.ic === 'board') { for (const o of [-6.4, 4.4]) { S(rrP(c0 + o, by - 11, 2, 11, .5), wood); LINE(cx, '#5f3516', .3, c0 + o + 1, by - 5, c0 + o + 1, by - 1.5); } S(rrP(c0 - 8, by - 15, 16, 10, 1), '#c97f3c', .6); for (const v of [-11.6, -8.2]) LINE(cx, '#94581f', .35, c0 - 7.4, by + v, c0 + 7.4, by + v); S(POLY(c0 - 9.5, by - 14.6, c0 - 7, by - 18, c0 + 7, by - 18, c0 + 9.5, by - 14.6), '#d9574a'); for (let k = -6; k < 7; k += 3) LINE(cx, '#962f2a', .4, c0 + k, by - 17.6, c0 + k * 1.2, by - 15); for (const [o, v, col] of [[-6.2, -13.4, '#fff'], [-1.8, -12.8, '#fff3a8'], [2.6, -13.6, '#dff3ff']]) { S(rrP(c0 + o, by + v, 3.7, 5.6, .3), col, 0, .4); for (let k = 0; k < 3; k++) LINE(cx, '#8f86a3', .35, c0 + o + .7, by + v + 1.8 + k * 1.1, c0 + o + 3, by + v + 1.8 + k * 1.1); DOT(cx, c0 + o + 1.8, by + v + .6, .5, '#e8505b'); } }
  if (f.ic === 'post') { S(rrP(c0 - 1.2, by - 7, 2.4, 7, .5), wood); LINE(cx, '#5f3516', .3, c0, by - 5, c0, by - 1); S(P(x => { x.moveTo(c0 - 5.4, by - 6.4); x.lineTo(c0 - 5.4, by - 12); x.arc(c0, by - 12, 5.4, Math.PI, 0); x.lineTo(c0 + 5.4, by - 6.4); x.closePath(); }), '#e8505b', .6); LINE(cx, '#ff9a9f', .7, c0 - 3.6, by - 14.4, c0 - .6, by - 16.2); S(rrP(c0 - 3.2, by - 12, 6.4, 1.5, .6), '#3a1426', 0, .4); S(POLY(c0 - 2.2, by - 11.4, c0 - 1.4, by - 14.4, c0 + 2.6, by - 13.6, c0 + 2.2, by - 11.4), '#fffaf0', 0, .4); S(rrP(c0 - 2.4, by - 9.4, 4.8, 2, .4), '#fff', 0, .4); LINE(cx, INK, .8, c0 + 5.4, by - 8, c0 + 7, by - 8, c0 + 7, by - 13); S(rrP(c0 + 6.6, by - 14.4, 3, 2.2, .3), '#ffd23f', 0, .5); }
  if (f.ic === 'stone') { GLOW(cx, c0, by - 9, 14 + Math.sin(t / 400), '#ffe066', '77'); S(P(x => x.ellipse(c0, by - .6, 9, 2.4, 0, 0, 7)), '#9d93ab'); S(P(x => { x.moveTo(c0 - 6.4, by - 1); x.lineTo(c0 - 5.6, by - 12); x.quadraticCurveTo(c0, by - 20, c0 + 5.6, by - 12); x.lineTo(c0 + 6.4, by - 1); x.closePath(); }), '#b3a6d6', .5); cx.fillStyle = '#1a103022'; POLY(c0 + 2.6, by - 1, c0 + 3, by - 14.6, c0 + 5.6, by - 12, c0 + 6.4, by - 1)(cx); cx.fill(); for (const [o, v] of [[-3, -5], [0, -4], [3, -5.4]]) LINE(cx, '#6d5e94', .5, c0 + o - .8, by + v, c0 + o, by + v - 1.6, c0 + o + .8, by + v); LINE(cx, '#7a6a9e', .4, c0 - 4.6, by - 11, c0 - 3.4, by - 9, c0 - 4.2, by - 7.4); DOT(cx, c0, by - 10.6, 2.8, INK); DOT(cx, c0, by - 10.6, 2 + Math.sin(t / 300) * .4, '#ffe066'); DOT(cx, c0 - .6, by - 11.2, .6, '#fff'); for (const [o, v] of [[-7, -1], [7.4, -.4]]) ELL(cx, c0 + o, by + v, 2, .9, '#4fa85a'); }
  if (f.ic === 'tent') { const T = POLY(c0 - 8.6, by, c0, by - 15.5, c0 + 8.6, by); S(T, '#ff8fb8', .6); cx.save(); T(cx); cx.clip(); cx.fillStyle = '#fff'; for (const k of [-7.2, -2.8, 1.6, 6]) { POLY(c0, by - 15.5, c0 + k, by, c0 + k + 2.2, by)(cx); cx.fill(); } cx.restore(); S(POLY(c0, by - 11, c0 - 3, by, c0 + 3, by), '#5a2a4a', 0, .6); S(P(x => { x.moveTo(c0, by - 11); x.quadraticCurveTo(c0 - 1.6, by - 4, c0 - 4.4, by); x.lineTo(c0 - 2.4, by); x.quadraticCurveTo(c0 - .4, by - 5, c0, by - 11); }), '#ffd23f', 0, .5); LINE(cx, INK, .7, c0, by - 15.5, c0, by - 20); S(POLY(c0, by - 20, c0 + 5, by - 18.4 + Math.sin(t / 250) * .5, c0, by - 16.8), '#4fa3e8', 0, .5); LINE(cx, INK, .4, c0 - 4.5, by - 7.6, c0 - 10, by); LINE(cx, INK, .4, c0 + 4.5, by - 7.6, c0 + 10, by); }
  if (f.ic === 'table') { S(rrP(c0 - 1.2, by - 6, 2.4, 6, .5), wood); S(P(x => x.ellipse(c0, by - .4, 4, 1.2, 0, 0, 7)), wood, 0, .6); S(P(x => x.ellipse(c0, by - 6.4, 9, 3.6, 0, 0, 7)), '#a0612b'); S(P(x => x.ellipse(c0, by - 7.4, 9, 3.4, 0, 0, 7)), '#c97f3c'); ELL(cx, c0, by - 7.6, 7.4, 2.5, '#4fa85a'); for (const [o, v, col, r] of [[-4, -8, '#fff', -.2], [0, -7, '#ffe066', .1], [4, -8.2, '#fff', .25]]) { cx.save(); cx.translate(c0 + o, by + v); cx.rotate(r); S(rrP(-1.5, -1.7, 3, 3.2, .4), col, 0, .5); DOT(cx, 0, 0, .6, '#e8505b'); cx.restore(); } }
  if (f.ic === 'sign') { S(rrP(c0 - 1.2, by - 9, 2.4, 9, .5), wood); S(POLY(c0 - 7.4, by - 15.6, c0 + 5.4, by - 15.6, c0 + 8.6, by - 11.8, c0 + 5.4, by - 8, c0 - 7.4, by - 8), '#f0c070', .6); LINE(cx, '#c08a3a', .35, c0 - 6.4, by - 14.4, c0 + 4, by - 14.4); LINE(cx, '#c08a3a', .35, c0 - 5, by - 9.2, c0 + 4.6, by - 9.2); for (const o of [-6, 4.6]) DOT(cx, c0 + o, by - 11.8, .4, '#7a4a20'); cx.fillStyle = INK; cx.font = '900 6px "M PLUS Rounded 1c", sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('?', c0 - .4, by - 11.5); for (const o of [-3, 3.4]) tuft(cx, c0 + o, by + .4, .9, '#4f9f4a'); }
  if (f.ic === 'dock') { for (const o of [-6, 7]) S(rrP(c0 + o, by - 7, 2, 8, .5), '#7a4a26', 0, .7); S(rrP(c0 - 8, by - 7, 19, 6.6, .6), '#c48a52', .5); for (let k = -4; k < 10; k += 3.6) LINE(cx, '#8a5228', .5, c0 + k, by - 6.6, c0 + k, by - .8); S(rrP(c0 - 6.6, by - 11, 4.4, 4.8, .8), '#5fb8f0', 0, .7); LINE(cx, INK, .5, c0 - 6.6, by - 11, c0 - 4.4, by - 13.4, c0 - 2.2, by - 11); LINE(cx, INK, 1.4, c0 + 2, by - 6, c0 + 11, by - 18); LINE(cx, '#d9a86a', .7, c0 + 2, by - 6, c0 + 11, by - 18); LINE(cx, '#ffffffcc', .4, c0 + 11, by - 18, c0 + 13, by - 4 + Math.sin(t / 400)); DOT(cx, c0 + 13, by - 3.6 + Math.sin(t / 400), 1.2, INK); DOT(cx, c0 + 13, by - 3.6 + Math.sin(t / 400), .8, '#ff5a4d'); }
  if (f.ic === 'stall') { for (const o of [-7.6, 6]) S(rrP(c0 + o, by - 13, 1.6, 13, .4), wood, 0, .6); S(rrP(c0 - 8, by - 7.6, 16, 7.6, .8), '#c97f3c', .5); for (let k = -5; k < 8; k += 3) LINE(cx, '#8a5228', .4, c0 + k, by - 6.6, c0 + k, by - .6); S(rrP(c0 - 9, by - 8.8, 18, 2, .6), '#e0a05c', 0, .6); for (const [o, col] of [[-5, '#ff7a45'], [-1.4, '#ffd23f'], [2, '#ff7a45']]) S(P(x => { x.arc(c0 + o, by - 8.8, 1.5, Math.PI, 0); x.closePath(); }), col, 0, .5); for (let k = 0; k < 6; k++) { const u = c0 - 9.6 + k * 3.2; cx.fillStyle = k % 2 ? '#fff4e0' : '#e8433f'; cx.beginPath(); cx.moveTo(u + .6, by - 18.5); cx.lineTo(u + 2.8, by - 18.5); cx.lineTo(u + 3.2, by - 14); cx.arc(u + 1.6, by - 14, 1.6, 0, Math.PI); cx.closePath(); cx.fill(); cx.strokeStyle = INK; cx.lineWidth = .5; cx.stroke(); } LINE(cx, INK, .4, c0 + 9.4, by - 14, c0 + 9.4, by - 12); S(P(x => x.ellipse(c0 + 9.4, by - 10.4, 1.4, 1.8, 0, 0, 7)), '#ff4d5e', 0, .5); const e = t / 1400 % 1; DOT(cx, c0 - 1 + Math.sin(e * 6), by - 10 - e * 5, .8 + e, `rgba(255,255,255,${.6 * (1 - e)})`); }
  if (f.ic === 'cave') { S(P(x => { x.moveTo(c0 - 10, by); x.quadraticCurveTo(c0 - 11, by - 10, c0 - 6, by - 14); x.quadraticCurveTo(c0 - 1, by - 20, c0 + 5, by - 15); x.quadraticCurveTo(c0 + 11, by - 10, c0 + 10, by); x.closePath(); }), '#8a7bb0', .6); for (const p of [[-7, -11, -4, -8, -6, -5], [3, -16, 5, -13], [7.4, -9, 6.6, -5]]) LINE(cx, '#5f5288', .5, ...p.map((v, i) => (i % 2 ? by : c0) + v)); LINE(cx, '#c4b8e4', .7, c0 - 5, by - 13.6, c0 - .6, by - 16.8); S(P(x => { x.moveTo(c0 - 5, by); x.quadraticCurveTo(c0 - 5.4, by - 10.6, c0, by - 10.6); x.quadraticCurveTo(c0 + 5.4, by - 10.6, c0 + 5, by); x.closePath(); }), '#1a1230', 0, .8); for (const o of [-6.8, 6.8]) { GLOW(cx, c0 + o, by - 7, 5, '#ffb347', '88'); LINE(cx, '#8a5228', 1, c0 + o, by - 2.6, c0 + o, by - 6); ELL(cx, c0 + o, by - 7.2, .9, 1.5 + Math.sin(t / 90 + o) * .3, '#ff8a2a'); } for (const o of [-8, 8.4]) ELL(cx, c0 + o, by - .4, 2.2, 1, '#4fa85a'); }
  if (f.ic === 'tower') dDeco(cx, 'tower', c0, by, .62, rng(3));
  if (f.ic === 'anvil') { const gl = .7 + Math.sin(t / 180) * .3; GLOW(cx, c0 + 5, by - 6, 8 * gl, '#ff8a3c', '88'); S(rrP(c0 + 2, by - 7, 7, 7, 1), '#8a7a90', .5); S(P(x => { x.moveTo(c0 + 3.4, by - 7); x.quadraticCurveTo(c0 + 5.5, by - 12 - gl * 2, c0 + 7.6, by - 7); x.closePath(); }), '#ff9a3c', 0, .5); S(rrP(c0 - 3, by - 4, 5, 4, .6), '#5f5870', 0, .6); S(P(x => { x.moveTo(c0 - 8, by - 8.6); x.lineTo(c0 + 1.5, by - 8.6); x.lineTo(c0 + 1.5, by - 6); x.lineTo(c0 - 5, by - 6); x.quadraticCurveTo(c0 - 7.6, by - 6.4, c0 - 8, by - 8.6); x.closePath(); }), '#6e6880', .6); S(rrP(c0 - 4.6, by - 6.4, 4, 2.8, .4), '#5f5870', 0, .5); LINE(cx, '#ffffffaa', .5, c0 - 7, by - 8, c0 + .6, by - 8); }
  if (f.ic === 'dojo') { S(rrP(c0 - 1.2, by - 6, 2.4, 6, .5), wood); S(rrP(c0 - 7.6, by - 12.4, 15.2, 2.6, 1), '#c48a52'); for (const o of [-7.6, 7.6]) for (const d of [-1.2, 0, 1.2]) LINE(cx, '#e0b860', .6, c0 + o, by - 11.1, c0 + o * 1.22, by - 11.1 + d); S(rrP(c0 - 3.8, by - 15, 7.6, 9.6, 2.6), '#e8c48a'); for (const p of [[-2, -13, -1.4, -8], [.6, -13.4, .8, -11.6], [2.2, -13, 1.8, -7.6]]) LINE(cx, '#b8904e', .35, c0 + p[0], by + p[1], c0 + p[2], by + p[3]); S(circleP(c0, by - 17.6, 3.3), '#e8c48a'); for (const o of [-1.2, 1.2]) DOT(cx, c0 + o, by - 17.8, .45, INK); LINE(cx, INK, .4, c0 - .8, by - 16.2, c0 + .8, by - 16.2); S(P(x => { x.ellipse(c0, by - 19.6, 4.6, 1.1, 0, 0, 7); }), '#d9a03c', 0, .5); S(POLY(c0 - 2.6, by - 19.8, c0, by - 23, c0 + 2.6, by - 19.8), '#e8b450', 0, .5); S(rrP(c0 - 4, by - 11, 8, 1.9, .5), '#e8505b', 0, .5); LINE(cx, '#e8505b', .9, c0 + 1, by - 9.4, c0 + 2, by - 7); }
  if (f.ic === 'star') { S(rrP(c0 - 5.4, by - 2.4, 10.8, 2.6, .6), '#9d93ab'); S(rrP(c0 - 3.8, by - 5, 7.6, 3, .6), '#b3a6d6'); GLOW(cx, c0, by - 12, 13, '#ffe066', '77'); S(P(x => { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 2.8 : 6.4; x.lineTo(c0 + Math.cos(a) * r, by - 12 + Math.sin(a) * r); } x.closePath(); }), '#ffd23f'); cx.fillStyle = '#fff3a8'; for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * 1.2566; POLY(c0, by - 12, c0 + Math.cos(a) * 5.6, by - 12 + Math.sin(a) * 5.6, c0 + Math.cos(a - .628) * 2.5, by - 12 + Math.sin(a - .628) * 2.5)(cx); cx.fill(); } }
}
function drawTown(t) {
  { const T = TW(); cx.drawImage(_townBg[T.th] || (_townBg[T.th] = makeTownBg(T)), 0, 0); } townSmoke(t);
  drawGenDeco(TW(), t);
  const fs = TW().F.filter(f => (!f.if || f.if()) && !f.door);
  fs.filter(f => f.ic).forEach(f => drawTownIcon(f, t));
  for (const f of fs.filter(f => f.spr)) { const sp = SPR[f.spr] && SPR[f.spr][0]; if (!sp) continue; const k = Math.min(1, 40 / (sp.height / 2)), w = sp.width / 2 * k, h = sp.height / 2 * k, x = f.x * TS + 8, y = MY + f.y * TS + 15; cx.fillStyle = '#2b1d3a33'; cx.beginPath(); cx.ellipse(x, y + .5, w / 3, 1.6, 0, 0, 7); cx.fill(); cx.drawImage(sp, x - w / 2, y - h - Math.abs(Math.sin(t / 500 + f.x)) * .8, w, h); }
  for (const f of fs.filter(f => f.folk)) { const x = f.x * TS + 8, y = MY + f.y * TS + 15, bob = Math.abs(Math.sin(t / 420 + f.x)) * .8; cx.fillStyle = '#2b1d3a33'; cx.beginPath(); cx.ellipse(x, y + .5, 5, 1.6, 0, 0, 7); cx.fill(); cx.drawImage(folkSpr(f.folk, f.ci), x - 12, y - 27 - bob, 24, 28); }
  // 近くの ものの 名前
  cx.font = '900 6px "M PLUS Rounded 1c", sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  for (const f of fs) { if (Math.abs(f.x - pos.x) + Math.abs(f.y - pos.y) > 2) continue; const s = fTitle(f), tw = cx.measureText(s).width + 7, x = Math.min(cam.x + W - tw / 2 - 2, Math.max(cam.x + tw / 2 + 2, f.x * TS + 8)), y = MY + f.y * TS - (f.spr || f.folk ? 15 : 9); toonShape(cx, rrP(x - tw / 2, y - 5, tw, 10, 5), '#fff', .8, .9); cx.fillStyle = INK; cx.fillText(s, x, y + .3); }
  drawMapHero(t);
}
function renderTown(keepMsg) {
  goLock = false;
  scene = 'town'; foe.vis = false; hud(); clearOv();
  if (!keepMsg) msgEl.innerHTML = `${esc(AREAS[area].name)}の 村。<span class="tr">${esc(genTxt())}　コイン ${me.coins || 0}まい　${esc(dailyText())}${(CHESTS[area] || []).some((c, i) => c.hidden && !chestOpen(area, i)) ? '<br>うわさ：この あたりの 木の あいだに すきまが あるらしい…' : ''}</span><span class="tr">お店の 入り口・村の人・看板に ぶつかると 入れるよ。${{ down: '下', up: '上', left: '左', right: '右' }[TW().dir]}の 道から 村を 出る。</span>`;
  acts.innerHTML = `<div class="mapui"><div class="pad"><button type="button" data-d="0,-1" aria-label="うえ">▲</button><button type="button" data-d="-1,0" aria-label="ひだり">◀</button><button type="button" data-d="1,0" aria-label="みぎ">▶</button><button type="button" data-d="0,1" aria-label="した">▼</button></div><button type="button" id="tMenu">メニューで えらぶ</button><button type="button" id="tOut">村を出る</button>${yakuBtn()}</div>`;
  acts.querySelectorAll('.pad button').forEach(padHold);
  $('tMenu').onclick = () => { sfx('sel'); townPos = [pos.x, pos.y]; villageMenu(); };
  $('tOut').onclick = () => { sfx('hop'); leaveTown(); };
}
async function village() {
  if (guildBack !== false && guildBack === area) { guildBack = false; return guild(); }
  checkTitles();
  if (!me.pos || !me.pos.v || me.pos.a !== area) { me.pos = { a: area, x: VILLAGE[0], y: VILLAGE[1], v: 1 }; store(); }
  if (scene !== 'town') { const T = TW(), rs = townReach(T), p = townPos && rs.has(townPos.join()) && !townF(...townPos) ? townPos : T.start; [pos.x, pos.y] = p; pos.px = pos.py = 0; bgm('map'); }
  townPos = null; renderTown();
}
// 村の 住人：一言 しゃべる。1日1回だけ 単語の クイズ（正解で コイン1）
async function resTalk(f) {
  const nm = esc(f.t); acts.innerHTML = "";
  if (!await bondTalk(f)) await say(`<b>${nm}</b>「${esc(pick(f.lines))}」`);
  if (!me.resQ || me.resQ.d !== today()) me.resQ = { d: today(), ids: [] };
  if (!me.resQ.ids.includes(f.id)) {
    me.resQ.ids.push(f.id); store();
    await buttons(['▶ つぎへ']);
    await say(`<b>${nm}</b>「ところで、これ わかる？」`); await sleep(300);
    const pool = playPool(area), w = reviewPick(pool.length ? pool : STAGES[S0]), ok = await quizWord(w, 0);
    if (ok) { me.coins = (me.coins || 0) + 1; foodAdd('veg', 1); addGen(2); sfx('card'); store(); hud(); await say(`<b>${nm}</b>「すごい！ おれいに どうぞ。」<span class="tr">コイン +1・やさい +1・村の 元気 +2</span>`); }
    else await say(`<b>${nm}</b>「「${ko(w.w)}」は「${esc(w.m)}」だよ。」`);
  }
  await buttons(['▶ もどる']); renderTown();
}
function leaveTown() { held = null; walkQueue = []; townPos = null; [pos.x, pos.y] = VILLAGE; pos.px = pos.py = 0; me.pos = { a: area, x: pos.x, y: pos.y }; store(); renderMap(); }
async function townMove(dx, dy) {
  const nx = pos.x + dx, ny = pos.y + dy;
  if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) { leaveTown(); return false; }
  const f = townF(nx, ny); if (f) {
    walkQueue = []; held = null; sfx('sel'); townPos = [pos.x, pos.y]; me.pos = { a: area, x: VILLAGE[0], y: VILLAGE[1], v: 1, t: townPos }; store(); goLock = true;
    setTimeout(async () => {
      try {
        // ゲームが すぐ はじまる ところは、ぶつかったら まず きく
        if (f.k === 'res') return await resTalk(f);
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
  if (nx === TW().exit[0] && ny === TW().exit[1]) { leaveTown(); return false; }
  return true;
}


// ---------- 村を 意味のある 場所に（2027-01-01）：素材・鍛冶屋・衣装/家具づくり・料理・予習・村の元気・かくれた なかま ----------
const MATS = [
  { n: '草の糸', r: '光る若葉', c: '#7bd35a' }, { n: 'かたい木の実', r: '森のしずく', c: '#b5713a' }, { n: '黒い石', r: 'こだまの水晶', c: '#8a86b0' },
  { n: 'こおりの結晶', r: '雪花石', c: '#9fdcff' }, { n: '貝がら', r: '人魚のうろこ', c: '#ffb6c8' }, { n: '古いくさり', r: 'まおうの羽', c: '#8a6aa8' }
];
const thNow = () => ((AREAS[area] || AREAS[0]).th || 0) % 6;
const matName = k => MATS[+k[0]][k[1] === 'r' ? 'r' : 'n'];
const matHave = k => (me.mat || {})[k] || 0;
const matOk = list => !list || list.every(([k, n]) => matHave(k) >= n);
const matTxt = list => (list || []).map(([k, n]) => `${matName(k)}${matHave(k)}/${n}`).join('・');
const matPay = list => { (list || []).forEach(([k, n]) => { me.mat[k] = matHave(k) - n; }); };
function matAdd(k, n) { if (!n) return; me.mat = me.mat || {}; me.mat[k] = matHave(k) + n; }
// 鍛冶屋の ぶき・ぼうぐ（エリアの テーマごとに 1つずつ。コインは 武器屋の 7わり、素材は 2ばい）
const SMITH_REF = [40, 80, 130, 190, 260, 340];
const SMITH = [
  { id: 'w0', k: 'w', th: 0, name: 'わかくさの剣', atk: 5, ab: 'heal', abT: '正解すると ときどき HP+3' },
  { id: 'a0', k: 'a', th: 0, name: '草あみの ふく', def: 3, ab: 'exp', abT: 'けいけんち +15%' },
  { id: 'w1', k: 'w', th: 1, name: '木の実の ハンマー', atk: 9, ab: 'combo', abT: 'まちがえても れんぞくが 半分 のこる' },
  { id: 'a1', k: 'a', th: 1, name: '木の葉の マント', def: 5, ab: 'dodge', abT: 'ときどき 敵の こうげきを かわす' },
  { id: 'w2', k: 'w', th: 2, name: 'こだまの剣', atk: 13, ab: 'mp', abT: '正解すると ときどき MP+1' },
  { id: 'a2', k: 'a', th: 2, name: '水晶の よろい', def: 7, ab: 'coin', abT: 'まものの コイン +30%' },
  { id: 'w3', k: 'w', th: 3, name: 'こおりの剣', atk: 16, ab: 'time', abT: 'こたえる 時間 +3びょう' },
  { id: 'a3', k: 'a', th: 3, name: 'ゆきの 毛皮', def: 10, ab: 'regen', abT: 'まものを たおすと HP+2' },
  { id: 'w4', k: 'w', th: 4, name: 'さんごの やり', atk: 20, ab: 'shell', abT: 'からに こもった 敵にも ぜんぶ きく' },
  { id: 'a4', k: 'a', th: 4, name: '人魚の よろい', def: 12, ab: 'mat', abT: '素材が 出やすい' },
  { id: 'w5', k: 'w', th: 5, name: 'まおうの剣', atk: 25, ab: 'crit', abT: 'かいしんの いちげきが 出やすい' },
  { id: 'a5', k: 'a', th: 5, name: 'くさりかたびら', def: 15, ab: 'forget', abT: 'わすれの じゅもんを ふせぐ' }
];
SMITH.forEach(s => { s.price = Math.round(SMITH_REF[s.th] * .7); s.mat = [[s.th + 'n', 6], [s.th + 'r', 2]]; });
// 鍛冶屋の ぶきは、作った（きたえなおした）エリアの 道具屋の ぶきより 15% 強い。先の エリアで きたえなおすと 強くなる
const smithA = s => { const o = (me.ownedA || {})[s.id]; return o != null ? o : (me.owned || {})[s.id] ? s.th : area; };
const smithWepAtk = a => { const b = WEAPONS[Math.min(WEAPONS.length - 1, a + 1)].atk; return Math.max(b + 1, Math.round(b * 1.15)); };
const smithArmDef = a => { const b = ARMORS[Math.min(ARMORS.length - 1, a + 1)].def; return Math.max(b + 1, Math.round(b * 1.15)); };
const smithVal = (s, a) => s.k === 'w' ? smithWepAtk(a) : smithArmDef(a);
const smithPrice = (s, a) => Math.max(s.price, Math.round((s.k === 'w' ? WEAPONS : ARMORS)[Math.min(WEAPONS.length - 1, a + 1)].price * .7));
SMITH.forEach(s => Object.defineProperty(s, s.k === 'w' ? 'atk' : 'def', { get: () => smithVal(s, smithA(s)) }));
const SM = Object.fromEntries(SMITH.map(s => [s.id, s]));
const gearW = () => me.gear && me.gear.w && SM[me.gear.w];
const gearA = () => me.gear && me.gear.a && SM[me.gear.a];
const hasAb = ab => { const w = gearW(), a = gearA(); return !!((w && w.ab === ab) || (a && a.ab === ab)); };
// 衣装（頭の かざり）と 家具（へやに おく）も 素材で 作れる
const COSTUME = [
  { id: 'c0', th: 0, acc: 'flower', j: '花かんむり' }, { id: 'c1', th: 1, acc: 'acorn', j: 'どんぐりぼうし' }, { id: 'c2', th: 2, acc: 'lamp', j: 'ヘッドライト' },
  { id: 'c3', th: 3, acc: 'knit', j: 'ニットぼう' }, { id: 'c4', th: 4, acc: 'straw', j: 'むぎわらぼうし' }, { id: 'c5', th: 5, acc: 'horn', j: 'まおうの つの' }
];
COSTUME.forEach(c => { c.mat = [[c.th + 'n', 4], [c.th + 'r', 1]]; });
const CRAFT_FURN = [
  { id: 'vase', craft: 0, j: '花びん', n: { ko: '꽃병', en: 'vase', zh: '花瓶', fr: 'vase', it: 'vaso' }, r: [126, 112, 14, 22] },
  { id: 'stool', craft: 1, j: 'きのこの いす', n: { ko: '걸상', en: 'stool', zh: '凳子', fr: 'tabouret', it: 'sgabello' }, r: [150, 118, 18, 16] },
  { id: 'crystal', craft: 2, j: '水晶', n: { ko: '수정', en: 'crystal', zh: '水晶', fr: 'cristal', it: 'cristallo' }, r: [176, 106, 14, 28] },
  { id: 'snowman', craft: 3, j: 'ゆきだるま', n: { ko: '눈사람', en: 'snowman', zh: '雪人', fr: 'bonhomme de neige', it: 'pupazzo di neve' }, r: [290, 146, 20, 26] },
  { id: 'shell', craft: 4, j: '貝がら', n: { ko: '조개껍데기', en: 'seashell', zh: '贝壳', fr: 'coquillage', it: 'conchiglia' }, r: [100, 32, 24, 18] },
  { id: 'flag', craft: 5, j: '旗', n: { ko: '깃발', en: 'flag', zh: '旗子', fr: 'drapeau', it: 'bandiera' }, r: [252, 20, 20, 40] }
];
CRAFT_FURN.forEach(f => { f.p = 10; f.mat = [[f.craft + 'n', 3]]; f.draw = (r, t) => drawCraftFurn(f, r, t); FURN.push(f); });
function drawCraftFurn(f, [X, Y, w, h], t) {
  const x = cx, S = (p, col, sh = 0, lw = .9) => toonShape(x, p, col, sh, lw);
  if (f.id !== 'shell' && f.id !== 'flag') ELL(x, X + w / 2, Y + h, w / 2 + 1, 1.6, '#2b1d3a33');
  if (f.id === 'vase') { for (const [a, b, c] of [[-4, -6, '#ff7fa8'], [3, -8, '#ffd23f'], [0, -11, '#ff9a3c'], [5, -3, '#b98cff']]) { LINE(x, '#3f8a3e', .8, X + 7, Y + 8, X + 7 + a, Y + 8 + b); S(circleP(X + 7 + a, Y + 8 + b, 2.2), c, 0, .6); } S(P(x => { x.moveTo(X + 3, Y + 8); x.lineTo(X + 11, Y + 8); x.quadraticCurveTo(X + 14, Y + 16, X + 10, Y + h); x.lineTo(X + 4, Y + h); x.quadraticCurveTo(X, Y + 16, X + 3, Y + 8); x.closePath(); }), '#5fb8f0', 1); LINE(x, '#ffffffaa', .7, X + 5, Y + 11, X + 5, Y + 17); }
  if (f.id === 'stool') { S(rrP(X + 6, Y + 6, 6, h - 6, 1.4), '#fff3dc', 0); S(P(x => x.ellipse(X + 9, Y + 6, 9, 5, 0, Math.PI, 0)), '#e8505b', 1); for (const [a, b] of [[-5, -2], [0, -4], [4, -1.6]]) DOT(x, X + 9 + a, Y + 6 + b, 1.2, '#fff'); }
  if (f.id === 'crystal') { GLOW(x, X + 7, Y + 12, 18 + Math.sin(t / 500) * 2, '#9fe8ff', '66'); S(rrP(X + 1, Y + h - 5, 12, 5, 1.4), '#8a7bb0', 0); S(POLY(X + 7, Y, X + 12, Y + 9, X + 10, Y + h - 5, X + 4, Y + h - 5, X + 2, Y + 9), '#b9f0ff', 1); LINE(x, '#ffffffcc', .6, X + 7, Y + 2, X + 6, Y + h - 6); S(POLY(X + 2, Y + 12, X + 4, Y + 16, X + 3, Y + h - 5, X, Y + h - 5), '#8fd0ff', 0, .6); }
  if (f.id === 'snowman') { S(circleP(X + 10, Y + 18, 8), '#ffffff', 1); S(circleP(X + 10, Y + 7, 6), '#ffffff', 0); DOT(x, X + 8, Y + 6, .9, INK); DOT(x, X + 12, Y + 6, .9, INK); S(POLY(X + 10, Y + 8, X + 14, Y + 9, X + 10, Y + 9.6), '#ff9a3c', 0, .4); S(rrP(X + 5, Y - 1, 10, 3, 1), '#e8505b', 0, .6); LINE(x, '#8a5228', .8, X + 3, Y + 15, X - 2, Y + 11); LINE(x, '#8a5228', .8, X + 17, Y + 15, X + 22, Y + 11); }
  if (f.id === 'shell') { S(P(x => { x.moveTo(X + 2, Y + h); x.quadraticCurveTo(X - 1, Y + 4, X + 12, Y); x.quadraticCurveTo(X + 25, Y + 4, X + 22, Y + h); x.closePath(); }), '#ffc2d1', 1); for (const a of [-7, -3.5, 0, 3.5, 7]) LINE(x, '#e88aa5', .6, X + 12, Y + h - 1, X + 12 + a * 1.4, Y + 3); S(rrP(X + 8, Y + h - 2, 8, 3, 1), '#f7a8bd', 0, .6); }
  if (f.id === 'flag') { LINE(x, '#8a5228', 1.6, X + 2, Y, X + 2, Y + h); S(circleP(X + 2, Y, 1.6), '#ffd23f', 0, .5); const wv = Math.sin(t / 300) * 1.5; S(P(x => { x.moveTo(X + 3, Y + 2); x.quadraticCurveTo(X + 11, Y + wv, X + 19, Y + 3); x.lineTo(X + 19, Y + 17); x.quadraticCurveTo(X + 11, Y + 15 + wv, X + 3, Y + 18); x.closePath(); }), '#6a3a9a', 1); S(POLY(X + 9, Y + 6, X + 13, Y + 6, X + 11, Y + 13), '#e8505b', 0, .5); }
}
// 素材を 手に入れる（まものを たおしたとき）
async function dropMat(E, kind) {
  const th = thNow(); let n = 0, r = 0;
  if (kind === 'boss') { n = 3; r = 2; } else if (kind === 'strong') { n = 2; r = 1; }
  else { if (Math.random() < (hasAb('mat') ? .7 : .5)) n = 1; if (Math.random() < .05) r = 1; }
  if (hasAb('mat') && kind) n++;
  const S = party()[0];
  if (S.id === 'karasu' && (n || r) && mp >= 1) { mp--; n++; hud(); toast('からすが ひかる 素材を もう1こ 見つけてきた！'); }
  matAdd(th + 'n', n); matAdd(th + 'r', r);
  if (hasAb('coin') && E && E.gold) me.coins = (me.coins || 0) + Math.ceil(E.gold * .3);
  if (hasAb('regen')) heal(2);
  if (n || r) { store(); toast(`素材：${[n ? `${MATS[th].n}×${n}` : '', r ? `${MATS[th].r}×${r}` : ''].filter(Boolean).join('・')}`); }
}
// まちがえた あとの れんぞく
const comboAfterMiss = () => (hasAb('combo') || (stageBuff && stageBuff.ef === 'combo')) ? Math.floor(combo / 2) : 0;
// ---------- 料理（宿屋の いぬが 作る。次の ステージ 1回だけ きく） ----------
let stageBuff = null;
const RECIPES = [
  { id: 'yaki', j: 'やき魚', need: { fish: 2 }, ef: 'notime', t: 'さいしょの 3問は 時間せいげん なし' },
  { id: 'itame', j: 'やさいいため', need: { veg: 2 }, ef: 'combo', t: 'まちがえても れんぞくが 半分 のこる' },
  { id: 'nabe', j: '魚と やさいの なべ', need: { fish: 1, veg: 1 }, ef: 'guard', t: 'うける ダメージ -30%・わすれの じゅもんを ふせぐ' }
];
const foodTxt = () => `魚 ${(me.food || {}).fish || 0}・やさい ${(me.food || {}).veg || 0}`;
function foodAdd(k, n) { me.food = me.food || {}; me.food[k] = (me.food[k] || 0) + n; }
const bufEf = ef => !!(stageBuff && stageBuff.ef === ef);
function noTimeNow() { if (scene === 'battle' && stageBuff && stageBuff.ef === 'notime' && stageBuff.n > 0) { stageBuff.n--; return true; } return false; }
async function cooking() {
  while (true) {
    msgEl.innerHTML = `いぬ「なにを 作ろうか？ 次の ステージに もっていけるよ。」<span class="tr">食材：${foodTxt()}（魚は つり、やさいは カードあわせ・村の人の クイズで もらえる）${me.meal ? `<br>いま もっている 料理：${esc(me.meal.j)}（${esc(me.meal.t)}）` : ''}</span>`;
    const ok = r => Object.entries(r.need).every(([k, n]) => ((me.food || {})[k] || 0) >= n);
    const i = await buttons(RECIPES.map(r => `${r.j}${ok(r) ? '' : '（食材が たりない）'}<small>${Object.entries(r.need).map(([k, n]) => (k === 'fish' ? '魚' : 'やさい') + n).join('＋')}：${r.t}</small>`).concat(['もどる']), 'skills');
    if (i === RECIPES.length) return;
    const r = RECIPES[i];
    if (!ok(r)) { sfx('miss'); await say('いぬ「食材が たりないみたい。つりや カードあわせで あつめてきてね。」'); await sleep(800); continue; }
    if (me.meal) { msgEl.innerHTML = `いま もっている「${esc(me.meal.j)}」と とりかえる？`; if (await buttons(['とりかえる', 'やめる'], 'row') !== 0) continue; }
    Object.entries(r.need).forEach(([k, n]) => me.food[k] -= n);
    me.meal = { id: r.id, j: r.j, ef: r.ef, t: r.t }; me.cnt.cook = (me.cnt.cook || 0) + 1; addGen(1); store(); sfx('card');
    await say(`いぬ「はい、${esc(r.j)}！ おべんとうに して おいたよ。」<span class="tr">次の ステージで きく：${esc(r.t)}</span>`); await sleep(900);
  }
}
// ステージの はじめに 料理を 食べる
async function eatMeal() {
  stageBuff = null; if (!me.meal) return;
  const m = me.meal; me.meal = null; stageBuff = { ...m, n: 3 }; store();
  sfx('card'); await say(`おべんとうの ${esc(m.j)}を 食べた！<span class="tr">このステージだけ：${esc(m.t)}</span>`); await sleep(500);
  if (m.ef === 'full') heal(MAXH, MAXM);
}
// ---------- 村の 元気（村ごと。住人の おねがい・おつかい・屋台・料理などで たまる） ----------
const GEN_NEED = [8, 20, 40];
const GEN_EF = ['', '宿屋が 半額に なる', '道具屋の やくそう・石が 2わり引き、つりで 魚が 1ぴき おまけ', '城の ボス戦で この村の みんなが 応援に くる'];
const genPts = th => (me.gen || {})[th] || 0;
const genLv = th => GEN_NEED.filter(n => genPts(th) >= n).length;
function addGen(n, th = thNow()) {
  me.gen = me.gen || {}; const l0 = genLv(th); me.gen[th] = genPts(th) + n; const l1 = genLv(th);
  if (l1 > l0) { sfx('lvup'); toast(`${AREAS[th].name}の 村が 元気に なった！（Lv${l1}）　${GEN_EF[l1]}`); if (_townBg[th]) delete _townBg[th]; }
}
const genTxt = (th = thNow()) => { const l = genLv(th); return `村の 元気 Lv${l}${l < 3 ? `（つぎまで ${GEN_NEED[l] - genPts(th)}）` : '（さいこう）'}`; };
// 元気な 村の かざり（花・旗・ちょうちん）
const _genDeco = {};
function drawGenDeco(T, t) {
  const l = genLv(T.th); if (!l) return;
  if (!_genDeco[T.th]) { const R = rng(77 + T.th * 7), pts = []; for (let y = 1; y < MH - 1; y++) for (let x = 1; x < MW - 1; x++) if (T.g[y][x] === 0 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => T.g[y + dy][x + dx] === 1) && !T.F.some(f => Math.abs(f.x - x) <= 1 && Math.abs(f.y - y) <= 1) && R() < .16) pts.push([x * TS + 3 + R() * 10, MY + y * TS + 4 + R() * 9, (R() * 4) | 0]); _genDeco[T.th] = pts; }
  const C = ['#ff7fa8', '#ffd23f', '#ff9a3c', '#b98cff'];
  for (const [u, v, c] of _genDeco[T.th]) { LINE(cx, '#3f8a3e', .6, u, v + 3, u, v); DOT(cx, u, v, 1.7, C[c]); DOT(cx, u, v, .7, '#fff8d0'); }
  if (l >= 2) for (const [hx, , , , hy, hw = 3] of T.HOUSES) { const x0 = hx * TS - 2, x1 = (hx + hw) * TS + 2, y0 = MY + hy * TS - 4; cx.strokeStyle = '#5f3516'; cx.lineWidth = .5; cx.beginPath(); cx.moveTo(x0, y0); cx.quadraticCurveTo((x0 + x1) / 2, y0 + 6, x1, y0); cx.stroke(); for (let k = 1; k < 8; k++) { const q = k / 8, u = x0 + (x1 - x0) * q, v = y0 + 6 * 2 * q * (1 - q) * 1; toonShape(cx, POLY(u - 2, v, u + 2, v, u, v + 4), C[k % 4], 0, .4); } }
  if (l >= 3) for (const [hx, , , , hy, hw = 3, hh = 2] of T.HOUSES) for (const o of [-6, hw * TS + 6]) { const u = hx * TS + o, v = MY + (hy + hh - 2) * TS + 20, g = .8 + Math.sin(t / 400 + u) * .2; GLOW(cx, u, v, 9 * g, '#ffb347', '55'); toonShape(cx, rrP(u - 2.6, v - 3.5, 5.2, 7, 2.4), '#ff5a3c', 0, .5); LINE(cx, INK, .5, u, v - 5.5, u, v - 3.5); }
}
// ---------- かくれた なかま（一部の 住人と 話を かさねると なかまに なる） ----------
const COMP = {
  t_fusen: { th: 0, name: '風船リス', need: 5, label: 'ふわり', desc: 'まちがえた あと、風船で つぎの こうげきを 1回 かわす（MP2）',
    lines: ['風船で 空を とぶの、たのしいよ。カエルくんは どこまで 行ったの？', 'へえ、まものと たたかったんだ！ もっと 聞かせて！', 'ぼくの 風船なら、まものの こうげきも ふわっと よけられるかも…', '空から 見てると、カエルくんが がんばってるの わかるよ。', 'ねえ、こんど いっしょに 行っても いい？'] },
  t_kanmuri: { th: 0, name: '王さまごっこの 子', need: 4, label: '家来の ついげき', desc: '正解すると ときどき 犬の 家来が ついげき（MP1・ダメージ1.5ばい）',
    ex: () => [Object.keys(save.cleared).filter(s => save.cleared[s] > 0).length >= 10, 'ステージを 10こ クリアした 勇者なら、家来に…じゃなくて、なかまに なってあげる！'],
    lines: ['王さまに ぼうけんの 話を して まいれ！', 'ふむふむ。なかなかの 勇者じゃな。', '犬の 家来も、きみの 話が すきみたい。', 'わが 王国の 勇者に ふさわしいか、見きわめて おるぞ。'] },
  yonin: { th: 1, name: '森の 4人ぐみ', need: 4, label: '4人の 見ぬき', desc: 'まちがえた あと、まちがいを 3つ けす（MP3）',
    ex: () => [(me.cnt.prev || 0) >= 20, '修練場で 予習を 20こ した 人なら、4人で ついていく！'],
    lines: ['イチ！ ぼうけんの 話？', 'ニッ！ まものを たおしたの？', 'サン！ ぼくたち、道あんないは とくいなんだ。', 'シー！ …いつか 森の 外に 出て みたいなあ。'] },
  karasu: { th: 2, name: 'ほら穴の からす', need: 5, label: 'ひかりもの さがし', desc: 'まものを たおすと 素材を もう1こ 見つける（MP1）',
    ex: () => [me.items.ishi >= 1, 'カア。ひかりの石を 1こ くれたら、ついてって やるよ。', 'ishi'],
    lines: ['カア。ぼうけんの 話か。聞いて やるよ。', 'ひかる ものを 見つけるのは、おれの とくいわざ。', 'まものが おとす 素材にも、ひかる ものが あるんだぜ。カア。', 'おまえと いると、ひかる ものが 見つかりそうだ。', 'カア…　ここの 洞窟も、ちょっと あきてきた。'] },
  t_kirin: { th: 3, name: 'バスの キリン', need: 6, label: 'バスで ひとやすみ', desc: 'ピンチで HPを 35% かいふく＋つぎの 問題の 時間 +5びょう（MP2）',
    ex: () => [(me.cnt.cook || 0) >= 3, '料理を 3回 作った 人の おべんとう、食べて みたいなあ。そしたら バスを 出すよ！'],
    lines: ['バスの 旅の 話、すき？ ぼうけんの 話、聞かせて。', 'ふぶきの 中を 歩いて きたの？ すごいね。', 'このバス、まだまだ 走れるんだ。', 'あたたかい おべんとうが あれば、どこへ でも 行けるよ。', '山の 上は さむいね。いっしょに 下りない？', 'バスの 席、ひとつ あいてるよ。'] },
  kumaki: { th: 4, name: 'のんびり クマ', need: 5, label: 'おひるね', desc: 'ピンチで HPを 60% かいふく（MP5）',
    ex: () => [((me.food || {}).fish || 0) >= 3, 'さかなを 3びき くれたら、元気が 出て ついていけそう…', 'fish'],
    lines: ['ふあ…　ぼうけんの 話？ ゆっくり 聞くよ。', 'たくさん たたかったんだねえ。', 'おなかが すいたなあ。さかな、すきなんだ。', '海の 風で ねむくなるけど、きみと いると 目が さめる。', 'こんど いっしょに おひるね しよう。'] },
  t_taiko: { th: 5, name: '太鼓の どうぶつ', need: 7, label: 'リズム', desc: '3れんぞく 以上で こうげき +25%（MP なし）',
    ex: () => [(me.bestCombo || 0) >= 10, '10れんぞく 正解の リズムを 見せてくれたら、いっしょに 太鼓を ならすよ！'],
    lines: ['ドン！ ぼうけんの 話？ リズムよく 聞かせて！', 'ドン ドン！ いい 話だね。', 'ことばにも リズムが あるんだ。', 'れんぞくで 正解すると、太鼓みたいに ひびくよ。', '城の まちは にぎやかだけど、外の 世界も 見たい。', 'ドドン！ きみの リズム、すきだな。', 'ぼくの 太鼓、ぼうけんで ならして みたい！'] }
};
Object.entries(COMP).forEach(([id, c]) => { c.id = id; c.comp = 1; });
const compHave = () => Object.keys(me.comp || {}).filter(id => COMP[id]);
// 住人と 話したとき：前に 話してから たたかっていれば、仲よしが すすむ
async function bondTalk(f) {
  const c = COMP[f.spr]; if (!c || (me.comp || {})[f.spr]) return false;
  me.bond = me.bond || {}; me.bondK = me.bondK || {};
  const k = me.cnt.kill || 0, b = me.bond[f.spr] || 0, nm = esc(f.t);
  if (b < c.need) {
    if (me.bondK[f.spr] === k && b > 0) return false; // まだ たたかって いない：ふつうの 一言
    me.bond[f.spr] = b + 1; me.bondK[f.spr] = k; store();
    await say(`<b>${nm}</b>「${esc(c.lines[Math.min(b, c.lines.length - 1)])}」${b + 1 >= 2 ? '<span class="tr">（なんだか なかよく なってきた）</span>' : ''}`);
    if (b + 1 < c.need) return true;
    await buttons(['▶ つぎへ']);
  }
  const [ok, msg, pay] = c.ex ? c.ex() : [true];
  if (!ok) { await say(`<b>${nm}</b>「${esc(msg)}」`); return true; }
  if (pay) {
    await say(`<b>${nm}</b>「${esc(msg)}」`);
    const i = await buttons([pay === 'ishi' ? 'ひかりの石を 1こ わたす' : 'さかなを 3びき わたす', 'まだ わたさない'], 'row');
    if (i !== 0) return true;
    if (pay === 'ishi') me.items.ishi--; else me.food.fish -= 3;
  }
  msgEl.innerHTML = `<b>${nm}</b>が なかまに なりたそうに こちらを 見ている。<span class="tr">じゅもん「${esc(c.label)}」：${esc(c.desc)}</span>`;
  const j = await buttons(['なかまに する', 'また こんど'], 'row');
  if (j !== 0) return true;
  me.comp = me.comp || {}; me.comp[f.spr] = 1; store(); sfx('win'); burst(200, 90, ['#ffd23f', '#fff', '#7dff9b'], 30);
  await say(`${nm}が なかまに なった！<span class="tr">ギルドの テーブルや 受付で、メガネザルと こうたい できるよ。</span>`);
  return true;
}
async function partySwap() {
  const list = [ALLIES[0], ...compHave().map(id => COMP[id])], cur = party()[0].id;
  msgEl.innerHTML = `いっしょに 行く なかまを えらぼう。<span class="tr">いま：${esc(party()[0].name)}${party().length > 1 ? `（とりは いつも いっしょ）` : ''}${compHave().length ? '' : '<br>まだ なかまは メガネザルだけ。村の 人と なかよく なると…？'}</span>`;
  const i = await buttons(list.map(a => `${a.name}${a.id === cur ? '（いま）' : ''}<small>${esc(a.desc)}</small>`).concat(['もどる']), 'skills');
  if (i < list.length) { me.ally = list[i].id === 'megane' ? null : list[i].id; store(); sfx('card'); await say(`${esc(list[i].name)}と いっしょに 行く！`); await sleep(600); }
  return village();
}
// ---------- 鍛冶屋（エリアごと）：特殊能力つきの ぶき・ぼうぐ、衣装、家具 ----------
async function smith() {
  const th = thNow(), A = AREAS[area];
  scene = 'shopin'; shopId = 'kajiya'; clearOv(); parts.length = 0; amb.length = 0; hero.vis = false; foe.vis = false; hud(); bgm('title');
  await say(`かじや「${esc(MATS[th].n)}と ${esc(MATS[th].r)}が あれば、この あたりでしか 作れない ものを 作れるよ。」`);
  while (true) {
    me.owned = me.owned || {};
    const items = SMITH.filter(s => s.th === th), cos = COSTUME.find(c => c.th === th), fu = CRAFT_FURN.find(f => f.craft === th);
    msgEl.innerHTML = `${esc(A.name.replace(/ \d+$/, ''))}の かじや<span class="tr">コイン ${me.coins || 0}　素材：${esc(MATS[th].n)} ${matHave(th + 'n')}・${esc(MATS[th].r)} ${matHave(th + 'r')}（この あたりの まものが おとす。つよい まもの・ボスは ${esc(MATS[th].r)}も）</span>`;
    const rows = items.map(s => me.owned[s.id] ? `${s.name}（もっている）<small>${(s.k === 'w' ? 'ちから+' + s.atk : 'まもり+' + s.def) + (smithA(s) < area ? `・きたえなおすと +${smithVal(s, area)}` : '')}・${s.abT}</small>` : `${s.name}（${smithPrice(s, area)}コイン）<small>${s.k === 'w' ? 'ぶき　ちから+' + s.atk : 'ぼうぐ　まもり+' + s.def}・${s.abT}<br>素材：${matTxt(s.mat)}</small>`);
    rows.push(((me.cos_have || {})[cos.id] ? `${cos.j}（もっている）<small>衣装。へやの「きがえ」で つけられる</small>` : `${cos.j}（衣装）<small>素材：${matTxt(cos.mat)}</small>`));
    rows.push(roomHas(fu.id) ? `${fu.j}（へやに ある）<small>家具</small>` : `${fu.j}（家具・${fu.p}コイン）<small>素材：${matTxt(fu.mat)}</small>`);
    rows.push('そうびを かえる');
    const i = await buttons(rows.concat(['村にもどる']), 'skills');
    if (i === rows.length) return goVil();
    if (i === rows.length - 1) { await equipMenu(); continue; }
    const pay = async (cost, mat, fn) => {
      if ((me.coins || 0) < cost) { sfx('miss'); await say('かじや「コインが たりないね。」'); await sleep(700); return; }
      if (!matOk(mat)) { sfx('miss'); await say(`かじや「素材が たりないよ。」<span class="tr">${esc(matTxt(mat))}</span>`); await sleep(900); return; }
      me.coins -= cost; matPay(mat); fn(); store(); hud(); sfx('win'); burst(200, 100, ['#ffd23f', '#ff5a2a', '#fff'], 20);
    };
    if (i < items.length) {
      const s = items[i];
      if (me.owned[s.id]) {
        if (smithA(s) < area) {
          const rp = smithPrice(s, area), j = await buttons(['そうびする', `きたえなおす（${rp}コイン・${s.k === 'w' ? 'ちから+' + s.atk : 'まもり+' + s.def} → +${smithVal(s, area)}）<small>素材：${matTxt(s.mat)}</small>`, 'やめる'], 'skills');
          if (j === 2) continue;
          if (j === 1) { const a0 = smithA(s); await pay(rp, s.mat, () => { me.ownedA = me.ownedA || {}; me.ownedA[s.id] = area; me.gear = me.gear || {}; me.gear[s.k] = s.id; }); if (smithA(s) !== a0) { await say(`カン！ カン！　${esc(s.name)}を きたえなおした！　${s.k === 'w' ? 'ちから+' + s.atk : 'まもり+' + s.def}`); await sleep(800); } continue; }
        }
        me.gear = me.gear || {}; me.gear[s.k] = s.id; store(); sfx('card'); await say(`${esc(s.name)}を そうびした！`); await sleep(500); continue;
      }
      await pay(smithPrice(s, area), s.mat, () => { me.owned[s.id] = 1; me.ownedA = me.ownedA || {}; me.ownedA[s.id] = area; me.gear = me.gear || {}; me.gear[s.k] = s.id; });
      if (me.owned[s.id]) { await say(`カン！ カン！　${esc(s.name)}が できた！　そうびした。<span class="tr">${esc(s.abT)}</span>`); await sleep(800); }
    } else if (i === items.length) {
      if ((me.cos_have || {})[cos.id]) { me.cos = cos.id; store(); sfx('card'); await say(`${esc(cos.j)}を つけた！`); await sleep(500); continue; }
      await pay(0, cos.mat, () => { me.cos_have = me.cos_have || {}; me.cos_have[cos.id] = 1; me.cos = cos.id; });
      if ((me.cos_have || {})[cos.id]) { await say(`${esc(cos.j)}が できた！ さっそく つけてみた。`); await sleep(800); }
    } else {
      if (roomHas(fu.id)) { await say('かじや「へやに かざって あるね。」'); await sleep(600); continue; }
      await pay(fu.p, fu.mat, () => { me.room = me.room || {}; me.room[fu.id] = 1; me.cnt.furn = (me.cnt.furn || 0) + 1; });
      if (roomHas(fu.id)) { speak(fName(fu)); await say(`${ko(fName(fu))}（${esc(fu.j)}）が できた！ へやに かざったよ。`); await sleep(900); checkMissions(); }
    }
  }
}
async function equipMenu() {
  me.gear = me.gear || {};
  const ws = [null, ...SMITH.filter(s => s.k === 'w' && (me.owned || {})[s.id])], as = [null, ...SMITH.filter(s => s.k === 'a' && (me.owned || {})[s.id])];
  const nm = (s, k) => s ? `${s.name}（${k === 'w' ? 'ちから+' + s.atk : 'まもり+' + s.def}）` : (k === 'w' ? `${WEAPONS[me.st.wep].name}（ちから+${WEAPONS[me.st.wep].atk}）` : `${ARMORS[me.st.arm].name}（まもり+${ARMORS[me.st.arm].def}）`);
  msgEl.innerHTML = `どれを そうびする？<span class="tr">こうげき ${atkOf()}　まもり ${defOf()}</span>`;
  const rows = [...ws.map(s => `ぶき：${nm(s, 'w')}${(me.gear.w || null) === (s ? s.id : null) ? '（いま）' : ''}${s ? `<small>${s.abT}</small>` : ''}`), ...as.map(s => `ぼうぐ：${nm(s, 'a')}${(me.gear.a || null) === (s ? s.id : null) ? '（いま）' : ''}${s ? `<small>${s.abT}</small>` : ''}`)];
  const i = await buttons(rows.concat(['もどる']), 'skills');
  if (i === rows.length) return;
  if (i < ws.length) me.gear.w = ws[i] ? ws[i].id : null; else me.gear.a = as[i - ws.length] ? as[i - ws.length].id : null;
  store(); hud(); sfx('card');
}

// ---------- 店の 中の 質感（木目・かべ紙・じゅうたんの 毛なみ・すす） ----------
function woodGrain(x, X, Y, w, h, base, R, dens = 1, vert = false, al = .55) {
  x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip();
  if (vert) { x.translate(X + w, Y); x.rotate(Math.PI / 2); [X, Y, w, h] = [0, 0, h, w]; }
  const n = Math.max(2, Math.round(h / 1.7 * dens));
  for (let i = 0; i < n; i++) {
    const y0 = Y + R() * h, amp = .3 + R() * .9, fr = .04 + R() * .08, ph = R() * 6, dr = (R() - .5) * 1.2, dark = R() < .7;
    x.strokeStyle = dark ? shade(base, -34 - (R() * 16 | 0)) : shade(base, 26); x.globalAlpha = al * (dark ? .8 : .6); x.lineWidth = .25 + R() * .3;
    x.beginPath(); const x0 = X - 4 + R() * w * .3, len = w * (.4 + R() * .7);
    for (let u = 0; u <= len; u += 2.5) { const yy = y0 + Math.sin((x0 + u) * fr + ph) * amp + dr * u / len; u ? x.lineTo(x0 + u, yy) : x.moveTo(x0 + u, yy); }
    x.stroke();
  }
  x.globalAlpha = al;
  for (let k = 0; k < Math.round(w * h / 2600 * dens); k++) { // ふし
    const u = X + 4 + R() * (w - 8), v = Y + 2 + R() * Math.max(1, h - 4), rx = 1.2 + R() * 1.6;
    for (let r = 0; r < 3; r++) { x.strokeStyle = shade(base, -30 - r * 6); x.lineWidth = .3; x.beginPath(); x.ellipse(u, v, rx + r * 1.3, (rx + r * 1.3) * .45, 0, 0, 7); x.stroke(); }
    x.fillStyle = shade(base, -55); x.beginPath(); x.ellipse(u, v, rx * .6, rx * .3, 0, 0, 7); x.fill();
  }
  x.globalAlpha = 1; x.restore();
}
function fluffRug(x, a, b, rx, ry, R, n = 1600) {
  x.save(); x.beginPath(); x.ellipse(a, b, rx, ry, 0, 0, 7); x.clip();
  for (let i = 0; i < n; i++) {
    const t = R() * 6.283, r = Math.sqrt(R()), u = a + Math.cos(t) * rx * r, v = b + Math.sin(t) * ry * r, q = R(), l = .7 + R() * 1.1, d = (R() - .5) * 1.6;
    x.strokeStyle = q < .45 ? '#ffffff38' : q < .85 ? '#2b1d3a1f' : '#ffffff60'; x.lineWidth = .35 + R() * .25;
    x.beginPath(); x.moveTo(u, v); x.quadraticCurveTo(u + d * .5, v - l * .6, u + d, v - l); x.stroke();
  }
  x.fillStyle = VGRAD(x, b - ry, b + ry, ['#ffffff30', '#ffffff00', '#2b1d3a2a']); x.fillRect(a - rx, b - ry, rx * 2, ry * 2);
  x.restore();
  // ふさ（左右の はし）
  for (const m of [-1, 1]) for (let k = -5; k <= 5; k++) { const v = b + k * ry / 6.5, u = a + m * rx * Math.sqrt(Math.max(0, 1 - ((v - b) / ry) ** 2)); LINE(x, '#fff3cf', .7, u, v, u + m * (2.6 + R() * 1.2), v + (R() - .5) * .8); DOT(x, u + m * 3.6, v, .35, '#e8d8b0'); }
}
function wallTex(x, R, y0, y1, dark) {
  x.save(); x.beginPath(); x.rect(0, y0, W, y1 - y0); x.clip();
  for (let i = 0; i < 900; i++) DOT(x, R() * W, y0 + R() * (y1 - y0), .25 + R() * .45, R() < .5 ? '#ffffff22' : '#3a241414');
  for (let i = 0; i < 70; i++) { const u = R() * W, v = y0 + R() * (y1 - y0); LINE(x, '#3a24140f', .3, u, v, u + (R() - .5) * .6, v + 4 + R() * 8); }
  for (let i = 0; i < 5; i++) { const u = R() * W, v = y1 - 6 - R() * 14; GLOW(x, u, v, 10 + R() * 12, '#7a5a3a', '14'); }
  x.fillStyle = VGRAD(x, y1 - 14, y1, ['#3a241400', '#3a241428']); x.fillRect(0, y1 - 14, W, 14);
  for (const u of [0, W]) GLOW(x, u, y0, 60, dark ? '#1e1620' : '#5a3a20', dark ? '55' : '22');
  x.restore();
}
// かべ・はり・腰板・ゆか・じゅうたん（家具を かく 前）
function texRoomBase(x, id, R) {
  const dark = id === 'kajiya';
  wallTex(x, R, 7, 86, dark);
  woodGrain(x, 0, 0, W, 7, '#8a5a2e', R, 1.2);
  woodGrain(x, 0, 88, W, 20, '#b5814a', R, 1.1);
  for (let u = 0; u < W; u += 16) { LINE(x, '#ffffff33', .5, u + 3.4, 104.6, u + 12.6, 104.6); LINE(x, '#5f3a1c55', .5, u + 13.2, 92.4, u + 13.2, 104.4); }
  // ゆか：じゅうたんの ところは よけて 木目
  x.save(); x.beginPath(); x.rect(0, 108, W, H - 108); x.ellipse(160, 162, 93, 15, 0, 0, 7); x.clip('evenodd');
  woodGrain(x, 0, 108, W, H - 108, '#c4935a', R, 1.3);
  for (let i = 0; i < 14; i++) { const u = R() * W, v = 112 + R() * (H - 116); ELL(x, u, v, 8 + R() * 14, .6 + R() * .6, '#ffffff1c'); } // すりへった つや
  for (let i = 0; i < 40; i++) { const u = R() * W, v = 110 + R() * (H - 112); LINE(x, '#5f3a1c33', .3, u, v, u + 2 + R() * 4, v + (R() - .5)); } // ひっかき きず
  x.fillStyle = VGRAD(x, 108, 118, ['#2b1d3a30', '#2b1d3a00']); x.fillRect(0, 108, W, 10);
  x.restore();
  // じゅうたんの 毛なみ・ふさ・かげ
  ELL(x, 161, 166, 94, 14, '#2b1d3a22');
  fluffRug(x, 160, 162, 92, 14, R);
}
// すすで よごれた かじや（家具の あとに うすく かさねる）
function texSoot(x, R) {
  x.save(); x.beginPath(); x.rect(0, 0, W, 108); x.clip();
  x.fillStyle = '#2a181014'; x.fillRect(0, 0, W, 108);
  GLOW(x, 47, 16, 56, '#1e1620', '66'); GLOW(x, 47, 70, 30, '#1e1620', '40'); GLOW(x, 100, 30, 16, '#1e1620', '40'); GLOW(x, 220, 30, 16, '#1e1620', '40');
  for (let i = 0; i < 12; i++) { const u = R() * W, w = 10 + R() * 30; x.fillStyle = VGRAD(x, 7, 7 + 10 + R() * 20, ['#1e162050', '#1e162000']); x.fillRect(u, 7, w, 30); }
  for (let i = 0; i < 26; i++) { const u = R() * W, v = 7 + R() * 6; LINE(x, '#1e162033', .5 + R() * .6, u, v, u + (R() - .5), v + 6 + R() * 22); } // たれた すす
  for (let i = 0; i < 260; i++) { const u = 10 + R() * 90, v = 8 + R() * 96; DOT(x, u, v, .3 + R() * .5, '#1e16202a'); }
  x.restore();
  // ゆかの こげあと・はい・すすの 足あと
  x.save(); x.beginPath(); x.rect(0, 108, W, H - 108); x.clip();
  GLOW(x, 48, 114, 34, '#1e1620', '55'); ELL(x, 48, 112, 26, 5, '#1e162033');
  for (let i = 0; i < 220; i++) { const t = R() * 6.283, r = R() * 40; DOT(x, 48 + Math.cos(t) * r * 1.4, 113 + Math.abs(Math.sin(t)) * r * .35, .3 + R() * .5, R() < .6 ? '#8a8296aa' : '#2b2b3388'); }
  for (let k = 0; k < 5; k++) { const u = 78 + k * 16, v = 150 - k * 6 + (k % 2) * 4; ELL(x, u, v, 2.4, 1.4, '#1e162040'); for (const o of [-2, 0, 2]) DOT(x, u + o, v - 2.2, .7, '#1e162040'); }
  for (let i = 0; i < 80; i++) DOT(x, R() * W, 110 + R() * (H - 110), .3 + R() * .4, '#1e162026');
  x.restore();
}
// カウンター（まえの 板）
function texCounter(y, id, R) {
  woodGrain(y, 76, 104, 168, 34, '#9a6a3a', R, 1.3);
  LINE(y, '#ffffff55', .8, 78, 105.2, 242, 105.2);
  for (let i = 0; i < 16; i++) { const u = 80 + R() * 160, v = 106 + R() * 4; LINE(y, '#5f3a1c44', .3, u, v, u + 3 + R() * 6, v + (R() - .5) * .8); }
  for (let u = 82; u < 240; u += 27) for (const [a, b] of [[u + 1.6, 114.6], [u + 19.4, 114.6], [u + 1.6, 130.4], [u + 19.4, 130.4]]) DOT(y, a, b, .45, '#4a2e14');
  if (id === 'kajiya') { y.save(); y.beginPath(); y.rect(76, 104, 168, 34); y.clip(); GLOW(y, 96, 120, 30, '#1e1620', '40'); for (let i = 0; i < 70; i++) DOT(y, 76 + R() * 168, 104 + R() * 34, .3 + R() * .5, '#1e162030'); y.restore(); }
}

// ---------- ギルド（2027-01-01）：なかまの へんせい・いらいボード・おつかい・なかよし帳・せかいの石碑・カードあわせ。中は 歩ける ----------
// 村の 大きい たてもの（5×3マス）
function dGuild(x, hx, hy, R) {
  const L = hx * TS + 1, w = 78, C = L + w / 2, bot = MY + (hy + 3) * TS - 2, m1 = bot - 19, top = bot - 41, rt = top - 17, roof = '#3f7a5a', wood = '#8a5228', wl = '#fff0cf';
  x.fillStyle = '#1d3a2a44'; x.beginPath(); x.ellipse(C + 3, bot + .5, w / 2 + 5, 4, 0, 0, 7); x.fill();
  // えんとつ
  toonShape(x, rrP(L + 60, rt - 3, 6, 14, .5), '#b8604a', .8, .8); for (let i = 0; i < 4; i++) LINE(x, '#7d3a2c', .35, L + 60.5, rt + i * 2.6, L + 65.5, rt + i * 2.6); toonShape(x, rrP(L + 59, rt - 4.5, 8, 2.4, .6), '#d98a6c', 0, .7);
  // 2かい：しっくいと 木の わく
  toonShape(x, rrP(L + 3, top, w - 6, m1 - top + 1, 1), wl, 1.2);
  x.save(); rrP(L + 3.6, top, w - 7.2, m1 - top, 1)(x); x.clip(); for (let i = 0; i < 44; i++) { const a = L + R() * w, b = top + R() * 22; LINE(x, '#e3c795', .4, a, b, a + 1.5 + R() * 2.5, b); } x.fillStyle = '#00000022'; x.fillRect(L, top, w, 4); x.restore();
  const beam = (a, b, ww, hh) => { toonShape(x, rrP(a, b, ww, hh, .4), wood, 0, .6); woodGrain(x, a, b, ww, hh, wood, R, 2.5, hh > ww); };
  for (const u of [L + 3, L + 25, L + w - 27.4, L + w - 5.4]) beam(u, top, 2.4, m1 - top);
  beam(L + 3, top, w - 6, 2.2); beam(L + 3, m1 - 2.2, w - 6, 2.4);
  for (const [a, b, c2, d] of [[L + 5.4, m1 - 2, L + 12, top + 2], [L + w - 5.4, m1 - 2, L + w - 12, top + 2]]) { LINE(x, INK, 2.2, a, b, c2, d); LINE(x, wood, 1.3, a, b, c2, d); }
  const win = (a, b, ww, hh) => { toonShape(x, rrP(a - 1, b - 1, ww + 2, hh + 2, .8), '#b8783c', 0, .7); x.fillStyle = VGRAD(x, b, b + hh, ['#fff3b0', '#ffc65c']); x.fillRect(a, b, ww, hh); LINE(x, '#7a4a20', .6, a + ww / 2, b, a + ww / 2, b + hh); LINE(x, '#7a4a20', .6, a, b + hh / 2, a + ww, b + hh / 2); x.fillStyle = '#ffffff88'; x.fillRect(a + .6, b + .6, ww / 2 - 1.2, 1); };
  for (const a of [L + 13, L + w - 20]) { win(a, top + 5, 7, 8); toonShape(x, rrP(a - 1, top + 14, 9, 2, .5), '#a0612b', 0, .5); for (let i = 0; i < 4; i++) DOT(x, a + .2 + i * 2.2, top + 13.6, .9, ['#ff7f9b', '#fff', '#ffd23f', '#3f9a48'][i]); }
  // 1かい：石づみ
  toonShape(x, rrP(L + 1, m1, w - 2, bot - m1, 1), '#c3bccb', 1.2);
  x.save(); rrP(L + 1.6, m1, w - 3.2, bot - m1 - .6, 1)(x); x.clip();
  for (let r = 0; r < 5; r++) for (let a = L - (r % 2) * 4; a < L + w; a += 8) { const v = m1 + r * 4; toonShape(x, rrP(a + .3, v + .3, 7.4, 3.6, 1), shade('#b0a6bd', (R() * 30 | 0) - 15), 0, .4); x.fillStyle = '#ffffff55'; x.fillRect(a + 1.2, v + 1, 3, .5); }
  x.fillStyle = '#00000022'; x.fillRect(L, m1, w, 3); x.restore();
  // 1かいの アーチまど
  for (const a of [L + 8, L + w - 18]) {
    toonShape(x, P(x => { x.moveTo(a, m1 + 15); x.lineTo(a, m1 + 7); x.arc(a + 5, m1 + 7, 5, Math.PI, 0); x.lineTo(a + 10, m1 + 15); x.closePath(); }), '#8a5228', .8);
    x.save(); P(x => { x.moveTo(a + 1, m1 + 14); x.lineTo(a + 1, m1 + 7); x.arc(a + 5, m1 + 7, 4, Math.PI, 0); x.lineTo(a + 9, m1 + 14); x.closePath(); })(x); x.clip(); x.fillStyle = VGRAD(x, m1 + 2, m1 + 15, ['#fff3b0', '#ffb84c']); x.fillRect(a, m1, 10, 16); x.restore();
    LINE(x, '#7a4a20', .6, a + 5, m1 + 2.5, a + 5, m1 + 14.4); LINE(x, '#7a4a20', .5, a + 1, m1 + 9, a + 9, m1 + 9);
  }
  // たれまく
  for (const a of [C - 16, C + 12]) { toonShape(x, POLY(a, m1 + 1, a + 4, m1 + 1, a + 4, m1 + 12, a + 2, m1 + 10, a, m1 + 12), '#3f7a5a', .5, .6); LINE(x, '#e8c560', .4, a + .5, m1 + 2.4, a + 3.5, m1 + 2.4); DOT(x, a + 2, m1 + 6, 1, '#e8c560'); }
  // 大きな とびら
  toonShape(x, P(x => { x.moveTo(C - 7.5, bot); x.lineTo(C - 7.5, bot - 9); x.arc(C, bot - 9, 7.5, Math.PI, 0); x.lineTo(C + 7.5, bot); x.closePath(); }), '#8a7d96', 1, .9);
  toonShape(x, P(x => { x.moveTo(C - 6, bot); x.lineTo(C - 6, bot - 9); x.arc(C, bot - 9, 6, Math.PI, 0); x.lineTo(C + 6, bot); x.closePath(); }), '#a0612b', .5, .6);
  woodGrain(x, C - 6, bot - 15, 12, 15, '#a0612b', R, 2.5, true);
  LINE(x, '#6b3c18', .6, C, bot - 15, C, bot); for (const v of [bot - 11, bot - 4.5]) LINE(x, '#4b4458', .9, C - 5.8, v, C + 5.8, v);
  for (const o of [-1.8, 1.8]) { x.strokeStyle = '#c9a03b'; x.lineWidth = .6; x.beginPath(); x.arc(C + o, bot - 7.4, 1, 0, 7); x.stroke(); }
  toonShape(x, rrP(C - 11, bot - .6, 22, 2.6, .9), '#c3bccb', 0, .7); LINE(x, '#ffffff99', .5, C - 9, bot + .2, C + 8, bot + .2);
  // 屋根
  const RP = P(x => { x.moveTo(L - 4, top + 2.5); x.lineTo(L + 7, rt); x.lineTo(L + w - 7, rt); x.lineTo(L + w + 4, top + 2.5); x.closePath(); });
  const tiles = (path, col, y0, hh) => { x.save(); path(x); x.clip(); const rows = 6, rh = hh / rows; for (let r = 0; r < rows; r++) for (let a = L - 6 + (r % 2 ? 2.2 : 0); a < L + w + 6; a += 4.4) { const b = y0 + r * rh; x.fillStyle = shade(col, (R() * 34 | 0) - 14); x.beginPath(); x.moveTo(a, b - 1); x.lineTo(a, b + rh * .5); x.quadraticCurveTo(a + 2.2, b + rh * 1.35, a + 4.4, b + rh * .5); x.lineTo(a + 4.4, b - 1); x.closePath(); x.fill(); x.strokeStyle = shade(col, -75); x.lineWidth = .4; x.stroke(); LINE(x, '#ffffff55', .4, a + 1, b + .7, a + 1, b + rh * .5); } const sh = x.createLinearGradient(L, 0, L + w, 0); sh.addColorStop(0, '#ffffff30'); sh.addColorStop(.5, '#ffffff00'); sh.addColorStop(1, '#1a103038'); x.fillStyle = sh; x.fillRect(L - 6, y0 - 12, w + 12, hh + 14); x.restore(); };
  toonShape(x, RP, roof, 1.3); tiles(RP, roof, rt, 19.5); RP(x); x.strokeStyle = INK; x.lineWidth = LW; x.stroke(); toonShape(x, rrP(L + 5.5, rt - 1.8, w - 11, 3, 1.4), shade(roof, 24), 0, .8);
  // まんなかの 三角屋根と エンブレム
  const GP = POLY(C - 16, top + 3, C, rt - 9, C + 16, top + 3);
  toonShape(x, GP, shade(roof, 10), 1.2); tiles(GP, shade(roof, 10), rt - 9, 28); GP(x); x.strokeStyle = INK; x.lineWidth = LW; x.stroke();
  toonShape(x, POLY(C - 9, top + 1.5, C, rt - 2, C + 9, top + 1.5), wl, .8); woodGrain(x, C - 9, rt - 2, 18, top - rt + 3, '#e8d4a8', R, 1.4);
  guildEmblem(x, C, top - 6, .62);
  // 旗
  for (const [a, dir] of [[L + 3, 1], [L + w - 3, -1]]) { LINE(x, INK, 1.4, a, top + 2, a, rt - 11); LINE(x, '#c9935a', .8, a, top + 2, a, rt - 11); DOT(x, a, rt - 11.6, 1.1, '#e8c560'); toonShape(x, P(x => { x.moveTo(a, rt - 10.6); x.quadraticCurveTo(a + dir * 6, rt - 12, a + dir * 11, rt - 8); x.quadraticCurveTo(a + dir * 6, rt - 6, a, rt - 4.6); x.closePath(); }), dir > 0 ? '#3f7a5a' : '#e8c560', .6, .7); }
  // 名前の 看板（2かいの まんなか）
  x.font = '900 6px "M PLUS Rounded 1c", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; const tw = x.measureText('ギルド').width + 10, sy = top + 6;
  toonShape(x, rrP(C - tw / 2, sy, tw, 9.5, 1.6), '#f3cf8e', .8, .9); LINE(x, '#cf9f58', .35, C - tw / 2 + 2, sy + 1.6, C + tw / 2 - 4, sy + 1.6); LINE(x, '#cf9f58', .35, C - tw / 2 + 4, sy + 8, C + tw / 2 - 2, sy + 8); x.fillStyle = INK; x.fillText('ギルド', C, sy + 5);
  // 小物：ランプ・たる・木ばこ・はりがみ
  for (const a of [C - 10.5, C + 10.5]) { GLOW(x, a, bot - 12, 7, '#ffe58a', 'aa'); toonShape(x, rrP(a - 1.3, bot - 14, 2.6, 3.4, .7), '#ffe58a', .4, .6); }
  toonShape(x, rrP(L + 1, bot - 7, 6, 8, 1.6), '#b8783c', .5, .7); for (const o of [-5.4, -1.2]) LINE(x, '#5a5566', .7, L + 1.2, bot + o, L + 6.8, bot + o);
  toonShape(x, rrP(L + w - 8, bot - 6, 7, 6, .5), '#c48a52', .5, .7); LINE(x, '#8a5228', .4, L + w - 8, bot - 6, L + w - 1, bot); LINE(x, '#8a5228', .4, L + w - 1, bot - 6, L + w - 8, bot);
  toonShape(x, rrP(L + w - 17, m1 + 4, 7, 8, .5), '#fff8e6', .4, .5); for (let i = 0; i < 3; i++) LINE(x, '#8a7a9a', .35, L + w - 16, m1 + 6.4 + i * 1.8, L + w - 11.5, m1 + 6.4 + i * 1.8); DOT(x, L + w - 13.5, m1 + 4.4, .7, '#e8505b');
}
// ギルドの しるし（たてと 剣と 葉っぱ）
function guildEmblem(x, a, b, s) {
  LINE(x, INK, 2 * s, a - 6 * s, b + 6 * s, a + 6 * s, b - 6 * s); LINE(x, INK, 2 * s, a + 6 * s, b + 6 * s, a - 6 * s, b - 6 * s);
  LINE(x, '#dfe6f2', 1.1 * s, a - 6 * s, b + 6 * s, a + 6 * s, b - 6 * s); LINE(x, '#dfe6f2', 1.1 * s, a + 6 * s, b + 6 * s, a - 6 * s, b - 6 * s);
  toonShape(x, P(x => { x.moveTo(a - 4.6 * s, b - 5 * s); x.lineTo(a + 4.6 * s, b - 5 * s); x.quadraticCurveTo(a + 5 * s, b + 2 * s, a, b + 6 * s); x.quadraticCurveTo(a - 5 * s, b + 2 * s, a - 4.6 * s, b - 5 * s); x.closePath(); }), '#e8c560', .7 * s, .8);
  toonShape(x, P(x => x.ellipse(a, b, 1.7 * s, 3.2 * s, .5, 0, 7)), '#6ab04c', 0, .4); LINE(x, '#3f7a5a', .4 * s, a - 1 * s, b + 2.2 * s, a + 1 * s, b - 2.2 * s);
}

// ---- ギルドの 中（20×11マス。上の 3だんは かべ、下の まんなかが 出口）
const GUILD_W = 20, GUILD_H = 11;
let guildBack = false, guildPos = null, _guildBg = null;
const guildSeats = () => [...(me.ally ? ['megane'] : []), ...compHave().filter(id => id !== me.ally)].slice(0, 6);
const seatInfo = id => id === 'megane' ? ALLIES[0] : COMP[id];
const GF = [
  ...[1, 2, 3, 4].map(x => ({ x, y: 2, k: 'mis', t: 'いらいボード（ミッション）' })),
  { x: 6, y: 2, k: 'req', t: '村の人の おねがい' },
  ...[8, 9, 10, 11].map(x => ({ x, y: 4, k: 'desk', t: '受付（かたつむり）' })),
  { x: 13, y: 4, k: 'book', t: 'なかよし帳' },
  { x: 1, y: 6, k: 'world', t: 'せかいの石碑' },
  { x: 4, y: 7, k: 'match', t: 'カードあわせ' },
  ...[13, 14, 15, 16, 17, 18].map(x => ({ x, y: 7, k: 'party', t: 'なかまの テーブル' })),
  ...[0, 1, 2, 3, 4, 5].map(i => ({ x: 13 + i, y: 6, k: 'sit', i, t: () => (seatInfo(guildSeats()[i]) || {}).name || '', if: () => !!guildSeats()[i] }))
];
const guildF = (x, y) => GF.find(f => f.x === x && f.y === y && (!f.if || f.if()));
function guildTile(x, y) {
  if (x < 0 || y < 0 || x >= GUILD_W || y >= GUILD_H) return 2;
  if (guildF(x, y)) return 0;
  if (y <= 2) return 2;
  if (y === 3 && ((x >= 8 && x <= 11) || (x >= 15 && x <= 18) || x === 0 || x === 19)) return 2;
  if (y === 6 && x >= 13) return 2; // あいている ベンチ
  if (y === 7 && (x === 3 || x === 5)) return 2; // いす
  if (x === 19 && y === 9) return 2; // たる
  return 0;
}
function makeGuildBg() {
  const [c, x] = mkHi(W, H), R = rng(777), LY = {};
  const lay = ty => (LY[ty] || (LY[ty] = mkHi(W, H)))[1];
  // かべ紙・腰板・天じょうの はり
  x.fillStyle = '#ecdcc0'; x.fillRect(0, 0, W, 50); for (let u = 0; u < W; u += 20) { x.fillStyle = '#e2cca8'; x.fillRect(u, 0, 10, 36); }
  wallTex(x, R, 4, 36, false);
  for (let u = 0; u < W; u += 16) { toonShape(x, rrP(u, 36, 16, 14, .5), '#b5814a', 0, .5); x.strokeStyle = '#8a5a2e'; x.lineWidth = .5; x.strokeRect(u + 3, 39, 10, 8); LINE(x, '#d9aa70', .4, u + 3.5, 39.6, u + 12.5, 39.6); }
  woodGrain(x, 0, 36, W, 14, '#b5814a', R, 1.1); toonShape(x, rrP(-2, 34.5, W + 4, 2.6, 1), '#c9935a', 0, .6);
  planks(x, 0, 0, W, 5, 5, '#8a5a2e', R, 80); woodGrain(x, 0, 0, W, 5, '#8a5a2e', R, 1.2); LINE(x, INK, .8, 0, 5, W, 5);
  // ゆか（木目・つや・きず）
  planks(x, 0, 50, W, H - 50, 12, '#c4935a', R, 58); LINE(x, INK, 1, 0, 50, W, 50);
  x.save(); x.beginPath(); x.rect(0, 50, W, H - 50); x.ellipse(160, 120, 58, 20, 0, 0, 7); x.clip('evenodd');
  woodGrain(x, 0, 50, W, H - 50, '#c4935a', R, 1.3);
  for (let i = 0; i < 16; i++) ELL(x, R() * W, 56 + R() * (H - 60), 8 + R() * 14, .6 + R() * .6, '#ffffff1c');
  for (let i = 0; i < 50; i++) { const u = R() * W, v = 54 + R() * (H - 56); LINE(x, '#5f3a1c33', .3, u, v, u + 2 + R() * 4, v + (R() - .5)); }
  x.restore(); x.fillStyle = VGRAD(x, 50, 62, ['#2b1d3a44', '#2b1d3a00']); x.fillRect(0, 50, W, 12);
  // じゅうたん（ふかふか）
  ELL(x, 161, 124, 60, 20, '#2b1d3a22'); toonShape(x, P(x => x.ellipse(160, 120, 58, 20, 0, 0, 7)), '#3f7a5a', 0, 1);
  for (const [k, col] of [[.9, '#e8c560'], [.84, '#3f7a5a'], [.5, '#f3e6c4'], [.44, '#3f7a5a']]) ELL(x, 160, 120, 58 * k, 20 * k, col);
  fluffRug(x, 160, 120, 58, 20, R, 1400); guildEmblem(x, 160, 120, .7);
  // 出口の マット
  toonShape(x, rrP(146, 163, 28, 13, 2), '#b8483a', .8); toonShape(x, rrP(149, 165.5, 22, 8, 1.5), '#d9695a', 0, .5); for (let u = 147; u < 174; u += 2) { LINE(x, '#f3e6c4', .4, u, 176, u, 178); }
  x.font = '900 6px "M PLUS Rounded 1c", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff3cf'; x.fillText('▼ でぐち', 160, 169.6);
  // かんばん
  LINE(x, INK, .8, 142, 5, 142, 8); LINE(x, INK, .8, 178, 5, 178, 8); toonShape(x, rrP(132, 7, 56, 13, 3), '#a0612b', 1); toonShape(x, rrP(134.5, 9, 51, 9, 2.4), '#3f7a5a', 0, .7); x.font = '900 7px "M PLUS Rounded 1c", sans-serif'; x.fillStyle = '#fff3cf'; x.fillText('ギルド', 160, 13.8);
  // 受付の うしろの たな（まきもの・水晶）
  for (const v of [24, 33]) { toonShape(x, rrP(134, v, 52, 2.4, .5), '#a0612b', 0, .6); woodGrain(x, 134, v, 52, 2.4, '#a0612b', R, 2); }
  for (let i = 0; i < 7; i++) { const u = 137 + i * 7; if (i === 3) continue; toonShape(x, rrP(u, 19.6, 5, 4.4, 2), ['#f2e2b8', '#fff8e6', '#e8d4a8'][i % 3], .4, .5); LINE(x, '#c9503b', .5, u + 2.5, 19.8, u + 2.5, 23.8); }
  toonShape(x, circleP(160, 21, 3.2), '#b9a2f2', .5, .6); DOT(x, 159, 20, .9, '#ffffffcc'); for (let i = 0; i < 5; i++) toonShape(x, rrP(136 + i * 10, 28.6, 7, 4.4, .6), ['#e8505b', '#4fa3e8', '#6ab04c', '#ffd23f', '#9b6fc4'][i], 0, .5);
  // たれまく
  for (const u of [120, 200]) { LINE(x, '#6b3c18', 1, u - 7, 18, u + 7, 18); const bp = POLY(u - 6, 18, u + 6, 18, u + 6, 44, u, 40, u - 6, 44); toonShape(x, bp, '#3f7a5a', .9); x.save(); bp(x); x.clip(); x.fillStyle = VGRAD(x, 18, 44, ['#ffffff22', '#00000000', '#00000030']); x.fillRect(u - 6, 18, 12, 26); for (let v = 19; v < 44; v += 1) LINE(x, '#2f5a44', .15, u - 6, v, u + 6, v); x.restore(); LINE(x, '#e8c560', .6, u - 5, 20.5, u + 5, 20.5); LINE(x, '#e8c560', .6, u - 5, 37, u + 5, 37); guildEmblem(x, u, 29, .55); DOT(x, u - 7, 18, 1, '#c9a03b'); DOT(x, u + 7, 18, 1, '#c9a03b'); }
  // いらいボード（左の かべ）
  toonShape(x, rrP(14, 8, 68, 40, 2), '#8a5228', 1.2); woodGrain(x, 14, 8, 68, 40, '#8a5228', R, 2);
  toonShape(x, rrP(18, 14, 60, 30, 1), '#c98f52', .6); x.save(); rrP(18, 14, 60, 30, 1)(x); x.clip(); for (let i = 0; i < 420; i++) DOT(x, 18 + R() * 60, 14 + R() * 30, .2 + R() * .3, R() < .5 ? '#8a5a2e66' : '#f0c08a66'); x.restore();
  toonShape(x, rrP(34, 4, 28, 8, 1.5), '#a0612b', .8); x.font = '900 6px "M PLUS Rounded 1c", sans-serif'; x.fillStyle = '#fff3cf'; x.fillText('いらい', 48, 8.4);
  [[21, 16, 11, 13, -.08], [34, 17, 10, 10, .06], [46, 15, 11, 14, -.04], [60, 16, 12, 11, .07], [22, 30, 10, 12, .05], [35, 29, 12, 13, -.06], [50, 31, 10, 11, .03], [63, 29, 11, 13, -.08]].forEach(([u, v, ww, hh, rot], i) => {
    x.save(); x.translate(u + ww / 2, v + hh / 2); x.rotate(rot); toonShape(x, rrP(-ww / 2, -hh / 2, ww, hh, .5), ['#fff8e6', '#fff2b8', '#e6f2ff', '#ffe6ea'][i % 4], .4, .5);
    x.fillStyle = '#8a6a4022'; x.fillRect(-ww / 2, hh / 2 - 2.4, ww, 2.4);
    const mon = i % 3 === 0; if (mon) { toonShape(x, circleP(0, -hh / 2 + 4.4, 2.4), ['#9b6fc4', '#6ab04c', '#e8505b'][i % 3 ? 1 : (i / 3 | 0) % 3], .3, .4); DOT(x, -.8, -hh / 2 + 4, .4, INK); DOT(x, .8, -hh / 2 + 4, .4, INK); }
    for (let k = 0; k < Math.floor((hh - (mon ? 8 : 3)) / 2.4); k++) LINE(x, '#8a7a9a', .3, -ww / 2 + 1.6, -hh / 2 + (mon ? 8.4 : 3.4) + k * 2.4, -ww / 2 + 1.6 + (ww - 3.2) * (.5 + R() * .5), -hh / 2 + (mon ? 8.4 : 3.4) + k * 2.4);
    if (i % 4 === 1) { x.fillStyle = '#e8505b'; x.font = '900 4px sans-serif'; x.fillText('★', ww / 2 - 2.4, hh / 2 - 2.4); }
    DOT(x, 0, -hh / 2 + .9, 1, ['#e8505b', '#4fa3e8', '#ffd23f'][i % 3]); DOT(x, -.3, -hh / 2 + .6, .35, '#ffffffaa'); x.restore();
  });
  // 村の人の おねがい（小さな ボード）
  toonShape(x, rrP(93, 14, 22, 30, 1.5), '#8a5228', 1); woodGrain(x, 93, 14, 22, 30, '#8a5228', R, 2); toonShape(x, rrP(95.5, 18, 17, 24, 1), '#f3e2b8', .5);
  toonShape(x, POLY(90, 17, 104, 9, 118, 17), '#e8505b', .8); for (let i = 0; i < 3; i++) { toonShape(x, rrP(97, 20 + i * 7, 14, 5.6, .5), '#fffaf0', .4, .5); LINE(x, '#b0a6bd', .4, 97.4, 20.4 + i * 7, 104, 23.4 + i * 7); LINE(x, '#b0a6bd', .4, 110.6, 20.4 + i * 7, 104, 23.4 + i * 7); DOT(x, 104, 23.6 + i * 7, .8, '#e8505b'); }
  // だんろ（右）
  toonShape(x, rrP(238, 6, 68, 60, 2), '#a89fb5', 1.2);
  x.save(); rrP(238, 6, 68, 60, 2)(x); x.clip(); for (let r = 0; r < 10; r++) for (let a = 238 - (r % 2) * 5; a < 308; a += 10) { const v = 6 + r * 6; toonShape(x, rrP(a + .4, v + .4, 9.2, 5.2, 1.2), shade('#b0a6bd', (R() * 36 | 0) - 18), 0, .45); x.fillStyle = '#ffffff40'; x.fillRect(a + 1.4, v + 1.2, 4, .5); } x.restore();
  toonShape(x, P(x => { x.moveTo(255, 66); x.lineTo(255, 48); x.arc(272, 48, 17, Math.PI, 0); x.lineTo(289, 66); x.closePath(); }), '#8a7d96', 1);
  toonShape(x, P(x => { x.moveTo(258, 66); x.lineTo(258, 48); x.arc(272, 48, 14, Math.PI, 0); x.lineTo(286, 66); x.closePath(); }), '#2a1a14', .8);
  GLOW(x, 272, 38, 20, '#1e1620', '66'); for (let i = 0; i < 60; i++) DOT(x, 256 + R() * 32, 8 + R() * 22, .3 + R() * .5, '#1e162033');
  for (const [a, b, c2, d] of [[260, 62, 284, 60], [262, 59, 282, 63]]) { LINE(x, INK, 4, a, b, c2, d); LINE(x, '#6b3c18', 2.8, a, b, c2, d); } DOT(x, 261, 61.2, 1.2, '#c48a52'); DOT(x, 283, 60.2, 1.2, '#c48a52');
  toonShape(x, rrP(234, 22, 76, 5, 1.2), '#8a5228', 1); woodGrain(x, 234, 22, 76, 5, '#8a5228', R, 2);
  toonShape(x, rrP(256, 9, 32, 12, 1), '#a0612b', .8); toonShape(x, rrP(258, 11, 28, 8, .5), '#f2e2b8', .4); x.setLineDash([.8, .8]); x.strokeStyle = '#c9503b'; x.lineWidth = .5; x.beginPath(); x.moveTo(260, 17); x.quadraticCurveTo(268, 11, 276, 16); x.quadraticCurveTo(280, 18, 283, 13); x.stroke(); x.setLineDash([]); LINE(x, '#c9503b', .6, 282, 12, 284, 14); LINE(x, '#c9503b', .6, 284, 12, 282, 14); ELL(x, 264, 14, 2.4, 1.4, '#9bd6a8');
  toonShape(x, P(x => { x.moveTo(241, 14); x.quadraticCurveTo(241, 20, 245, 20); x.quadraticCurveTo(249, 20, 249, 14); x.closePath(); }), '#e8c560', .6, .7); toonShape(x, rrP(244, 20, 2, 2, .3), '#c9a03b', 0, .4); LINE(x, '#fff8d0', .5, 242.6, 15, 243, 18);
  toonShape(x, rrP(296, 15, 6, 7, 1.2), '#e8d8b0', .5, .6); x.strokeStyle = INK; x.lineWidth = .6; x.beginPath(); x.arc(302, 18.5, 2, -1.4, 1.4); x.stroke(); toonShape(x, rrP(296.4, 14, 5.2, 2, .8), '#fff', 0, .4);
  toonShape(x, rrP(234, 64, 76, 4, 1), '#c3bccb', .8);
  // --- 手前に かさなる もの（だんごとに かく）
  // 3だんめ：はちうえ
  const pl = (g, u) => { toonShape(g, P(x => { x.moveTo(u - 4.4, 56); x.lineTo(u + 4.4, 56); x.lineTo(u + 3.2, 64); x.lineTo(u - 3.2, 64); x.closePath(); }), '#d9774a', .8); for (const [o, v, r] of [[-3, 50, 3.6], [3, 49, 3.8], [0, 45, 4.2], [-1, 52, 3]]) toonShape(g, circleP(u + o, v, r), '#3f9a48', .5, .6); for (let i = 0; i < 6; i++) DOT(g, u - 4 + R() * 8, 43 + R() * 10, .6, '#7fd08a'); };
  pl(lay(3), 8); pl(lay(3), 312);
  // 4だんめ：受付カウンター・なかよし帳の 台
  const y4 = lay(4);
  ELL(y4, 160, 82.6, 36, 2.4, '#2b1d3a33');
  toonShape(y4, rrP(128, 66, 64, 16, 1.5), '#8a5a2e', 1.2); woodGrain(y4, 128, 66, 64, 16, '#8a5a2e', R, 1.6); for (let u = 132; u < 188; u += 15) { y4.strokeStyle = '#6b431f'; y4.lineWidth = .6; y4.strokeRect(u, 69, 12, 10); LINE(y4, '#c9935a', .4, u + .6, 69.6, u + 11.4, 69.6); }
  toonShape(y4, rrP(126, 57, 68, 10, 2), '#a0612b', 1.2); woodGrain(y4, 126, 57, 68, 10, '#a0612b', R, 2); LINE(y4, '#ffffff55', .6, 128, 58.4, 192, 58.4); for (let i = 0; i < 10; i++) { const u = 128 + R() * 62, v = 59 + R() * 6; LINE(y4, '#5f3a1c44', .3, u, v, u + 2 + R() * 3, v); }
  toonShape(y4, POLY(132, 60, 139, 58.4, 146, 60, 146, 56, 139, 54.4, 132, 56), '#fffaf0', .5, .6); LINE(y4, INK, .4, 139, 54.4, 139, 58.4); for (let i = 0; i < 2; i++) { LINE(y4, '#b0a6bd', .35, 133.5, 56.6 + i * 1.3, 137.5, 56 + i * 1.3); LINE(y4, '#b0a6bd', .35, 140.5, 56 + i * 1.3, 144.5, 56.6 + i * 1.3); }
  toonShape(y4, rrP(148, 56.6, 5, 3.6, .8), '#e8505b', .4, .5); toonShape(y4, rrP(149, 53.4, 3, 3.6, 1.2), '#8a5228', 0, .5);
  toonShape(y4, rrP(170, 56, 5, 4.4, 1.4), '#2b1d3a', .3, .5); toonShape(y4, P(x => { x.moveTo(172.5, 57); x.quadraticCurveTo(176, 50, 180, 47); x.quadraticCurveTo(176.6, 52, 172.5, 57); x.closePath(); }), '#fffaf0', .4, .5);
  toonShape(y4, P(x => { x.arc(186, 59, 4, Math.PI, 0); x.closePath(); }), '#e8c560', .5, .7); toonShape(y4, rrP(180.5, 58.6, 11, 2, .8), '#8a5228', 0, .6); DOT(y4, 186, 54.6, 1, '#c9a03b'); LINE(y4, '#fff8d0', .6, 183.6, 57.4, 184.4, 55.6);
  toonShape(y4, rrP(214, 70, 4, 12, .8), '#8a5228', .8); woodGrain(y4, 214, 70, 4, 12, '#8a5228', R, 2, true); toonShape(y4, rrP(210, 80.6, 12, 2.4, .6), '#8a5228', .6);
  toonShape(y4, POLY(206, 71, 226, 66, 226, 63, 206, 68), '#a0612b', .9); toonShape(y4, POLY(208, 69, 216, 66.8, 224, 65, 224, 62.6, 216, 64.4, 208, 66.6), '#ffe6ea', .5, .6); LINE(y4, INK, .35, 216, 64.4, 216, 66.8);
  toonShape(y4, P(x => { x.moveTo(212, 66.4); x.bezierCurveTo(210.6, 64.6, 212.4, 63.4, 213, 65); x.bezierCurveTo(213.6, 63.2, 215.4, 64.4, 213.6, 66.4); x.lineTo(212.8, 67.2); x.closePath(); }), '#ff7f9b', 0, .4);
  // 6だんめ：せかいの石碑
  const y6 = lay(6);
  ELL(y6, 24, 114, 10, 2.6, '#2b1d3a33'); toonShape(y6, P(x => x.ellipse(24, 112.6, 9, 2.6, 0, 0, 7)), '#9d93ab', .8);
  toonShape(y6, P(x => { x.moveTo(17, 112); x.lineTo(18, 97); x.quadraticCurveTo(24, 87, 30, 97); x.lineTo(31, 112); x.closePath(); }), '#b3a6d6', 1);
  for (const [a, b] of [[21, 98], [24, 101], [27, 98], [22, 105], [26, 105]]) LINE(y6, '#ffe066', .6, a - 1.2, b, a + 1.2, b); LINE(y6, '#ffffff88', .7, 20, 96, 21.6, 92.4);
  // 7だんめ：カードあわせの テーブル・なかまの 長い テーブル
  const y7 = lay(7);
  for (const u of [56, 88]) { ELL(y7, u, 130, 5, 1.6, '#2b1d3a33'); toonShape(y7, rrP(u - 1, 122, 2, 8, .4), '#8a5228', .5); toonShape(y7, P(x => x.ellipse(u, 121.6, 5, 2.2, 0, 0, 7)), '#c48a52', .7); }
  ELL(y7, 72, 130.4, 12, 2.4, '#2b1d3a33'); toonShape(y7, rrP(70.5, 118, 3, 12, .6), '#8a5228', .6); toonShape(y7, P(x => x.ellipse(72, 129.4, 5, 1.4, 0, 0, 7)), '#8a5228', .5);
  toonShape(y7, P(x => x.ellipse(72, 118, 14, 5.4, 0, 0, 7)), '#a0612b', 1); toonShape(y7, P(x => x.ellipse(72, 116.8, 14, 5, 0, 0, 7)), '#c97f3c', .6); ELL(y7, 72, 116.8, 11.4, 3.8, '#3f8a4a'); for (let i = 0; i < 80; i++) DOT(y7, 62 + R() * 20, 114 + R() * 6, .25, '#2f6b3a88');
  for (const [u, v, r, col] of [[66, 116, -.3, '#fff'], [70, 115.4, .2, '#ffd23f'], [75, 117, -.1, '#fff'], [78, 115.8, .4, '#7fb8ee']]) { y7.save(); y7.translate(u, v); y7.rotate(r); toonShape(y7, rrP(-1.6, -2.2, 3.2, 4.4, .4), col, .3, .4); y7.restore(); }
  ELL(y7, 256, 131, 52, 3, '#2b1d3a33');
  for (const u of [212, 296]) { toonShape(y7, rrP(u, 116, 4, 14, .8), '#8a5228', .8); woodGrain(y7, u, 116, 4, 14, '#8a5228', R, 2, true); }
  toonShape(y7, rrP(206, 104, 100, 11, 2), '#a0612b', 1.2); woodGrain(y7, 206, 104, 100, 11, '#a0612b', R, 2); LINE(y7, '#ffffff55', .6, 208, 105.4, 304, 105.4); for (let i = 0; i < 14; i++) { const u = 208 + R() * 96, v = 106 + R() * 8; LINE(y7, '#5f3a1c44', .3, u, v, u + 2 + R() * 3, v); }
  toonShape(y7, rrP(208, 115, 96, 3.4, .6), '#7a4a26', .8);
  for (const u of [224, 256, 288]) { toonShape(y7, rrP(u - 3, 98, 6, 7, 1.2), '#e8d8b0', .6, .6); toonShape(y7, rrP(u - 3.4, 97, 6.8, 2.4, 1), '#fffaf0', 0, .4); y7.strokeStyle = INK; y7.lineWidth = .6; y7.beginPath(); y7.arc(u + 3, 101.5, 2, -1.4, 1.4); y7.stroke(); LINE(y7, '#c9a03b', .4, u - 3, 100.4, u + 3, 100.4); }
  toonShape(y7, P(x => x.ellipse(240, 110, 6, 2, 0, 0, 7)), '#fffaf0', .5, .6); toonShape(y7, P(x => x.ellipse(240, 108.6, 4, 2.2, 0, 0, 7)), '#d99a4a', .4, .5); for (const o of [-2, 0, 2]) LINE(y7, '#a0612b', .3, 240 + o - .6, 107.6, 240 + o + .6, 109.4);
  // 9だんめ：たる
  const y9 = lay(9); ELL(y9, 312, 160, 7, 1.8, '#2b1d3a33'); toonShape(y9, rrP(305, 146, 14, 14, 3), '#b8783c', .9); for (const v of [149, 156]) LINE(y9, '#5a5566', 1, 305.4, v, 318.6, v); for (const o of [-3, 0, 3]) LINE(y9, '#7d4a1e', .35, 312 + o, 146.6, 312 + o, 159.4); toonShape(y9, P(x => x.ellipse(312, 146.4, 7, 2, 0, 0, 7)), '#c98f52', .6);
  const L = {}; for (const k in LY) L[k] = LY[k][0];
  return { bg: c, L };
}
function drawGuildIn(t) {
  const B = _guildBg || (_guildBg = makeGuildBg());
  cx.drawImage(B.bg, 0, 0);
  // だんろの 火
  const fl = .8 + Math.sin(t / 110) * .1 + Math.sin(t / 43) * .05; GLOW(cx, 272, 56, 24 * fl, '#ff9a3c', '66');
  for (let k = 0; k < 4; k++) { const u = 263 + k * 6 + Math.sin(t / 130 + k), hg = 8 + Math.sin(t / 90 + k * 2) * 2.5; toonShape(cx, P(x => { x.moveTo(u - 3.2, 62); x.quadraticCurveTo(u - 2.2, 57, u, 62 - hg); x.quadraticCurveTo(u + 2.2, 57, u + 3.2, 62); x.closePath(); }), k % 2 ? '#ffb03b' : '#ff6a2a', 0, .5); toonShape(cx, P(x => { x.moveTo(u - 1.6, 62); x.quadraticCurveTo(u - 1, 59, u, 62 - hg * .55); x.quadraticCurveTo(u + 1, 59, u + 1.6, 62); x.closePath(); }), '#ffe58a', 0, .3); }
  GLOW(cx, 24, 100, 14 + Math.sin(t / 400), '#ffe066', '55');
  const seats = guildSeats(), hr = pos.y + (pos.py > 0 ? 1 : 0);
  for (let ty = 0; ty < GUILD_H; ty++) {
    if (B.L[ty]) cx.drawImage(B.L[ty], 0, 0);
    if (ty === 3) { const sp = SPR.g_snail && SPR.g_snail[0]; if (sp) { const h = 32, w = sp.width * h / sp.height, bob = Math.sin(t / 420) * .8; cx.drawImage(sp, 160 - w / 2, 63 - h + bob, w, h); } }
    if (ty === 6) seats.forEach((id, i) => { const sp = SPR[id] && SPR[id][0]; if (!sp) return; const h = 30, w = sp.width * h / sp.height, u = 13 * TS + 8 + i * TS, bob = Math.abs(Math.sin(t / 520 + i * 1.7)) * .7; cx.drawImage(sp, u - w / 2, 107 - h - bob, w, h); });
    if (ty === hr) drawMapHeroBody(t);
  }
  // 近くの ものの 名前（同じ ものは いちばん 近い ところに 1つ）
  cx.font = '900 6px "M PLUS Rounded 1c", sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  const near = {}; let nb = null; for (const f of GF) { if (f.if && !f.if()) continue; const d = Math.abs(f.x - pos.x) + Math.abs(f.y - pos.y); if (d <= 1 && (!nb || d < nb.d || (f.k === 'sit' && d === nb.d))) nb = { f, d }; } if (nb) near.a = nb;
  for (const { f } of Object.values(near)) { const s = typeof f.t === 'function' ? f.t() : f.t, tw = cx.measureText(s).width + 7, u = Math.min(W - tw / 2 - 2, Math.max(tw / 2 + 2, f.x * TS + 8)), v = f.k === 'sit' ? 72 : f.k === 'party' ? 124 : MY + f.y * TS - (f.y <= 2 ? -6 : 8); toonShape(cx, rrP(u - tw / 2, v - 5, tw, 10, 5), '#fff', .6, .8); cx.fillStyle = INK; cx.fillText(s, u, v + .4); }
}
async function guild() {
  guildBack = false;
  scene = 'guildin'; clearOv(); parts.length = 0; amb.length = 0; hero.vis = false; foe.vis = false; hud(); bgm('title');
  const p = guildPos && guildTile(guildPos[0], guildPos[1]) === 0 && !guildF(guildPos[0], guildPos[1]) ? guildPos : [9, 9]; [pos.x, pos.y] = p; pos.px = pos.py = 0; guildPos = null;
  renderGuild();
  if (!me.guildMet) { me.guildMet = 1; store(); goLock = true; await say('かたつむり「ようこそ、ぼうけんしゃギルドへ。受付では なかまの へんせい、かべの ボードでは いらいを うけつけているよ。」'); await buttons(['▶ つぎへ']); renderGuild(); }
}
function renderGuild() {
  goLock = false; scene = 'guildin'; foe.vis = false; hud(); clearOv();
  msgEl.innerHTML = `ぼうけんしゃギルド<span class="tr">受付・ボード・テーブル・石碑に ぶつかると 話せるよ。下の でぐちから 外に 出る。　コイン ${me.coins || 0}まい</span>`;
  acts.innerHTML = `<div class="mapui"><div class="pad"><button type="button" data-d="0,-1" aria-label="うえ">▲</button><button type="button" data-d="-1,0" aria-label="ひだり">◀</button><button type="button" data-d="1,0" aria-label="みぎ">▶</button><button type="button" data-d="0,1" aria-label="した">▼</button></div><button type="button" id="gMenu">メニューで えらぶ</button><button type="button" id="gOut">ギルドを出る</button>${yakuBtn()}</div>`;
  acts.querySelectorAll('.pad button').forEach(padHold);
  $('gMenu').onclick = async () => {
    sfx('sel'); guildPos = [pos.x, pos.y]; goLock = true;
    const L = [['desk', '受付（なかま・なかよし帳・あそびかた）'], ['party', 'なかまの へんせい'], ['mis', 'いらいボード（ミッション）'], ['req', '村の人の おねがい（おつかい）'], ['world', 'せかいの石碑（世界レベル）'], ['match', 'カードあわせ'], ['back', 'もどる']];
    const i = await buttons(L.map(x => esc(x[1])), 'row town');
    if (L[i][0] === 'back') return renderGuild();
    return guildAct({ k: L[i][0] });
  };
  $('gOut').onclick = () => { sfx('hop'); guildLeave(); };
}
function guildLeave() { held = null; walkQueue = []; guildBack = false; guildPos = null; scene = 'shopin'; goVil(); }
async function guildMove(dx, dy) {
  const nx = pos.x + dx, ny = pos.y + dy, f = guildF(nx, ny);
  if (f) { walkQueue = []; held = null; sfx('sel'); guildPos = [pos.x, pos.y]; goLock = true; setTimeout(() => guildAct(f), 0); return false; }
  if (guildTile(nx, ny) === 2) { sfx('step'); return false; }
  sfx('step'); await stepTo(nx, ny);
  if (ny === GUILD_H - 1 && (nx === 9 || nx === 10)) { guildLeave(); return false; }
  return true;
}
async function guildAct(f) {
  const k = f.k;
  if (k === 'sit') { await guildSit(guildSeats()[f.i]); return renderGuild(); }
  if (k === 'book') { await nakayoshi(); return renderGuild(); }
  if (k === 'desk') return guildDesk();
  if (k === 'match') { msgEl.innerHTML = 'カードあわせ<span class="tr">カードあわせを する？</span>'; const i = await buttons(['はじめる', 'やめておく'], 'row'); if (i !== 0) return renderGuild(); }
  guildBack = area; return villageGo(k);
}
async function guildDesk() {
  msgEl.innerHTML = `かたつむり「なにに する？」<span class="tr">いっしょに 行く なかま：${esc(party()[0].name)}</span>`;
  const L = [['party', 'なかまの へんせい'], ['book', 'なかよし帳'], ['tut', 'あそびかた（新人講習）']];
  if (lastDone()) L.push(['hard', `つよさの ほし（${'★'.repeat(me.hard || 0) || 'ふつう'}）`]);
  L.push(['no', 'やめる']);
  const i = await buttons(L.map(x => esc(x[1])), 'row town'), k = L[i][0];
  if (k === 'no') return renderGuild();
  if (k === 'book') { await nakayoshi(); return renderGuild(); }
  guildBack = area; return villageGo(k);
}
// テーブルに すわっている なかまに 話しかける：こうたい できる
async function guildSit(id) {
  const c = seatInfo(id); if (!c) return;
  msgEl.innerHTML = `<b>${esc(c.name)}</b>「${esc(id === 'megane' ? 'ひとやすみ ちゅう。また いっしょに 行こうね。' : (c.lines || ['…'])[c.lines.length - 1])}」<span class="tr">じゅもん：${esc(c.desc)}</span>`;
  const i = await buttons([`${esc(c.name)}と いっしょに 行く`, 'また こんど'], 'row');
  if (i === 0) { me.ally = id === 'megane' ? null : id; store(); sfx('card'); await say(`${esc(c.name)}と いっしょに 行く！`); await sleep(500); }
}
// なかよし帳：話した ことの ある 村の 人だけ のる（かくし要素の ヒント）
async function nakayoshi() {
  me.bond = me.bond || {};
  const thName = th => ((AREAS.find(a => a.th === th) || {}).name || '').replace(/ \d+$/, '');
  const rows = Object.values(COMP).map(c => {
    const have = (me.comp || {})[c.id], b = me.bond[c.id] || 0;
    if (have) return `${esc(c.name)}（なかま）<small>${esc(thName(c.th))}・じゅもん「${esc(c.label)}」：${esc(c.desc)}</small>`;
    if (!b) return `？？？<small>${esc(thName(c.th))}の だれか</small>`;
    const hearts = '♥'.repeat(Math.min(b, c.need)) + '♡'.repeat(Math.max(0, c.need - b));
    const hint = b < c.need ? 'たたかってから 話しかけると、もっと なかよく なれそう。' : (c.ex ? c.ex()[1] : 'もう すこしで なかまに なってくれそう。');
    return `${esc(c.name)}　${hearts}<small>${esc(thName(c.th))}・${esc(hint)}</small>`;
  });
  msgEl.innerHTML = 'なかよし帳<span class="tr">村の 人と なかよく なると、なかまに なって くれる ことが あるらしい。</span>';
  await buttons(rows.concat(['とじる']), 'skills');
}
// 確認用（localhost だけ）
if (location.hostname === 'localhost') window.wqV = { guild: () => { guildPos = null; return guild(); }, get me() { return me; }, get save() { return save; }, smith, cooking, partySwap, village, dropMat, addGen, COMP, TOWNS, kigae, myRoom, inn, shop, dojo: () => playGame(shuuren, goVil), goVil, startStage, fish: () => playGame(fishing, goVil), yatai: () => playGame(yatai, goVil), acc: a => { accDebug = a; }, chantCast, chantSentToks, chantPick, setMp: v => { mp = v; hud(); }, bondTalk, thNow, genLv, party };
// ---------- 起動 ----------
function start(d) {
  if (loadSave(d || {}) === false) return; me.items = Object.assign({ yaku: 0, ishi: 0 }, me.items);
  me.st = Object.assign({ lv: 1, exp: 0, hp: null, mp: null, wep: 0, arm: 0 }, me.st); me.mat = me.mat || {}; me.food = Object.assign({ fish: 0, veg: 0 }, me.food); me.gear = me.gear || {}; if (me.st.wv !== 2) { me.st.wep = Math.min(me.st.wep || 0, wepOpenA() + 1, WEAPONS.length - 1); me.st.wv = 2; } if (me.st.av !== 2) { me.st.arm = Math.min(me.st.arm || 0, wepOpenA() + 1, ARMORS.length - 1); me.st.av = 2; } stats();
  hearts = me.st.hp ?? MAXH; mp = me.st.mp ?? MAXM; if (hearts <= 0) hearts = MAXH;
  if (MODE) store();
  sprReady.then(title);
}
const hot = window.claude?.hot;
const boot = d => { let done = false; const go = () => { if (done) return; done = true; start(d); if (cSave) cloudPush(); }; setTimeout(go, 6000); cloudLoad().catch(() => {}).finally(go); };
hot?.ready ? hot.ready(boot) : boot(hot?.data ?? {});
}

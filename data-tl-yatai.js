// 屋台ロールプレイ（タガログ語）。タガログ語は屋台だけ（ユーザー方針）。会話練習と同じく文末の po、値段はスペイン語由来の数字
window.WQ_YATAI = {
  owner: 'aiai', ownerName: 'アイアイ', stall: 'アイアイの屋台', sign: 'TUSOK-TUSOK', signFont: '8px "DotGothic16", sans-serif',
  huh: 'Ano po?', cur: 'ペソ', unit: 5,
  menu: [
    { w: 'turon', m: 'トゥロン（バナナの春巻き）', p: 15 },
    { w: 'banana cue', m: 'バナナキュー（揚げバナナの串）', p: 20 },
    { w: 'kwek-kwek', m: 'クェッククェック（うずら卵の揚げ物）', p: 20, spicy: true },
    { w: 'isaw', m: 'イサウ（鶏の腸の串焼き）', p: 10, spicy: true }
  ],
  count: [['isang', 1, 'isa'], ['dalawang', 2, 'dalawa'], ['tatlong', 3, 'tatlo']],
  countNote: '数のあとに -ng をつけて名詞につなぐ（isang・dalawang・tatlong）',
  line: (f, c, form) => `Pabili po ng ${form ? c[2] : c[0]} ${f.w}.`,
  num: n => {
    const u = { 5: 'singko', 10: 'diyes', 15: 'kinse' }, t = { 2: 'bente', 3: 'trenta', 4: 'kwarenta', 5: 'singkwenta', 6: 'sesenta', 7: 'sitenta', 8: 'otsenta', 9: 'nobenta' };
    if (n < 20) return u[n] || String(n);
    if (n >= 100) return 'siyento' + (n > 100 ? ' ' + (n % 100 >= 20 ? t[Math.floor(n % 100 / 10)] + (n % 10 ? (n % 100 < 30 ? ' ' : "'y ") + 'singko' : '') : u[n % 100]) : '');
    const tt = t[Math.floor(n / 10)]; return n % 10 ? tt + (n < 30 ? ' singko' : "'y singko") : tt;
  },
  order: { ask: 'Magandang hapon po! Ano po ang sa inyo?', askj: 'こんにちは！ 何にしますか？' },
  steps: [
    { id: 'spicy', when: 'spicy', ask: 'Gusto n\'yo po ba ng maanghang na sawsawan?', askj: '辛いタレにしますか？', opts: [
      { k: 'Konting anghang lang po.', j: '辛さひかえめ' }, { k: 'Hindi po maanghang.', j: '辛くしない' }, { k: 'Opo, maanghang po!', j: 'しっかり辛く' } ] },
    { id: 'eat', ask: 'Dito po ba kakainin o take out?', askj: 'ここで食べますか、持ち帰りますか？', opts: [
      { k: 'Dito na lang po.', j: 'ここで食べる' }, { k: 'Take out po.', j: '持ち帰り' } ] },
    { id: 'price', price: true, ask: '{p} pesos po.' },
    { id: 'pay', ask: 'Cash po ba o GCash?', askj: '現金ですか、GCash（スマホ決済）ですか？', opts: [
      { k: 'Cash po.', j: '現金で払う' }, { k: 'GCash po.', j: 'スマホ（GCash）で払う' } ] },
    { id: 'bag', when: 'takeout', ask: 'Kailangan n\'yo po ba ng plastik?', askj: '袋はいりますか？', opts: [
      { k: 'Opo, salamat.', j: '袋をもらう' }, { k: 'Hindi na po, salamat.', j: '袋はいらない' } ] },
    { id: 'bye', ask: 'Salamat po! Balik po kayo!', askj: 'ありがとうございます！ また来てください！', opts: [
      { k: 'Salamat po!', j: 'お礼を言って帰る' } ],
      extra: [{ k: 'Walang anuman po.', note: '「Walang anuman.」は お礼を言われた側が言うことば（どういたしまして）' }] }
  ]
};

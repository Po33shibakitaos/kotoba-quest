// 屋台ロールプレイ（イタリア語）。フレーズは単語アプリの旅行フレーズ(it/phrase)に合わせた言い方
window.WQ_YATAI = {
  owner: 'saboten', ownerName: 'サボテン', stall: 'サボテンのジェラート屋台', sign: 'GELATO', signFont: '11px "DotGothic16", sans-serif',
  huh: 'Come?', cur: 'ユーロ', unit: 1,
  menu: [
    { w: 'gelato', pl: 'gelati', g: 'm', m: 'ジェラート', p: 3, cone: true },
    { w: 'cannolo', pl: 'cannoli', g: 'm', m: 'カンノーロ', p: 4 },
    { w: 'granita', pl: 'granite', g: 'f', m: 'グラニータ', p: 3, cone: false },
    { w: 'pizzetta', pl: 'pizzette', g: 'f', m: 'ミニピザ', p: 3 }
  ],
  count: [['1', 1], ['Due', 2], ['Tre', 3]],
  countNote: (f, c) => c[1] === 1 ? `${f.w} は${f.g === 'f' ? '女性名詞なので una' : '男性名詞なので un'}` : `2つ以上は ${f.w}→${f.pl} のように語尾が変わる`,
  line: (f, c, form) => {
    const one = f.g === 'f' ? 'Una' : 'Un', wrongOne = f.g === 'f' ? 'Un' : 'Una';
    if (c[1] === 1) return `${form ? wrongOne : one} ${f.w}, per favore.`;
    return `${c[0]} ${form ? f.w : f.pl}, per favore.`;
  },
  num: n => { const u = ['zero', 'uno', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci', 'undici', 'dodici', 'tredici', 'quattordici', 'quindici', 'sedici', 'diciassette', 'diciotto', 'diciannove']; if (n < 20) return u[n]; let t = ['', '', 'venti', 'trenta', 'quaranta', 'cinquanta', 'sessanta'][Math.floor(n / 10)]; const o = n % 10; if (o === 1 || o === 8) t = t.slice(0, -1); return t + (o === 0 ? '' : o === 3 ? 'tré' : u[o]); },
  order: { ask: 'Buongiorno! Cosa desidera?', askj: 'いらっしゃい！ 何にしますか？' },
  steps: [
    { id: 'cone', when: 'cone', ask: 'Coppetta o cono?', askj: 'カップにしますか、コーンにしますか？', opts: [
      { k: 'In coppetta, per favore.', j: 'カップで' }, { k: 'Nel cono, per favore.', j: 'コーンで' } ] },
    { id: 'eat', ask: 'Da mangiare qui o da portare via?', askj: 'ここで食べますか、持ち帰りますか？', opts: [
      { k: 'Qui, per favore.', j: 'ここで食べる' }, { k: 'Da portare via, per favore.', j: '持ち帰り' } ] },
    { id: 'price', price: true, ask: 'Sono {p} euro.' },
    { id: 'pay', ask: 'Contanti o carta?', askj: '現金ですか、カードですか？', opts: [
      { k: 'In contanti.', j: '現金で払う' }, { k: 'Con la carta.', j: 'カードで払う' } ] },
    { id: 'bag', when: 'takeout', ask: 'Le serve un sacchetto?', askj: '袋はいりますか？', opts: [
      { k: 'Sì, grazie.', j: '袋をもらう' }, { k: 'No, grazie.', j: '袋はいらない' } ] },
    { id: 'bye', ask: 'Grazie, buona giornata!', askj: 'ありがとう、よい1日を！', opts: [
      { k: 'Grazie, arrivederci!', j: 'あいさつして帰る' } ],
      extra: [{ k: 'Prego.', note: '「Prego.」は お礼を言われた側が言うことば（どういたしまして）' }] }
  ]
};

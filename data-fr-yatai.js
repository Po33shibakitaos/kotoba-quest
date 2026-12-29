// 屋台ロールプレイ（フランス語）。フレーズは単語アプリの旅行フレーズ(fr/phrase)に合わせた言い方
window.WQ_YATAI = {
  owner: 'same', ownerName: 'サメ', stall: 'サメのクレープ屋台', sign: 'CRÊPES', signFont: '11px "DotGothic16", sans-serif',
  huh: 'Pardon ?', cur: 'ユーロ', unit: 1,
  menu: [
    { w: 'crêpe', m: 'クレープ', p: 3, cream: true },
    { w: 'gaufre', m: 'ワッフル', p: 4, cream: true },
    { w: 'galette', m: 'そば粉のガレット', p: 6 },
    { w: 'limonade', m: 'レモネード', p: 2 }
  ],
  count: [['Une', 1], ['Deux', 2], ['Trois', 3]],
  countNote: (f, c) => c[1] === 1 ? `${f.w} は女性名詞なので「un」ではなく「une」` : `2つ以上は ${f.w}s のように s がつく`,
  line: (f, c, form) => form ? (c[1] === 1 ? `Un ${f.w}, s'il vous plaît.` : `${c[0]} ${f.w}, s'il vous plaît.`) : `${c[0]} ${f.w}${c[1] > 1 ? 's' : ''}, s'il vous plaît.`,
  num: n => { const u = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf']; if (n < 20) return u[n]; const t = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante'][Math.floor(n / 10)], o = n % 10; return t + (o === 0 ? '' : o === 1 ? ' et un' : '-' + u[o]); },
  order: { ask: "Bonjour ! Qu'est-ce que je vous sers ?", askj: 'いらっしゃい！ 何にしますか？' },
  steps: [
    { id: 'cream', when: 'cream', ask: 'Avec de la chantilly ?', askj: 'ホイップクリームをのせますか？', opts: [
      { k: 'Oui, avec de la chantilly.', j: 'クリームをのせる' }, { k: 'Sans chantilly, merci.', j: 'クリームなし' } ] },
    { id: 'eat', ask: 'Sur place ou à emporter ?', askj: 'ここで食べますか、持ち帰りますか？', opts: [
      { k: 'Sur place, s\'il vous plaît.', j: 'ここで食べる' }, { k: "C'est pour emporter.", j: '持ち帰り' } ] },
    { id: 'price', price: true, ask: 'Ça fait {p} euros.' },
    { id: 'pay', ask: 'Vous payez comment ?', askj: 'お支払いはどうしますか？', opts: [
      { k: 'Je paie en espèces.', j: '現金で払う' }, { k: 'Je paie par carte.', j: 'カードで払う' } ] },
    { id: 'bag', when: 'takeout', ask: 'Vous voulez un sac ?', askj: '袋はいりますか？', opts: [
      { k: "Oui, s'il vous plaît.", j: '袋をもらう' }, { k: 'Non, merci.', j: '袋はいらない' } ] },
    { id: 'bye', ask: 'Merci, bonne journée !', askj: 'ありがとう、よい1日を！', opts: [
      { k: 'Merci, au revoir !', j: 'あいさつして帰る' } ],
      extra: [{ k: 'De rien.', note: '「De rien.」は お礼を言われた側が言うことば（どういたしまして）' }] }
  ]
};

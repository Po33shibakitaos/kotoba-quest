// 屋台ロールプレイ（英語）。フレーズは単語アプリの旅行フレーズ(en/phrase)に合わせた言い方
window.WQ_YATAI = {
  owner: 'wani', ownerName: 'ワニ', stall: 'ワニのホットドッグ屋台', sign: 'HOT DOGS', signFont: '11px "DotGothic16", sans-serif',
  huh: 'Sorry?', cur: 'ドル', unit: 1,
  menu: [
    { w: 'hot dog', pl: 'hot dogs', m: 'ホットドッグ', p: 4, spicy: true },
    { w: 'cheeseburger', pl: 'cheeseburgers', m: 'チーズバーガー', p: 6, spicy: true },
    { w: 'pretzel', pl: 'pretzels', m: 'プレッツェル', p: 3 },
    { w: 'lemonade', pl: 'lemonades', m: 'レモネード', p: 2 }
  ],
  count: [['One', 1], ['Two', 2], ['Three', 3]],
  countNote: (f, c) => c[1] === 1 ? `1つなら s はつかない（${f.w}）` : `2つ以上は ${f.pl} のように s がつく`,
  line: (f, c, form) => form ? `${c[0]} ${c[1] > 1 ? f.w : f.pl}, please.` : `${c[0]} ${c[1] > 1 ? f.pl : f.w}, please.`,
  num: n => ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'][n] || (['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'][Math.floor(n / 10)] + (n % 10 ? '-' + ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][n % 10] : '')),
  order: { ask: 'Hi! What can I get for you?', askj: 'いらっしゃい！ 何にしますか？' },
  steps: [
    { id: 'spicy', when: 'spicy', ask: 'Do you want it spicy?', askj: '辛くしますか？', opts: [
      { k: 'Not too spicy, please.', j: '辛さひかえめ' }, { k: 'No, not spicy, please.', j: '辛くしない' }, { k: 'Yes, extra spicy, please!', j: 'しっかり辛く' } ] },
    { id: 'eat', ask: 'For here or to go?', askj: 'ここで食べますか、持ち帰りますか？', opts: [
      { k: 'For here, please.', j: 'ここで食べる' }, { k: 'To go, please.', j: '持ち帰り' } ] },
    { id: 'price', price: true, ask: "That's {p} dollars." },
    { id: 'pay', ask: 'Cash or card?', askj: '現金ですか、カードですか？', opts: [
      { k: 'Cash, please.', j: '現金で払う' }, { k: 'Card, please.', j: 'カードで払う' } ] },
    { id: 'bag', when: 'takeout', ask: 'Do you need a bag?', askj: '袋はいりますか？', opts: [
      { k: 'Yes, please.', j: '袋をもらう' }, { k: 'No, thank you.', j: '袋はいらない' } ] },
    { id: 'bye', ask: 'Thank you! Have a nice day!', askj: 'ありがとう！ よい1日を！', opts: [
      { k: 'Thanks, you too!', j: 'あいさつして帰る（「あなたもね」と返す）' } ],
      extra: [{ k: "You're welcome.", note: '「You\'re welcome.」は お礼を言われた側が言うことば' }] }
  ]
};

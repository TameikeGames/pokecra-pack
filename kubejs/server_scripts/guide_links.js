// 📖 /guide … ゲーム内で、ドライブの説明書（仕様説明 00〜10）を開くリンクを出す（2026-12-14）
//   /guide          … 資料の一覧（押すとブラウザで開く）
//   /guide 3        … 03 のリンクだけを出す（0〜10）
//   /guide admin    … 管理者用コマンド集のリンク（OP権限2だけ）
// 資料の ID・題名は kubejs/config/pokecra/server/guide.json（資料を作り直したらここを書き換えて /reload）
let GD_BASE = 'https://docs.google.com/document/d/'

function gdUrl(id) { return GD_BASE + id + '/edit' }

function gdSend(player, parts) {
  player.server.runCommandSilent('tellraw ' + player.username + ' ' + JSON.stringify(parts))
}

// 1行ぶん：[番号 題名] ひとこと説明
function gdLine(label, color, id, desc) {
  return ['', { text: ' ' },
    { text: '[' + label + ']', color: color, underlined: true, clickEvent: { action: 'open_url', value: gdUrl(id) }, hoverEvent: { action: 'show_text', contents: '押すとブラウザで開く' } },
    { text: ' ' + desc, color: 'gray' }]
}

function gdNo(n) { return n < 10 ? '0' + n : String(n) }

function gdShowList(player) {
  let G = pkData('server/guide', 'GUIDE')
  gdSend(player, ['', { text: '━━━ ポケクラ 説明書 ━━━', color: 'gold', bold: true }, { text: '　押すとブラウザで開きます', color: 'gray' }])
  G.docs.forEach(d => { gdSend(player, gdLine(gdNo(Number(d[0])) + ' ' + d[1], 'aqua', String(d[2]), String(d[3]))) })
  gdSend(player, ['', { text: ' ' }, { text: '[アップデート内容]', color: 'green', underlined: true, clickEvent: { action: 'run_command', value: '/changelog' }, hoverEvent: { action: 'show_text', contents: '最近の更新を、ゲーム内で読む' } }, { text: ' 最近の更新の内容を読む', color: 'gray' }])
  gdSend(player, ['', { text: ' ' }, { text: '[意見箱]', color: 'light_purple', underlined: true, clickEvent: { action: 'suggest_command', value: '/idea ' }, hoverEvent: { action: 'show_text', contents: '要望を送る（押すと、入力欄に /idea が入ります）' } }, { text: ' サーバーへの要望を送る・採用された意見を見る（/ideas）', color: 'gray' }])
  gdSend(player, ['', { text: ' 1つだけ見たいとき → /guide 番号（0〜10）', color: 'dark_gray' }])
}

function gdShowOne(player, n) {
  let G = pkData('server/guide', 'GUIDE')
  let d = G.docs.filter(x => Number(x[0]) === n)[0]
  if (!d) { player.tell('§c[説明書] ' + n + ' 番はありません（0〜10）'); return 0 }
  gdSend(player, gdLine(gdNo(n) + ' ' + d[1], 'aqua', String(d[2]), String(d[3])))
  return 1
}

ServerEvents.commandRegistry(event => {
  const { commands: Commands } = event
  let root = Commands.literal('guide').executes(ctx => {
    let p = ctx.source.player
    if (!p) return 0
    gdShowList(p)
    return 1
  })
  // 0〜10 の番号ごとに枝を作る（ループの変数を関数の引数に渡して、枝ごとに別の値にする）
  let mk = n => Commands.literal(String(n)).executes(ctx => {
    let p = ctx.source.player
    if (!p) return 0
    return gdShowOne(p, n)
  })
  for (let i = 0; i <= 10; i++) root = root.then(mk(i))
  root = root.then(Commands.literal('admin').requires(s => s.hasPermission(2)).executes(ctx => {
    let p = ctx.source.player
    if (!p) return 0
    let a = pkData('server/guide', 'GUIDE').admin
    gdSend(p, gdLine('管理者用 ' + a[0], 'red', String(a[1]), String(a[2])))
    return 1
  }))
  event.register(root)
})

// ---- 案内係（ガイドNPC）：右クリックすると、説明書の一覧がチャットに出る ----
let GD_TAG = 'pk_guide_npc'
PK_NPC_CLICK[GD_TAG] = (server, player, npc) => {
  let N = pkData('server/guide', 'GUIDE').npc
  pkNpcSay(player, N.name, N.say)
  gdShowList(player)
}
pkFixedRegister('guide', GD_TAG, (server, pos) => {
  let N = pkData('server/guide', 'GUIDE').npc
  return { name: '📖 ' + N.name, skin: N.skin, slim: N.slim, hand: 'minecraft:book' }
})
ServerEvents.commandRegistry(event => {
  const Commands = event.commands
  event.register(Commands.literal('guidenpc').requires(s => s.hasPermission(2))
    .then(Commands.literal('place').executes(ctx => {
      let p = ctx.source.getPlayer()
      if (!p) return 0
      try { pkFixedPlace(ctx.source.server, 'guide', p, pkYawOf(ctx.source, p)); p.tell('§a[案内係] ここに置いた'); return 1 }
      catch (e) { console.error('[guide] place: ' + e); p.tell('§cエラー: ' + e); return 0 }
    }))
    .then(Commands.literal('remove').executes(ctx => {
      pkFixedRemove(ctx.source.server, 'guide')
      if (ctx.source.getPlayer()) ctx.source.getPlayer().tell('§a[案内係] 消した')
      return 1
    })))
})

// ---- アップデート内容（config/fancymenu/assets/pokecra_changelog.md）をチャットで読む ----
//   /changelog          … 最近の日付の一覧（押すと、その日の項目の一覧）
//   /changelog <d>      … d番目（0＝いちばん新しい）の日の、項目の見出しの一覧
//   /changelog <d> <n>  … その日のn番目の項目の中身
let GD_CL_PATH = 'config/fancymenu/assets/pokecra_changelog.md'
let GD_CL_CACHE = { stamp: -1, days: [] }

// ファイルを読んで [{ date, items: [{ title, lines: [] }] }] にする（ファイルが変わった時だけ読み直す）
function gdChangelog() {
  let Files = Java.loadClass('java.nio.file.Files'), JFile = Java.loadClass('java.io.File'), Cs = Java.loadClass('java.nio.charset.StandardCharsets')
  let file = new JFile(GD_CL_PATH)
  if (!file.exists()) return null
  let stamp = Number(file.lastModified())
  if (stamp === GD_CL_CACHE.stamp) return GD_CL_CACHE.days
  let lines = Files.readAllLines(file.toPath(), Cs.UTF_8), days = [], day = null, item = null
  for (let i = 0; i < lines.size(); i++) {
    let ln = String(lines.get(i)).replace(/\s+$/, '')
    if (ln.indexOf('## ') === 0 && ln.indexOf('### ') !== 0) { day = { date: ln.substring(3).trim(), items: [] }; days.push(day); item = null; continue }
    if (!day) continue
    if (ln.indexOf('### ') === 0) { item = { title: ln.substring(4).trim(), lines: [] }; day.items.push(item); continue }
    if (item && ln.trim() !== '' && ln.trim() !== '---') item.lines.push(ln)
  }
  GD_CL_CACHE = { stamp: stamp, days: days }
  return days
}

function gdPlain(s) { return String(s).replace(/\*\*/g, '').replace(/`/g, '') }

function gdBtn(label, color, cmd, hover) {
  return { text: label, color: color, underlined: true, clickEvent: { action: 'run_command', value: cmd }, hoverEvent: { action: 'show_text', contents: hover } }
}

function gdChangelogDays(player) {
  let days = gdChangelog()
  if (!days || days.length === 0) { player.tell('§c[アップデート内容] 読み込めませんでした'); return 0 }
  gdSend(player, ['', { text: '━━━ アップデート内容 ━━━', color: 'gold', bold: true }, { text: '　日付を押してください', color: 'gray' }])
  for (let i = 0; i < Math.min(days.length, 8); i++) {
    gdSend(player, ['', { text: ' ' }, gdBtn('[' + days[i].date + ']', 'aqua', '/changelog ' + i, 'この日の更新を見る'), { text: '  ' + days[i].items.length + '件', color: 'gray' }])
  }
  gdSend(player, ['', { text: ' ', color: 'gray' }, gdBtn('[← 説明書の一覧]', 'green', '/guide', '説明書の一覧にもどる')])
  return 1
}

function gdChangelogDay(player, d) {
  let days = gdChangelog()
  if (!days || !days[d]) { player.tell('§c[アップデート内容] その日はありません'); return 0 }
  let day = days[d]
  gdSend(player, ['', { text: '━━━ ' + day.date + ' の更新 ━━━', color: 'gold', bold: true }, { text: '　見たい項目を押してください', color: 'gray' }])
  for (let i = 0; i < day.items.length; i++) {
    gdSend(player, ['', { text: ' ' }, gdBtn('[' + gdPlain(day.items[i].title) + ']', 'aqua', '/changelog ' + d + ' ' + i, '中身を読む')])
  }
  gdSend(player, ['', { text: ' ' }, gdBtn('[← 日付の一覧]', 'green', '/changelog', '日付の一覧にもどる')])
  return 1
}

function gdChangelogItem(player, d, n) {
  let days = gdChangelog()
  if (!days || !days[d] || !days[d].items[n]) { player.tell('§c[アップデート内容] その項目はありません'); return 0 }
  let item = days[d].items[n]
  gdSend(player, ['', { text: '■ ' + gdPlain(item.title), color: 'gold', bold: true }])
  for (let i = 0; i < Math.min(item.lines.length, 30); i++) {
    let ln = gdPlain(item.lines[i]).replace(/^\s*[-*]\s+/, '・')
    gdSend(player, ['', { text: ' ' + ln, color: 'white' }])
  }
  if (item.lines.length > 30) gdSend(player, ['', { text: ' …（このあとは、タイトル画面の「アップデート内容」で読めます）', color: 'gray' }])
  let nav = ['', { text: ' ' }, gdBtn('[← この日の一覧]', 'green', '/changelog ' + d, 'この日の項目の一覧にもどる')]
  if (n + 1 < days[d].items.length) { nav.push({ text: '  ' }); nav.push(gdBtn('[次の項目 →]', 'aqua', '/changelog ' + d + ' ' + (n + 1), '次の項目を読む')) }
  gdSend(player, nav)
  return 1
}

ServerEvents.commandRegistry(event => {
  const Commands = event.commands
  const IntArg = Java.loadClass('com.mojang.brigadier.arguments.IntegerArgumentType')
  event.register(Commands.literal('changelog').executes(ctx => {
    let p = ctx.source.player
    if (!p) return 0
    return gdChangelogDays(p)
  }).then(Commands.argument('d', IntArg.integer(0, 99)).executes(ctx => {
    let p = ctx.source.player
    if (!p) return 0
    return gdChangelogDay(p, IntArg.getInteger(ctx, 'd'))
  }).then(Commands.argument('n', IntArg.integer(0, 99)).executes(ctx => {
    let p = ctx.source.player
    if (!p) return 0
    return gdChangelogItem(p, IntArg.getInteger(ctx, 'd'), IntArg.getInteger(ctx, 'n'))
  }))))
})
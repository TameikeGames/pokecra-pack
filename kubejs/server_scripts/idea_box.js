// ==========================================
// 📮 意見箱（2026-12-14）
// プレイヤー： /idea <意見>   … 要望を送る（1日の数と、続けて送る間隔に上限）
//              /ideas          … 採用された意見（改善予定・対応済み）と、自分が送った意見の今の状態を見る
// 管理者：     /ideabox [new|hold|ok|ng|done|all]  … 意見を読む。押して 採用・保留・却下 を選ぶ
//              採用すると、送った人に渡す絆コイン（1〜10個）を選べる。オフラインの人は、次にログインした時に渡る
//              /ideabox done <番号> … 採用した意見を「対応済み」にする
//              /ideaboard place|remove|update … 採用された意見の掲示板（目の前に置く／近くのを消す／書き直す）
//              /ideabox box … 投票箱と開票箱のブロックを受け取る（2026-12-23）
//              /ideabox clean … 却下と対応済みの意見をまとめて消す（押す前に件数を確かめる）
// ブロック：   投票箱（kubejs:idea_vote_box）… 右クリックで意見を書くボタンが出る
//              開票箱（kubejs:idea_open_box）… 右クリックで結果を見る。管理者は届いた意見の一覧（/ideabox と同じ）
// 設定： kubejs/config/pokecra/server/idea_box.json
// 保存： server.persistentData の ideabox（JSON 文字列）{ seq, items: [{ id, uuid, name, text, at, st, bond, paid, told }] }
//   1つの文字列に保存できるのは 65,535 バイトまで（超えると空になる）。maxBytes を超えそうな時は、新しい意見を受け付けない
//   st … new（未対応）／hold（保留）／ok（採用）／ng（却下）／done（対応済み）
// ==========================================

let IB = pkData('server/idea_box', 'IDEA')
let IB_TAG = 'pk_ideaboard'
let IB_UUID = Java.loadClass('java.util.UUID')
let IB_STATE = null
let IB_LAST = {}   // プレイヤー名 → 最後に送った時刻（連投の制限）
let IB_ST_NAME = { new: '未対応', hold: '保留', ok: '採用', ng: '却下', done: '対応済み' }
let IB_ST_COLOR = { new: 'yellow', hold: 'gray', ok: 'green', ng: 'red', done: 'aqua' }

function ibLoad(server) {
  if (IB_STATE) return IB_STATE
  let raw = server.persistentData.getString('ideabox')
  try { IB_STATE = raw ? JSON.parse(String(raw)) : null } catch (e) { IB_STATE = null }
  if (!IB_STATE || !IB_STATE.items) IB_STATE = { seq: 0, items: [] }
  return IB_STATE
}
// 保存した時の大きさ（バイト）。日本語は1文字3バイト
function ibBytes(s) {
  let n = 0
  for (let i = 0; i < s.length; i++) { let c = s.charCodeAt(i); n += c > 0 && c < 0x80 ? 1 : c < 0x800 ? 2 : 3 }
  return n
}
function ibSave(server) {
  if (!IB_STATE) return
  let raw = JSON.stringify(IB_STATE)
  if (ibBytes(raw) > 65535) { console.error('[idea_box] 意見が多すぎて保存できない（前に保存した分は残っている）。/ideabox clean で片づけてください'); return }
  server.persistentData.putString('ideabox', raw)
}

function ibSend(player, parts) { player.server.runCommandSilent('tellraw ' + player.username + ' ' + JSON.stringify(parts)) }
function ibBtn(label, color, cmd, hover) {
  return { text: label, color: color, underlined: true, clickEvent: { action: 'run_command', value: cmd }, hoverEvent: { action: 'show_text', contents: hover } }
}
function ibDayKey(ms) { return Math.floor((ms + 9 * 3600 * 1000) / 86400000) }
function ibDateStr(ms) {
  let d = new Date(ms + 9 * 3600 * 1000)
  return (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + ' ' + (d.getUTCHours() < 10 ? '0' : '') + d.getUTCHours() + ':' + (d.getUTCMinutes() < 10 ? '0' : '') + d.getUTCMinutes()
}
function ibIsOp(p) { try { return p.hasPermissions(2) } catch (e) { return false } }
function ibFind(S, id) { return S.items.filter(x => x.id === id)[0] || null }
function ibShort(s, n) { s = String(s); return s.length > n ? s.substring(0, n) + '…' : s }

// ---- プレイヤー：意見を送る ----
function ibSubmit(player, raw) {
  let server = player.server, S = ibLoad(server), name = String(player.username), uuid = String(player.uuid)
  let text = String(raw).replace(/[§\r\n\t]/g, ' ').replace(/\s+/g, ' ').trim()
  if (text.length < IB.minLen) { player.tell('§c[意見箱] もう少し具体的に書いてください（' + IB.minLen + '文字以上）'); return 0 }
  if (text.length > IB.maxLen) { player.tell('§c[意見箱] 長すぎます（' + IB.maxLen + '文字まで）。いまは ' + text.length + ' 文字です'); return 0 }
  let now = Date.now()
  if (IB_LAST[name] && now - IB_LAST[name] < Number(IB.coolSeconds) * 1000) { player.tell('§c[意見箱] 少し待ってから、もう一度送ってください'); return 0 }
  let today = S.items.filter(x => x.uuid === uuid && ibDayKey(x.at) === ibDayKey(now)).length
  if (today >= Number(IB.perDay)) { player.tell('§c[意見箱] 送れるのは1日に' + IB.perDay + '件までです。明日また送ってください'); return 0 }
  let item = { id: S.seq + 1, uuid: uuid, name: name, text: text, at: now, st: 'new', bond: 0, paid: false, told: true }
  if (ibBytes(JSON.stringify(S)) + ibBytes(JSON.stringify(item)) > Number(IB.maxBytes)) {
    player.tell('§c[意見箱] いまは意見がいっぱいで、受け付けられません。管理者が片づけるまで待ってください')
    server.players.forEach(q => { if (ibIsOp(q)) ibSend(q, ['', { text: '[意見箱] いっぱいで、新しい意見を受け付けられません　', color: 'red' }, ibBtn('[片づける]', 'yellow', '/ideabox clean', '却下と対応済みの意見を消す')]) })
    return 0
  }
  IB_LAST[name] = now
  // ログアウトで消すと入り直しで待ち時間を抜けられるので、待ち時間の過ぎた分だけ片づける
  for (let k in IB_LAST) if (now - IB_LAST[k] > Number(IB.coolSeconds) * 1000) delete IB_LAST[k]
  S.seq++
  S.items.push(item)
  ibSave(server)
  player.tell(Text.of('§a[意見箱] ご意見ありがとうございます！ 管理者が読んで、結果は /ideas で見られます'))
  server.players.forEach(q => {
    if (ibIsOp(q)) ibSend(q, ['', { text: '§e[意見箱] 新しい意見が届きました（#' + S.seq + '）　', color: 'yellow' }, ibBtn('[読む]', 'green', '/ideabox', '未対応の意見を読む')])
  })
  return 1
}

// ---- 掲示板 ----
function ibBoardLines(server) {
  let S = ibLoad(server)
  let ok = S.items.filter(x => x.st === 'ok').slice().reverse().slice(0, Number(IB.boardOk))
  let done = S.items.filter(x => x.st === 'done').slice().reverse().slice(0, Number(IB.boardDone))
  let lines = ['§6§l📮 みんなの要望 ― 改善予定', '§7意見は /idea <意見> で送れます（採用されると絆コインがもらえることも）', '']
  lines.push('§a§l【改善予定】')
  if (ok.length == 0) lines.push('§7　いまはありません')
  ok.forEach(x => { lines.push('§f・' + ibShort(x.text, Number(IB.boardTextLen)) + ' §7（' + x.name + '）') })
  if (done.length > 0) {
    lines.push('')
    lines.push('§b§l【対応しました】')
    done.forEach(x => { lines.push('§f・' + ibShort(x.text, Number(IB.boardTextLen)) + ' §7（' + x.name + '）') })
  }
  return lines
}
function ibBoardUpdate(server) {
  let text = digRkSnbt(grComponent(ibBoardLines(server)))
  server.runCommandSilent('execute as @e[type=minecraft:text_display,tag=' + IB_TAG + '] run data merge entity @s {text:' + text + '}')
}

// ---- 送った人への知らせ・絆コイン ----
function ibTell(player, x) {
  if (x.st === 'ok') player.tell(Text.of('§a[意見箱] あなたの意見が採用されました！ 「' + ibShort(x.text, 40) + '」'))
  else if (x.st === 'done') player.tell(Text.of('§b[意見箱] あなたの意見が実現しました！ 「' + ibShort(x.text, 40) + '」'))
  else if (x.st === 'hold') player.tell(Text.of('§7[意見箱] あなたの意見は、いったん保留になりました。 「' + ibShort(x.text, 40) + '」'))
  else if (x.st === 'ng') player.tell(Text.of('§7[意見箱] ご意見ありがとうございました。今回は見送りになりました。 「' + ibShort(x.text, 40) + '」'))
}
function ibPay(player, x) {
  if (x.paid || !(x.bond > 0)) return
  giveSafe(player, BOND_COIN, x.bond)
  x.paid = true
  player.tell(Text.of('§d[意見箱] お礼に 絆コイン ×' + x.bond + ' を贈りました！'))
}
// 状態が変わったら知らせる。オンラインなら今すぐ、オフラインならログイン時（told=false の間）
function ibNotify(server, x) {
  let pl = server.getPlayerList().getPlayer(IB_UUID.fromString(x.uuid))
  if (pl) { ibTell(pl, x); x.told = true; if (x.st === 'ok' || x.st === 'done') ibPay(pl, x) }
  else x.told = false
}

PlayerEvents.loggedIn(event => {
  try {
    let p = event.player, S = ibLoad(p.server), uuid = String(p.uuid), changed = false
    S.items.forEach(x => {
      if (x.uuid !== uuid) return
      if (!x.told && x.st !== 'new') { ibTell(p, x); x.told = true; changed = true }
      if ((x.st === 'ok' || x.st === 'done') && x.bond > 0 && !x.paid) { ibPay(p, x); changed = true }
    })
    if (changed) ibSave(p.server)
  } catch (e) { console.error('[idea_box] ログイン時: ' + e) }
})

// ---- 管理者：読む・選ぶ ----
function ibRewardButtons(p, x) {
  let row = ['', { text: '　絆コインを渡す：', color: 'light_purple' }]
  for (let n = 1; n <= Number(IB.rewardMax); n++) { row.push({ text: ' ' }); row.push(ibBtn('[' + n + ']', 'light_purple', '/ideabox reward ' + x.id + ' ' + n, '採用のお礼に 絆コイン ×' + n + ' を ' + x.name + ' に渡す')) }
  ibSend(p, row)
}
function ibShowItem(p, x) {
  ibSend(p, ['', { text: '#' + x.id + ' ', color: 'gold', bold: true }, { text: x.name, color: 'aqua' }, { text: '　' + ibDateStr(x.at) + '　', color: 'gray' }, { text: '[' + IB_ST_NAME[x.st] + ']', color: IB_ST_COLOR[x.st] }])
  ibSend(p, ['', { text: '　' + x.text, color: 'white' }])
  let row = ['', { text: '　' }]
  if (x.st !== 'ok' && x.st !== 'done') row.push(ibBtn('[採用]', 'green', '/ideabox set ' + x.id + ' ok', '採用する（掲示板に出ます）'))
  if (x.st === 'ok') row.push(ibBtn('[対応済みにする]', 'aqua', '/ideabox set ' + x.id + ' done', '実現したら押す（掲示板の「対応しました」に移る）'))
  if (x.st !== 'hold') { row.push({ text: ' ' }); row.push(ibBtn('[保留]', 'gray', '/ideabox set ' + x.id + ' hold', '保留にする')) }
  if (x.st !== 'ng') { row.push({ text: ' ' }); row.push(ibBtn('[却下]', 'red', '/ideabox set ' + x.id + ' ng', '却下する（掲示板には出ません）')) }
  ibSend(p, row)
  if ((x.st === 'ok' || x.st === 'done') && !x.paid) {
    if (x.bond > 0) ibSend(p, ['', { text: '　絆コイン ×' + x.bond + ' は、' + x.name + ' がログインした時に渡ります', color: 'light_purple' }])
    else ibRewardButtons(p, x)
  } else if (x.paid) ibSend(p, ['', { text: '　絆コイン ×' + x.bond + ' 贈り済み', color: 'light_purple' }])
}
function ibList(p, filter) {
  let S = ibLoad(p.server)
  let count = {}
  S.items.forEach(x => { count[x.st] = (count[x.st] || 0) + 1 })
  let head = ['', { text: '━━━ 意見箱 ━━━ ', color: 'gold', bold: true }]
  ;['new', 'hold', 'ok', 'ng', 'done'].forEach(k => { head.push(ibBtn('[' + IB_ST_NAME[k] + ' ' + (count[k] || 0) + ']', IB_ST_COLOR[k], '/ideabox ' + k, IB_ST_NAME[k] + 'の意見を見る')); head.push({ text: ' ' }) })
  ibSend(p, head)
  let pct = Math.round(ibBytes(JSON.stringify(S)) / Number(IB.maxBytes) * 100)
  if (pct >= 80) ibSend(p, ['', { text: ' 箱の中が ' + pct + '% まで埋まっています　', color: 'red' }, ibBtn('[片づける]', 'yellow', '/ideabox clean', '却下と対応済みの意見を消す')])
  let list = S.items.filter(x => filter === 'all' || x.st === filter)
  list = list.slice().reverse()   // 新しい順
  if (filter === 'new') list = list.slice().reverse()   // 未対応は古い順（届いた順に読む）
  if (list.length == 0) { ibSend(p, ['', { text: ' （' + (filter === 'all' ? '' : IB_ST_NAME[filter] + 'の') + '意見はありません）', color: 'gray' }]); return 1 }
  list.slice(0, Number(IB.listMax)).forEach(x => ibShowItem(p, x))
  if (list.length > Number(IB.listMax)) ibSend(p, ['', { text: ' ほか ' + (list.length - Number(IB.listMax)) + '件（上から片づけると、続きが出ます）', color: 'gray' }])
  return 1
}
function ibSet(p, id, st) {
  let S = ibLoad(p.server), x = ibFind(S, id)
  if (!x) { p.tell('§c[意見箱] #' + id + ' はありません'); return 0 }
  if (x.st === st) { p.tell('§7[意見箱] #' + id + ' はもう ' + IB_ST_NAME[st] + ' です'); return 1 }
  x.st = st
  x.told = false
  ibNotify(p.server, x)
  ibSave(p.server)
  ibBoardUpdate(p.server)
  p.tell(Text.of('§a[意見箱] #' + id + ' を「' + IB_ST_NAME[st] + '」にしました'))
  if (st === 'ok' && !x.paid && !(x.bond > 0)) { ibSend(p, ['', { text: '　' + ibShort(x.text, 40), color: 'gray' }]); ibRewardButtons(p, x) }
  return 1
}
function ibReward(p, id, n) {
  let S = ibLoad(p.server), x = ibFind(S, id)
  if (!x) { p.tell('§c[意見箱] #' + id + ' はありません'); return 0 }
  if (x.st !== 'ok' && x.st !== 'done') { p.tell('§c[意見箱] 絆コインを渡せるのは、採用した意見だけです'); return 0 }
  if (x.paid) { p.tell('§c[意見箱] #' + id + ' には、もう絆コインを渡しました'); return 0 }
  if (!(n >= 1 && n <= Number(IB.rewardMax))) { p.tell('§c[意見箱] 1〜' + IB.rewardMax + ' で選んでください'); return 0 }
  x.bond = n
  let pl = p.server.getPlayerList().getPlayer(IB_UUID.fromString(x.uuid))
  if (pl) { ibPay(pl, x); p.tell(Text.of('§a[意見箱] ' + x.name + ' に 絆コイン ×' + n + ' を渡しました')) }
  else p.tell(Text.of('§a[意見箱] ' + x.name + ' はオフラインです。次にログインした時に 絆コイン ×' + n + ' が渡ります'))
  ibSave(p.server)
  return 1
}

// 却下・対応済みの意見をまとめて消す。知らせやお礼がまだの分は残す
function ibClean(p, yes) {
  let S = ibLoad(p.server)
  let gone = x => (x.st === 'ng' || x.st === 'done') && x.told && (x.paid || !(x.bond > 0))
  let n = S.items.filter(gone).length
  if (n == 0) { p.tell('§7[意見箱] 片づけられる意見はありません（消せるのは、却下と対応済みだけです）'); return 0 }
  if (!yes) { ibSend(p, ['', { text: '[意見箱] 却下と対応済みの ' + n + '件を消します。元には戻せません　', color: 'yellow' }, ibBtn('[消す]', 'red', '/ideabox clean yes', n + '件を消す')]); return 1 }
  S.items = S.items.filter(x => !gone(x))
  ibSave(p.server)
  ibBoardUpdate(p.server)
  p.tell('§a[意見箱] ' + n + '件を片づけました')
  return 1
}

// ---- 投票箱・開票箱（ブロック）----
BlockEvents.rightClicked('kubejs:idea_vote_box', event => {
  if (String(event.hand) != 'MAIN_HAND') return
  let player = event.player, S = ibLoad(event.server), uuid = String(player.uuid), now = Date.now()
  let left = Math.max(0, Number(IB.perDay) - S.items.filter(x => x.uuid === uuid && ibDayKey(x.at) === ibDayKey(now)).length)
  ibSend(player, ['', { text: '━━━ 投票箱 ━━━', color: 'gold', bold: true }, { text: '　サーバーへの意見や要望を入れられます', color: 'gray' }])
  if (left > 0) {
    ibSend(player, ['', { text: ' ' }, { text: '[意見を書く]', color: 'green', underlined: true, clickEvent: { action: 'suggest_command', value: '/idea ' }, hoverEvent: { action: 'show_text', contents: '押すと入力欄が開きます。/idea のあとに意見を書いて送ってください' } },
      { text: '　今日はあと' + left + '件（1件' + IB.maxLen + '文字まで）', color: 'gray' }])
  } else ibSend(player, ['', { text: ' 今日の分は送り終わりました。明日また送れます', color: 'gray' }])
  ibSend(player, ['', { text: ' ' }, ibBtn('[結果を見る]', 'aqua', '/ideas', '採用された意見と、自分が送った意見の状態を見る')])
  event.server.runCommandSilent('execute at ' + player.username + ' run playsound minecraft:item.book.page_turn block ' + player.username + ' ~ ~ ~ 1 1')
  return event.cancel()
})
BlockEvents.rightClicked('kubejs:idea_open_box', event => {
  if (String(event.hand) != 'MAIN_HAND') return
  let player = event.player
  event.server.runCommandSilent('execute at ' + player.username + ' run playsound minecraft:block.barrel.open block ' + player.username + ' ~ ~ ~ 0.7 1.2')
  if (ibIsOp(player)) ibList(player, 'new')
  else ibShowPublic(player)
  return event.cancel()
})

// ---- プレイヤー：採用された意見と、自分の意見 ----
function ibShowPublic(player) {
  let S = ibLoad(player.server), uuid = String(player.uuid)
  ibSend(player, ['', { text: '━━━ みんなの要望 ━━━', color: 'gold', bold: true }, { text: '　意見は /idea <意見> で送れます', color: 'gray' }])
  let ok = S.items.filter(x => x.st === 'ok').slice().reverse().slice(0, 12)
  ibSend(player, ['', { text: ' 【改善予定】', color: 'green', bold: true }])
  if (ok.length == 0) ibSend(player, ['', { text: '　いまはありません', color: 'gray' }])
  ok.forEach(x => ibSend(player, ['', { text: '　・' + ibShort(x.text, 60) + ' ', color: 'white' }, { text: '（' + x.name + '）', color: 'gray' }]))
  let done = S.items.filter(x => x.st === 'done').slice().reverse().slice(0, 6)
  if (done.length > 0) {
    ibSend(player, ['', { text: ' 【対応しました】', color: 'aqua', bold: true }])
    done.forEach(x => ibSend(player, ['', { text: '　・' + ibShort(x.text, 60) + ' ', color: 'white' }, { text: '（' + x.name + '）', color: 'gray' }]))
  }
  let mine = S.items.filter(x => x.uuid === uuid).slice().reverse().slice(0, 6)
  if (mine.length > 0) {
    ibSend(player, ['', { text: ' 【あなたの意見】', color: 'yellow', bold: true }])
    mine.forEach(x => ibSend(player, ['', { text: '　・' + ibShort(x.text, 40) + ' ', color: 'white' }, { text: '[' + IB_ST_NAME[x.st] + ']', color: IB_ST_COLOR[x.st] }]))
  }
  return 1
}

ServerEvents.commandRegistry(event => {
  const Commands = event.commands
  const StrArg = Java.loadClass('com.mojang.brigadier.arguments.StringArgumentType')
  const IntArg = Java.loadClass('com.mojang.brigadier.arguments.IntegerArgumentType')
  event.register(Commands.literal('idea').then(Commands.argument('text', StrArg.greedyString()).executes(ctx => {
    let p = ctx.source.player
    if (!p) return 0
    try { return ibSubmit(p, StrArg.getString(ctx, 'text')) } catch (e) { console.error('[idea_box] 送信: ' + e); p.tell('§c[意見箱] エラーが起きました。もう一度試してください'); return 0 }
  })))
  event.register(Commands.literal('ideas').executes(ctx => {
    let p = ctx.source.player
    if (!p) return 0
    return ibShowPublic(p)
  }))
  let listBranch = k => Commands.literal(k).executes(ctx => { let p = ctx.source.player; return p ? ibList(p, k) : 0 })
  let setBranch = st => Commands.literal(st).executes(ctx => { let p = ctx.source.player; return p ? ibSet(p, IntArg.getInteger(ctx, 'id'), st) : 0 })
  event.register(Commands.literal('ideabox').requires(s => s.hasPermission(2))
    .executes(ctx => { let p = ctx.source.player; return p ? ibList(p, 'new') : 0 })
    .then(listBranch('new')).then(listBranch('hold')).then(listBranch('ok')).then(listBranch('ng')).then(listBranch('done')).then(listBranch('all'))
    .then(Commands.literal('box').executes(ctx => {
      let p = ctx.source.player
      if (!p) return 0
      giveSafe(p, 'kubejs:idea_vote_box', 1); giveSafe(p, 'kubejs:idea_open_box', 1)
      p.tell('§a[意見箱] 投票箱と開票箱を渡しました。§7壊す時はクリエイティブで')
      return 1
    }))
    .then(Commands.literal('clean').executes(ctx => { let p = ctx.source.player; return p ? ibClean(p, false) : 0 })
      .then(Commands.literal('yes').executes(ctx => { let p = ctx.source.player; return p ? ibClean(p, true) : 0 })))
    .then(Commands.literal('set').then(Commands.argument('id', IntArg.integer(1)).then(setBranch('ok')).then(setBranch('hold')).then(setBranch('ng')).then(setBranch('done'))))
    .then(Commands.literal('reward').then(Commands.argument('id', IntArg.integer(1)).then(Commands.argument('n', IntArg.integer(1, 64)).executes(ctx => {
      let p = ctx.source.player
      return p ? ibReward(p, IntArg.getInteger(ctx, 'id'), IntArg.getInteger(ctx, 'n')) : 0
    })))))
  event.register(Commands.literal('ideaboard').requires(s => s.hasPermission(2))
    .then(Commands.literal('place').executes(ctx => {
      let p = ctx.source.player, server = ctx.source.server
      if (!p) return 0
      try {
        let yaw = (Number(p.yaw) + 180) % 360
        if (isNaN(yaw)) yaw = 0
        let cmd = 'execute at ' + p.username + ' rotated ~ 0 run summon minecraft:text_display ^ ^1.6 ^1.5 {Tags:["' + IB_TAG + '"],Rotation:[' + yaw.toFixed(1) + 'f,0f],' +
          'billboard:"fixed",alignment:"left",line_width:400,background:-1072689136,shadow:1b,' +
          'transformation:{left_rotation:[0f,0f,0f,1f],right_rotation:[0f,0f,0f,1f],translation:[0f,0f,0f],scale:[0.6f,0.6f,0.6f]},' +
          'text:' + digRkSnbt(grComponent(ibBoardLines(server))) + '}'
        let r = 0
        try { r = Number(server.getCommands().getDispatcher().execute(cmd, server.createCommandSourceStack().withSuppressedOutput())) || 0 } catch (e2) { console.warn('[idea_box] ' + e2) }
        p.tell(r > 0 ? '§a[意見箱] 掲示板を置いた。消すなら近くで /ideaboard remove' : '§c[意見箱] 掲示板を置けなかった（サーバーログを見てね）')
        if (r <= 0) console.error('[idea_box] 設置コマンドが失敗: ' + cmd)
        return r > 0 ? 1 : 0
      } catch (e) { p.tell('§cエラー: ' + e); return 0 }
    }))
    .then(Commands.literal('remove').executes(ctx => {
      let p = ctx.source.player
      if (!p) return 0
      ctx.source.server.runCommandSilent('execute at ' + p.username + ' run kill @e[type=minecraft:text_display,tag=' + IB_TAG + ',distance=..5]')
      p.tell('§a[意見箱] 近くの掲示板を消した')
      return 1
    }))
    .then(Commands.literal('update').executes(ctx => {
      ibBoardUpdate(ctx.source.server)
      if (ctx.source.player) ctx.source.player.tell('§a[意見箱] 書き直した')
      return 1
    })))
})

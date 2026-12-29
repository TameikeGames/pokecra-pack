// ==========================================
// 🎣 魚の記録掲示板（2026-12-08）
// 魚ごとの「今月サーバーでいちばん大きい1匹」と、釣った人の名前を文字表示（text_display）で出す。
// 記録は月替わり（2026-12-09）：日本時間で月が替わると、記録を「先月の記録」（/fishrecord last）に移して、まっさらにする。
//   今の月＝server.persistentData の fish_records_month、先月ぶん＝fish_records_prev / fish_records_prev_month
// 記録は釣り上げた時だけ付く（fish_size.js の fszOnCatch から fbOnCatch）。もらった魚・買った魚では付かない。
// 保存：server.persistentData の fish_records（JSON 文字列）{ 魚: { n: 名前, u: UUID, s: 大きさ(0.1cm), c: 0ふつう/1銀/2金 } }
// 掲示板は2枚：1枚目＝どこでも釣れる魚、2枚目＝場所限定の魚
//
// コマンド:
//   /fishrecord            … だれでも。記録をチャットで見る
//   /fishboard place       … 管理者。目の前に1枚目（どこでも釣れる魚）を置く
//   /fishboard place2      … 管理者。目の前に2枚目（場所限定の魚）を置く
//   /fishboard remove      … 管理者。近く（5ブロック）の掲示板を消す
//   /fishboard update      … 管理者。今すぐ書き直す
//   /fishboard clear       … 管理者。記録をぜんぶ消す
// ==========================================
const FB_TAGS = ['pk_fishboard1', 'pk_fishboard2']

let FB_S = null
let FB_MONTH = null     // 今の記録が何月のものか（'2026-12'）
// 今の月（日本時間）。'2026-12'
function fbMonthNow() { return String(getTokyoDate()).substring(0, 7) }
function fbMonthLabel(m) { return m ? Number(String(m).substring(5, 7)) + '月' : '' }

function fbLoad(server) {
  if (!FB_S) {
    let raw = server.persistentData.getString('fish_records')
    try { FB_S = raw ? JSON.parse(String(raw)) : null } catch (e) { FB_S = null }
    if (!FB_S) FB_S = {}
    FB_MONTH = String(server.persistentData.getString('fish_records_month') || '')
    // 月替わりを入れる前からある記録は、今月の記録として引きつぐ
    if (!FB_MONTH) { FB_MONTH = fbMonthNow(); server.persistentData.putString('fish_records_month', FB_MONTH) }
  }
  fbRollMonth(server)
  return FB_S
}
function fbSave(server) { if (FB_S) server.persistentData.putString('fish_records', JSON.stringify(FB_S)) }

// 月が替わっていたら、記録を「先月の記録」に移して、まっさらにする（2026-12-09）
function fbRollMonth(server) {
  let now = fbMonthNow()
  if (!FB_S || FB_MONTH === now) return
  let old = FB_MONTH, count = Object.keys(FB_S).length
  server.persistentData.putString('fish_records_prev', JSON.stringify(FB_S))
  server.persistentData.putString('fish_records_prev_month', String(old))
  FB_S = {}
  FB_MONTH = now
  server.persistentData.putString('fish_records_month', now)
  fbSave(server)
  console.info('[fish_board] 月が替わったので、魚の記録をリセットした（' + old + ' → ' + now + '、先月の記録 ' + count + ' 件は /fishrecord last で見られる）')
  try { fbUpdate(server) } catch (e) { console.warn('[fish_board] 掲示板を書き直せなかった: ' + e) }
  try { broadcastAnnouncement(server, null, '【🎣お知らせ】 ' + fbMonthLabel(now) + 'になったので、魚の大きさ記録がリセットされました。今月のいちばんを目指そう！（先月の記録は /fishrecord last）') } catch (e) { }
}

// 先月の記録の行（/fishrecord last）
function fbPrevLines(server) {
  let raw = server.persistentData.getString('fish_records_prev'), m = String(server.persistentData.getString('fish_records_prev_month') || '')
  let P = null
  try { P = raw ? JSON.parse(String(raw)) : null } catch (e) { P = null }
  if (!P || Object.keys(P).length === 0) return ['§7先月の記録は、まだない。']
  let lines = ['§b§l🎣 先月（' + fbMonthLabel(m) + '）の魚の大きさ記録', '']
  pkData('server/fish_list', 'FISH_LIST').forEach(f => {
    let r = P[String(f.id).split(':')[1]]
    if (!r) return
    let crown = r.c === 3 ? fszRainbowChat('虹') + ' ' : r.c === 2 ? '§6§l金 §r' : r.c === 1 ? '§f§l銀 §r' : ''
    lines.push(crown + '§f' + f.name + '　§e' + fszCm(r.s) + 'cm　§a' + r.n)
  })
  return lines
}

// 掲示板の行。page＝0（どこでも釣れる魚）か 1（場所限定の魚）
function fbLines(server, page) {
  let S = fbLoad(server), list = pkData('server/fish_list', 'FISH_LIST')
  let lines = ['§b§l🎣 ' + fbMonthLabel(FB_MONTH) + 'の魚の大きさ記録　' + (page === 0 ? '§fどこでも釣れる魚' : '§3場所限定の魚'), '§7魚ごとの、今月いちばん大きい1匹（毎月1日にリセット）', '']
  list.forEach(f => {
    if ((page === 0) === !!f.place) return
    let key = String(f.id).split(':')[1], r = S[key]
    if (!r) { lines.push('§7' + f.name + '　§8まだ記録なし'); return }
    let crown = r.c === 3 ? fszRainbowChat('虹') + ' ' : r.c === 2 ? '§6§l金 §r' : r.c === 1 ? '§f§l銀 §r' : ''
    lines.push(crown + '§f' + f.name + '　§e' + fszCm(r.s) + 'cm　§a' + r.n)
  })
  lines.push('')
  lines.push('§8釣り上げた時だけ記録される　/fishrecord でも見られる（先月は /fishrecord last）')
  return lines
}

function fbUpdate(server) {
  for (let page = 0; page < 2; page++) {
    let text = digRkSnbt(grComponent(fbLines(server, page)))
    server.runCommandSilent('execute as @e[type=minecraft:text_display,tag=' + FB_TAGS[page] + '] run data merge entity @s {text:' + text + '}')
  }
}

// 釣った時（fish_size.js から）。best＝{ size, crown }
function fbOnCatch(player, f, key, best) {
  let server = player.server, S = fbLoad(server), old = S[key]
  if (old && Number(old.s) >= best.size) return
  S[key] = { n: String(player.username), u: String(player.uuid), s: best.size, c: best.crown }
  fbSave(server)
  try { fbUpdate(server) } catch (e) { console.warn('[fish_board] 掲示板を書き直せなかった: ' + e) }
  // はじめての記録や、ふつうサイズどうしの更新は静かに。銀・金サイズで記録をぬりかえた時だけ知らせる
  if (old && best.crown > 0) {
    let who = String(old.u) === String(player.uuid) ? '自分の記録' : old.n + ' の記録'
    broadcastAnnouncement(server, null, '【お知らせ】 ' + player.getName().getString() + ' が ' + f.name + ' のサーバー記録を更新！ ' + fszCm(best.size) + 'cm（' + who + ' ' + fszCm(old.s) + 'cm をぬりかえた）')
  } else {
    player.tell('§b[釣り] §a' + f.name + ' のサーバー記録になった！ §e' + fszCm(best.size) + 'cm')
  }
}

// 場所・向き・大きさを指定して掲示板を置く（釣り小屋 fish_hut.js から）。置けたら true
function fbSummonAt(server, dim, x, y, z, yaw, page, scale) {
  let s = Number(scale).toFixed(2) + 'f'
  let cmd = 'execute in ' + dim + ' run summon minecraft:text_display ' + Number(x).toFixed(3) + ' ' + Number(y).toFixed(3) + ' ' + Number(z).toFixed(3) + ' {Tags:["' + FB_TAGS[page] + '"],Rotation:[' + Number(yaw).toFixed(1) + 'f,0f],' +
    'billboard:"fixed",alignment:"left",line_width:400,background:-1072689136,shadow:1b,' +
    'transformation:{left_rotation:[0f,0f,0f,1f],right_rotation:[0f,0f,0f,1f],translation:[0f,0f,0f],scale:[' + s + ',' + s + ',' + s + ']},' +
    'text:' + digRkSnbt(grComponent(fbLines(server, page))) + '}'
  let r = 0
  try { r = Number(server.getCommands().getDispatcher().execute(cmd, server.createCommandSourceStack().withSuppressedOutput())) || 0 } catch (e2) { console.warn('[fish_board] ' + e2) }
  if (r <= 0) console.error('[fish_board] 設置コマンドが失敗: ' + cmd)
  return r > 0
}

function fbPlace(ctx, page) {
  let p = ctx.source.getPlayer(), server = ctx.source.server
  if (!p) return 0
  try {
    let yaw = (Number(p.yaw) + 180) % 360
    if (isNaN(yaw)) yaw = 0
    let cmd = 'execute at ' + p.username + ' rotated ~ 0 run summon minecraft:text_display ^ ^1.4 ^1.5 {Tags:["' + FB_TAGS[page] + '"],Rotation:[' + yaw.toFixed(1) + 'f,0f],' +
      'billboard:"fixed",alignment:"left",line_width:400,background:-1072689136,shadow:1b,' +
      'transformation:{left_rotation:[0f,0f,0f,1f],right_rotation:[0f,0f,0f,1f],translation:[0f,0f,0f],scale:[0.6f,0.6f,0.6f]},' +
      'text:' + digRkSnbt(grComponent(fbLines(server, page))) + '}'
    let r = 0
    try { r = Number(server.getCommands().getDispatcher().execute(cmd, server.createCommandSourceStack().withSuppressedOutput())) || 0 } catch (e2) { console.warn('[fish_board] ' + e2) }
    p.tell(r > 0 ? '§a[魚の記録] 掲示板（' + (page === 0 ? 'どこでも釣れる魚' : '場所限定の魚') + '）を置いた。消すなら近くで /fishboard remove' : '§c[魚の記録] 掲示板を置けなかった（サーバーログを見てね）')
    if (r <= 0) console.error('[fish_board] 設置コマンドが失敗: ' + cmd)
    return r > 0 ? 1 : 0
  } catch (e) { p.tell('§cエラー: ' + e); return 0 }
}

// 1分ごとに、月が替わっていないか見る（だれも釣っていなくても、1日になったら掲示板が切り替わる）
let FB_TICK = 0
ServerEvents.tick(event => {
  if (++FB_TICK % 1200 != 40) return
  try { fbLoad(event.server) } catch (e) { console.warn('[fish_board] 月替わりの確認に失敗: ' + e) }
  // 掲示板が読み込まれていない場所（遠く）にある時に記録が更新されても、近づいて1分以内に書き直される（2026-12-13）
  try { fbUpdate(event.server) } catch (e) { console.warn('[fish_board] 掲示板の定期更新に失敗: ' + e) }
})

ServerEvents.commandRegistry(event => {
  const Commands = event.commands
  event.register(Commands.literal('fishrecord').executes(ctx => {
    let p = ctx.source.getPlayer()
    if (!p) return 0
    fbLines(ctx.source.server, 0).concat(fbLines(ctx.source.server, 1)).forEach(l => p.tell(l))
    return 1
  }).then(Commands.literal('last').executes(ctx => {
    let p = ctx.source.getPlayer()
    if (!p) return 0
    fbPrevLines(ctx.source.server).forEach(l => p.tell(l))
    return 1
  })))
  event.register(
    Commands.literal('fishboard').requires(s => s.hasPermission(2))
      .then(Commands.literal('place').executes(ctx => fbPlace(ctx, 0)))
      .then(Commands.literal('place2').executes(ctx => fbPlace(ctx, 1)))
      .then(Commands.literal('remove').executes(ctx => {
        let p = ctx.source.getPlayer()
        if (!p) return 0
        FB_TAGS.forEach(t => ctx.source.server.runCommandSilent('execute at ' + p.username + ' run kill @e[type=minecraft:text_display,tag=' + t + ',distance=..5]'))
        p.tell('§a[魚の記録] 近くの掲示板を消した')
        return 1
      }))
      .then(Commands.literal('update').executes(ctx => {
        fbUpdate(ctx.source.server)
        if (ctx.source.getPlayer()) ctx.source.getPlayer().tell('§a[魚の記録] 書き直した')
        return 1
      }))
      .then(Commands.literal('clear').executes(ctx => {
        FB_S = {}
        fbSave(ctx.source.server); fbUpdate(ctx.source.server)
        if (ctx.source.getPlayer()) ctx.source.getPlayer().tell('§a[魚の記録] 記録をぜんぶ消した')
        return 1
      }))
  )
})

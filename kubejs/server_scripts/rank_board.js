// ==========================================
// 🏆 ショップのランキング掲示板（2026-12-06）
// 部門ごとに上位を文字表示（text_display）で出す。部門は kubejs/config/pokecra/server/rank_board.json の RB_CATEGORIES
// オンラインの人の記録を1分ごとに server.persistentData の rankboard（JSON 文字列）に覚えるので、オフラインの人も載る。
// 「今週」の部門は、その週（月曜0時・日本時間から）はじめて記録した時の数を基準にした増えた分。
// 記録の読み方はトレーナーカードと同じ（trainer_card.js の pkStatRead / pkStatFormat）。
//
// 管理者コマンド:
//   /rankboard place  … 目の前に掲示板を置く（いくつでも置ける）
//   /rankboard remove … 近く（5ブロック）の掲示板を消す
//   /rankboard update … 今すぐ書き直す
// ==========================================

const RB_CATEGORIES = pkData('server/rank_board', 'RB_CATEGORIES')
const RB_TOP = pkData('server/rank_board', 'RB_TOP')
const RB_TAG = 'pk_rankboard'
const RB_DayOfWeek = Java.loadClass('java.time.DayOfWeek')
const RB_Adjusters = Java.loadClass('java.time.temporal.TemporalAdjusters')

// 今週の月曜日（日本時間）"2026-12-07" の形
function rbWeekKey() {
  return String(LocalDate.now(ZoneId.of('Asia/Tokyo')).with(RB_Adjusters.previousOrSame(RB_DayOfWeek.MONDAY)))
}
let RB_S = null
function rbLoad(server) {
  if (RB_S) return RB_S
  let raw = server.persistentData.getString('rankboard')
  try { RB_S = raw ? JSON.parse(String(raw)) : null } catch (e) { RB_S = null }
  if (!RB_S || !RB_S.players) RB_S = { players: {} }
  return RB_S
}
function rbSave(server) {
  if (RB_S) server.persistentData.putString('rankboard', JSON.stringify(RB_S))
}

// オンラインの人の記録を覚える
function rbRecord(server) {
  let S = rbLoad(server), week = rbWeekKey()
  server.getPlayerList().getPlayers().forEach(p => {
    let id = String(p.uuid)
    let rec = S.players[id] || { base: {} }
    let cur = {}
    RB_CATEGORIES.forEach((c, i) => {
      try { cur[i] = pkStatRead(p, c[1], c[2]) } catch (e) { cur[i] = 0 }
    })
    // 週が変わった（またははじめて）：今の数を今週の基準にする
    if (rec.week != week) { rec.week = week; rec.base = {}; RB_CATEGORIES.forEach((c, i) => { rec.base[i] = cur[i] }) }
    // 部門を後から足した時は、その部門の基準だけ今の数にする
    RB_CATEGORIES.forEach((c, i) => { if (rec.base[i] === undefined) rec.base[i] = cur[i] })
    rec.name = String(p.username)
    rec.cur = cur
    S.players[id] = rec
  })
  rbSave(server)
}

// 掲示板の行
function rbLines(server) {
  let S = rbLoad(server), week = rbWeekKey()
  let lines = ['§6§l🏆 ポケクラ ランキング', '§7今週：' + week.replace(/-/g, '/') + '（月）から　1分ごとに更新']
  RB_CATEGORIES.forEach((c, i) => {
    let list = []
    Object.keys(S.players).forEach(id => {
      let r = S.players[id]
      if (!r.cur || r.cur[i] === undefined) return
      let v = c[4] ? (r.week == week ? r.cur[i] - (r.base[i] || 0) : 0) : r.cur[i]
      if (v > 0) list.push({ n: r.name, v: v })
    })
    list.sort((a, b) => b.v - a.v)
    lines.push('')
    lines.push('§b§l' + c[0])
    if (list.length == 0) lines.push('§7　まだ記録がありません')
    list.slice(0, RB_TOP).forEach((x, k) => {
      let medal = k == 0 ? '§6🥇' : k == 1 ? '§f🥈' : k == 2 ? '§c🥉' : '§7 ' + (k + 1) + '位'
      lines.push(medal + ' §f' + x.n + '　§e' + pkStatFormat(x.v, c[3]))
    })
  })
  return lines
}
function rbUpdate(server) {
  let text = digRkSnbt(grComponent(rbLines(server)))
  server.runCommandSilent('execute as @e[type=minecraft:text_display,tag=' + RB_TAG + '] run data merge entity @s {text:' + text + '}')
}

let RB_TICK = 0
ServerEvents.tick(event => {
  if (++RB_TICK % 1200 != 300) return   // 1分ごと
  try { rbRecord(event.server); rbUpdate(event.server) } catch (e) { console.error('[rank_board] ' + e) }
})

ServerEvents.commandRegistry(event => {
  const Commands = event.commands
  event.register(
    Commands.literal('rankboard').requires(s => s.hasPermission(2))
      .then(Commands.literal('place').executes(ctx => {
        let p = ctx.source.getPlayer(), server = ctx.source.server
        if (!p) return 0
        try {
          rbRecord(server)
          let yaw = (Number(p.yaw) + 180) % 360
          if (isNaN(yaw)) yaw = 0
          let cmd = 'execute at ' + p.username + ' rotated ~ 0 run summon minecraft:text_display ^ ^1.6 ^1.5 {Tags:["' + RB_TAG + '"],Rotation:[' + yaw.toFixed(1) + 'f,0f],' +
            'billboard:"fixed",alignment:"center",line_width:400,background:-1072689136,shadow:1b,' +
            'transformation:{left_rotation:[0f,0f,0f,1f],right_rotation:[0f,0f,0f,1f],translation:[0f,0f,0f],scale:[0.6f,0.6f,0.6f]},' +
            'text:' + digRkSnbt(grComponent(rbLines(server))) + '}'
          let r = 0
          try { r = Number(server.getCommands().getDispatcher().execute(cmd, server.createCommandSourceStack().withSuppressedOutput())) || 0 } catch (e2) { console.warn('[rank_board] ' + e2) }
          p.tell(r > 0 ? '§a[ランキング] 掲示板を置いた。消すなら近くで /rankboard remove' : '§c[ランキング] 掲示板を置けなかった（サーバーログを見てね）')
          if (r <= 0) console.error('[rank_board] 設置コマンドが失敗: ' + cmd)
          return r > 0 ? 1 : 0
        } catch (e) { p.tell('§cエラー: ' + e); return 0 }
      }))
      .then(Commands.literal('remove').executes(ctx => {
        let p = ctx.source.getPlayer()
        if (!p) return 0
        ctx.source.server.runCommandSilent('execute at ' + p.username + ' run kill @e[type=minecraft:text_display,tag=' + RB_TAG + ',distance=..5]')
        p.tell('§a[ランキング] 近くの掲示板を消した')
        return 1
      }))
      .then(Commands.literal('update').executes(ctx => {
        rbRecord(ctx.source.server); rbUpdate(ctx.source.server)
        if (ctx.source.getPlayer()) ctx.source.getPlayer().tell('§a[ランキング] 書き直した')
        return 1
      }))
  )
})

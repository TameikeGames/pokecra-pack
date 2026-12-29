// ==========================================
// 📌 /pokecra … 今日のやることを1つの画面で見る（2026-12-24）
// ==========================================
// 食堂・今週の依頼・ダンジョン・採掘場・釣りの「今」を、カードにしてチャットに出す。短い名前は /pk
//   ・各機能が保存している記録を読むだけ。数えたり、チャンクや箱を調べたりはしない。報酬もここでは渡さない
//   ・1枚のカードで失敗しても、ほかのカードは出す
//   ・管理者の /pokecra reload などは pokecra_core（Mod）のコマンド。同じ名前なので、1つにまとまる
// 文・並び・出す／出さないは kubejs/config/pokecra/server/hub.json
// ==========================================
const HUB = pkData('server/hub', 'HUB')

function hubT(text, color) { return { text: String(text), color: color || 'white' } }
function hubBtn(label, color, cmd, hover) {
  return { text: label, color: color, bold: true, clickEvent: { action: 'run_command', value: cmd }, hoverEvent: { action: 'show_text', contents: String(hover || cmd) } }
}

// ---- カードの中身。[ [部品, 部品…], … ] を返す。1つ目は見出しと同じ行、2つ目からは次の行 ----
// チャットは、開いていない時は10行ぶんしか見えないので、全部で10行くらいに収める。残り時間は見出しに1回だけ出す
const HUB_CARD = {}

HUB_CARD.cafeteria = (server, player) => {
  if (!CF.enabled) return [[hubT('いまはお休み中', 'gray')]]
  let info = cfWeekInfo()
  if (!info.started) return [[hubT(String(CF.startWeek).replace(/-/g, '/') + ' の月曜から始まります', 'gray')]]
  let w = CF.weeks[info.idx], o = cfGet(server, String(player.uuid), info.week)
  let col = (label, arr, list, done) => {
    let parts = [hubT(label + ' ', 'yellow')]
    if (done || cfDone(arr, list)) { parts.push(hubT('✔ 達成', 'green')); return parts }
    for (let i = 0; i < list.length; i++) {
      let need = Number(list[i][2]), have = Math.min(Number(arr[i]), need)
      parts.push(hubT((i > 0 ? '・' : '') + list[i][1] + ' ' + have + '/' + need, have >= need ? 'green' : 'white'))
    }
    return parts
  }
  return [[hubT('「' + w.name + '」', 'gray')], col('畑', o.f, w.field, o.fd), col('厨房', o.k, w.kitchen, o.kd)]
}

HUB_CARD.weekly = (server, player) => {
  if (!WQ.enabled) return [[hubT('いまはお休み中', 'gray')]]
  let st = wqState(server), o = wqGet(server, String(player.uuid)), left = 0, tip = []
  for (let i = 0; i < st.quests.length; i++) {
    if (!o.d[i]) left++
    tip.push((o.d[i] ? '✔ ' : '・') + wqQuestName(st.quests[i]) + '　' + (o.d[i] ? '達成' : o.p[i] + '/' + st.quests[i].need))
  }
  let head = left > 0 ? hubT('残り' + left + '件', 'white') : hubT('✔ ぜんぶ達成', 'green')
  head.hoverEvent = { action: 'show_text', contents: tip.join('\n') }
  return [[head]]
}

HUB_CARD.safari = (server, player) => {
  // [世代, 注目, 入場券の枚数, 今週の種目, 自分の順位（なければ0）, 記録]
  let h = SafariDesk.hub(player)
  if (h.length == 0) return [[hubT('いまはお休み中', 'gray')]]
  let n = Number(h[2]), out = [[hubT('第' + h[0] + '世代　注目 '), hubT(h[1], 'light_purple')], [hubT('入場券' + n + '枚　', n > 0 ? 'green' : 'gray')]]
  if (String(h[3])) out[1].push(hubT('「' + h[3] + '」', 'yellow'), Number(h[4]) > 0 ? hubT(h[4] + '位（' + h[5] + '）') : hubT('記録なし'))
  return out
}

HUB_CARD.dig = (server, player) => {
  let mine = LrApi.weekPlace(server, String(player.uuid)), now = null
  if (LrApi.isRunning()) now = hubT('プレイ中（' + LrApi.playerCount() + '人）', 'red')
  else if (LrApi.isGathering()) now = hubT('参加者を募集中（' + LrApi.waitingCount() + '/' + LrApi.maxPlayers() + '人）', 'light_purple')
  else now = hubT('空いています', 'green')
  return [[now, hubT('　今週 ', 'yellow'), mine[0] > 0 ? hubT(mine[0] + '位（' + mine[1] + '点）') : hubT('記録なし')]]
}

HUB_CARD.fish = (server, player) => {
  let rec = fbLoad(server), mine = 0, total = pkData('server/fish_list', 'FISH_LIST').length
  Object.keys(rec).forEach(k => { if (String(rec[k].u) === String(player.uuid)) mine++ })
  return [[hubT(fbMonthLabel(fbMonthNow()) + 'の大きさ1位 ', 'yellow'), hubT(mine + '/' + total + '種類')]]
}

// ---- 受け取っていない報酬。[{ text, cmd }]（cmd がない物は、入り直すと届く）----
function hubRewards(server, player) {
  let uuid = String(player.uuid), out = [], pd = server.persistentData
  let look = (label, fn) => { try { let r = fn(); if (r) out.push(r) } catch (e) { console.warn('[hub] 報酬の確認に失敗（' + label + '）: ' + e) } }
  look('食堂', () => {
    if (!cfOn()) return null
    let a = cfAcct(server, uuid), n = a.owed.length
    Object.keys(CF.stampRewards).forEach(k => { let r = CF.stampRewards[k]; if (!a.got[k] && r && r.item && Number(a.stamps) >= Number(k)) n++ })
    return n > 0 ? { text: '食堂 ' + n + '件', cmd: '/shokudo' } : null
  })
  look('依頼', () => {
    if (!WQ.enabled) return null
    let o = wqGet(server, uuid), n = 0
    for (let i = 0; i < o.d.length; i++) if (o.d[i] && !o.paid[i]) n++
    return n > 0 || pd.getCompound('wq_owed').contains(uuid) ? { text: '今週の依頼' } : null
  })
  look('採掘場', () => LrApi.hasPrize(server, uuid) ? { text: '採掘場のランキング' } : null)
  look('ダンジョン', () => SafariDesk.hasPrize(player) ? { text: 'ダンジョンのランキング' } : null)
  look('ゴーストロード', () => GrApi.hasPending(server, uuid) ? { text: 'ゴーストロード' } : null)
  look('釣り', () => Number(pd.getCompound('fsz_owed').getInt(uuid)) > 0 ? { text: '魚のおまけ' } : null)
  return out
}

// ---- 週末オークション（pokecra_core）。開催中だけ、見出しの行とログインの行に出す ----
const HUB_AUCTION = Java.tryLoadClass('com.tameikegames.pokecracore.auction.WeekendAuction') // Mod が古い時は null
function hubAuctionOpen(server) {
  if (!HUB.auction.show || !HUB_AUCTION) return false
  try { return HUB_AUCTION.listings(server).size() > 0 } catch (e) { console.error('[hub] オークションの確認に失敗: ' + e); return false }
}
function hubAuctionParts() {
  return [hubT(HUB.auction.icon + HUB.auction.name + ' ', 'light_purple'), hubBtn('[見る]', 'green', '/pokecra auction', HUB.auction.hover)]
}

function hubShow(player) {
  let server = player.server
  if (!HUB.enabled) { player.tell('§7いまは使えません'); return 0 }
  // オークションの間は、見出しの飾りの線をやめて同じ行に入れる（行を増やすと、チャットに入りきらない）
  let out = hubAuctionOpen(server)
    ? ['', { text: '📌 ' + HUB.title, color: 'gold', bold: true }, hubT(' あと' + digWeekLeft() + ' ', 'gray')].concat(hubAuctionParts())
    : ['', { text: '━━━ 📌 ' + HUB.title + ' ━━━', color: 'gold', bold: true }, hubT(' 今週はあと' + digWeekLeft(), 'gray')]
  if (HUB.reward.show) {
    let rw = hubRewards(server, player)
    if (rw.length > 0) {
      out.push({ text: '\n ' + HUB.reward.icon + ' ' + HUB.reward.text, color: 'red', bold: true })
      rw.filter(r => r.cmd).forEach(r => { out.push(hubT('\n   ' + r.text + ' ', 'yellow')); out.push(hubBtn('[受け取る]', 'green', r.cmd, 'ここを押すと受け取れる')) })
      let later = rw.filter(r => !r.cmd).map(r => r.text)
      if (later.length > 0) out.push(hubT('\n   ' + later.join('・'), 'yellow'), hubT('（入り直すと届く）', 'gray'))
    }
  }
  HUB.order.forEach(id => {
    let c = HUB.cards[id]
    if (!c || !c.show || !HUB_CARD[id]) return
    let lines = null
    try { lines = HUB_CARD[id](server, player) } catch (e) { console.error('[hub] カード「' + id + '」に失敗: ' + e); lines = [[hubT('いまは表示できません', 'gray')]] }
    out.push({ text: '\n ' + c.icon + ' ' + c.name + ' ', color: c.color, bold: true })
    out.push(hubBtn('[見る]', 'green', c.command, c.hover))
    lines.forEach((parts, i) => { out.push(hubT(i === 0 ? ' ' : '\n   ')); parts.forEach(x => out.push(x)) })
  })
  pkTellraw(server, player.username, out)
  return 1
}

ServerEvents.commandRegistry(event => {
  const Commands = event.commands
  let run = ctx => { let p = ctx.source.getPlayer(); return p ? hubShow(p) : 0 }
  event.register(Commands.literal('pokecra').executes(run))
  if (HUB.alias) event.register(Commands.literal(String(HUB.alias)).executes(run))
})

// ログインした時に、開くボタンを1行だけ出す（ほかのお知らせが出そろった後）
PlayerEvents.loggedIn(event => {
  if (!HUB.enabled || !HUB.loginLine) return
  let server = event.server, uuid = event.player.uuid
  server.scheduleInTicks(170, () => {
    let p = getOnlinePlayer(server, uuid)
    if (!p) return
    let line = ['', hubT(HUB.loginText, 'gold'), hubBtn('[開く]', 'green', '/pokecra', '食堂・依頼・ダンジョンなどの、今の様子をまとめて見る（/pokecra）')]
    pkTellraw(server, p.username, hubAuctionOpen(server) ? line.concat([hubT('　')], hubAuctionParts()) : line)
  })
})

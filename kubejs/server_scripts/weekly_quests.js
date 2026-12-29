// ==========================================
// 📋 週替わりの依頼（2026-12-08）
// 毎週月曜0時（日本時間）に入れ替わる、全員共通の3つの依頼。進み具合は人ごと。
// 数字・候補は kubejs/config/pokecra/server/weekly_quests.json
//   ・kill：資源ワールドで敵モブを倒す（coin_drops.js の最後から wqOnKill）
//   ・fish：釣り（loot_modifiers.js の pkFishRecord から wqOnFish）
//   ・ship：出荷箱で売れた数。0時の出荷の直前に中身を数えておき、出荷のあとで減った分を「売れた数」として足す
//           （取引の数に足りなくて売れ残った分は数えない。ログアウト中の人の箱も数える）
// 保存：server.persistentData の wq_state（今週の依頼）と wq_prog（UUID → 進み具合の JSON）
// コマンド：/weekly（だれでも） ・ /weekly admin reroll ・ /weekly admin add <名前> <番号> <数> ・ /weekly admin npc place|remove（権限2）
// ==========================================
const WQ = pkData('server/weekly_quests', 'WQ')
const WQ_Inventories = Java.loadClass('tfar.shippingbin.level.ShippingBinInventories')
const WQ_UUID = Java.loadClass('java.util.UUID')
const WQ_TIER_RANK = { C: 0, U: 1, R: 2, SR: 3 }
const WQ_TIER_NAME = { U: 'すこし珍しい魚（もっと珍しい魚でもOK）', R: '珍しい魚か幻の魚', SR: '幻の魚' }

function wqWeekKey() { return digWeekKey() }
function wqWeekLabel(key) { try { return digWeekLabel(key) } catch (e) { return key } }

// 文字から決まった数を作る（同じ週なら、いつ・だれが見ても同じ依頼になるように）
function wqHash(str) {
  let h = 7
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 1000003
  return h
}

function wqQuestName(q) {
  if (q.name) return String(q.name)
  if (q.type === 'kill') return Number(q.minArea) > 0 ? '資源ワールドのエリア' + q.minArea + 'か、それより奥で敵モブを' + q.need + '体たおす' : '資源ワールドで敵モブを' + q.need + '体たおす'
  if (q.type === 'fish') {
    if (q.fish) return (q.fishName || q.fish) + 'を' + q.need + '匹つる'
    if (q.tier && q.tier !== 'any') return (WQ_TIER_NAME[q.tier] || q.tier) + 'を' + q.need + '匹つる'
    return 'ポケクラの魚を' + q.need + '匹つる'
  }
  if (q.type === 'ship') return (q.itemName || q.item) + 'を出荷箱で' + q.need + '個うる'
  return '？'
}

// 今週の依頼を選ぶ
function wqPick(week, prev, salt) {
  let quests = []
  for (let i = 0; i < WQ.slots.length; i++) {
    let type = String(WQ.slots[i])
    let pool = WQ.pool[type]
    if (!pool || pool.length === 0) continue
    let idx = wqHash(week + '|' + i + '|' + salt) % pool.length
    // 先週と同じものは避ける
    if (prev && prev[i] && pool.length > 1 && prev[i].idx === idx && prev[i].type === type) idx = (idx + 1) % pool.length
    let q = JSON.parse(JSON.stringify(pool[idx]))
    q.type = type; q.idx = idx; q.need = Number(q.need)
    quests.push(q)
  }
  return quests
}

let WQ_STATE = null
function wqState(server) {
  let week = wqWeekKey()
  if (WQ_STATE && WQ_STATE.week === week) return WQ_STATE
  let st = null
  try { let raw = String(server.persistentData.getString('wq_state') || ''); if (raw !== '') st = JSON.parse(raw) } catch (e) { st = null }
  if (!st || st.week !== week) {
    st = { week: week, quests: wqPick(week, st ? st.quests : null, 0) }
    server.persistentData.putString('wq_state', JSON.stringify(st))
    console.info('[weekly_quests] ' + week + ' の依頼: ' + st.quests.map(q => wqQuestName(q)).join(' / '))
  }
  WQ_STATE = st
  return st
}

// ---- 進み具合（UUID ごと）----
function wqGet(server, uuid) {
  let st = wqState(server), tag = server.persistentData.getCompound('wq_prog'), o = null
  try { if (tag.contains(uuid)) o = JSON.parse(String(tag.getString(uuid))) } catch (e) { o = null }
  let moved = false
  if (o && o.w !== st.week) moved = wqCarry(server, uuid, o)
  if (!o || o.w !== st.week) o = { w: st.week, p: [], d: [], paid: [], bonus: false }
  for (let i = 0; i < st.quests.length; i++) { if (o.p[i] === undefined) { o.p[i] = 0; o.d[i] = false; o.paid[i] = false } }
  if (moved) wqPut(server, uuid, o)   // 同じ分を2回移さないように、すぐ新しい週の記録にする
  return o
}
// 前の週に達成して、まだ渡していない報酬を「あずかり」に移す（出荷の依頼はオフラインでも達成になるため。2026-12-23）
// 保存：server.persistentData の wq_owed（UUID → { n: 依頼の数, b: 全達成の数 }）
function wqCarry(server, uuid, old) {
  let n = 0, all = (old.d || []).length > 0
  for (let i = 0; i < (old.d || []).length; i++) { if (!old.d[i]) all = false; else if (!(old.paid || [])[i]) n++ }
  let b = all && !old.bonus ? 1 : 0
  if (n === 0 && b === 0) return false
  let tag = server.persistentData.getCompound('wq_owed'), w = { n: 0, b: 0 }
  try { if (tag.contains(uuid)) w = JSON.parse(String(tag.getString(uuid))) } catch (e) { w = { n: 0, b: 0 } }
  tag.putString(uuid, JSON.stringify({ n: Number(w.n) + n, b: Number(w.b) + b }))
  server.persistentData.put('wq_owed', tag)
  return true
}
function wqPayOwed(player) {
  let server = player.server, uuid = String(player.uuid), tag = server.persistentData.getCompound('wq_owed')
  if (!tag.contains(uuid)) return
  let w = null
  try { w = JSON.parse(String(tag.getString(uuid))) } catch (e) { w = null }
  tag.remove(uuid)
  server.persistentData.put('wq_owed', tag)
  if (!w) return
  if (w.n > 0) { WQ.reward.forEach(r => kjsGiveSplit(player, String(r[0]), Number(r[1]) * w.n)); player.tell('§6§l[今週の依頼] §r§f前の週に達成した依頼' + w.n + 'つ分の報酬 §e→ ' + wqRewardText(WQ.reward.map(r => [r[0], Number(r[1]) * w.n, r[2]]))) }
  if (w.b > 0) { WQ.bonus.forEach(r => kjsGiveSplit(player, String(r[0]), Number(r[1]) * w.b)); player.tell('§6§l[今週の依頼] §r§d前の週の全達成の報酬 §e→ ' + wqRewardText(WQ.bonus.map(r => [r[0], Number(r[1]) * w.b, r[2]]))) }
}
function wqPut(server, uuid, o) {
  let tag = server.persistentData.getCompound('wq_prog')
  tag.putString(uuid, JSON.stringify(o))
  server.persistentData.put('wq_prog', tag)
}

function wqRewardText(list) { return list.map(r => r[2] + '×' + r[1]).join('・') }

// まだ渡していない報酬を渡す（その場にいる時だけ）
function wqPay(player, o) {
  let st = wqState(player.server), changed = false
  for (let i = 0; i < st.quests.length; i++) {
    if (!o.d[i] || o.paid[i]) continue
    WQ.reward.forEach(r => kjsGiveSplit(player, String(r[0]), Number(r[1])))
    o.paid[i] = true; changed = true
    player.tell('§6§l[今週の依頼] §r§a達成！ §f' + wqQuestName(st.quests[i]) + ' §e→ ' + wqRewardText(WQ.reward))
    player.server.runCommandSilent('execute as ' + player.username + ' at @s run playsound minecraft:entity.player.levelup master @s ~ ~ ~ 0.8 1.2')
  }
  let all = st.quests.length > 0
  for (let i = 0; i < st.quests.length; i++) if (!o.d[i]) all = false
  if (all && !o.bonus) {
    WQ.bonus.forEach(r => kjsGiveSplit(player, String(r[0]), Number(r[1])))
    o.bonus = true; changed = true
    player.tell('§6§l[今週の依頼] §r§d今週の依頼をぜんぶ達成！ §e→ ' + wqRewardText(WQ.bonus))
    player.server.runCommandSilent('execute as ' + player.username + ' at @s run playsound minecraft:ui.toast.challenge_complete master @s ~ ~ ~ 0.8 1')
  }
  return changed
}

// 依頼 qi 番を n だけ進める。player はその場にいる時だけ（いなければ null。報酬は次にログインした時）
function wqAdd(server, uuid, player, qi, n) {
  if (!(n > 0)) return
  let st = wqState(server), q = st.quests[qi]
  if (!q) return
  let o = wqGet(server, uuid)
  if (o.d[qi]) return
  let before = o.p[qi]
  o.p[qi] = Math.min(q.need, before + n)
  if (o.p[qi] >= q.need) o.d[qi] = true
  if (player) {
    if (o.d[qi]) wqPay(player, o)
    else {
      // 4分の1ごとに知らせる（釣りと出荷は毎回）
      let step = Math.max(1, Math.floor(q.need / 4))
      if (q.type !== 'kill' || Math.floor(before / step) !== Math.floor(o.p[qi] / step)) player.tell('§6[今週の依頼] §f' + wqQuestName(q) + ' §e' + o.p[qi] + '/' + q.need)
    }
  }
  wqPut(server, uuid, o)
}

// ---- 敵モブを倒した時（coin_drops.js から）----
function wqOnKill(player, entity) {
  if (!WQ.enabled) return
  let st = wqState(player.server), area = null
  for (let i = 0; i < st.quests.length; i++) {
    let q = st.quests[i]
    if (q.type !== 'kill') continue
    if (area === null) area = dzAreaOf(entity)
    if (area < 0 || area < Number(q.minArea || 0)) continue
    if (entity.tags.contains('from_spawner')) continue
    wqAdd(player.server, String(player.uuid), player, i, 1)
  }
}

// ---- 魚を釣った時（loot_modifiers.js の pkFishRecord から）。f = fish_list.json の1件 ----
function wqOnFish(player, f, n) {
  if (!WQ.enabled || !f) return
  let st = wqState(player.server)
  for (let i = 0; i < st.quests.length; i++) {
    let q = st.quests[i]
    if (q.type !== 'fish') continue
    if (q.fish) { if (String(q.fish) !== String(f.id)) continue }
    else if (q.tier && q.tier !== 'any') { if (!(WQ_TIER_RANK[String(f.tier)] >= WQ_TIER_RANK[String(q.tier)])) continue }
    wqAdd(player.server, String(player.uuid), player, i, n)
  }
}

// ---- 出荷箱 ----
// 今週の ship の依頼のアイテムが、だれの出荷箱（入れる側）に何個あるか。{ uuid: { 依頼番号: 個数 } }
function wqShipCount(server) {
  let st = wqState(server), targets = []
  for (let i = 0; i < st.quests.length; i++) if (st.quests[i].type === 'ship') targets.push([i, String(st.quests[i].item)])
  // ポケクラ食堂（cafeteria.js）の今週の品物も、同じ1回の走査で数える（キーは 'cf:f0' など）
  try { cfTargets(null).forEach(t => targets.push(t)) } catch (eCf) { console.warn('[weekly_quests] 食堂の品物の取得に失敗: ' + eCf) }
  if (targets.length === 0) return null
  let out = {}
  let it = WQ_Inventories.getOrCreateInstance(server).getHandlerMap().entrySet().iterator()
  while (it.hasNext()) {
    let entry = it.next(), input = entry.getValue().getLeft(), counts = {}, any = false
    for (let s = 0; s < input.$getSlotCount(); s++) {
      let stack = input.$getStack(s)
      if (stack.isEmpty()) continue
      let id = String(stack.id)
      for (let k = 0; k < targets.length; k++) if (targets[k][1] === id) { counts[targets[k][0]] = (counts[targets[k][0]] || 0) + Number(stack.count); any = true }
    }
    if (any) out[String(entry.getKey())] = counts
  }
  return out
}

let WQ_SNAP = null          // 出荷の直前に数えた中身
let WQ_LAST_SELLDAY = null  // 「何回目の出荷の日か」。変わったら出荷があったということ
let WQ_SETTLING = false
let WQ_SNAP_WEEK = null     // 出荷の直前に数えた時の週（食堂は、出荷を始めた週に入れる）

// 出荷の直前の中身を数えておく（resource_bed.js が、資源ワールドのベッドで出荷する直前に呼ぶ。2026-12-23）
function wqShipSnapshot(server) {
  if (!WQ.enabled || WQ_SETTLING) return
  WQ_SNAP = wqShipCount(server); WQ_SNAP_WEEK = wqWeekKey()
}

// 出荷のあと：直前より減った分を「売れた数」として足す
function wqShipSettle(server, snap) {
  let after = wqShipCount(server) || {}
  Object.keys(snap).forEach(uuid => {
    let player = null
    try { player = server.getPlayerList().getPlayer(WQ_UUID.fromString(uuid)) } catch (e) { player = null }
    Object.keys(snap[uuid]).forEach(qi => {
      let sold = Number(snap[uuid][qi]) - Number((after[uuid] || {})[qi] || 0)
      if (!(sold > 0)) return
      if (String(qi).indexOf('cf:') === 0) { try { cfShipSold(server, uuid, player, String(qi), sold, WQ_SNAP_WEEK) } catch (eCf) { console.error('[weekly_quests] 食堂の集計に失敗: ' + eCf) } }
      else wqAdd(server, uuid, player, Number(qi), sold)
    })
  })
}

ServerEvents.tick(event => {
  let server = event.server
  if (!WQ.enabled || server.tickCount % 10 != 0) return
  try {
    let t = Number(server.overworld().getDayTime())
    let sellDay = Math.floor((t + 6000) / 24000), inDay = t % 24000
    if (WQ_LAST_SELLDAY !== null && sellDay !== WQ_LAST_SELLDAY && WQ_SNAP && !WQ_SETTLING) {
      // 出荷箱MODが売り終わるのを少し待ってから数える
      let snap = WQ_SNAP
      WQ_SNAP = null; WQ_SETTLING = true
      server.scheduleInTicks(40, () => { try { wqShipSettle(server, snap) } catch (e) { console.error('[weekly_quests] 出荷の集計に失敗: ' + e) } WQ_SETTLING = false })
    }
    WQ_LAST_SELLDAY = sellDay
    if (WQ_SETTLING) return
    // 0時の少し前（50秒前から）か、だれかが夜に寝ている間は、中身を数え直し続ける
    let watch = inDay >= 17000 && inDay < 18000
    if (!watch && inDay >= 12000 && inDay < 17000) {
      server.players.forEach(p => { if (p.isSleeping()) watch = true })
    }
    if (watch) { WQ_SNAP = wqShipCount(server); WQ_SNAP_WEEK = wqWeekKey() }
    else if (inDay < 12000) WQ_SNAP = null
  } catch (e) { console.error('[weekly_quests] ' + e) }
})

// ---- 表示 ----
function wqShow(player) {
  let server = player.server, st = wqState(server), o = wqGet(server, String(player.uuid))
  player.tell('§6§l━━━ 📋 今週の依頼 ━━━ §r§7' + wqWeekLabel(st.week))
  for (let i = 0; i < st.quests.length; i++) {
    let q = st.quests[i]
    player.tell(' §e' + (i + 1) + '. §f' + wqQuestName(q) + '　' + (o.d[i] ? '§a✔ 達成' : '§b' + o.p[i] + '/' + q.need))
  }
  player.tell(' §7報酬：1つ達成するごとに ' + wqRewardText(WQ.reward) + ' ／ ぜんぶ達成で ' + wqRewardText(WQ.bonus))
  let hasShip = false
  st.quests.forEach(q => { if (q.type === 'ship') hasShip = true })
  if (hasShip) player.tell(' §7出荷箱の依頼は、毎日0時の出荷で実際に売れた分が数えられる')
}

// ---- 依頼を教えてくれる NPC（2026-12-08）----
// 右クリックすると、今週の依頼と自分の進み具合を見せる（/weekly と同じ中身）。まだ終わっていない依頼には、やり方のひとことも付く。
// 置き場所は1か所だけ（01_npc_util.js の pkFixed）。/weekly admin npc place で今いる場所に置く。名前・見た目・セリフは weekly_quests.json の npc
const WQ_NPC_TAG = 'pk_weekly_npc'
function wqNpcName() { return '📋 ' + WQ.npc.name }
function wqNpcTalk(player) {
  if (!WQ.enabled) { pkNpcSay(player, wqNpcName(), '今は依頼をお休みしています。'); return }
  let server = player.server, uuid = String(player.uuid), st = wqState(server), o = wqGet(server, uuid)
  // まだ受け取っていない報酬があれば、ここで渡す
  if (wqPay(player, o)) wqPut(server, uuid, o)
  wqPayOwed(player)
  let left = 0, types = {}
  for (let i = 0; i < st.quests.length; i++) if (!o.d[i]) { left++; types[String(st.quests[i].type)] = true }
  pkNpcSay(player, wqNpcName(), left > 0 ? WQ.npc.talk : WQ.npc.talkDone)
  wqShow(player)
  try { cfShow(player) } catch (eCf) { console.warn('[weekly_quests] 食堂の表示に失敗: ' + eCf) }
  if (types.kill && WQ.npc.tipKill) player.tell(' §7・' + WQ.npc.tipKill)
  if (types.fish && WQ.npc.tipFish) player.tell(' §7・' + WQ.npc.tipFish)
  if (types.ship && WQ.npc.tipShip) player.tell(' §7・' + WQ.npc.tipShip)
}
PK_NPC_CLICK[WQ_NPC_TAG] = (server, player, npc) => wqNpcTalk(player)
pkFixedRegister('weeklynpc', WQ_NPC_TAG, (server, pos) => {
  return { name: wqNpcName(), skin: WQ.npc.skin, slim: WQ.npc.slim, hand: 'minecraft:writable_book' }
})

PlayerEvents.loggedIn(event => {
  if (!WQ.enabled) return
  let p = event.player, server = event.server
  server.scheduleInTicks(100, () => {
    try {
      if (!p || p.isRemoved()) return
      let uuid = String(p.uuid), o = wqGet(server, uuid)
      if (wqPay(p, o)) wqPut(server, uuid, o)
      if (WQ.enabled) wqPayOwed(p)
      let left = 0, st = wqState(server)
      for (let i = 0; i < st.quests.length; i++) if (!o.d[i]) left++
      if (left > 0) server.runCommandSilent('tellraw ' + p.username + ' ' + JSON.stringify(['', { text: '📋 今週の依頼が あと' + left + 'つ あります ', color: 'gold' },
        { text: '[見る]', color: 'green', bold: true, clickEvent: { action: 'run_command', value: '/weekly' }, hoverEvent: { action: 'show_text', contents: '今週の依頼を見る（/weekly）' } }]))
    } catch (e) { console.warn('[weekly_quests] ログイン時の処理に失敗: ' + e) }
  })
})

ServerEvents.commandRegistry(event => {
  const Commands = event.commands
  const Arguments = event.arguments
  let find = (server, who) => { let t = null; server.players.forEach(q => { if (String(q.username).toLowerCase() === who.toLowerCase()) t = q }); return t }
  event.register(
    Commands.literal('weekly')
      .executes(ctx => { let p = ctx.source.getPlayer(); if (!p) return 0; wqShow(p); return 1 })
      .then(Commands.literal('admin').requires(s => s.hasPermission(2))
        // 依頼を教えてくれる NPC を置く・消す
        .then(Commands.literal('npc')
          .then(Commands.literal('place').executes(ctx => {
            let p = ctx.source.getPlayer()
            if (!p) return 0
            try { pkFixedPlace(ctx.source.server, 'weeklynpc', p, pkYawOf(ctx.source, p)); p.tell('§a[今週の依頼] 依頼係をここに置いた（前の場所からは消える）'); return 1 }
            catch (e) { p.tell('§cエラー: ' + e); return 0 }
          }))
          .then(Commands.literal('remove').executes(ctx => {
            pkFixedRemove(ctx.source.server, 'weeklynpc')
            if (ctx.source.getPlayer()) ctx.source.getPlayer().tell('§a[今週の依頼] 依頼係を消した')
            return 1
          })))
        // 今週の依頼を選び直す（進み具合は全員0に戻る）
        .then(Commands.literal('reroll').executes(ctx => {
          let server = ctx.source.server, old = wqState(server)
          let st = { week: old.week, quests: wqPick(old.week, old.quests, Date.now()) }
          server.persistentData.putString('wq_state', JSON.stringify(st))
          server.persistentData.remove('wq_prog')
          WQ_STATE = null; WQ_SNAP = null
          let p = ctx.source.getPlayer()
          if (p) { p.tell('§a[今週の依頼] 選び直した（全員の進み具合は0に戻った）'); wqShow(p) }
          return 1
        }))
        // その人の依頼を進める（試験・救済用）
        .then(Commands.literal('add').then(Commands.argument('name', Arguments.STRING.create(event)).then(Commands.argument('no', Arguments.INTEGER.create(event)).then(Commands.argument('n', Arguments.INTEGER.create(event)).executes(ctx => {
          let server = ctx.source.server, src = ctx.source.getPlayer()
          let t = find(server, String(Arguments.STRING.getResult(ctx, 'name')))
          if (!t) { if (src) src.tell('§c[今週の依頼] その人は今いない'); return 0 }
          wqAdd(server, String(t.uuid), t, Number(Arguments.INTEGER.getResult(ctx, 'no')) - 1, Number(Arguments.INTEGER.getResult(ctx, 'n')))
          if (src) src.tell('§a[今週の依頼] ' + t.username + ' の依頼を進めた')
          return 1
        }))))))
  )
})
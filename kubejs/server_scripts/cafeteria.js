// ==========================================
// 🍽 ポケクラ食堂（2026-12-20）
// 毎週月曜0時（日本時間）に交代する、4週で1周の食堂の注文。受注は要らない。
//   ・畑の欄（作物2つ）と厨房の欄（料理2つ）。出荷箱で実際に売れた数で進む（通常の売却代金は別に出る）
//   ・畑の欄を達成で銅40、厨房の欄を達成で銅80。両方の欄を達成すると、食堂スタンプが1個
//   ・スタンプは消費しない累計。4個で景品、12個で称号「ポケクラ料理長」
//   ・試食：決まった料理を食べ終えると永久に登録。4種類そろうと称号「ポケクラ料理人」
// 数字・献立は kubejs/config/pokecra/server/cafeteria.json
// 出荷の集計は weekly_quests.js の出荷箱の数え方に相乗りしている（箱を走査するのは1回だけ。新しい tick の走査は増やさない）
//   ・出荷の直前に数えた中身と、出荷のあとの中身の差を「売れた数」とする（売れ残りは数えない）
//   ・出荷の直前に数えた時の週（出荷を始めた週）に入れる
// 保存：server.persistentData の cf_prog（UUID → 今週の進み具合）と cf_acct（UUID → スタンプ・試食・景品の受取）
// コマンド：/shokudo（だれでも） ・ /shokudo admin done <名前> field|kitchen（試験用。権限2）
// ==========================================
const CF = pkData('server/cafeteria', 'CF')
const CF_LocalDate = Java.loadClass('java.time.LocalDate')
const CF_ChronoUnit = Java.loadClass('java.time.temporal.ChronoUnit')

// 今週が何週目か。{ idx: 0〜3, week: 'YYYY-MM-DD', started: 始まっているか }
function cfWeekInfo(weekKey) {
  let week = weekKey || wqWeekKey()
  let days = 0
  try { days = Number(CF_ChronoUnit.DAYS.between(CF_LocalDate.parse(String(CF.startWeek)), CF_LocalDate.parse(String(week)))) } catch (e) { return { idx: 0, week: week, started: false } }
  if (days < 0) return { idx: 0, week: week, started: false }
  let n = CF.weeks.length
  return { idx: Math.floor(days / 7) % n, week: week, started: true }
}

function cfOn() { return !!CF.enabled && cfWeekInfo().started }

// 今週の欄の品物。{ 'cf:f0': 'ID', ... }
function cfTargets(weekKey) {
  let info = cfWeekInfo(weekKey)
  if (!CF.enabled || !info.started) return []
  let w = CF.weeks[info.idx], out = []
  for (let i = 0; i < w.field.length; i++) out.push(['cf:f' + i, String(w.field[i][0])])
  for (let i = 0; i < w.kitchen.length; i++) out.push(['cf:k' + i, String(w.kitchen[i][0])])
  return out
}

// ---- 進み具合（UUID ごと・今週ぶん）----
function cfGet(server, uuid, weekKey) {
  let info = cfWeekInfo(weekKey), w = CF.weeks[info.idx], tag = server.persistentData.getCompound('cf_prog'), o = null
  try { if (tag.contains(uuid)) o = JSON.parse(String(tag.getString(uuid))) } catch (e) { o = null }
  if (!o || o.w !== info.week) o = { w: info.week, f: [], k: [], fd: false, kd: false, fp: false, kp: false, st: false }
  for (let i = 0; i < w.field.length; i++) if (o.f[i] === undefined) o.f[i] = 0
  for (let i = 0; i < w.kitchen.length; i++) if (o.k[i] === undefined) o.k[i] = 0
  return o
}
function cfPut(server, uuid, o) {
  let tag = server.persistentData.getCompound('cf_prog')
  tag.putString(uuid, JSON.stringify(o))
  server.persistentData.put('cf_prog', tag)
}
function cfAcct(server, uuid) {
  let tag = server.persistentData.getCompound('cf_acct'), a = null
  try { if (tag.contains(uuid)) a = JSON.parse(String(tag.getString(uuid))) } catch (e) { a = null }
  if (!a) a = { stamps: 0, got: {}, tasted: [], owed: [] }
  if (!a.owed) a.owed = []
  if (!a.got) a.got = {}
  if (!a.tasted) a.tasted = []
  return a
}
function cfAcctPut(server, uuid, a) {
  let tag = server.persistentData.getCompound('cf_acct')
  tag.putString(uuid, JSON.stringify(a))
  server.persistentData.put('cf_acct', tag)
}

function cfDone(arr, list) {
  for (let i = 0; i < list.length; i++) if (!(Number(arr[i]) >= Number(list[i][2]))) return false
  return true
}

// 持ち物（ホットバーと中身の36マス）の空きマスの数
function cfFreeSlots(player) {
  let n = 0
  try {
    let inv = player.inventory
    for (let i = 0; i < 36; i++) if (inv.getItem(i).isEmpty()) n++
  } catch (e) { return 99 }
  return n
}
// その個数を渡すのに要るマス数（64個ずつに分けて渡すので）
function cfSlotsFor(count) { return Math.max(1, Math.ceil(Number(count) / 64)) }

// 達成を記録する（2026-12-20 改訂：達成と支給を分ける）
//   ・欄を達成したら、その場で「未受取」を cf_acct に週＋欄ごとに積む（週の進み具合とは別に保存するので、週をまたいでも消えない）
//   ・両方の欄を達成した時点で、スタンプを1回だけ足す（受け取りとは関係なく数える）
//   ・旧形式（fp/kp/st だけの記録）は、受取済みとして引き継ぐ
function cfAchieve(server, uuid, player, o) {
  let info = cfWeekInfo(o.w)
  if (!info.started) return false
  let w = CF.weeks[info.idx], changed = false
  if (o.fd === undefined) o.fd = !!o.fp
  if (o.kd === undefined) o.kd = !!o.kp
  let a = cfAcct(server, uuid), accChanged = false
  if (!a.owed) a.owed = []
  let cols = [['fd', o.f, w.field, Number(CF.fieldReward), '畑', 'f'], ['kd', o.k, w.kitchen, Number(CF.kitchenReward), '厨房', 'k']]
  for (let c = 0; c < cols.length; c++) {
    let key = cols[c][0]
    if (o[key] || !cfDone(cols[c][1], cols[c][2])) continue
    o[key] = true; changed = true
    a.owed.push({ w: o.w, c: cols[c][5], n: cols[c][3], name: cols[c][4] })
    accChanged = true
    if (player) player.tell('§6§l[ポケクラ食堂] §r§a' + cols[c][4] + 'の注文を達成！')
  }
  if (o.fd && o.kd && !o.st) {
    o.st = true; changed = true
    a.stamps = Number(a.stamps) + 1; accChanged = true
    if (player) {
      player.tell('§6§l[ポケクラ食堂] §r§d今週の注文をぜんぶ達成！ 食堂スタンプ +1 （合計 ' + a.stamps + '個）')
      try { kjsTitleSet(player, 'stamps', a.stamps); kjsCheckTitles(player) } catch (eT) { console.warn('[cafeteria] 称号の更新に失敗: ' + eT) }
    }
  }
  if (accChanged) cfAcctPut(server, uuid, a)
  return changed
}

// 未受取の硬貨とスタンプの景品を渡す（その場にいて、全部が入る空きがある時だけ。足りない時は保留して、権利は残す）
function cfPay(player, o) {
  let server = player.server, uuid = String(player.uuid)
  if (!CF.enabled) return false
  let changed = false
  if (o) changed = cfAchieve(server, uuid, player, o)
  let a = cfAcct(server, uuid), accChanged = false
  if (!a.owed) a.owed = []
  // 称号のカウンターを合わせる（オフライン中に足したスタンプの分）
  try { if (kjsTitleGet(player, 'stamps') !== Number(a.stamps)) { kjsTitleSet(player, 'stamps', Number(a.stamps)); kjsCheckTitles(player) } } catch (eT) { }
  // 硬貨（古い週の分も含めて、1件ずつ。1件ぶんの全量が入る時だけ渡す）
  let keep = []
  for (let i = 0; i < a.owed.length; i++) {
    let ow = a.owed[i]
    if (cfFreeSlots(player) < cfSlotsFor(ow.n)) { keep.push(ow); continue }
    kjsGiveSplit(player, String(CF.rewardItem), Number(ow.n))
    accChanged = true
    player.tell('§6§l[ポケクラ食堂] §r§e' + ow.name + 'の注文の報酬 → ' + CF.rewardName + '×' + ow.n + (o && ow.w !== o.w ? ' §7（' + wqWeekLabel(ow.w) + 'の分）' : ''))
    server.runCommandSilent('execute as ' + player.username + ' at @s run playsound minecraft:entity.player.levelup master @s ~ ~ ~ 0.8 1.2')
  }
  if (keep.length > 0) player.tell('§6[ポケクラ食堂] §e受け取っていない報酬が' + keep.length + '件あります。持ち物に空きを作ってから、もう一度 /shokudo を開くと受け取れる')
  if (keep.length !== a.owed.length) { a.owed = keep; accChanged = true }
  // スタンプの景品（累計がその数に届いたら1回だけ。登録されていない物は渡さず、権利を残す）
  Object.keys(CF.stampRewards).forEach(k => {
    let r = CF.stampRewards[k]
    if (a.got[k] || Number(a.stamps) < Number(k)) return
    if (!r || !r.item) return
    let st = null
    try { st = Item.of(String(r.item)) } catch (eI) { st = null }
    if (!st || st.isEmpty()) return
    if (cfFreeSlots(player) < cfSlotsFor(r.count)) { player.tell('§6[ポケクラ食堂] §fスタンプ' + k + '個の景品があります。§e持ち物に空きを作ってから、もう一度 /shokudo を開くと受け取れる'); return }
    kjsGiveSplit(player, String(r.item), Number(r.count))
    a.got[k] = true; accChanged = true
    player.tell('§6§l[ポケクラ食堂] §r§dスタンプ' + k + '個の景品！ §e→ ' + r.name + '×' + r.count)
  })
  if (accChanged) cfAcctPut(server, uuid, a)
  // 表示用：今週の欄の受取済み
  if (o) {
    let pf = o.fd, pk = o.kd
    a.owed.forEach(ow => { if (ow.w === o.w) { if (ow.c === 'f') pf = false; else pk = false } })
    if (o.fp !== pf || o.kp !== pk) { o.fp = pf; o.kp = pk; changed = true }
  }
  return changed
}

// 出荷で売れた数を足す（weekly_quests.js の出荷の集計から。key は 'cf:f0' など）
function cfShipSold(server, uuid, player, key, n, weekKey) {
  if (!(n > 0) || !CF.enabled) return
  let info = cfWeekInfo(weekKey)
  if (!info.started) return
  let w = CF.weeks[info.idx], o = cfGet(server, uuid, weekKey)
  let col = key.charAt(3) === 'f' ? 'f' : 'k', i = Number(key.substring(4))
  let list = col === 'f' ? w.field : w.kitchen
  if (!list[i]) return
  let need = Number(list[i][2])
  o[col][i] = Math.min(need, Number(o[col][i]) + n)
  // 達成の記録は、その場にいなくても先に保存する（受け取りはあとで）
  cfAchieve(server, uuid, player, o)
  cfPut(server, uuid, o)
  if (player) { if (cfPay(player, o)) cfPut(server, uuid, o) }
}
// ---- 表示 ----
function cfBar(arr, list) {
  let parts = []
  for (let i = 0; i < list.length; i++) {
    let have = Math.min(Number(arr[i]), Number(list[i][2])), ok = have >= Number(list[i][2])
    parts.push((ok ? '§a' : '§b') + list[i][1] + ' ' + have + '/' + list[i][2])
  }
  return parts.join('§7 ・ ')
}
function cfShow(player) {
  let server = player.server, uuid = String(player.uuid)
  if (!CF.enabled) { player.tell('§6[ポケクラ食堂] §7いまは食堂をお休みしています'); return }
  let info = cfWeekInfo()
  if (!info.started) { player.tell('§6[ポケクラ食堂] §7' + String(CF.startWeek).replace(/-/g, '/') + ' の月曜から始まります'); return }
  let o = cfGet(server, uuid, info.week)
  if (cfPay(player, o)) cfPut(server, uuid, o)
  let w = CF.weeks[info.idx], next = CF.weeks[(info.idx + 1) % CF.weeks.length]
  let a = cfAcct(server, uuid)
  player.tell('§6§l━━━ 🍽 ポケクラ食堂 ━━━ §r§7' + wqWeekLabel(info.week) + '　今週は §e' + w.name)
  player.tell(' §e畑　§f' + cfBar(o.f, w.field) + '　' + (o.fp ? '§a✔ 受取済み' : o.fd ? '§e✔ 達成（受取待ち）' : '§7（達成で' + CF.rewardName + CF.fieldReward + '）'))
  player.tell(' §e厨房§f ' + cfBar(o.k, w.kitchen) + '　' + (o.kp ? '§a✔ 受取済み' : o.kd ? '§e✔ 達成（受取待ち）' : '§7（達成で' + CF.rewardName + CF.kitchenReward + '）'))
  player.tell(' §7どちらからでもOK。いつもの出荷箱で売れた分が、毎日0時の出荷で進む（通常の売却代金も出る）')
  player.tell(' §d食堂スタンプ §f' + a.stamps + '個 §7（今週 ' + (o.st ? '§a獲得済み' : '§7まだ') + '§7）')
  let nextCrops = next.field.map(r => r[1]).join('・')
  player.tell(' §7来週は「' + next.name + '」。畑は ' + nextCrops + ' を使います')
  let tasted = CF.dishes.map(d => (a.tasted.indexOf(String(d[0])) >= 0 ? '§a' : '§8') + d[1])
  player.tell(' §b料理図鑑 §f' + a.tasted.length + '/' + CF.dishes.length + '　' + tasted.join('§7 ・ '))
  player.tell(' §7試食：今週のお題は §e' + cfDishName(w.taste) + ' §7（食べ終えると登録。4種類で称号「ポケクラ料理人」）')
}
function cfDishName(id) {
  for (let i = 0; i < CF.dishes.length; i++) if (String(CF.dishes[i][0]) === String(id)) return CF.dishes[i][1]
  return String(id)
}

// ---- 試食：食べ終えたら図鑑に登録 ----
ItemEvents.foodEaten(event => {
  try {
    if (!CF.enabled) return
    let player = event.player
    if (!player) return
    let id = String(event.item.id)
    let hit = false
    for (let i = 0; i < CF.dishes.length; i++) if (String(CF.dishes[i][0]) === id) hit = true
    if (!hit) return
    let server = player.server, uuid = String(player.uuid), a = cfAcct(server, uuid)
    if (a.tasted.indexOf(id) >= 0) return
    a.tasted.push(id)
    cfAcctPut(server, uuid, a)
    player.tell('§6§l[ポケクラ食堂] §r§b料理図鑑に登録！ §f' + cfDishName(id) + ' §7（' + a.tasted.length + '/' + CF.dishes.length + '）')
    try { kjsTitleSet(player, 'dishes', a.tasted.length); kjsCheckTitles(player) } catch (eT) { console.warn('[cafeteria] 称号の更新に失敗: ' + eT) }
  } catch (e) { console.warn('[cafeteria] 試食の登録に失敗: ' + e) }
})

// ---- ログイン時：受け取れる報酬があれば渡し、注文が残っていれば知らせる ----
PlayerEvents.loggedIn(event => {
  if (!cfOn()) return
  let p = event.player, server = event.server
  server.scheduleInTicks(140, () => {
    try {
      if (!p || p.isRemoved()) return
      let uuid = String(p.uuid), info = cfWeekInfo(), o = cfGet(server, uuid, info.week)
      if (cfPay(p, o)) cfPut(server, uuid, o)
      if (!(o.fp && o.kp)) server.runCommandSilent('tellraw ' + p.username + ' ' + JSON.stringify(['', { text: '🍽 今週の食堂「' + CF.weeks[info.idx].name + '」の注文があります ', color: 'gold' },
        { text: '[見る]', color: 'green', bold: true, clickEvent: { action: 'run_command', value: '/shokudo' }, hoverEvent: { action: 'show_text', contents: 'ポケクラ食堂を見る（/shokudo）' } }]))
    } catch (e) { console.warn('[cafeteria] ログイン時の処理に失敗: ' + e) }
  })
})

ServerEvents.commandRegistry(event => {
  const Commands = event.commands
  const Arguments = event.arguments
  event.register(
    Commands.literal('shokudo')
      .executes(ctx => { let p = ctx.source.getPlayer(); if (!p) return 0; cfShow(p); return 1 })
      .then(Commands.literal('admin').requires(s => s.hasPermission(2))
        // その人の今週の欄を達成にする（試験・救済用）
        .then(Commands.literal('done').then(Commands.argument('name', Arguments.STRING.create(event)).then(Commands.argument('col', Arguments.STRING.create(event)).executes(ctx => {
          let server = ctx.source.server, src = ctx.source.getPlayer(), t = null
          let who = String(Arguments.STRING.getResult(ctx, 'name')), col = String(Arguments.STRING.getResult(ctx, 'col'))
          server.players.forEach(q => { if (String(q.username).toLowerCase() === who.toLowerCase()) t = q })
          if (!t) { if (src) src.tell('§c[ポケクラ食堂] その人は今いない'); return 0 }
          if (col !== 'field' && col !== 'kitchen') { if (src) src.tell('§c[ポケクラ食堂] field か kitchen を書く'); return 0 }
          let info = cfWeekInfo()
          if (!info.started) { if (src) src.tell('§c[ポケクラ食堂] まだ始まっていない'); return 0 }
          let w = CF.weeks[info.idx], o = cfGet(server, String(t.uuid), info.week), list = col === 'field' ? w.field : w.kitchen
          for (let i = 0; i < list.length; i++) (col === 'field' ? o.f : o.k)[i] = Number(list[i][2])
          cfPut(server, String(t.uuid), o)
          if (cfPay(t, o)) cfPut(server, String(t.uuid), o)
          if (src) src.tell('§a[ポケクラ食堂] ' + t.username + ' の ' + col + ' を達成にした')
          return 1
        })))))
  )
})

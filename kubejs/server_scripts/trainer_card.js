// ==========================================
// 🪪 トレーナーカード（2026-12-06）
// 右クリック：自分の記録をチャットに出す
// ほかの人に向けて右クリック：その人の記録を見る
// しゃがんで右クリック：近く（10ブロック）の人に自分のカードを見せる
// 出す記録は kubejs/config/pokecra/server/trainer_card.json の TC_SECTIONS（統計は title_unlocks.js の kjsStat を使う）
// 失くした時は /trainercard でもう1枚もらえる（持っている時はもらえない）
// ==========================================

const TRAINER_CARD = 'kubejs:trainer_card'
const TC_SECTIONS = pkData('server/trainer_card', 'TC_SECTIONS')
const TC_GIVE_ON_LOGIN = pkData('server/trainer_card', 'TC_GIVE_ON_LOGIN')
const TC_DEX_TOTAL = pkData('server/trainer_card', 'TC_DEX_TOTAL')
const TC_NEXT_TITLES = pkData('server/trainer_card', 'TC_NEXT_TITLES')
const TC_DexProxy = Java.loadClass('com.pixelmonmod.pixelmon.api.pokedex.PokeDexStorageProxy')
const TC_Pokedex = Java.loadClass('com.pixelmonmod.pixelmon.api.pokedex.Pokedex')
const TC_UUID = Java.loadClass('java.util.UUID')

// 3桁ごとにカンマ
function tcNum(n) {
  return String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}
// 図鑑で捕まえた種類の数
function tcDex(player) {
  // プレイヤーをそのまま渡すと「どちらの getStorageNow か決められない」と失敗するので、UUID で渡す
  try { return Number(TC_DexProxy.getStorageNow(TC_UUID.fromString(String(player.uuid))).countCaught(TC_Pokedex.NATIONAL_DEX)) } catch (e) { console.warn('[trainer_card] 図鑑: ' + e); return 0 }
}
// 記録を1つ読む（ランキング掲示板・節目の通知でも使う）
//   kind: stat / count / titles / dex。key は + でつなぐと合計
function pkStatRead(player, kind, key) {
  if (kind == 'titles') return getPlayerTitles(player).length
  if (kind == 'dex') return tcDex(player)
  let v = 0
  String(key).split('+').forEach(k => {
    if (kind == 'stat') v += kjsStat(player, k)
    else if (kind == 'count') v += kjsTitleGet(player, k)
  })
  return v
}
// 数字を単位つきの文字に（time=時間と分、km=キロメートル）
function pkStatFormat(v, unit) {
  if (unit == 'time') {
    let min = Math.floor(v / 20 / 60)
    return Math.floor(min / 60) + '時間' + (min % 60) + '分'
  }
  if (unit == 'km') return (Math.floor(v / 100000 * 10) / 10) + 'km'
  return tcNum(v) + (unit || '')
}
function tcValue(player, row) {
  let kind = row[1], unit = row[3] || ''
  let v = pkStatRead(player, kind, row[2])
  if (kind == 'titles') {
    let total = 0
    TITLE_CATEGORIES.forEach(c => { total += c.titles.length })
    return tcNum(v) + ' / ' + total + unit
  }
  if (kind == 'dex') return tcNum(v) + ' / ' + TC_DEX_TOTAL + unit
  return pkStatFormat(v, unit)
}

// 「あと少しの称号」：数で決まる称号（count・stat）のうち、まだ持っていなくて進み具合が大きいもの
function tcProgress(player, c) {
  if (c.any) {
    let best = null
    c.any.forEach(x => { let p = tcProgress(player, x); if (p && (!best || p.v / p.min > best.v / best.min)) best = p })
    return best
  }
  if (c.count !== undefined) {
    let v = kjsTitleGet(player, c.count)
    if (c.minus !== undefined) v -= kjsTitleGet(player, c.minus)
    return { v: Math.max(0, v), min: c.min, unit: '' }
  }
  if (c.stat !== undefined) {
    let unit = c.stat == 'play_time' ? 'time' : /_one_cm$/.test(c.stat) ? 'km' : ''
    return { v: kjsStat(player, c.stat), min: c.min, unit: unit }
  }
  return null
}
function tcNextTitles(player, n) {
  let owned = getPlayerTitles(player), list = []
  Object.keys(TITLE_CONDITIONS).forEach(t => {
    if (owned.indexOf(t) >= 0) return
    let c = TITLE_CONDITIONS[t]
    let p = null
    try { p = tcProgress(player, c) } catch (e) { }
    if (!p || p.min <= 0 || p.v <= 0 || p.v >= p.min) return
    list.push({ title: t, memo: c['メモ'] || '', v: p.v, min: p.min, unit: p.unit, r: p.v / p.min })
  })
  list.sort((a, b) => b.r - a.r)
  return list.slice(0, n)
}

// はじめて来た日（2026-12-06 から記録。それより前からいる人は、この機能のあと最初にログインした日）
PlayerEvents.loggedIn(event => {
  let player = event.player
  if (!player.persistentData.getString('tc_first_date')) player.persistentData.putString('tc_first_date', getTokyoDate())
})

// viewer のチャットに owner のカードを出す
function tcShow(viewer, owner) {
  let lines = ['§c§l━━━ 🪪 トレーナーカード ━━━', '§f名前：§e' + owner.username]
  let cur = ''
  try { cur = String(owner.persistentData.current_title_v5 || '') } catch (e) { }
  if (cur) lines.push('§f称号：§d' + cur)
  let first = String(owner.persistentData.getString('tc_first_date') || '')
  if (first) lines.push('§fはじめて来た日：§7' + first.replace(/-/g, '/'))
  TC_SECTIONS.forEach(sec => {
    lines.push('§6§l' + sec.title)
    sec.rows.forEach(row => {
      let val = '?'
      try { val = tcValue(owner, row) } catch (e) { console.error('[trainer_card] ' + row[0] + ': ' + e) }
      lines.push('§7・' + row[0] + '：§f' + val)
    })
  })
  if (TC_NEXT_TITLES > 0) {
    let next = []
    try { next = tcNextTitles(owner, TC_NEXT_TITLES) } catch (e) { console.error('[trainer_card] あと少しの称号: ' + e) }
    if (next.length > 0) {
      lines.push('§6§l🏅 あと少しの称号')
      next.forEach(x => {
        lines.push('§7・§d「' + x.title + '」§7' + x.memo + ' §f' + pkStatFormat(x.v, x.unit) + ' / ' + pkStatFormat(x.min, x.unit) + ' §e(' + Math.floor(x.r * 100) + '%)')
      })
    }
  }
  lines.push('§c§l━━━━━━━━━━━━━━━━━')
  viewer.tell(lines.join('\n'))
}

ItemEvents.rightClicked(TRAINER_CARD, event => {
  let player = event.player
  if (String(event.hand) != 'MAIN_HAND' && String(player.mainHandItem.id) == TRAINER_CARD) return
  if (player.isShiftKeyDown()) {
    let shown = []
    event.server.getPlayerList().getPlayers().forEach(q => {
      if (q == player || q.level.dimension != player.level.dimension) return
      if (q.distanceToEntity(player) > 10) return
      q.tell('§c[トレーナーカード] §e' + player.username + ' §fさんがカードを見せてくれた！')
      tcShow(q, player)
      shown.push(q.username)
    })
    if (shown.length > 0) player.tell('§c[トレーナーカード] §f' + shown.join('、') + ' さんにカードを見せました')
    else player.tell('§7[トレーナーカード] 近く（10ブロック以内）に見せる相手がいません')
  } else {
    tcShow(player, player)
  }
  player.addItemCooldown(TRAINER_CARD, 20)
  event.cancel()
})

ItemEvents.entityInteracted(TRAINER_CARD, event => {
  let target = event.target
  if (!target || !target.isPlayer()) return
  let player = event.player
  tcShow(player, target)
  player.addItemCooldown(TRAINER_CARD, 20)
  event.cancel()
})

// ログインした時に1回だけ配る（今いる人にも、次にログインした時に届く）
PlayerEvents.loggedIn(event => {
  if (!TC_GIVE_ON_LOGIN) return
  let player = event.player
  if (player.tags.contains('got_trainer_card')) return
  player.addTag('got_trainer_card')
  player.give(TRAINER_CARD)
  player.tell('§c[トレーナーカード] §fトレーナーカードをもらった！ 右クリックで自分の記録が見られるよ')
})

// 失くした時用：持っていなければ1枚もらえる
ServerEvents.commandRegistry(event => {
  const Commands = event.commands
  event.register(Commands.literal('trainercard').executes(ctx => {
    let p = ctx.source.getPlayer()
    if (!p) return 0
    let inv = p.inventory, has = false
    for (let i = 0; i < inv.getContainerSize(); i++) { if (String(inv.getItem(i).id) == TRAINER_CARD) has = true }
    if (has) { p.tell('§7[トレーナーカード] もう持っています'); return 0 }
    p.give(TRAINER_CARD)
    p.tell('§c[トレーナーカード] §fトレーナーカードをもらった！')
    return 1
  }))
})

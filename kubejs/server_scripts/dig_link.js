// priority: 0
// ==========================================
// ⛏ 採掘場（MOD「ランタンラッシュ」）と、このサーバーの仕組みをつなぐ
// ==========================================
// ・遊び方・景品・ランキングは MOD の側（config/lantern_rush/settings.json・rewards.json）
// ・ここでは、称号の記録、Discord へのお知らせ、案内係の NPC、もとのスクリプトの記録の引き継ぎ、金のトロフィーを受け持つ
// ・週の計算（digWeekKey など）と digRkSnbt は、ほかのスクリプト（今週の依頼・掲示板など）も使う
// ==========================================
const LrApi = Java.loadClass('com.tameikegames.lanternrush.LanternRushApi')
const DIG_NPC = pkData('server/dig_link', 'DIG_NPC')
const DIG_STATS = ['plays', 'solo', 'multi', 'blocks', 'r4', 'chests', 'gold']

// ---------------- 週の計算（日本時間・月曜はじまり） ----------------
const DigRkDate = Java.loadClass('java.time.LocalDate')
const DigRkZone = Java.loadClass('java.time.ZoneId')
const DIG_RK_DOW = pkData('server/dig_link', 'DIG_RK_DOW')
function digWeekKey() { let d = DigRkDate.now(DigRkZone.of('Asia/Tokyo')); return String(d.minusDays(d.getDayOfWeek().getValue() - 1)) }
function digWeekLabel(key) {
  let s = DigRkDate.parse(key), e = s.plusDays(6)
  let f = d => d.getMonthValue() + '/' + d.getDayOfMonth() + '(' + DIG_RK_DOW[d.getDayOfWeek().getValue()] + ')'
  return f(s) + '〜' + f(e)
}
function digWeekLeft() {
  let mins = Number(LrApi.minutesLeft())
  let d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60
  return d > 0 ? d + '日' + h + '時間' : h > 0 ? h + '時間' + m + '分' : m + '分'
}
// 文章の部品（JSON）を、コマンドに書ける形にする
function digRkSnbt(obj) {
  return "'" + JSON.stringify(obj).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'"
}

// ---------------- MOD からの合図 ----------------
// 称号の条件（titles.json の dig_〇〇）とトレーナーカードは、今までどおり ts_dig_〇〇 を見る
NativeEvents.onEvent('com.tameikegames.lanternrush.LanternRushEvent$Stat', event => {
  try { kjsTitleCount(event.getPlayer(), 'dig_' + event.getKey(), Number(event.getAmount())) } catch (e) { console.error('[dig] 記録: ' + e) }
})
// 1位の入れ替わりは /say で出す（Discord にも流れる）
NativeEvents.onEvent('com.tameikegames.lanternrush.LanternRushEvent$Announce', event => {
  try {
    if (String(event.getKind()) != 'leader') return
    let a = event.getArgs(), past = String(a[2])
    broadcastAnnouncement(event.getServer(), null, '⛏ 採掘ランキング1位が ' + a[0] + ' さんに！（' + a[1] + '点）' + (past ? '［' + past + ' さんの ' + a[3] + '点 を抜いた］' : ''))
    event.setCanceled(true)
  } catch (e) { console.error('[dig] お知らせ: ' + e) }
})

// ---------------- 案内係の NPC ----------------
PK_NPC_CLICK['dig_npc'] = (server, player, npc) => { LrApi.openDesk(player, Math.floor(npc.x), Math.floor(npc.y), Math.floor(npc.z), 'lobby') }
pkFixedRegister('dig_npc', 'dig_npc', (server, pos) => ({ name: DIG_NPC.name, skin: DIG_NPC.skin, slim: DIG_NPC.slim }))
ServerEvents.commandRegistry(event => {
  let Commands = event.commands
  event.register(Commands.literal('dignpc').requires(s => s.hasPermission(2))
    .then(Commands.literal('place').executes(ctx => { let p = ctx.source.getPlayer(); if (p) { pkFixedPlace(ctx.source.server, 'dig_npc', p, pkYawOf(ctx.source, p)); p.tell('§a[採掘場] 案内係を置きました') } return 1 }))
    .then(Commands.literal('remove').executes(ctx => { pkFixedRemove(ctx.source.server, 'dig_npc'); return 1 })))
})

// ---------------- もとのスクリプトからの引き継ぎ（2026-12-24） ----------------
// ランキング：1回だけ MOD へ写す（もとの記録は消さない）
ServerEvents.loaded(event => {
  let server = event.server, pd = server.persistentData
  try {
    if (!LrApi.isImported(server)) LrApi.importOld(server, pd.getString('dig_wk_key'), pd.getString('dig_wk_list'), pd.getString('dig_wk_pending'), pd.getString('dig_wk_last'), pd.getString('dig_all'))
  } catch (e) { console.error('[dig] 記録の引き継ぎ: ' + e) }
})
// 置いてある掲示板も、MOD が書き直せるように印を付ける
ServerEvents.tick(event => {
  if (event.server.tickCount % 1200 == 90) event.server.runCommandSilent('tag @e[type=minecraft:text_display,tag=dig_board,tag=!lantern_rush_board] add lantern_rush_board')
})
// 1人ずつの記録と、預けたままの持ち物
const DigItemStack = Java.loadClass('net.minecraft.world.item.ItemStack')
PlayerEvents.loggedIn(event => {
  let player = event.player, pd = player.persistentData
  DIG_STATS.forEach(k => { let old = kjsTitleGet(player, 'dig_' + k); if (Number(LrApi.getStat(player, k)) < old) LrApi.setStat(player, k, old) })
  if (!pd.contains('dig_stash')) return
  try {
    let inv = player.inventory
    if (pd.getBoolean('dig_trial')) { inv.clearContent(); pd.remove('dig_trial') }   // お試し中に落ちた人：中で手に入れた物は持ち帰れない
    let list = pd.getList('dig_stash', 10)
    for (let i = 0; i < list.size(); i++) {
      let tag = list.getCompound(i), st = DigItemStack.parseOptional(event.server.registryAccess(), tag.getCompound('item')), slot = tag.getInt('slot')
      if (st.isEmpty()) continue
      if (inv.getItem(slot).isEmpty()) inv.setItem(slot, st)
      else player.give(st)
    }
    pd.remove('dig_stash')
    pd.remove('dig_return')
    player.tell('§a[採掘場] 預かっていた持ち物を返しました')
  } catch (e) { console.error('[dig] 預かり物の返却（' + player.username + '）: ' + e) }
})

// ---------------- 金の採掘トロフィー（2×2×2） ----------------
// 置いた場所が左手前の角。north 向き（置いた人が北側にいる）のとき、西（右）と南（奥）と上に広がる
const DIG_GOLD_TROPHY = pkData('server/dig_link', 'DIG_GOLD_TROPHY')
const DIG_GOLD_PART = pkData('server/dig_link', 'DIG_GOLD_PART')
const DIG_FACING_TURNS = pkData('server/dig_link', 'DIG_FACING_TURNS')

function digGoldCells(x, y, z, facing) {
  let k = DIG_FACING_TURNS[facing] || 0
  let cells = []
  ;[[-1, 0], [0, 0], [-1, 1], [0, 1]].forEach(o => {
    let dx = o[0], dz = o[1]
    for (let i = 0; i < k; i++) { let t = dx; dx = -dz; dz = t }
    for (let dy = 0; dy < 2; dy++) cells.push([x + dx, y + dy, z + dz])
  })
  return cells
}

BlockEvents.placed(DIG_GOLD_TROPHY, event => {
  let b = event.block
  let facing = String(b.properties.get('facing') || 'north')
  let cells = digGoldCells(b.x, b.y, b.z, facing).filter(c => !(c[0] == b.x && c[1] == b.y && c[2] == b.z))
  let blocked = cells.some(c => {
    let id = String(event.level.getBlock(c[0], c[1], c[2]).id)
    return id != 'minecraft:air' && id != 'minecraft:cave_air' && id != 'minecraft:short_grass' && id != 'minecraft:snow'
  })
  if (blocked) {
    if (event.player) event.player.tell('§c金の採掘トロフィーは 2×2×2 の空きが必要です（置いた場所が左手前の角になり、奥・右・上に広がります）')
    event.cancel()
    return
  }
  cells.forEach(c => event.level.getBlock(c[0], c[1], c[2]).set(DIG_GOLD_PART))
})

// 本体を壊したら当たり判定も消す
BlockEvents.broken(DIG_GOLD_TROPHY, event => {
  let b = event.block
  let facing = String(b.properties.get('facing') || 'north')
  digGoldCells(b.x, b.y, b.z, facing).forEach(c => {
    if (c[0] == b.x && c[1] == b.y && c[2] == b.z) return
    let cb = event.level.getBlock(c[0], c[1], c[2])
    if (String(cb.id) == DIG_GOLD_PART) cb.set('minecraft:air')
  })
})

// 当たり判定を壊したら、本体ごと外してトロフィーを落とす
BlockEvents.broken(DIG_GOLD_PART, event => {
  let b = event.block, level = event.level
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 0; dy++) for (let dz = -1; dz <= 1; dz++) {
    let m = level.getBlock(b.x + dx, b.y + dy, b.z + dz)
    if (String(m.id) != DIG_GOLD_TROPHY) continue
    let cells = digGoldCells(m.x, m.y, m.z, String(m.properties.get('facing') || 'north'))
    if (!cells.some(c => c[0] == b.x && c[1] == b.y && c[2] == b.z)) continue
    cells.forEach(c => {
      if (c[0] == b.x && c[1] == b.y && c[2] == b.z) return
      let cb = level.getBlock(c[0], c[1], c[2])
      if (String(cb.id) == DIG_GOLD_PART) cb.set('minecraft:air')
    })
    if (!(event.player && event.player.isCreative())) m.popItem(Item.of(DIG_GOLD_TROPHY))
    m.set('minecraft:air')
    return
  }
})

// ==========================================
// ⚠ 資源ワールドの危険度エリア（2026-12-08、2026-12-25 に土台を MOD「pokecra_core」へ移した）
// MOD の側（zone）：エリアの判定、敵モブの強化、野生ポケモンのレベル、奥の NPC よけ、関門と境目の膜、デスした時の耐久、/dangerzone の info・pokeinfo・center・gate
// ここに残した物：
//   ・エリート（Mob Champions）の抽選と、ぬし（次の段階で MOD の独自の物に替える）
//   ・コイン・遺物・宝箱の上乗せ（relic.js や chest_coins.js と続けて動くため）
//   ・もとの記録の引き継ぎ
// 数字は kubejs/config/pokecra/server/danger_zones.json（MOD も同じファイルを読む。書き換えて /reload）
// コマンド（権限2）：/dangerzone nushi ・ nushi spawn|remove
// ==========================================

const DZ = pkData('server/danger_zones', 'DZ')
const DZ_TAG = 'dz_set'   // MOD が付ける「設定ずみ」の印と同じ名前
const DZ_NUSHI_TAG = 'dz_nushi'
const DZ_Attributes = Java.loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
const DZ_AttrMod = Java.loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier')
const DZ_AttrOp = Java.loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier$Operation')
const DZ_ResLoc = Java.loadClass('net.minecraft.resources.ResourceLocation')
const DZ_Slot = Java.loadClass('net.minecraft.world.entity.EquipmentSlot')
const DZ_Heightmap = Java.loadClass('net.minecraft.world.level.levelgen.Heightmap$Types')
const DZ_BlockPos = Java.loadClass('net.minecraft.core.BlockPos')
const DZ_COINS = ['lightmanscurrency:coin_copper', 'lightmanscurrency:coin_iron', 'lightmanscurrency:coin_gold', 'lightmanscurrency:coin_emerald', 'lightmanscurrency:coin_diamond', 'lightmanscurrency:coin_netherite']
const DZ_ARMOR_SLOTS = [[DZ_Slot.HEAD, 'helmet'], [DZ_Slot.CHEST, 'chestplate'], [DZ_Slot.LEGS, 'leggings'], [DZ_Slot.FEET, 'boots']]

// ---- 場所 → エリア ----
let DZ_NUSHI_SPAWNING = false   // ぬしを出している最中（湧きイベントで「古いぬし」と間違えないため）

// ほかのスクリプトからも使う。中身は MOD
const DzApi = Java.loadClass('com.tameikegames.pokecracore.zone.ZoneApi')
function dzIsZone(level) { return DzApi.isZone(level) }
// 座標 → エリア番号（資源ワールドの中として見る）
function dzAreaIndex(level, x, z) { return Number(DzApi.areaIndex(level, Number(x), Number(z))) }
// 資源ワールドそのものか（ネザー・エンドは false）
function dzIsResource(level) { return DzApi.isResource(level) }
// エンティティがいる場所のエリア番号（資源ワールド・ネザー・エンド）。対象のワールドでなければ -1。
// 報酬はこの番号で付く。ぬし・遭遇・落とし物のコイン化は資源ワールドだけなので、dzIsResource も見ること
function dzAreaOf(entity) { try { return entity ? Number(DzApi.areaOf(entity)) : -1 } catch (e) { return -1 } }
// 人のポケモンなら理由、野生なら null（poke_clear.js も使う）
function dzOwnedPokemon(entity, pk) { return DzApi.ownedReason(entity, pk) }

// 0.3 → 30%で1、それ以外0（小数を確率でならす）
function dzRound(v) { let f = Math.floor(v); return f + (Math.random() < (v - f) ? 1 : 0) }
// min〜max の整数
function dzRand(range) { let a = Number(range[0]), b = Number(range[1]); return a + Math.floor(Math.random() * (b - a + 1)) }

// 資源ワールドにいる人みんなに知らせる
function dzTellZone(server, msg) {
  server.players.forEach(p => { if (dzIsResource(p.level)) p.tell(msg) })
}

// ---- 敵モブ ----
function dzAddMod(entity, attr, name, amount) {
  if (!amount) return
  let inst = entity.getAttribute(attr)
  if (!inst) return
  let id = DZ_ResLoc.fromNamespaceAndPath('pokecra', name)
  if (inst.hasModifier(id)) return
  inst.addPermanentModifier(new DZ_AttrMod(id, amount, DZ_AttrOp.ADD_MULTIPLIED_TOTAL))
}

// ---- エリート（Mob Champions）----
// MOD 側の重みは0（config/mobchampions-common.toml）。ここで「どのランクにするか」を決めて、MOD の作り込み処理を呼ぶ
let DZ_CHAMP = null
function dzChampClasses() {
  if (DZ_CHAMP === null) {
    try {
      DZ_CHAMP = {
        data: Java.loadClass('mobchampions.attachments.MobChampionDataAttachment'),
        builder: Java.loadClass('mobchampions.util.MobChampionBuilder'),
        rank: Java.loadClass('mobchampions.network.MobChampion$Rank'),
        services: Java.loadClass('mobchampions.platform.Services')
      }
    } catch (e) { DZ_CHAMP = false; console.error('[danger_zones] Mob Champions のクラスが読めない（エリートは出ない）: ' + e) }
  }
  return DZ_CHAMP
}

// rankIndex: 0=アンコモン 1=レア 2=エピック 3=レジェンダリー。エリートにできたら true
function dzMakeElite(mob, rankIndex) {
  let C = dzChampClasses()
  if (!C) return false
  let opt = C.data.getData(mob)
  if (!opt.isPresent()) return false
  let d = opt.get()
  if (String(d.getRank()) !== 'COMMON') return false   // もうエリート
  let rank = [C.rank.UNCOMMON, C.rank.RARE, C.rank.EPIC, C.rank.LEGENDARY][rankIndex]
  d.setEntityId(mob.getId())
  d.setRank(rank)
  C.builder.build(mob, rank)
  try { C.services.PLATFORM.syncMobChampionData(null, mob) } catch (e) { }
  return true
}

// weights = [アンコモン, レア, エピック, レジェンダリー] の確率（%）
function dzRollElite(mob, weights) {
  if (!weights) return
  if (DZ.eliteMobs.indexOf(String(mob.type)) < 0) return
  try { if (mob.isBaby()) return } catch (e) { }
  try { if (DZ.eliteSkipSpawnTypes.indexOf(String(mob.getSpawnType())) >= 0) return } catch (e) { }
  let r = Math.random() * 100
  for (let i = 3; i >= 0; i--) {
    r -= Number(weights[i])
    // pk_elite_1〜4 の印で、MOD がオーラと特殊行動を付ける（elite.json）
    if (r < 0) { if (dzMakeElite(mob, i)) mob.addTag('pk_elite_' + (i + 1)); return }
  }
}

// はじめて世界に入った敵モブ（MOD が1体につき1回だけ知らせる。体力の倍率は、この後にかかる）
NativeEvents.onEvent('com.tameikegames.pokecracore.zone.ZoneMobEvent', event => {
  try {
    let area = Number(event.getArea())
    dzRollElite(event.getMob(), area >= 0 ? DZ.areas[area].elite : DZ.eliteOther)
  } catch (e) { console.warn('[danger_zones] エリートの設定に失敗: ' + e) }
})

// 時間切れのあとで読み込まれた古いぬしは消す
EntityEvents.spawned(event => {
  let e = event.entity
  if (!e || DZ_NUSHI_SPAWNING || !e.tags.contains(DZ_NUSHI_TAG)) return
  try {
    let st = dzNushiState(event.server)
    if (!st.active || st.active.uuid !== String(grEntUuid(e))) event.server.scheduleInTicks(1, () => { try { e.discard() } catch (err) { } })
  } catch (err) { }
})

// ---- コイン（coin_drops.js から呼ぶ）----
// gained = { gold, iron, copper }。増えた分を渡して、gained にも足す
function dzCoinBonus(player, entity, gained) {
  let idx = dzAreaOf(entity)
  if (idx < 0) return
  let mult = Number(DZ.areas[idx].coin) || 1
  if (mult <= 1) return
  let list = [['copper', 'lightmanscurrency:coin_copper'], ['iron', 'lightmanscurrency:coin_iron'], ['gold', 'lightmanscurrency:coin_gold']]
  for (let i = 0; i < list.length; i++) {
    let n = dzRound(Number(gained[list[i][0]] || 0) * (mult - 1))
    if (n > 0) { kjsGiveSplit(player, list[i][1], n); gained[list[i][0]] += n }
  }
}

// 資源ワールドで敵モブを倒した時（champRank: 0=ふつう、1〜4=エリート）
//   ・どの敵モブでも：エリアごとの確率（areas の mobRelic）で未鑑定の遺物
//   ・エリート：さらにランクごとの確率（eliteRelicChance）で未鑑定の遺物
//   ・エリートを倒して出た遺物は、秘宝になる確率が eliteRareMult 倍（秘宝が出るエリアでだけ）
function dzMobKill(player, entity, champRank) {
  // 関門の数は、ネザー・エンドで倒した分も入る（エリアの判定は MOD の中）
  try { DzApi.countKill(player, entity) } catch (errGate) { console.warn('[danger_zones] 関門の討伐数の記録に失敗: ' + errGate) }
  let idx = dzAreaOf(entity)
  if (idx < 0) return
  let mult = champRank >= 1 ? (Number(DZ.eliteRareMult) || 1) : 1
  // 2026-12-20：スポナー産は遺物の確率に spawnerRelicMultiplier を掛ける（判定できない時は等倍）
  let spMult = 1
  try { if (entity.tags.contains('from_spawner')) spMult = DZ.spawnerRelicMultiplier !== undefined ? Number(DZ.spawnerRelicMultiplier) : 1 } catch (eSp) { spMult = 1 }
  if (!(spMult >= 0)) spMult = 1
  if (Math.random() < Number(DZ.areas[idx].mobRelic || 0) * spMult) relicGive(player, 1, champRank >= 1 ? 'エリートモブ' : '敵モブ', false, mult)
  if (champRank >= 1 && Math.random() < Number(DZ.eliteRelicChance[champRank - 1] || 0) * spMult) relicGive(player, 1, 'エリートモブ', false, mult)
}

// ---- 宝箱：中身が決まる時に、コインを増やし、確率で遺物を入れる ----
// 2026-12-23 作り直し：以前は「開けた後に LootTable が消える」ことで見分けていたが、Lootr の宝箱は消えないので1度も働いていなかった。
//   いまは中身の抽選の結果に直接足す。Lootr は開けた人ごとに抽選するので、上乗せも1人に1回ずつ。
//   chest_coins.js のコインが入った後に動く必要がある（ファイル名の順で、chest_coins.js が先に読まれる）
//   ぬしの宝箱（pokecra:）は中身を別に決めているので足さない。ダイヤ・ネザライト硬貨は増やさない（2026-12-20）
function dzChestLoot(ctx, loot) {
  if (loot.isEmpty()) return   // 空の表には足さない
  let level = ctx.getLevel()
  if (!dzIsZone(level)) return
  if (String(ctx.getId()).indexOf('pokecra:') === 0) return
  let pos = ctx.getPosition()
  if (!pos) return
  let idx = dzAreaIndex(level, Math.floor(pos.x()), Math.floor(pos.z())), area = DZ.areas[idx]
  let mult = Number(area.chestCoin) || 1, relicChance = Number(area.chestRelic) || 0
  // ワールドごとの宝箱の抑え（otherDims の chestRate。エンドシティは宝箱が多いので下げている）：上乗せ分と遺物の確率に掛ける
  let other = DZ.otherDims ? DZ.otherDims[String(level.dimension)] : null
  if (other && other.chestRate !== undefined) { let rate = Number(other.chestRate); mult = 1 + (mult - 1) * rate; relicChance *= rate }
  let counts = {}
  let it = loot.iterator()
  while (it.hasNext()) {
    let s = it.next()
    if (s.isEmpty()) continue
    let id = String(s.id)
    if (DZ_COINS.indexOf(id) >= 0 && id != 'lightmanscurrency:coin_diamond' && id != 'lightmanscurrency:coin_netherite') counts[id] = (counts[id] || 0) + Number(s.count)
  }
  Object.keys(counts).forEach(id => {
    let n = dzRound(counts[id] * (mult - 1))
    while (n > 0) { let k = Math.min(64, n); loot.addItem(Item.of(id, k)); n -= k }
  })
  if (Math.random() < relicChance) loot.addItem(Item.of(relicIsRare(idx) ? RELIC.rare.item : RELIC.item))
}
LootJS.modifiers(event => {
  event.addTableModifier(LootType.CHEST).customAction((ctx, loot) => {
    try { dzChestLoot(ctx, loot) } catch (e) { console.warn('[danger_zones] 宝箱の中身の追加に失敗: ' + e) }
  })
})

EntityEvents.death(event => {
  let e = event.entity
  if (!e || !e.tags.contains(DZ_NUSHI_TAG)) return
  try { dzNushiKilled(event) } catch (err) { console.error('[danger_zones] ぬしの討伐処理に失敗: ' + err) }
})

// ---- エリアに入った時（MOD から）：称号と、ぬしのお知らせ ----
NativeEvents.onEvent('com.tameikegames.pokecracore.zone.ZoneEnterEvent', event => {
  let p = event.getPlayer()
  if (dzIsResource(p.level) && Number(event.getArea()) === DZ.areas.length - 1) { try { kjsTitleFlag(p, 'area4') } catch (e) { } }
  if (!event.isArrived() || !dzIsResource(p.level)) return
  if (dzModNushi()) return   // 独自ぬしのお知らせは MOD がする
  try {
    let st = dzNushiState(p.server)
    if (st.active) p.tell('§c⚠ 今、エリア' + DZ.nushi.area + 'に ' + st.active.name + ' が出ています（座標 X:' + Math.round(st.active.x) + ' Z:' + Math.round(st.active.z) + '・残り約' + Math.max(1, Math.ceil((st.active.until - Date.now()) / 60000)) + '分）')
  } catch (e) { }
})

// ---- もとの記録の引き継ぎ（2026-12-25）。もとの記録は消さない ----
ServerEvents.loaded(event => {
  try {
    let server = event.server, pd = server.persistentData
    if (!DzApi.needsImport(server)) return
    if (pd.contains('dz_center_x')) DzApi.importCenter(server, pd.getDouble('dz_center_x'), pd.getDouble('dz_center_z'))
    if (pd.contains('dz_gate_edim')) DzApi.importEntrance(server, String(pd.getString('dz_gate_edim')), pd.getDouble('dz_gate_ex'), pd.getDouble('dz_gate_ey'), pd.getDouble('dz_gate_ez'), pd.getDouble('dz_gate_eyaw'))
    DzApi.finishImport(server)
  } catch (e) { console.error('[danger_zones] 記録の引き継ぎ: ' + e) }
})
// 関門の進み具合は、その人がはじめて入った時に。やり直し（dz_gate_epoch）より前の記録なら、0から
PlayerEvents.loggedIn(event => {
  try {
    let p = event.player, pd = p.persistentData
    let same = pd.getInt('dzg_ep') === event.server.persistentData.getInt('dz_gate_epoch')
    DzApi.importPlayer(p, same ? pd.getInt('dzg_un') : 0, same ? pd.getInt('dzg_k') : 0)
  } catch (e) { console.error('[danger_zones] 関門の引き継ぎ: ' + e) }
})

// ==========================================
// 👹 ぬし（いちばん奥のエリアに、2時間ごとに1体）
// 状態は server.persistentData の dz_nushi（JSON）: { next: 次に出す時刻(ms), active: { uuid, name, dim, x, y, z, until } }
// ==========================================
const DZ_NUSHI_BAR = 'pokecra:nushi'
let DZ_NUSHI_CACHE = null

function dzNushiState(server) {
  if (DZ_NUSHI_CACHE == null) {
    let raw = server.persistentData.getString('dz_nushi')
    try { DZ_NUSHI_CACHE = raw ? JSON.parse(String(raw)) : {} } catch (e) { DZ_NUSHI_CACHE = {} }
    if (!DZ_NUSHI_CACHE.next) DZ_NUSHI_CACHE.next = Date.now() + Number(DZ.nushi.firstDelayMin) * 60000
  }
  return DZ_NUSHI_CACHE
}
function dzNushiSave(server) { server.persistentData.putString('dz_nushi', JSON.stringify(DZ_NUSHI_CACHE)) }

// level.getEntity(UUID) は KubeJS が隠していて呼べないので、出した時のエンティティを覚えておき、
// 見失った時（再起動・チャンクの読み込み直し）だけ、5秒に1回タグで探し直す
let DZ_NUSHI_REF = null, DZ_NUSHI_SCAN = 0
function dzNushiEntity(server, st) {
  if (!st.active) return null
  if (DZ_NUSHI_REF) {
    try { if (!DZ_NUSHI_REF.isRemoved() && String(grEntUuid(DZ_NUSHI_REF)) === String(st.active.uuid)) return DZ_NUSHI_REF } catch (e) { }
    DZ_NUSHI_REF = null
  }
  let now = Date.now()
  if (now < DZ_NUSHI_SCAN) return null
  DZ_NUSHI_SCAN = now + 5000
  let level = server.getLevel(st.active.dim)
  if (!level) return null
  let found = null
  try {
    level.getEntities().forEach(e => { if (!found && e.getTags().contains(DZ_NUSHI_TAG) && String(grEntUuid(e)) === String(st.active.uuid)) found = e })
  } catch (e2) { }
  DZ_NUSHI_REF = found
  return found
}

// (x, z) のあたりにぬしを出す。出せたら true
function dzNushiSpawnAt(server, level, x, z) {
  let N = DZ.nushi, st = dzNushiState(server)
  let bx = Math.floor(x), bz = Math.floor(z)
  if (!level.isLoaded(new DZ_BlockPos(bx, 64, bz))) return false
  let y = Number(level.getHeight(DZ_Heightmap.MOTION_BLOCKING_NO_LEAVES, bx, bz))
  let def = N.mobs[Math.floor(Math.random() * N.mobs.length)]
  let e = level.createEntity(def.type)
  if (!e) return false
  e.setPosition(bx + 0.5, y, bz + 0.5)
  e.addTag(DZ_TAG)          // エリアの補正・エリートの抽選はしない
  e.addTag(DZ_NUSHI_TAG)
  DZ_NUSHI_SPAWNING = true
  try { e.spawn() } finally { DZ_NUSHI_SPAWNING = false }
  e.getAttribute(DZ_Attributes.MAX_HEALTH).setBaseValue(Number(N.hp))
  e.setHealth(Number(N.hp))
  let atk = e.getAttribute(DZ_Attributes.ATTACK_DAMAGE); if (atk) atk.setBaseValue(Number(N.atk))
  let kb = e.getAttribute(DZ_Attributes.KNOCKBACK_RESISTANCE); if (kb) kb.setBaseValue(1)
  let sc = e.getAttribute(DZ_Attributes.SCALE); if (sc) sc.setBaseValue(Number(N.scale))
  let fr = e.getAttribute(DZ_Attributes.FOLLOW_RANGE); if (fr) fr.setBaseValue(48)
  dzAddMod(e, DZ_Attributes.MOVEMENT_SPEED, 'dz_nushi_speed', Number(N.speed))
  // Mob Champions のレジェンダリーにする（2026-12-11）。体力がさらに上がるので、最大まで回復させる
  if (N.champion) { try { if (dzMakeElite(e, 3)) e.setHealth(Number(e.getMaxHealth())) } catch (errC) { console.warn('[danger_zones] ぬしをレジェンダリーにできない: ' + errC) } }  for (let i = 0; i < DZ_ARMOR_SLOTS.length; i++) {
    e.setItemSlot(DZ_ARMOR_SLOTS[i][0], Item.of('minecraft:' + def.armor + '_' + DZ_ARMOR_SLOTS[i][1]))
    try { e.setDropChance(DZ_ARMOR_SLOTS[i][0], 0) } catch (err) { }
  }
  if (def.weapon) { e.setItemSlot(DZ_Slot.MAINHAND, Item.of(def.weapon)); try { e.setDropChance(DZ_Slot.MAINHAND, 0) } catch (err) { } }
  let id = String(grEntUuid(e)), dim = String(level.dimension)
  DZ_NUSHI_REF = e
  if (Number(N.resistance) >= 0) server.runCommandSilent('effect give ' + id + ' minecraft:resistance infinite ' + Number(N.resistance) + ' true')
  server.runCommandSilent('effect give ' + id + ' minecraft:fire_resistance infinite 0 true')
  DZ_NUSHI_FIGHT.skillAt = 0; DZ_NUSHI_FIGHT.rage = false
  server.runCommandSilent('execute in ' + dim + ' run data merge entity ' + id + ' {PersistenceRequired:1b,Glowing:1b,CustomNameVisible:1b,CustomName:\'{"text":"👹 ' + def.name + '","color":"dark_red","bold":true}\'}')
  server.runCommandSilent('execute in ' + dim + ' positioned ' + (bx + 0.5) + ' ' + y + ' ' + (bz + 0.5) + ' run playsound minecraft:entity.wither.spawn hostile @a[distance=..96] ~ ~ ~ 4 0.7')
  server.runCommandSilent('execute in ' + dim + ' run particle minecraft:explosion_emitter ' + (bx + 0.5) + ' ' + (y + 2) + ' ' + (bz + 0.5) + ' 1 1 1 0 3 force')

  st.active = { uuid: id, name: def.name, dim: dim, x: bx, y: y, z: bz, until: Date.now() + Number(N.lifeMin) * 60000 }
  st.next = Date.now() + Number(N.intervalMin) * 60000
  dzNushiSave(server)
  server.runCommandSilent('bossbar remove ' + DZ_NUSHI_BAR)
  server.runCommandSilent('bossbar add ' + DZ_NUSHI_BAR + ' {"text":"👹 ' + def.name + '","color":"dark_red","bold":true}')
  server.runCommandSilent('bossbar set ' + DZ_NUSHI_BAR + ' color red')
  server.runCommandSilent('bossbar set ' + DZ_NUSHI_BAR + ' max ' + Math.round(Number(e.getMaxHealth())))
  server.runCommandSilent('bossbar set ' + DZ_NUSHI_BAR + ' value ' + Math.round(Number(e.getMaxHealth())))
  dzTellZone(server, '§c⚠ エリア' + N.area + 'に ' + def.name + ' が現れた！ 座標 X:' + bx + ' Z:' + bz + '（' + N.lifeMin + '分で去る）')
  return true
}

// そのエリアにいる人の近く（少し離れた所）に出す
function dzNushiTrySpawn(server) {
  let N = DZ.nushi, cands = []
  server.players.forEach(p => { if (!p.isSpectator() && dzIsResource(p.level) && dzAreaOf(p) === Number(N.area)) cands.push(p) })
  if (cands.length === 0) return false
  let p = cands[Math.floor(Math.random() * cands.length)]
  for (let i = 0; i < 12; i++) {
    let ang = Math.random() * Math.PI * 2, d = Number(N.distMin) + Math.random() * (Number(N.distMax) - Number(N.distMin))
    let x = Number(p.x) + Math.cos(ang) * d, z = Number(p.z) + Math.sin(ang) * d
    if (dzAreaIndex(p.level, x, z) !== Number(N.area)) continue
    if (dzNushiSpawnAt(server, p.level, x, z)) return true
  }
  return false
}

function dzNushiClear(server, st) {
  DZ.dims.forEach(dim => { if (server.getLevel(dim)) server.runCommandSilent('execute in ' + dim + ' run kill @e[tag=dz_nushi_minion]') })
  DZ_NUSHI_FIGHT.rage = false; DZ_NUSHI_FIGHT.skillAt = 0
  st.active = null
  dzNushiSave(server)
  server.runCommandSilent('bossbar remove ' + DZ_NUSHI_BAR)
}

function dzNushiKilled(event) {
  let server = event.server, st = dzNushiState(server)
  let src = event.source ? event.source.actual : null
  let killer = null
  if (src && src.isPlayer()) killer = src
  else if (src && src.owner && src.owner.isPlayer()) killer = src.owner
  dzNushiReward(server, event.entity, killer, st.active ? st.active.name : 'ぬし')
  delete DZ_NUSHI_FIGHT.alone; DZ_NUSHI_FIGHT.air = {}
  dzNushiClear(server, st)
}

// ぬしを倒した後：称号・宝箱・お知らせ
// fighters は、ダメージを与えた人（MOD の独自ぬしだけ。とどめを刺していなくても討伐数を付ける）
function dzNushiReward(server, boss, killer, name, fighters) {
  // 倒した人と、同じパーティで「パーティの範囲」（coin_drops.json の partyRange）にいる人に、同じ数だけ配る（パーティでない人には配らない）
  let near = []
  if (killer) {
    try { near = pkPartyNear(killer) } catch (e) { console.warn('[danger_zones] パーティの確認に失敗: ' + e) }
    // 直接の報酬はなし。報酬はぬしの場所に出る宝箱（nushi_chest.js）にまとめた（2026-12-12）
    let all = [killer].concat(near)
  }
  let counted = {}
  let give = p => {
    let id = String(p.uuid)
    if (counted[id]) return
    counted[id] = true
    kjsTitleCount(p, 'nushi_kills', 1)
  }
  if (killer) { give(killer); near.forEach(give) }
  if (fighters) fighters.forEach(p => { give(p); p.tell('§a[ぬし] ' + name + ' の討伐に参加した！（討伐数 +1）') })
  // 倒した場所に Lootr のチェストを置いて、座標と倒した人を全体にお知らせ（2026-12-12）
  let spot = null
  try { spot = nsChestPlace(server, boss) } catch (eCh) { console.error('[danger_zones] ぬしのチェストを置けなかった: ' + eCh) }
  let bx = Math.floor(boss.x), by = Math.floor(boss.y), bz = Math.floor(boss.z)
  let who = killer ? killer.username + ' さん' + (near.length > 0 ? ' のパーティ' : '') : '誰か'
  try {
    broadcastAnnouncement(server, null, '【お知らせ】 ' + name + ' が ' + who + ' に倒された！ 座標 X:' + bx + ' Y:' + by + ' Z:' + bz + (spot ? '（宝箱が ' + DZ.nushi.chest.lifeMin + '分間だけ残る）' : ''))
  } catch (eB) { console.warn('[danger_zones] ぬし討伐のお知らせに失敗: ' + eB) }
  dzTellZone(server, '§6🏆 ' + name + ' が' + (killer ? ' ' + killer.username + ' さん' + (near.length > 0 ? 'のパーティ' : '') + 'に' : '') + '倒された！')
}

// ---- MOD の独自ぬし（nushi.json の useModNushi）----
// 出現・戦い・時間切れは MOD。ここは倒された後の処理だけ。MOD が古くて無い時は、今までのぬしが出続ける
let DZ_MOD_NUSHI_OK = false
try {
  NativeEvents.onEvent('com.tameikegames.pokecracore.nushi.NushiDefeatedEvent', event => {
    try { dzNushiReward(event.getBoss().server, event.getBoss(), event.getKiller(), String(event.getNushiName()), event.getFighters()) }
    catch (err) { console.error('[danger_zones] 独自ぬしの討伐処理に失敗: ' + err) }
  })
  DZ_MOD_NUSHI_OK = true
} catch (e) { console.info('[danger_zones] MOD の独自ぬしは無い（今までのぬしを使う）') }
function dzModNushi() { return DZ_MOD_NUSHI_OK && pkData('server/nushi', 'NUSHI').useModNushi === true }

// ---- ぬしとの戦いの見張り（毎秒）----
const DZ_NUSHI_FIGHT = { air: {} }   // alone: 近くに誰もいなくなった時刻 / air: ねらっている人（名前 → true）/ airAt: 次に撃てる時刻

// ぬしのまわり range ブロック以内にいる、戦える人（生きていて、スペクテイターでもクリエイティブでもない）
function dzNushiFighters(e, range) {
  let out = []
  e.level.getPlayers().forEach(p => {
    if (p.isSpectator() || p.isCreative() || !p.isAlive()) return
    if (p.distanceToEntity(e) <= range) out.push(p)
  })
  return out
}

// 一度でも攻撃されたあと、近くに誰もいない時間が続いたら消える（デスして戻ってくる戦い方の防止）。消えたら true
function dzNushiLeaveCheck(server, st, e, now) {
  let N = DZ.nushi
  if (Number(e.getHealth()) >= Number(e.getMaxHealth())) { delete DZ_NUSHI_FIGHT.alone; return false }   // まだ誰も手を出していない
  if (dzNushiFighters(e, Number(N.leaveRange)).length > 0) { delete DZ_NUSHI_FIGHT.alone; return false }
  if (!DZ_NUSHI_FIGHT.alone) { DZ_NUSHI_FIGHT.alone = now; return false }
  if (now - DZ_NUSHI_FIGHT.alone < Number(N.leaveSec) * 1000) return false
  let dim = st.active.dim, name = st.active.name
  server.runCommandSilent('execute in ' + dim + ' run particle minecraft:large_smoke ' + e.x + ' ' + (Number(e.y) + 2) + ' ' + e.z + ' 1 2 1 0.02 80 force')
  e.discard()
  dzTellZone(server, '§7' + name + ' は、戦う相手がいなくなって姿を消した……')
  delete DZ_NUSHI_FIGHT.alone; DZ_NUSHI_FIGHT.air = {}
  dzNushiClear(server, st)
  return true
}

// 空や高い所から一方的に攻撃されないように、ぬしより高い所にいる人を遠距離攻撃でねらう。
// warnSec 秒前に知らせてから当てる（その間に地面へ降りれば当たらない）
function dzNushiAntiAir(server, st, e) {
  let A = DZ.nushi.antiAir
  if (!A || !A.enabled) return
  let dim = st.active.dim, now = Date.now()
  let ex = Number(e.x), ey = Number(e.y) + Number(e.getBbHeight()) * 0.8, ez = Number(e.z)
  let high = {}
  dzNushiFighters(e, Number(A.range)).forEach(p => { if (Number(p.y) - Number(e.y) >= Number(A.minHeight)) high[String(p.username)] = p })
  // 1) 前の回にねらった人に当てる（まだ高い所にいる人だけ）
  let aimed = Object.keys(DZ_NUSHI_FIGHT.air)
  if (aimed.length > 0 && now < DZ_NUSHI_FIGHT.fireAt) return   // まだ知らせてから間がない
  for (let i = 0; i < aimed.length; i++) {
    let p = high[aimed[i]]
    if (!p) continue
    let px = Number(p.x), py = Number(p.y) + 1, pz = Number(p.z)
    // ぬしからその人まで、光の線を引く
    for (let k = 1; k <= 12; k++) {
      let f = k / 12
      server.runCommandSilent('execute in ' + dim + ' run particle minecraft:sonic_boom ' + (ex + (px - ex) * f).toFixed(2) + ' ' + (ey + (py - ey) * f).toFixed(2) + ' ' + (ez + (pz - ez) * f).toFixed(2) + ' 0 0 0 0 1 force')
    }
    server.runCommandSilent('execute in ' + dim + ' positioned ' + px + ' ' + py + ' ' + pz + ' run playsound minecraft:entity.warden.sonic_boom hostile @a[distance=..48] ~ ~ ~ 2 1')
    if (A.dismount) server.runCommandSilent('ride ' + p.username + ' dismount')
    server.runCommandSilent('damage ' + p.username + ' ' + Number(A.damage) + ' minecraft:sonic_boom by ' + String(grEntUuid(e)))
    p.tell('§c⚠ ' + st.active.name + ' の衝撃波に撃ち落とされた！ 高い所からは戦えない')
  }
  if (aimed.length > 0) { DZ_NUSHI_FIGHT.air = {}; DZ_NUSHI_FIGHT.airAt = now + Number(A.intervalSec) * 1000; return }
  // 2) 次にねらう人を決めて、知らせる
  if (DZ_NUSHI_FIGHT.airAt && now < DZ_NUSHI_FIGHT.airAt) return
  let names = Object.keys(high)
  for (let i = 0; i < names.length; i++) {
    let p = high[names[i]]
    DZ_NUSHI_FIGHT.air[names[i]] = true
    server.runCommandSilent('title ' + names[i] + ' actionbar {"text":"⚠ ' + st.active.name + ' が、こちらをにらんでいる…… 地面に降りろ！","color":"red","bold":true}')
    server.runCommandSilent('execute in ' + dim + ' positioned ' + Number(p.x) + ' ' + Number(p.y) + ' ' + Number(p.z) + ' run playsound minecraft:entity.warden.sonic_charge hostile ' + names[i] + ' ~ ~ ~ 2 1')
  }
  if (names.length > 0) DZ_NUSHI_FIGHT.fireAt = now + Number(A.warnSec || 2) * 1000 - 300
  if (names.length > 0) server.runCommandSilent('execute in ' + dim + ' run particle minecraft:sculk_charge_pop ' + ex + ' ' + ey + ' ' + ez + ' 0.6 0.6 0.6 0.02 30 force')
}

// ---- ぬしの特殊攻撃（2026-12-11）----
// 戦いが始まったら（一度でも攻撃されたら）、数秒ごとに1つ使う。大きな技は warnSec 秒前に知らせるので、よければ当たらない
function dzNushiSay(server, e, list, msg) {
  list.forEach(p => server.runCommandSilent('title ' + p.username + ' actionbar ' + JSON.stringify({ text: msg, color: 'red', bold: true })))
}
function dzNushiAlive(server, st, e) {
  try { return st.active && !e.isRemoved() && e.isAlive() } catch (err) { return false }
}
function dzNushiSkills(server, st, e, now) {
  let K = DZ.nushi.skills
  if (!K || !K.list || K.list.length == 0) return
  if (Number(e.getHealth()) >= Number(e.getMaxHealth())) return   // まだ戦いが始まっていない
  let fighters = dzNushiFighters(e, Number(K.range))
  if (fighters.length == 0) return
  let dim = st.active.dim, id = String(grEntUuid(e)), name = st.active.name
  // 怒り：体力が rageHp を切ったら
  if (!DZ_NUSHI_FIGHT.rage && Number(e.getHealth()) < Number(e.getMaxHealth()) * Number(K.rageHp)) {
    DZ_NUSHI_FIGHT.rage = true
    server.runCommandSilent('effect give ' + id + ' minecraft:strength infinite 1 true')
    server.runCommandSilent('effect give ' + id + ' minecraft:speed infinite 0 true')
    server.runCommandSilent('execute in ' + dim + ' positioned ' + e.x + ' ' + e.y + ' ' + e.z + ' run playsound minecraft:entity.ravager.roar hostile @a[distance=..64] ~ ~ ~ 3 0.6')
    server.runCommandSilent('execute in ' + dim + ' run particle minecraft:angry_villager ' + e.x + ' ' + (Number(e.y) + 3) + ' ' + e.z + ' 1.5 1.5 1.5 0 30 force')
    dzTellZone(server, '§4🔥 ' + name + ' が怒り狂った！ 攻撃がはげしくなる！')
  }
  if (!DZ_NUSHI_FIGHT.skillAt) { DZ_NUSHI_FIGHT.skillAt = now + 4000; return }
  if (now < DZ_NUSHI_FIGHT.skillAt) return
  let wait = dzRand(K.intervalSec) * 1000 * (DZ_NUSHI_FIGHT.rage ? Number(K.rageInterval) : 1)
  DZ_NUSHI_FIGHT.skillAt = now + wait
  let pool = K.list.filter(t => !t.rageOnly || DZ_NUSHI_FIGHT.rage)
  let tot = 0; pool.forEach(t => tot += Number(t.weight))
  let x = Math.random() * tot, sk = pool[0]
  for (let i = 0; i < pool.length; i++) { x -= Number(pool[i].weight); if (x < 0) { sk = pool[i]; break } }
  let ex = Number(e.x), ey = Number(e.y), ez = Number(e.z), at = 'execute in ' + dim + ' positioned '
  if (sk.id == 'slam') {
    // 大地割り：知らせてから、まわりの地面にいる人にダメージと打ち上げ
    dzNushiSay(server, e, fighters, '⚠ ' + name + ' の「' + sk.name + '」！ 離れるか、ジャンプ！')
    server.runCommandSilent(at + ex + ' ' + ey + ' ' + ez + ' run particle minecraft:dust_pillar{block_state:"minecraft:dirt"} ~ ~0.2 ~ ' + sk.range + ' 0.1 ' + sk.range + ' 0 120 force')
    server.runCommandSilent(at + ex + ' ' + ey + ' ' + ez + ' run playsound minecraft:entity.warden.dig hostile @a[distance=..48] ~ ~ ~ 3 0.6')
    server.scheduleInTicks(Math.round(Number(sk.warnSec) * 20), () => {
      if (!dzNushiAlive(server, st, e)) return
      let cx = Number(e.x), cy = Number(e.y), cz = Number(e.z)
      server.runCommandSilent(at + cx + ' ' + cy + ' ' + cz + ' run particle minecraft:explosion_emitter ~ ~ ~ 1 0 1 0 2 force')
      server.runCommandSilent(at + cx + ' ' + cy + ' ' + cz + ' run particle minecraft:block{block_state:"minecraft:dirt"} ~ ~0.3 ~ ' + sk.range + ' 0.2 ' + sk.range + ' 0 300 force')
      server.runCommandSilent(at + cx + ' ' + cy + ' ' + cz + ' run playsound minecraft:entity.generic.explode hostile @a[distance=..48] ~ ~ ~ 3 0.5')
      dzNushiFighters(e, Number(sk.range)).forEach(p => {
        if (!p.onGround()) return   // ジャンプしていれば当たらない
        server.runCommandSilent('damage ' + p.username + ' ' + Number(sk.damage) + ' minecraft:mob_attack by ' + id)
        server.runCommandSilent('effect give ' + p.username + ' minecraft:levitation 1 6 true')
      })
    })
  } else if (sk.id == 'thunder') {
    // 雷の雨：ねらった場所に印を出して、warnSec 秒後に雷（動けばよけられる）
    dzNushiSay(server, e, fighters, '⚠ ' + name + ' の「' + sk.name + '」！ 足もとから離れろ！')
    let spots = fighters.map(p => [Number(p.x).toFixed(1), Number(p.y).toFixed(1), Number(p.z).toFixed(1)])
    spots.forEach(s => server.runCommandSilent(at + s[0] + ' ' + s[1] + ' ' + s[2] + ' run particle minecraft:electric_spark ~ ~0.2 ~ 1 0.1 1 0 60 force'))
    server.runCommandSilent(at + ex + ' ' + ey + ' ' + ez + ' run playsound minecraft:item.trident.thunder hostile @a[distance=..48] ~ ~ ~ 2 1.4')
    server.scheduleInTicks(Math.round(Number(sk.warnSec) * 20), () => {
      if (!dzNushiAlive(server, st, e)) return
      spots.forEach(s => server.runCommandSilent(at + s[0] + ' ' + s[1] + ' ' + s[2] + ' run summon minecraft:lightning_bolt'))
    })
  } else if (sk.id == 'minions') {
    // 手下呼び：同じ種類の手下を出す（まわりに max 体まで）
    let have = 0
    try { e.level.getEntities().forEach(m => { if (m.getTags().contains('dz_nushi_minion') && m.isAlive() && m.distanceToEntity(e) < 48) have++ }) } catch (err) { }
    let n = Math.min(Number(sk.count), Number(sk.max) - have)
    if (n <= 0) { DZ_NUSHI_FIGHT.skillAt = now + 1000; return }
    let def = DZ.nushi.mobs.filter(m => m.name == name)[0] || DZ.nushi.mobs[0]
    dzNushiSay(server, e, fighters, '⚠ ' + name + ' が手下を呼んだ！')
    server.runCommandSilent(at + ex + ' ' + ey + ' ' + ez + ' run playsound minecraft:entity.evoker.prepare_summon hostile @a[distance=..48] ~ ~ ~ 3 0.8')
    for (let i = 0; i < n; i++) {
      let a = Math.random() * Math.PI * 2, mx = (ex + Math.cos(a) * 3).toFixed(1), mz = (ez + Math.sin(a) * 3).toFixed(1)
      server.runCommandSilent(at + mx + ' ' + ey + ' ' + mz + ' run summon ' + def.type + ' ~ ~ ~ {Tags:["dz_nushi_minion"],PersistenceRequired:1b,ArmorItems:[{id:"minecraft:iron_boots",count:1},{id:"minecraft:iron_leggings",count:1},{id:"minecraft:iron_chestplate",count:1},{id:"minecraft:iron_helmet",count:1}],ArmorDropChances:[0f,0f,0f,0f]}')
      server.runCommandSilent(at + mx + ' ' + ey + ' ' + mz + ' run particle minecraft:soul_fire_flame ~ ~1 ~ 0.3 0.6 0.3 0.02 20 force')
    }
  } else if (sk.id == 'pull') {
    // 引き寄せ：遠くにいる人をぬしのそばへ
    dzNushiSay(server, e, fighters, '⚠ ' + name + ' に引き寄せられる！')
    server.runCommandSilent(at + ex + ' ' + ey + ' ' + ez + ' run playsound minecraft:entity.warden.sonic_charge hostile @a[distance=..48] ~ ~ ~ 3 0.7')
    fighters.forEach(p => {
      let dx = ex - Number(p.x), dz = ez - Number(p.z), d = Math.sqrt(dx * dx + dz * dz)
      if (d < Number(sk.minDist)) return
      let f = Math.min(2.5, d * 0.12) / d
      p.setMotion(dx * f, 0.6, dz * f)   // setDeltaMovement は KubeJS では setMotion という名前
      p.hurtMarked = true
      server.runCommandSilent(at + p.x + ' ' + (Number(p.y) + 1) + ' ' + p.z + ' run particle minecraft:portal ~ ~ ~ 0.4 0.8 0.4 0.5 40 force')
    })
  } else if (sk.id == 'roar') {
    // 威圧の咆哮：まわりの人を弱らせる
    server.runCommandSilent(at + ex + ' ' + ey + ' ' + ez + ' run playsound minecraft:entity.ravager.roar hostile @a[distance=..48] ~ ~ ~ 3 0.5')
    server.runCommandSilent(at + ex + ' ' + (ey + 2) + ' ' + ez + ' run particle minecraft:sonic_boom ~ ~ ~ 2 1 2 0 6 force')
    fighters.forEach(p => {
      server.runCommandSilent('effect give ' + p.username + ' minecraft:weakness ' + Number(sk.sec) + ' 1 true')
      server.runCommandSilent('effect give ' + p.username + ' minecraft:slowness ' + Number(sk.sec) + ' 1 true')
    })
    dzNushiSay(server, e, fighters, '⚠ ' + name + ' の「' + sk.name + '」！ 力が抜ける……')
  } else if (sk.id == 'heal') {
    // 再生：体力を少し回復（maxUses が指定されていれば回数上限を適用）
    let maxUses = Number(sk.maxUses) || 0
    let pd = e.getPersistentData()
    let used = pd.contains('dz_heal_uses') ? Number(pd.getInt('dz_heal_uses')) : 0
    if (maxUses > 0 && used >= maxUses) return
    pd.putInt('dz_heal_uses', used + 1)
    e.heal(Number(e.getMaxHealth()) * Number(sk.ratio))
    server.runCommandSilent(at + ex + ' ' + (ey + 2) + ' ' + ez + ' run particle minecraft:heart ~ ~ ~ 1 1 1 0 15 force')
    server.runCommandSilent(at + ex + ' ' + ey + ' ' + ez + ' run playsound minecraft:block.beacon.power_select hostile @a[distance=..48] ~ ~ ~ 2 0.6')
    dzNushiSay(server, e, fighters, '⚠ ' + name + ' が傷を治している！')
  }
}

let DZ_NUSHI_TICK = 0
ServerEvents.tick(event => {
  if (++DZ_NUSHI_TICK % 20 != 10) return
  if (!DZ.nushi.enabled) return
  try {
    let server = event.server, st = dzNushiState(server), now = Date.now()
    if (dzModNushi()) {
      // 切り替えた時に古いぬしが残っていたら、消して終わりにする（二重にしない）
      if (st.active) {
        let old = dzNushiEntity(server, st)
        if (old) old.discard()
        dzNushiClear(server, st)
      }
      return
    }
    if (st.active) {
      let e = dzNushiEntity(server, st)
      if (now >= st.active.until) {
        if (e) e.discard()
        else server.runCommandSilent('execute in ' + st.active.dim + ' run kill @e[tag=' + DZ_NUSHI_TAG + ']')
        dzTellZone(server, '§7' + st.active.name + ' は去っていった……')
        dzNushiClear(server, st)
        return
      }
      if (e) {
        server.runCommandSilent('bossbar set ' + DZ_NUSHI_BAR + ' value ' + Math.max(0, Math.round(Number(e.getHealth()))))
        st.active.x = Math.floor(e.x); st.active.z = Math.floor(e.z)
        if (dzNushiLeaveCheck(server, st, e, now)) return
        try { dzNushiAntiAir(server, st, e) } catch (errAir) { console.warn('[danger_zones] ぬしの対空攻撃に失敗: ' + errAir) }
        try { dzNushiSkills(server, st, e, now) } catch (errSk) { console.warn('[danger_zones] ぬしの特殊攻撃に失敗: ' + errSk) }
      }
      if (DZ_NUSHI_TICK % 100 == 10) {
        // ボスバーは資源ワールドにいる人にだけ見せる
        server.runCommandSilent('bossbar set ' + DZ_NUSHI_BAR + ' players')
        DZ.dims.forEach(dim => { if (server.getLevel(dim)) server.runCommandSilent('execute in ' + dim + ' run bossbar set ' + DZ_NUSHI_BAR + ' players @a[distance=0..]') })
      }
    } else if (now >= st.next) {
      if (DZ_NUSHI_TICK % 200 == 10) dzNushiTrySpawn(server)   // 誰もいなければ、10秒ごとに確かめ直す
    }
  } catch (e) { console.error('[danger_zones] ぬしの見回りに失敗: ' + e) }
})

// ---- コマンド（ほかの /dangerzone は MOD の側）----
ServerEvents.commandRegistry(event => {
  const Commands = event.commands
  event.register(
    Commands.literal('dangerzone').requires(s => s.hasPermission(2))
      .then(Commands.literal('nushi')
        .executes(ctx => {
          let p = ctx.source.getPlayer(), st = dzNushiState(ctx.source.server)
          if (!p) return 0
          if (dzModNushi()) { p.tell('§e[ぬし] 独自ぬしに切り替え済み。/pokecra nushi info・spawn・remove を使う'); return 1 }
          p.tell('§e[ぬし] ' + (st.active ? st.active.name + ' が X:' + st.active.x + ' Z:' + st.active.z + ' にいる（残り' + Math.ceil((st.active.until - Date.now()) / 60000) + '分）'
            : '今はいない。次は約' + Math.max(0, Math.ceil((st.next - Date.now()) / 60000)) + '分後（エリア' + DZ.nushi.area + 'に人がいる時）'))
          return 1
        })
        .then(Commands.literal('spawn').executes(ctx => {
          let p = ctx.source.getPlayer(), server = ctx.source.server
          if (!p) return 0
          if (dzModNushi()) { p.tell('§e[ぬし] /pokecra nushi spawn を使う'); return 0 }
          try {
            let st = dzNushiState(server)
            if (st.active) { p.tell('§c[ぬし] もう出ている。先に /dangerzone nushi remove'); return 0 }
            let ok = dzNushiSpawnAt(server, p.level, Number(p.x) + 8, Number(p.z))   // 試験用：どのワールド・エリアでも目の前に出す
            p.tell(ok ? '§a[ぬし] 出した' : '§c[ぬし] 出せなかった')
            return ok ? 1 : 0
          } catch (e) { console.error('[danger_zones] nushi spawn: ' + e); p.tell('§cエラー: ' + e); return 0 }
        }))
        .then(Commands.literal('remove').executes(ctx => {
          let server = ctx.source.server, st = dzNushiState(server)
          let e = dzNushiEntity(server, st)
          if (e) e.discard()
          DZ.dims.forEach(dim => { if (server.getLevel(dim)) server.runCommandSilent('execute in ' + dim + ' run kill @e[tag=' + DZ_NUSHI_TAG + ']') })
          dzNushiClear(server, st)
          if (ctx.source.getPlayer()) ctx.source.getPlayer().tell('§a[ぬし] 消した')
          return 1
        })))
  )
})

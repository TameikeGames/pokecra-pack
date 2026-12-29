// ==========================================
// ✨ 資源ワールドの遭遇イベント（2026-12-08）
// 資源ワールドのエリア1以上にいると、ときどき（平均7分に1回。間隔はバラバラ）、近くで何かが起きる。奥のエリアほど豪華。
// 数字は kubejs/config/pokecra/server/encounters.json
//   chest  … 逃げる宝箱モブ（たからウサギ）。倒した人にコインと遺物
//   star   … 流れ星。落ちた所に未鑑定の遺物
//   raid   … 小さな襲撃。倒しきると、襲われた人と、近くにいる同じパーティの人にごほうび
//   rift   … 異界の裂け目（エリア2から）。波を3回しのぐと、起きた人と、パーティの範囲にいる同じパーティの人に報酬
//   sister … 星降り三姉妹のだれか。1人1日1回、ふしぎなおくりもの
//   shop   … チケット屋。2〜4種類を1個ずつ売る（早い者勝ち）
//   gamble … 運試し屋。右か左か、どちらか一方が当たり。当たれば未鑑定の遺物
//   smith  … 旅の鍛冶屋。手に持っている物の耐久を30%戻す
//   tmman  … わざマシンおじさん。2つ持っていて、好きなほうをくれる
//   zakka  … 旅の雑貨屋。エメラルドコイン1枚で、飾り（zakka_*）をランダムで1つ売る。1人1回
//   pokemon / coinrain / ambush / goldchest … ポケモンの気配・コインの雨・伏兵・金のたからウサギ
// 管理者コマンド：/encounter start <種類> ・ /encounter list ・ /encounter clear
// だれでも：/ticketshop buy <番号> <品番>（チケット屋のチャットの［買う］を押すと打たれる）
//          /encnpc pick <番号> <0か1>（運試し屋・わざマシンおじさん・雑貨屋のチャットのボタンを押すと打たれる）
// ==========================================

const ENC = pkData('server/encounters', 'ENC')
const ENC_TAG = 'pk_enc'
const ENC_ACTIVE = []     // 今起きている遭遇
const ENC_TIMER = {}      // プレイヤーごとの、対象エリアにいた秒数
const ENC_NEXT = {}       // プレイヤーごとの、次に起きるまでの秒数
let ENC_SEQ = 0
const ENC_COIN_NAME = {
  'lightmanscurrency:coin_copper': '銅コイン', 'lightmanscurrency:coin_iron': '鉄コイン', 'lightmanscurrency:coin_gold': '金コイン',
  'lightmanscurrency:coin_emerald': 'エメラルドコイン', 'lightmanscurrency:coin_diamond': 'ダイヤコイン', 'lightmanscurrency:coin_netherite': 'ネザライトコイン'
}

// ---- 小道具 ----
// 次の遭遇までの秒数。決まった間隔ではなく、ばらつかせる（2026-12-09）：
//   minGapSec（最低これだけ空く）＋ 平均が avgSec になる「いつ来るかわからない」待ち時間。すぐ来ることも、長く来ないこともある。
//   ただし maxGapSec より長くは待たせない
function encNextInterval() {
  let min = Number(ENC.minGapSec), mean = Math.max(1, Number(ENC.avgSec) - min)
  let wait = min - Math.log(1 - Math.random()) * mean
  return Math.min(Number(ENC.maxGapSec), wait)
}

// (x,z) の近くで、立てる場所（足元が固くて、2マス空いている）を探す。なければ null
function encStandY(level, x, z, y0) {
  for (let dy = 6; dy >= -8; dy--) {
    let y = Math.floor(y0) + dy
    let below = level.getBlockState(new DZ_BlockPos(x, y - 1, z))
    let feet = level.getBlockState(new DZ_BlockPos(x, y, z))
    let head = level.getBlockState(new DZ_BlockPos(x, y + 1, z))
    if (below.blocksMotion() && !feet.blocksMotion() && !head.blocksMotion() && feet.getFluidState().isEmpty()) return y
  }
  return null
}
function encSpot(level, p, dMin, dMax) {
  for (let i = 0; i < 12; i++) {
    let ang = Math.random() * Math.PI * 2, d = dMin + Math.random() * (dMax - dMin)
    let x = Math.floor(Number(p.x) + Math.cos(ang) * d), z = Math.floor(Number(p.z) + Math.sin(ang) * d)
    if (!level.isLoaded(new DZ_BlockPos(x, 64, z))) continue
    let y = encStandY(level, x, z, Number(p.y))
    if (y != null) return { x: x + 0.5, y: y, z: z + 0.5 }
  }
  return null
}

function encPlayersNear(level, x, y, z, range) {
  let out = []
  level.getPlayers().forEach(p => {
    if (p.isSpectator() || !p.isAlive()) return
    let dx = Number(p.x) - x, dy = Number(p.y) - y, dz = Number(p.z) - z
    if (dx * dx + dy * dy + dz * dz <= range * range) out.push(p)
  })
  return out
}
function encTellNear(o, msg, range) {
  let level = o.level
  encPlayersNear(level, o.x, o.y, o.z, range || Number(ENC.nearRange) * 2).forEach(p => p.tell(msg))
}
// UUID から、その遭遇で出したエンティティを探す。
// level.getEntity(UUID) は KubeJS が隠していて呼べない（呼ぶとエラー → いつも「いない」になり、襲撃・裂け目が「全滅させた」と勘違いしてすぐ報酬が出てしまう）。
// なので、出した時のエンティティそのものを o.refs に覚えておく。チャンクの読み込み直しで別物になった時だけ、タグで探し直す
function encEntity(o, uuid) {
  let ref = o.refs ? o.refs[uuid] : null
  if (ref) {
    try {
      if (!ref.isRemoved()) return ref
      if (String(ref.getRemovalReason()).indexOf('UNLOADED') < 0) return null   // 倒された・消された
    } catch (e) { }
  }
  let found = null
  try {
    o.level.getEntities().forEach(e => { if (!found && e.getTags().contains(ENC_TAG + '_' + o.id) && String(grEntUuid(e)) === uuid) found = e })
  } catch (e2) { }
  if (found && o.refs) o.refs[uuid] = found
  return found
}
// 出したエンティティを覚える（UUID の文字を返す）
function encRemember(o, e) {
  let id = String(grEntUuid(e))
  if (!o.refs) o.refs = {}
  o.refs[id] = e
  return id
}
function encCmd(o, cmd) { o.level.server.runCommandSilent('execute in ' + o.dim + ' positioned ' + o.x + ' ' + o.y + ' ' + o.z + ' run ' + cmd) }

// モブを1体出す（タグは出した後に付ける → 危険度エリアの補正はふつうにかかる）
function encMob(o, type, x, y, z, extraTag) {
  let e = o.level.createEntity(type)
  if (!e) return null
  e.setPosition(x, y, z)
  e.spawn()
  e.addTag(ENC_TAG); e.addTag(ENC_TAG + '_' + o.id)
  if (extraTag) e.addTag(extraTag)
  return e
}

// コイン・遺物をまとめて渡す（iron/gold は [最小,最大]、relic は個数）
function encReward(p, iron, gold, relic, reason) {
  let i = iron ? dzRand(iron) : 0, g = gold ? dzRand(gold) : 0
  if (i > 0) kjsGiveSplit(p, 'lightmanscurrency:coin_iron', i)
  if (g > 0) kjsGiveSplit(p, 'lightmanscurrency:coin_gold', g)
  if (i > 0 || g > 0) p.tell(Text.of('【' + reason + '】 ').green().append(Text.of((g > 0 ? '金コイン ×' + g + ' ' : '') + (i > 0 ? '鉄コイン ×' + i : '')).yellow()).append(Text.of(' を手に入れた！').white()))
  relicGive(p, dzRound(Number(relic) || 0), reason)
}

function encRemove(o) {
  let i = ENC_ACTIVE.indexOf(o)
  if (i >= 0) ENC_ACTIVE.splice(i, 1)
}
// その遭遇で出したエンティティを全部消す
function encDiscardAll(o) {
  (o.uuids || []).forEach(u => { let e = encEntity(o, u); if (e) e.discard() })
  if (o.npcUuid) { let n = encEntity(o, o.npcUuid); if (n) n.discard() }
}

// ==========================================
// 種類ごとの「はじめる」
// ==========================================
const ENC_START = {}

// ---- 逃げる宝箱モブ ----
ENC_START.chest = (o, p) => encChestStart(o, p, ENC.chest)
ENC_START.goldchest = (o, p) => encChestStart(o, p, ENC.goldchest)
function encChestStart(o, p, C) {
  let s = encSpot(o.level, p, 6, 12)
  o.cfg = C
  if (!s) return false
  o.x = s.x; o.y = s.y; o.z = s.z
  let e = encMob(o, C.type, s.x, s.y, s.z, ENC_TAG + '_chest')
  if (!e) return false
  let hp = e.getAttribute(DZ_Attributes.MAX_HEALTH); if (hp) { hp.setBaseValue(Number(C.hp)); e.setHealth(Number(C.hp)) }
  dzAddMod(e, DZ_Attributes.MOVEMENT_SPEED, 'enc_speed', Number(C.speed))
  o.uuids = [encRemember(o, e)]
  o.until = Date.now() + Number(C.lifeSec) * 1000
  o.level.server.runCommandSilent('execute in ' + o.dim + ' run data merge entity ' + o.uuids[0] + ' {PersistenceRequired:1b,Glowing:1b,CustomNameVisible:1b,CustomName:\'{"text":"💰 ' + C.name + '","color":"gold","bold":true}\'' + (C.rabbitType !== undefined ? ',RabbitType:' + Math.floor(Number(C.rabbitType)) : '') + '}')
  encCmd(o, 'playsound minecraft:entity.experience_orb.pickup neutral @a[distance=..32] ~ ~ ~ 2 0.6')
  encTellNear(o, '§6💰 ' + C.name + ' が現れた！ 逃げる前に倒せ！（' + C.lifeSec + '秒）')
  return true
}

// ---- 流れ星 ----
ENC_START.star = (o, p) => {
  let S = ENC.star, n = Math.floor(Number(S.relic[o.area]) || 0)
  if (n <= 0) return false
  let pos = null
  for (let i = 0; i < 10 && !pos; i++) {
    let ang = Math.random() * Math.PI * 2, d = Number(S.dist[0]) + Math.random() * (Number(S.dist[1]) - Number(S.dist[0]))
    let x = Math.floor(Number(p.x) + Math.cos(ang) * d), z = Math.floor(Number(p.z) + Math.sin(ang) * d)
    if (!o.level.isLoaded(new DZ_BlockPos(x, 64, z))) continue
    pos = { x: x + 0.5, y: Number(o.level.getHeight(DZ_Heightmap.MOTION_BLOCKING_NO_LEAVES, x, z)), z: z + 0.5 }
  }
  if (!pos) return false
  o.x = pos.x; o.y = pos.y; o.z = pos.z
  o.until = Date.now() + 120000
  // エリア4では、1個ごとにごくまれに秘宝になる
  let nRare = 0
  for (let i = 0; i < n; i++) if (relicIsRare(o.area)) nRare++
  if (n - nRare > 0) encCmd(o, 'summon minecraft:item ~ ~1 ~ {Item:{id:"' + RELIC.item + '",count:' + (n - nRare) + '},Glowing:1b,PickupDelay:40,Tags:["' + ENC_TAG + '_star"]}')
  if (nRare > 0) encCmd(o, 'summon minecraft:item ~ ~1 ~ {Item:{id:"' + RELIC.rare.item + '",count:' + nRare + '},Glowing:1b,PickupDelay:40,Tags:["' + ENC_TAG + '_star"]}')
  encCmd(o, 'particle minecraft:flash ~ ~1 ~ 0 0 0 0 1 force')
  encCmd(o, 'particle minecraft:firework ~ ~8 ~ 0.3 8 0.3 0.02 150 force')
  encCmd(o, 'playsound minecraft:entity.firework_rocket.twinkle_far neutral @a[distance=..96] ~ ~ ~ 6 0.8')
  encPlayersNear(o.level, Number(p.x), Number(p.y), Number(p.z), Number(ENC.nearRange) * 2).forEach(q => {
    q.tell('§b🌠 流れ星が落ちた！ X:' + Math.floor(pos.x) + ' Y:' + Math.floor(pos.y) + ' Z:' + Math.floor(pos.z) + ' のあたりに何か光っている……')
  })
  return true
}

// ---- 襲撃・裂け目の共通：敵を1波ぶん出す ----
function encSpawnWave(o, cfg) {
  let count = Math.floor(Number(cfg.count[o.area]) || 0), elites = Math.floor(Number(cfg.elite[o.area]) || 0)
  o.uuids = []
  let players = encPlayersNear(o.level, o.x, o.y, o.z, Number(ENC.leaveRange))
  for (let i = 0; i < count; i++) {
    let ang = Math.random() * Math.PI * 2, d = 5 + Math.random() * 6
    let x = Math.floor(o.x + Math.cos(ang) * d), z = Math.floor(o.z + Math.sin(ang) * d)
    let y = encStandY(o.level, x, z, o.y)
    if (y == null) { x = Math.floor(o.x); z = Math.floor(o.z); y = o.y }
    let type = cfg.mobs[Math.floor(Math.random() * cfg.mobs.length)]
    let e = encMob(o, type, x + 0.5, y, z + 0.5, null)
    if (!e) continue
    if (i < elites) { try { dzMakeElite(e, Math.min(3, Math.floor(Math.random() * (o.area >= 3 ? 3 : 2)))) } catch (err) { } }
    try { if (players.length > 0) e.setTarget(players[Math.floor(Math.random() * players.length)]) } catch (err) { }
    o.uuids.push(encRemember(o, e))
    o.level.server.runCommandSilent('execute in ' + o.dim + ' run particle minecraft:portal ' + (x + 0.5) + ' ' + (y + 1) + ' ' + (z + 0.5) + ' 0.3 0.8 0.3 0.5 30')
  }
  o.waveUntil = Date.now() + Number(cfg.limitSec) * 1000
  return o.uuids.length > 0
}
function encAliveCount(o) {
  let n = 0
  ;(o.uuids || []).forEach(u => { let e = encEntity(o, u); if (e && e.isAlive()) n++ })
  return n
}

ENC_START.raid = (o, p) => {
  o.x = Math.floor(Number(p.x)) + 0.5; o.y = Math.floor(Number(p.y)); o.z = Math.floor(Number(p.z)) + 0.5
  if (!encSpawnWave(o, ENC.raid)) return false
  o.until = o.waveUntil
  encCmd(o, 'playsound minecraft:event.raid.horn hostile @a[distance=..48] ~ ~ ~ 4 1')
  encTellNear(o, '§c⚔ 敵の群れに囲まれた！ 全部倒せ！')
  return true
}

ENC_START.rift = (o, p) => {
  let s = encSpot(o.level, p, 4, 8)
  if (!s) s = { x: Math.floor(Number(p.x)) + 0.5, y: Math.floor(Number(p.y)), z: Math.floor(Number(p.z)) + 0.5 }
  o.x = s.x; o.y = s.y; o.z = s.z
  o.wave = 1; o.phase = 'fight'
  if (!encSpawnWave(o, ENC.rift)) return false
  o.until = Date.now() + 3600000
  encCmd(o, 'playsound minecraft:block.end_portal.spawn hostile @a[distance=..48] ~ ~ ~ 3 0.6')
  encTellNear(o, '§5🌀 異界の裂け目が開いた！ 敵の波を' + ENC.rift.waves + '回しのげ！（第1波）')
  return true
}

// ---- NPC（三姉妹・チケット屋・雑貨屋など）----
function encNpcSpawn(o, p, name, skin, slim, clickTag, hand) {
  let s = encSpot(o.level, p, 3, 6)
  if (!s) return false
  o.x = s.x; o.y = s.y; o.z = s.z
  let dx = Number(p.x) - s.x, dz = Number(p.z) - s.z
  let yaw = Math.round(Math.atan2(-dx, dz) * 180 / Math.PI)   // プレイヤーのほうを向く
  let npc = pkNpcSpawn(o.level, { name: name, skin: skin, slim: slim, x: s.x, y: s.y, z: s.z, yaw: yaw, tags: [ENC_TAG, ENC_TAG + '_' + o.id, clickTag], hand: hand })
  o.npcUuid = encRemember(o, npc)
  o.until = Date.now() + Number(ENC.npcLifeSec) * 1000
  encCmd(o, 'particle minecraft:end_rod ~ ~1 ~ 0.3 0.8 0.3 0.05 40')
  encCmd(o, 'playsound minecraft:block.amethyst_block.chime neutral @a[distance=..32] ~ ~ ~ 3 1')
  return true
}

ENC_START.sister = (o, p) => {
  let S = ENC.sisters, who = S.list[Math.floor(Math.random() * S.list.length)]
  o.sister = who
  if (!encNpcSpawn(o, p, '✨ ' + who.name, who.skin, who.slim, ENC_TAG + '_sister', null)) return false
  encTellNear(o, '§d✨ ' + S.group + 'の ' + who.name + ' が現れた！ 話しかけてみよう（' + Math.round(Number(ENC.npcLifeSec) / 60) + '分でいなくなる）')
  return true
}

ENC_START.shop = (o, p) => {
  let S = ENC.shop
  let pool = S.items.filter(it => o.area >= Number(it[0]))
  let kinds = Math.min(pool.length, dzRand(S.kinds))
  o.stock = []
  for (let k = 0; k < kinds; k++) {
    let total = 0
    pool.forEach(it => { total += Number(it[5]) })
    let r = Math.random() * total, pick = pool.length - 1
    for (let i = 0; i < pool.length; i++) { r -= Number(pool[i][5]); if (r < 0) { pick = i; break } }
    let it = pool.splice(pick, 1)[0]
    o.stock.push({ id: it[1], name: it[2], coin: it[3], price: Number(it[4]), sold: false })
  }
  if (o.stock.length === 0) return false
  if (!encNpcSpawn(o, p, '🎫 ' + S.name, S.skin, S.slim, ENC_TAG + '_shop', 'minecraft:paper')) return false
  encTellNear(o, '§a🎫 ' + S.name + ' が現れた！ 話しかけると品物が見られる（どれも1個きり・' + Math.round(Number(ENC.npcLifeSec) / 60) + '分でいなくなる）')
  return true
}

// ---- 運試し・鍛冶屋・わざマシンおじさん（2026-12-09）----
// どれも、1人につき1回だけ（o.done に名前を覚える）
function encNpcStart(o, p, C, clickTag, icon, hand, hint) {
  o.npcName = String(C.name)
  o.done = {}
  if (!encNpcSpawn(o, p, icon + ' ' + C.name, C.skin, C.slim, clickTag, hand)) return false
  encTellNear(o, '§d' + icon + ' ' + C.name + ' が現れた！ ' + hint + '（' + Math.round(Number(ENC.npcLifeSec) / 60) + '分でいなくなる）')
  return true
}
ENC_START.gamble = (o, p) => encNpcStart(o, p, ENC.gamble, ENC_TAG + '_gamble', '🎲', null, '話しかけて、右か左かを選ぼう')
ENC_START.smith = (o, p) => encNpcStart(o, p, ENC.smith, ENC_TAG + '_smith', '⚒', 'minecraft:iron_pickaxe', '直したい物を手に持って話しかけよう')
ENC_START.tmman = (o, p) => {
  // わざマシンを2つ用意する（世代はばらばら）
  o.tms = []
  for (let i = 0; i < 2; i++) {
    let tm = kjsTmTicketRoll(Math.floor(Math.random() * 9) + 1)
    if (!tm || tm.isEmpty()) return false
    o.tms.push(tm)
  }
  return encNpcStart(o, p, ENC.tmman, ENC_TAG + '_tmman', '💿', 'minecraft:music_disc_13', '話しかけると、わざマシンを1つくれる')
}
ENC_START.zakka = (o, p) => encNpcStart(o, p, ENC.zakka, ENC_TAG + '_zakka', '✿', 'kubejs:zakka_ball_clock', '話しかけると、飾りをランダムで1つ買える（' + (ENC_COIN_NAME[ENC.zakka.coin] || ENC.zakka.coin) + ' ' + ENC.zakka.price + '枚）')

// ==========================================
// その場で終わる遭遇（2026-12-09）
//   coinrain … コインの雨。まわりに鉄コイン（たまに金コイン）が降ってくる
//   ambush   … 伏兵。敵モブが 5〜8 体、いっきにまわりに湧く（低い確率でエリートがまじる）
//   pokemon  … ポケモンが近くに現れる。めずらしいのが出ることも、ハズレのことも（まれに色違い）
// ==========================================
// 起きた人の近くにいる人たち（起きた人は必ず入る）
function encNearOwner(o, p) {
  let list = encPlayersNear(o.level, Number(p.x), Number(p.y), Number(p.z), Number(ENC.nearRange))
  if (!list.some(q => String(q.username) === String(p.username))) list.push(p)
  return list
}

ENC_START.coinrain = (o, p) => {
  let R = ENC.coinrain
  let iron = dzRand(R.iron[o.area]), gold = dzRound(Number(R.gold[o.area]) || 0)
  if (iron + gold <= 0) return false
  let drop = (id) => {
    let ang = Math.random() * Math.PI * 2, d = Math.random() * Number(R.radius)
    let x = (Number(p.x) + Math.cos(ang) * d).toFixed(2), z = (Number(p.z) + Math.sin(ang) * d).toFixed(2), y = (Number(p.y) + 5 + Math.random() * 3).toFixed(2)
    o.level.server.runCommandSilent('execute in ' + o.dim + ' run summon minecraft:item ' + x + ' ' + y + ' ' + z + ' {Item:{id:"' + id + '",count:1},PickupDelay:20,Glowing:1b}')
  }
  for (let i = 0; i < iron; i++) drop('lightmanscurrency:coin_iron')
  for (let i = 0; i < gold; i++) drop('lightmanscurrency:coin_gold')
  encCmd(o, 'playsound minecraft:block.amethyst_block.resonate neutral @a[distance=..32] ~ ~ ~ 3 1.4')
  encCmd(o, 'particle minecraft:wax_on ~ ~4 ~ 3 2 3 0.1 80 force')
  encNearOwner(o, p).forEach(q => q.tell('§6🪙 コインの雨が降ってきた！ 消える前に拾おう（鉄コイン ' + iron + '枚' + (gold > 0 ? '・金コイン ' + gold + '枚' : '') + '）'))
  o.instant = true
  return true
}

// ---- 伏兵：敵モブが 5〜8 体、いっきにまわりに湧く ----
ENC_START.ambush = (o, p) => {
  let A = ENC.ambush, count = dzRand(A.count), chance = Number(A.eliteChance[o.area]) || 0
  let made = 0, elites = 0
  for (let i = 0; i < count; i++) {
    let s = encSpot(o.level, p, Number(A.dist[0]), Number(A.dist[1]))
    if (!s) continue
    // 遭遇のタグは付けない（付けると「持ち主のいない遭遇のモブ」として片づけられる）。ふつうの敵として残る
    let e = o.level.createEntity(A.mobs[Math.floor(Math.random() * A.mobs.length)])
    if (!e) continue
    e.setPosition(s.x, s.y, s.z)
    e.spawn()
    if (Math.random() < chance) { try { if (dzMakeElite(e, Math.random() < 0.75 ? 0 : 1)) elites++ } catch (err) { } }
    try { e.setTarget(p) } catch (err) { }
    o.level.server.runCommandSilent('execute in ' + o.dim + ' run particle minecraft:large_smoke ' + s.x + ' ' + (s.y + 1) + ' ' + s.z + ' 0.3 0.8 0.3 0.02 25')
    made++
  }
  if (made === 0) return false
  encCmd(o, 'playsound minecraft:entity.ravager.roar hostile @a[distance=..32] ~ ~ ~ 2 0.8')
  encNearOwner(o, p).forEach(q => q.tell('§c👹 伏兵だ！ 敵が ' + made + '体、いっきに現れた！' + (elites > 0 ? ' §6（手ごわいのがまじっている）' : '')))
  o.instant = true
  return true
}

// ==========================================
// 小道具（金のたからウサギ・NPC の遭遇で使う）
// ==========================================
// 遭遇を起こした人を探す（その遭遇のワールドにいて、生きている時だけ）
function encOwnerOf(o) {
  let owner = null
  o.level.getPlayers().forEach(q => { if (String(q.username) === String(o.owner) && q.isAlive()) owner = q })
  return owner
}
// おまけのチケットを確率で渡す。渡したら名前を返す
function encBonusTicket(p, chance, tickets, reason) {
  if (!tickets || tickets.length === 0 || Math.random() >= (Number(chance) || 0)) return null
  let t = pkPickTicket(tickets)
  p.give(Item.of(t.id))
  p.tell('§d【' + reason + '】 おまけに [' + t.name + '] が出てきた！')
  return String(t.name)
}



// ---- ポケモンが近くに現れる（めずらしいのも、ハズレも）----
ENC_START.pokemon = (o, p) => {
  let P = ENC.pokemon
  let s = encSpot(o.level, p, Number(P.dist[0]), Number(P.dist[1]))
  if (!s) return false
  o.x = s.x; o.y = s.y; o.z = s.z
  // めずらしい方（rare）か、ハズレ（common）か
  let isRare = Math.random() < (Number(P.rareChance[o.area]) || 0)
  let pool = isRare ? P.rare : P.common
  let species = pool[Math.floor(Math.random() * pool.length)]
  let shiny = Math.random() < (Number(P.shiny[o.area]) || 0)
  let cap = Number(DZ.areas[o.area].pokeMax) || 30
  let lvl = Math.max(5, cap - Math.floor(Math.random() * (Number(P.lvlDown) + 1)))
  // Pixelmon のコマンドで出す（/pokespawn は、コマンドを打った場所とワールドに出す）。
  // 返ってくる数は当てにしない（成功でも 0 のことがあると、出たのに「失敗」扱いで何度も出してしまう）。ログにだけ残す
  let r = o.level.server.runCommandSilent('execute in ' + o.dim + ' positioned ' + s.x + ' ' + s.y + ' ' + s.z + ' run pokespawn ' + species + ' lvl:' + lvl + (shiny ? ' shiny' : ''))
  console.info('[encounters] ポケモンの遭遇（' + (isRare ? 'めずらしい' : 'ハズレ') + '）: ' + species + ' Lv' + lvl + (shiny ? ' 色違い' : '') + '（X:' + Math.floor(s.x) + ' Z:' + Math.floor(s.z) + ' / コマンドの結果 ' + r + '）')
  encCmd(o, 'particle minecraft:glow ~ ~1 ~ 0.6 0.8 0.6 0.05 60 force')
  encCmd(o, 'playsound minecraft:block.amethyst_block.chime neutral @a[distance=..32] ~ ~ ~ 3 0.7')
  encNearOwner(o, p).forEach(q => q.tell('§a🐾 ポケモンの気配がする！ §fめずらしいのか、そうでもないのか……見に行ってみよう §7（X:' + Math.floor(s.x) + ' Z:' + Math.floor(s.z) + ' のあたり）'))
  if (shiny) {
    encCmd(o, 'playsound minecraft:entity.firework_rocket.twinkle neutral @a[distance=..48] ~ ~ ~ 4 1.2')
    encNearOwner(o, p).forEach(q => q.tell('§e§l✨ しかも……色がちがう！？'))
  }
  o.instant = true
  return true
}

// ==========================================
// 遭遇をはじめる
// ==========================================
// このエリアで起きてよい種類か（minArea〜maxArea。maxArea がなければ上は無制限）
function encAllowed(ev, area) {
  if (area < Number(ev.minArea)) return false
  if (ev.maxArea !== undefined && ev.maxArea !== null && area > Number(ev.maxArea)) return false
  return true
}

function encStart(server, p, kind) {
  if (dzIsZone(p.level) && !dzIsResource(p.level)) return false   // ネザー・エンドの遭遇は、まだ作っていない
  let o = { id: ++ENC_SEQ, kind: kind, level: p.level, dim: String(p.level.dimension), area: Math.max(0, dzAreaOf(p)), owner: String(p.username), x: Number(p.x), y: Number(p.y), z: Number(p.z), until: 0, refs: {} }
  // 奥すぎるエリアには人（三姉妹・チケット屋）が来ない。コマンドで始める時も同じ
  let def = ENC.events.filter(ev => ev.id === kind)[0]
  if (def && def.maxArea !== undefined && def.maxArea !== null && o.area > Number(def.maxArea)) return false
  let ok = false
  try { ok = ENC_START[kind](o, p) } catch (e) { console.error('[encounters] ' + kind + ' を始められない: ' + e); try { encDiscardAll(o) } catch (e2) { } }
  // 失敗した時は、途中まで出したモブや NPC を残さない（残ると「話しかけても何も起きないチケット屋」になる）
  if (!ok) { try { p.level.server.runCommandSilent('execute in ' + o.dim + ' run kill @e[tag=' + ENC_TAG + '_' + o.id + ']') } catch (e3) { } }
  if (ok) ENC_ACTIVE.push(o)
  return ok
}

function encPickKind(area) {
  let list = ENC.events.filter(ev => encAllowed(ev, area) && Number(ev.weight) > 0), total = 0
  list.forEach(ev => { total += Number(ev.weight) })
  if (total <= 0) return null
  let r = Math.random() * total
  for (let i = 0; i < list.length; i++) { r -= Number(list[i].weight); if (r < 0) return list[i].id }
  return list[list.length - 1].id
}

// ==========================================
// 毎秒の見回り
// ==========================================
function encFinishWaves(o, cfg, isRift) {
  let winners = encPlayersNear(o.level, o.x, o.y, o.z, Number(ENC.nearRange))
  // 報酬は、遭遇が起きた人と、その人と同じパーティの人だけ（襲撃も裂け目も同じ）
  //   ・起きた人：遭遇の近く（nearRange）にいればもらえる
  //   ・パーティの人：起きた人から「パーティの範囲」（モブ討伐と同じ。coin_drops.json の partyRange）にいればもらえる
  let got = {}, owner = null
  winners.forEach(p => { if (String(p.username) === String(o.owner)) owner = p })
  let list = owner ? [owner].concat(pkPartyNear(owner)) : []
  list.forEach(p => { got[String(p.username)] = true })
  let others = winners.filter(p => !got[String(p.username)])
  if (isRift) {
    encCmd(o, 'playsound minecraft:block.beacon.deactivate neutral @a[distance=..48] ~ ~ ~ 3 0.8')
    encTellNear(o, '§5🌀 裂け目が閉じた！')
    others.forEach(p => p.tell('§7（この裂け目の報酬は、' + o.owner + ' さんと、そのパーティの分だけ）'))
    list.forEach(p => {
      encReward(p, null, cfg.gold[o.area], cfg.relic[o.area], '異界の裂け目')
      if (Math.random() < Number(cfg.bonus[o.area] || 0)) { let t = pkPickTicket(cfg.bonusTickets); p.give(Item.of(t.id)); p.tell('§d【異界の裂け目】 おまけに [' + t.name + '] が出てきた！') }
      if (Math.random() < Number(cfg.rare[o.area] || 0)) {
        let t = pkPickTicket(cfg.rareTickets); p.give(Item.of(t.id))
        broadcastAnnouncement(o.level.server, null, '【🌀異界の裂け目】 ' + getPlayerName(p) + ' さんが裂け目の報酬で [' + t.name + '] を手に入れた！')
      }
      kjsTitleCount(p, 'rifts', 1)
      p.playSound('minecraft:ui.toast.challenge_complete')
    })
  } else {
    encTellNear(o, '§a⚔ 敵の群れを倒しきった！')
    list.forEach(p => { encReward(p, cfg.iron[o.area], cfg.gold[o.area], cfg.relic[o.area], '襲撃を撃退'); p.playSound('minecraft:entity.player.levelup') })
    others.forEach(p => p.tell('§7（この襲撃の報酬は、襲われた ' + o.owner + ' さんと、そのパーティの分だけ）'))
  }
  encRemove(o)
}

function encTickOne(o, now) {
  let kind = o.kind
  if (o.instant) { encRemove(o); return }             // その場で終わる遭遇（加護・コインの雨など）
  if (kind === 'chest' || kind === 'goldchest') {
    if (now >= o.until) { encDiscardAll(o); encTellNear(o, '§7' + (o.cfg || ENC.chest).name + ' に逃げられた……'); encRemove(o) }
    else {
      let e = encEntity(o, o.uuids[0])
      if (e) { o.x = Number(e.x); o.y = Number(e.y); o.z = Number(e.z) }
    }
    return
  }
  if (kind === 'star') {
    if (now >= o.until) { encRemove(o); return }
    encCmd(o, 'particle minecraft:end_rod ~ ~3 ~ 0.15 3 0.15 0.01 12 force')
    return
  }
  if (kind === 'raid' || kind === 'rift') {
    let cfg = kind === 'raid' ? ENC.raid : ENC.rift, isRift = kind === 'rift'
    if (isRift) encCmd(o, 'particle minecraft:reverse_portal ~ ~1.5 ~ 0.4 1 0.4 0.05 25 force')
    if (encPlayersNear(o.level, o.x, o.y, o.z, Number(ENC.leaveRange)).length === 0) {
      encDiscardAll(o)
      if (isRift) encTellNear(o, '§7裂け目は閉じてしまった……（失敗）', Number(ENC.leaveRange) * 3)
      encRemove(o); return
    }
    if (isRift && o.phase === 'rest') {
      if (now < o.restUntil) return
      o.wave++; o.phase = 'fight'
      encSpawnWave(o, cfg)
      encCmd(o, 'playsound minecraft:entity.enderman.scream hostile @a[distance=..48] ~ ~ ~ 2 0.6')
      encTellNear(o, '§5🌀 第' + o.wave + '波が来た！')
      return
    }
    if (encAliveCount(o) === 0) {
      if (isRift && o.wave < Number(cfg.waves)) {
        o.phase = 'rest'; o.restUntil = now + Number(cfg.restSec) * 1000
        encTellNear(o, '§d🌀 第' + o.wave + '波をしのいだ！ ' + cfg.restSec + '秒後に次が来る……')
      } else encFinishWaves(o, cfg, isRift)
      return
    }
    if (now >= o.waveUntil) {
      encDiscardAll(o)
      encTellNear(o, isRift ? '§7時間切れ。裂け目は閉じてしまった……（失敗）' : '§7敵の群れは去っていった……')
      encRemove(o)
    }
    return
  }
  // NPC
  if (now >= o.until || (kind === 'shop' && o.stock.every(s => s.sold))) {
    encCmd(o, 'particle minecraft:poof ~ ~1 ~ 0.3 0.8 0.3 0.02 30')
    encDiscardAll(o)
    encTellNear(o, kind === 'shop' ? '§7' + ENC.shop.name + ' は去っていった。' : o.sister ? '§7' + o.sister.name + ' は夜空へ帰っていった。' : '§7' + (o.npcName || 'だれか') + ' は去っていった。')
    encRemove(o)
  }
}

let ENC_TICK = 0
let ENC_CLEANED = false
// e が、今起きている遭遇のものなら true
function encIsActiveEntity(e) {
  let tags = e.getTags()
  for (let i = 0; i < ENC_ACTIVE.length; i++) { if (tags.contains(ENC_TAG + '_' + ENC_ACTIVE[i].id)) return true }
  return false
}
function encSweepOrphans(server) {
  DZ.dims.forEach(dim => {
    let level = server.getLevel(dim)
    if (!level) return
    let gone = []
    level.getEntities().forEach(e => { if (e.getTags().contains(ENC_TAG) && !e.isPlayer() && !encIsActiveEntity(e)) gone.push(e) })
    gone.forEach(e => e.discard())
    if (gone.length > 0) console.info('[encounters] 持ち主のいない遭遇のモブ・NPC ' + gone.length + ' 体を片づけた（' + dim + '）')
  })
}
ServerEvents.tick(event => {
  if (++ENC_TICK % 20 != 5) return
  if (!ENC.enabled) return
  let server = event.server, now = Date.now()
  // 起動・/reload の直後に1回：前の遭遇で残ったモブや NPC を消す
  if (!ENC_CLEANED) {
    ENC_CLEANED = true
    DZ.dims.forEach(dim => { if (server.getLevel(dim)) server.runCommandSilent('execute in ' + dim + ' run kill @e[tag=' + ENC_TAG + ']') })
  }
  // 30秒ごと：どの遭遇のものでもなくなったモブや NPC（始めるのに失敗した時の残りなど）を片づける
  if (ENC_TICK % 600 == 5) { try { encSweepOrphans(server) } catch (eSw) { console.warn('[encounters] 残りものの片づけに失敗: ' + eSw) } }
  // 起きている遭遇を進める
  for (let i = ENC_ACTIVE.length - 1; i >= 0; i--) {
    let o = ENC_ACTIVE[i]
    try { encTickOne(o, now) } catch (e) { console.error('[encounters] ' + o.kind + ' の見回りに失敗: ' + e); try { encDiscardAll(o) } catch (e2) { } encRemove(o) }
  }
  // 新しい遭遇
  server.players.forEach(p => {
    try {
      let area = dzIsResource(p.level) ? dzAreaOf(p) : -1
      if (area < Number(ENC.minArea) || p.isSpectator() || !p.isAlive()) return
      let key = String(p.uuid)
      if (ENC_NEXT[key] === undefined) { ENC_NEXT[key] = encNextInterval(); ENC_TIMER[key] = 0 }
      ENC_TIMER[key]++
      if (ENC_TIMER[key] < ENC_NEXT[key]) return
      // 近くでもう何か起きているなら、1分待つ
      let busy = ENC_ACTIVE.some(o => o.dim === String(p.level.dimension) && Math.abs(o.x - Number(p.x)) < 64 && Math.abs(o.z - Number(p.z)) < 64)
      if (busy) { ENC_TIMER[key] = ENC_NEXT[key] - 60; return }
      let kind = encPickKind(area)
      let ok = kind ? encStart(server, p, kind) : false
      ENC_TIMER[key] = ok ? 0 : ENC_NEXT[key] - 60     // 場所が悪くて出せなかったら、1分後にもう一度
      if (ok) ENC_NEXT[key] = encNextInterval()
    } catch (e) { console.error('[encounters] 抽選に失敗: ' + e) }
  })
})

PlayerEvents.loggedOut(event => { let k = String(event.player.uuid); delete ENC_TIMER[k]; delete ENC_NEXT[k] })

// ==========================================
// たからウサギを倒した時
// ==========================================
EntityEvents.death(event => {
  let e = event.entity
  if (!e || !e.tags.contains(ENC_TAG + '_chest')) return
  let uuid = String(grEntUuid(e)), o = null
  for (let i = 0; i < ENC_ACTIVE.length; i++) { if ((ENC_ACTIVE[i].kind === 'chest' || ENC_ACTIVE[i].kind === 'goldchest') && ENC_ACTIVE[i].uuids[0] === uuid) o = ENC_ACTIVE[i] }
  if (!o) return
  encRemove(o)
  let src = event.source ? event.source.actual : null, killer = null
  if (src && src.isPlayer()) killer = src
  else if (src && src.owner && src.owner.isPlayer()) killer = src.owner
  if (!killer) return
  let C = o.cfg || ENC.chest
  try {
    encReward(killer, C.iron[o.area], C.gold[o.area], C.relic[o.area], C.name)
    if (o.kind === 'goldchest') {
      let ticket = encBonusTicket(killer, C.ticket[o.area], C.tickets, C.name)
      broadcastAnnouncement(event.server, null, '【💰' + C.name + '】 ' + getPlayerName(killer) + ' さんが ' + C.name + ' をつかまえた！' + (ticket ? ' [' + ticket + '] を手に入れた！' : ''))
    }
    kjsTitleCount(killer, 'enc_chest', 1)
    killer.playSound('minecraft:entity.player.levelup')
  } catch (err) { console.error('[encounters] たからウサギの報酬に失敗: ' + err) }
})

// 再起動などで残った、遭遇のエンティティを消す（チャンクが読み込まれた時）
EntityEvents.spawned(event => {
  let e = event.entity
  if (!e || !e.tags.contains(ENC_TAG)) return
  let tags = e.tags
  for (let i = 0; i < ENC_ACTIVE.length; i++) { if (tags.contains(ENC_TAG + '_' + ENC_ACTIVE[i].id)) return }
  event.server.scheduleInTicks(1, () => { try { e.discard() } catch (err) { } })
})

// ==========================================
// 星降り三姉妹
// ==========================================
function encFindByNpc(npc) {
  let uuid = String(grEntUuid(npc))
  for (let i = 0; i < ENC_ACTIVE.length; i++) { if (ENC_ACTIVE[i].npcUuid === uuid) return ENC_ACTIVE[i] }
  return null
}

PK_NPC_CLICK[ENC_TAG + '_sister'] = (server, player, npc) => {
  let o = encFindByNpc(npc)
  if (!o) { encNpcGone(player, npc, ENC.sisters.group); return }
  let who = o.sister, S = ENC.sisters, key = 'sis_' + who.id + '_date'
  if (player.persistentData.getString(key) === getTokyoDate()) { pkNpcSay(player, who.name, S.talkDone); return }
  player.persistentData.putString(key, getTokyoDate())
  pkNpcSay(player, who.name, who.talk)
  player.playSound('minecraft:block.note_block.chime')
  giveMysteryGift(player, who.name, server)
  kjsTitleCount(player, 'gifts', 1)
  // 🏆 称号：三姉妹の全員からもらった
  kjsTitleFlag(player, 'sis_' + who.id)
  if (S.list.every(s => kjsTitleHasFlag(player, 'sis_' + s.id))) kjsTitleFlag(player, 'sisters_all')
}

// ==========================================
// チケット屋
// ==========================================
let ENC_MONEY = null
// コインで支払う（LMC の財布と手持ちの両方から。おつりも出る）。払えたら true
function encPay(player, coinId, count) {
  if (ENC_MONEY === null) {
    try {
      ENC_MONEY = {
        api: Java.loadClass('io.github.lightman314.lightmanscurrency.api.money.MoneyAPI'),
        coin: Java.loadClass('io.github.lightman314.lightmanscurrency.api.money.value.builtin.CoinValue')
      }
    } catch (e) { ENC_MONEY = false; console.warn('[encounters] LMC の支払いの仕組みが使えない（手持ちのコインだけで払う）: ' + e) }
  }
  if (ENC_MONEY) {
    try {
      let handler = ENC_MONEY.api.getApi().GetPlayersMoneyHandler(player)
      let value = ENC_MONEY.coin.fromItemOrValue(Item.of(coinId).getItem(), count, 0)
      // 財布で払えれば払う。財布で足りない時は、手持ちのコインで払う（財布はインベントリのコインを数えないことがある・2026-12-09）
      if (handler.extractMoney(value, true).isEmpty()) {
        handler.extractMoney(value, false)
        return true
      }
    } catch (e) { console.warn('[encounters] LMC での支払いに失敗（手持ちのコインで払う）: ' + e) }
  }
  // 予備：手持ちの、そのコインだけで払う
  let inv = player.inventory, have = 0
  for (let i = 0; i < inv.getContainerSize(); i++) { let s = inv.getItem(i); if (String(s.id) === coinId) have += Number(s.count) }
  if (have < count) return false
  let left = count
  for (let i = 0; i < inv.getContainerSize() && left > 0; i++) {
    let s = inv.getItem(i)
    if (String(s.id) !== coinId) continue
    let n = Math.min(left, Number(s.count)); s.shrink(n); left -= n
  }
  return true
}

function encShopShow(player, o) {
  pkNpcSay(player, ENC.shop.name, ENC.shop.talk)
  for (let i = 0; i < o.stock.length; i++) {
    let s = o.stock[i], price = (ENC_COIN_NAME[s.coin] || s.coin) + ' ' + s.price + '枚'
    if (s.sold) { player.tell(Text.of('  ・' + s.name + '（' + price + '）… 売り切れ').darkGray()); continue }
    player.server.runCommandSilent('tellraw ' + player.username + ' ["",{"text":"  ・' + kjsJsonEsc(s.name) + '","color":"aqua"},{"text":"（' + kjsJsonEsc(price) + '） ","color":"yellow"},' +
      '{"text":"［買う］","color":"green","bold":true,"clickEvent":{"action":"run_command","value":"/ticketshop buy ' + o.id + ' ' + i + '"},"hoverEvent":{"action":"show_text","contents":"' + kjsJsonEsc(s.name + ' を ' + price + ' で買う') + '"}}]')
  }
}

// 遭遇が見つからない NPC（始めるのに失敗した時の残りなど）に話しかけた時
function encNpcGone(player, npc, name) {
  player.tell('§7' + name + ' はもう帰るところのようだ……')
  console.warn('[encounters] 遭遇の記録がない NPC を片づけた: ' + name + '（話しかけた人 ' + player.username + '）')
  try { npc.discard() } catch (e) { }
}
PK_NPC_CLICK[ENC_TAG + '_shop'] = (server, player, npc) => {
  let o = encFindByNpc(npc)
  if (o) encShopShow(player, o)
  else encNpcGone(player, npc, ENC.shop.name)
}

// ==========================================
// 運試し・鍛冶屋・わざマシンおじさん
// ==========================================
// チャットに、押せるボタンを2つ出す
function encTwoButtons(player, o, labelA, labelB, hover) {
  let btn = (label, i) => '{"text":"［' + kjsJsonEsc(label) + '］","color":"green","bold":true,"clickEvent":{"action":"run_command","value":"/encnpc pick ' + o.id + ' ' + i + '"},"hoverEvent":{"action":"show_text","contents":"' + kjsJsonEsc(hover) + '"}}'
  player.server.runCommandSilent('tellraw ' + player.username + ' ["",{"text":"  "},' + btn(labelA, 0) + ',{"text":"   "},' + btn(labelB, 1) + ']')
}

// 🎲 運試し：右か左か。当たりなら未鑑定の遺物
PK_NPC_CLICK[ENC_TAG + '_gamble'] = (server, player, npc) => {
  let o = encFindByNpc(npc), G = ENC.gamble
  if (!o) { encNpcGone(player, npc, G.name); return }
  if (o.done[String(player.username)]) { pkNpcSay(player, G.name, G.talkDone); return }
  pkNpcSay(player, G.name, G.talk)
  encTwoButtons(player, o, '左の箱', '右の箱', 'どちらか一方が当たり')
}
// ⚒ 鍛冶屋：手に持っている物の耐久を戻す
PK_NPC_CLICK[ENC_TAG + '_smith'] = (server, player, npc) => {
  let o = encFindByNpc(npc), S = ENC.smith
  if (!o) { encNpcGone(player, npc, S.name); return }
  if (o.done[String(player.username)]) { pkNpcSay(player, S.name, S.talkDone); return }
  let held = player.mainHandItem
  if (!held || held.isEmpty() || !held.isDamageableItem()) { pkNpcSay(player, S.name, S.talkNoItem); return }
  let max = Number(held.getMaxDamage()), cur = Number(held.getDamageValue())
  if (cur <= 0) { pkNpcSay(player, S.name, S.talkFull); return }
  let nd = Math.max(0, cur - Math.ceil(max * Number(S.ratio)))
  held.setDamageValue(nd)
  o.done[String(player.username)] = true
  pkNpcSay(player, S.name, S.talk)
  player.tell('§a⚒ 手に持っている物の耐久が ' + (cur - nd) + ' 戻った！（最大耐久の ' + Math.round(Number(S.ratio) * 100) + '%）')
  server.runCommandSilent('execute as ' + player.username + ' at @s run playsound minecraft:block.anvil.use neutral @a[distance=..16] ~ ~ ~ 1 1.2')
}
// 💿 わざマシンおじさん：2つのうち、好きなほうをくれる
PK_NPC_CLICK[ENC_TAG + '_tmman'] = (server, player, npc) => {
  let o = encFindByNpc(npc), T = ENC.tmman
  if (!o) { encNpcGone(player, npc, T.name); return }
  if (o.done[String(player.username)]) { pkNpcSay(player, T.name, T.talkDone); return }
  pkNpcSay(player, T.name, T.talk)
  // 技名はクライアント側で翻訳されるので、アイテム名(Component)をそのまま付ける
  for (let i = 0; i < o.tms.length; i++) {
    try { player.tell(Text.yellow('  ' + (i === 0 ? '①' : '②') + ' ').append(o.tms[i].hoverName)) }
    catch (e) { player.tell('§e  ' + (i === 0 ? '①' : '②') + ' わざマシン') }
  }
  encTwoButtons(player, o, '①をもらう', '②をもらう', '好きなほうを1つもらえる')
}

// ✿ 旅の雑貨屋：コインを払うと、飾りをランダムで1つ（2026-12-09）
PK_NPC_CLICK[ENC_TAG + '_zakka'] = (server, player, npc) => {
  let o = encFindByNpc(npc), Z = ENC.zakka
  if (!o) { encNpcGone(player, npc, Z.name); return }
  if (o.done[String(player.username)]) { pkNpcSay(player, Z.name, Z.talkDone); return }
  pkNpcSay(player, Z.name, Z.talk)
  let price = (ENC_COIN_NAME[Z.coin] || Z.coin) + ' ' + Z.price + '枚'
  player.server.runCommandSilent('tellraw ' + player.username + ' ["",{"text":"  "},{"text":"［飾りを1つ買う（' + kjsJsonEsc(price) + '）］","color":"green","bold":true,"clickEvent":{"action":"run_command","value":"/encnpc pick ' + o.id + ' 0"},"hoverEvent":{"action":"show_text","contents":"' + kjsJsonEsc('全' + Z.items.length + '種のどれかが出る') + '"}}]')
}
// 雑貨屋で買った時。出やすさで1つ選ぶ
function encZakkaBuy(server, player, o, C) {
  let name = String(player.username)
  if (!encPay(player, C.coin, Number(C.price))) { pkNpcSay(player, C.name, C.talkPoor); return 0 }
  o.done[name] = true
  let total = 0
  C.items.forEach(it => { total += Number(it[2]) })
  let r = Math.random() * total, pick = C.items[C.items.length - 1]
  for (let i = 0; i < C.items.length; i++) { r -= Number(C.items[i][2]); if (r < 0) { pick = C.items[i]; break } }
  player.give(Item.of(pick[0]))
  pkNpcSay(player, C.name, C.talkBuy)
  player.tell('§a✿ [' + pick[1] + '] を手に入れた！')
  player.playSound('minecraft:entity.villager.yes')
  player.playSound('minecraft:entity.item.pickup')
  return 1
}

// チャットのボタンを押した時（/encnpc pick <番号> <0か1>）
function encNpcPick(server, player, encId, index) {
  let o = null
  for (let i = 0; i < ENC_ACTIVE.length; i++) { if (ENC_ACTIVE[i].id === encId && (ENC_ACTIVE[i].kind === 'gamble' || ENC_ACTIVE[i].kind === 'tmman' || ENC_ACTIVE[i].kind === 'zakka')) o = ENC_ACTIVE[i] }
  if (!o) { player.tell('§7もう、いなくなってしまった。'); return 0 }
  let C = o.kind === 'gamble' ? ENC.gamble : o.kind === 'zakka' ? ENC.zakka : ENC.tmman, name = String(player.username)
  let dx = Number(player.x) - o.x, dz = Number(player.z) - o.z
  if (String(player.level.dimension) !== o.dim || dx * dx + dz * dz > Number(C.range) * Number(C.range)) { player.tell('§7' + C.name + ' から離れすぎている。'); return 0 }
  if (o.done[name]) { pkNpcSay(player, C.name, C.talkDone); return 0 }
  if (o.kind === 'zakka') return encZakkaBuy(server, player, o, C)   // 払えた時だけ「買った」にする
  o.done[name] = true
  if (o.kind === 'gamble') {
    // 当たりは、選んだ後で決める（左右どちらも半々）
    let win = Math.random() < Number(C.winChance)
    let side = index === 0 ? '左' : '右', other = index === 0 ? '右' : '左'
    if (win) {
      pkNpcSay(player, C.name, C.talkWin)
      player.tell('§6🎲 ' + side + 'の箱は……当たり！')
      relicGive(player, Math.max(1, dzRound(Number(C.relic[o.area]) || 1)), '運試し')
      player.playSound('minecraft:entity.player.levelup')
    } else {
      pkNpcSay(player, C.name, C.talkLose)
      player.tell('§7🎲 ' + side + 'の箱は……からっぽ。当たりは' + other + 'だった。')
      player.playSound('minecraft:block.dispenser.fail')
    }
    return 1
  }
  let tm = o.tms[index]
  if (!tm) return 0
  player.give(tm.copy())
  pkNpcSay(player, C.name, C.talkGive)
  try { player.tell(Text.aqua('【わざマシンおじさん】 ').append(tm.hoverName).append(Text.white(' を手に入れた！'))) }
  catch (e) { player.tell('§b【わざマシンおじさん】 §fわざマシンを手に入れた！') }
  player.playSound('minecraft:entity.player.levelup')
  return 1
}

function encShopBuy(server, player, encId, index) {
  let o = null
  for (let i = 0; i < ENC_ACTIVE.length; i++) { if (ENC_ACTIVE[i].kind === 'shop' && ENC_ACTIVE[i].id === encId) o = ENC_ACTIVE[i] }
  let S = ENC.shop
  if (!o) { player.tell('§c' + S.name + ' はもういない'); return 0 }
  let dx = Number(player.x) - o.x, dy = Number(player.y) - o.y, dz = Number(player.z) - o.z
  if (String(player.level.dimension) !== o.dim || dx * dx + dy * dy + dz * dz > Number(S.buyRange) * Number(S.buyRange)) { player.tell('§c' + S.name + ' の近くで買ってね'); return 0 }
  let s = o.stock[index]
  if (!s) return 0
  if (s.sold) { pkNpcSay(player, S.name, 'すまんな、それはもう売れてしまった。'); return 0 }
  if (!encPay(player, s.coin, s.price)) { pkNpcSay(player, S.name, (ENC_COIN_NAME[s.coin] || s.coin) + 'が ' + s.price + '枚いるぞ。足りないようだな。'); return 0 }
  s.sold = true
  let name = s.name
  if (s.id === '#tm_ticket') { let t = pkPickTicket([['#tm_ticket', '', 1]]); player.give(Item.of(t.id)); name = t.name }
  else player.give(Item.of(s.id))
  pkNpcSay(player, S.name, 'まいど。[' + name + '] だ。')
  player.playSound('minecraft:entity.villager.yes')
  encPlayersNear(o.level, o.x, o.y, o.z, Number(ENC.nearRange)).forEach(q => { if (String(q.uuid) !== String(player.uuid)) q.tell('§7' + player.username + ' さんが ' + S.name + ' から [' + s.name + '] を買った') })
  return 1
}

// ==========================================
// コマンド
// ==========================================
ServerEvents.commandRegistry(event => {
  const Commands = event.commands
  const IntArg = Java.loadClass('com.mojang.brigadier.arguments.IntegerArgumentType')
  const StrArg = Java.loadClass('com.mojang.brigadier.arguments.StringArgumentType')
  // だれでも使える（チャットの［買う］から）
  event.register(
    Commands.literal('ticketshop').then(Commands.literal('buy')
      .then(Commands.argument('id', IntArg.integer(0)).then(Commands.argument('index', IntArg.integer(0, 20)).executes(ctx => {
        let p = ctx.source.getPlayer()
        if (!p) return 0
        try { return encShopBuy(ctx.source.server, p, IntArg.getInteger(ctx, 'id'), IntArg.getInteger(ctx, 'index')) }
        catch (e) { console.error('[encounters] 購入に失敗: ' + e); p.tell('§c買えなかった（エラー）。管理者に知らせてね'); return 0 }
      }))))
  )
  // だれでも使える（運試し・わざマシンおじさんのチャットのボタンから）
  event.register(
    Commands.literal('encnpc').then(Commands.literal('pick')
      .then(Commands.argument('id', IntArg.integer(0)).then(Commands.argument('index', IntArg.integer(0, 1)).executes(ctx => {
        let p = ctx.source.getPlayer()
        if (!p) return 0
        try { return encNpcPick(ctx.source.server, p, IntArg.getInteger(ctx, 'id'), IntArg.getInteger(ctx, 'index')) }
        catch (e) { console.error('[encounters] NPC の選択に失敗: ' + e); p.tell('§c選べなかった（エラー）。管理者に知らせてね'); return 0 }
      }))))
  )
  event.register(
    Commands.literal('encounter').requires(s => s.hasPermission(2))
      .then(Commands.literal('start').then(Commands.argument('kind', StrArg.word()).executes(ctx => {
        let p = ctx.source.getPlayer(), kind = String(StrArg.getString(ctx, 'kind'))
        if (!p) return 0
        if (!ENC_START[kind]) { p.tell('§c種類: ' + Object.keys(ENC_START).join(' / ')); return 0 }
        let ok = encStart(ctx.source.server, p, kind)   // 試験用：どのワールドでも出せる（エリアは今いる場所。対象外ならエリア0扱い）
        p.tell(ok ? '§a[遭遇] ' + kind + ' を始めた（エリア' + Math.max(0, dzAreaOf(p)) + '扱い）' : '§c[遭遇] 始められなかった（場所が悪い、このエリアでは中身が0、またはこのエリアには出ない種類）')
        return ok ? 1 : 0
      })))
      .then(Commands.literal('list').executes(ctx => {
        let p = ctx.source.getPlayer()
        if (!p) return 0
        p.tell('§e[遭遇] 今 ' + ENC_ACTIVE.length + ' 件')
        ENC_ACTIVE.forEach(o => p.tell('§7 #' + o.id + ' ' + o.kind + ' エリア' + o.area + ' X:' + Math.floor(o.x) + ' Z:' + Math.floor(o.z) + '（' + o.owner + '）'))
        return 1
      }))
      .then(Commands.literal('clear').executes(ctx => {
        for (let i = ENC_ACTIVE.length - 1; i >= 0; i--) { try { encDiscardAll(ENC_ACTIVE[i]) } catch (e) { } }
        ENC_ACTIVE.length = 0
        if (ctx.source.getPlayer()) ctx.source.getPlayer().tell('§a[遭遇] 全部消した')
        return 1
      }))
  )
})

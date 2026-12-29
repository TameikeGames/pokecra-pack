// priority: 90
// ==========================================
// 🧍 NPC の共通部品（2026-12-08）
// 鑑定士・星降り三姉妹・チケット屋など、スクリプトで出す Pixelmon の NPC をまとめて扱う。
//   pkNpcSpawn(level, o)        … NPC を1人出す
//   PK_NPC_CLICK[タグ] = 関数   … そのタグの NPC を右クリックした時に呼ばれる (server, player, npc)
//   pkFixedRegister(key, …)     … 置き場所を覚えておく NPC（いなくなったら5秒ごとに置き直す）
// NPC を作る所は MOD「pokecra_core」の PokemonKit、GR_ で始まるクラスは 00_pixelmon_util.js
// ==========================================

const PkZone = Java.loadClass('com.tameikegames.pokecracore.zone.ZoneApi')
const PK_NPC_STATE = { spawning: false }   // spawning=今 pkNpcSpawn で NPC を出している最中
const PK_NPC_CLICK = {}
const PK_NPC_LAST_CLICK = {}
pkForgetOnLogout(PK_NPC_LAST_CLICK, false)
const PK_NPC_Slot = Java.loadClass('net.minecraft.world.entity.EquipmentSlot')

// o = { name, skin, slim, x, y, z, yaw, tags:[...], hand:'アイテムID'（なくてもよい） }
function pkNpcSpawn(level, o) {
  let npc = null
  // 設置中の印（危険度エリアの「奥のエリアには NPC を出さない」に消されないように。タグは出した後で付くため）
  PK_NPC_STATE.spawning = true
  PkZone.npcSpawning(true)
  try {
    npc = PkKit.npc(o.name, PkKit.look(o.skin, !!o.slim), true, o.x, o.y, o.z).buildAndSpawn(level)
  } finally { PK_NPC_STATE.spawning = false; PkZone.npcSpawning(false) }
  let tags = o.tags || []
  for (let i = 0; i < tags.length; i++) npc.addTag(tags[i])
  PkKit.settle(npc, o.yaw || 0)
  if (o.hand) npc.setItemSlot(PK_NPC_Slot.MAINHAND, Item.of(o.hand))
  return npc
}

// NPC のセリフ
function pkNpcSay(player, name, msg) {
  player.tell(Text.of('【' + name + '】 ').lightPurple().append(Text.of(msg).white()))
}

// あるタグが付いたエンティティを全部（そのワールドの読み込まれている範囲）
function pkTagged(level, tag) {
  let out = []
  level.getEntities().forEach(e => { if (e.getTags().contains(tag)) out.push(e) })
  return out
}

// Pixelmon の NPC は KubeJS の entityInteracted が来ないので、NeoForge のイベントを直接受ける
function pkNpcOnClick(event) {
  let target = event.getTarget()
  if (!target) return
  let tags = target.getTags(), key = null
  for (let k in PK_NPC_CLICK) { if (tags.contains(k)) { key = k; break } }
  if (key == null) return
  event.setCanceled(true)
  try { event.setCancellationResult(GR_InteractionResult.SUCCESS) } catch (e) { }
  let player = event.getEntity()
  if (!player || player.level.isClientSide()) return
  if (String(event.getHand()) != 'MAIN_HAND') return
  let name = String(player.username), now = Date.now()
  if (PK_NPC_LAST_CLICK[name] && now - PK_NPC_LAST_CLICK[name] < 300) return   // 同じクリックで2つイベントが来る
  PK_NPC_LAST_CLICK[name] = now
  PK_NPC_CLICK[key](player.server, player, target)
}
NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.PlayerInteractEvent$EntityInteractSpecific', event => {
  try { pkNpcOnClick(event) } catch (e) { console.error('[npc_util] 右クリック: ' + e) }
})
NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.PlayerInteractEvent$EntityInteract', event => {
  try { pkNpcOnClick(event) } catch (e) { console.error('[npc_util] 右クリック: ' + e) }
})

// ---- 置き場所を覚えておく NPC ----
// PK_FIXED[key] = { tag, make: function(server, pos) → pkNpcSpawn に渡す o（x,y,z,yaw,tags は自動で入る） }
// 置き場所は server.persistentData の 'npc_' + key（JSON 文字列）
const PK_FIXED = {}

function pkFixedRegister(key, tag, make) { PK_FIXED[key] = { tag: tag, make: make } }

function pkFixedLoad(server, key) {
  let raw = server.persistentData.getString('npc_' + key)
  if (!raw) return null
  try { return JSON.parse(String(raw)) } catch (e) { return null }
}

function pkFixedRespawn(server, key) {
  let f = PK_FIXED[key], pos = pkFixedLoad(server, key)
  if (!f || !pos) return
  let level = server.getLevel(pos.dim)
  if (!level) return
  pkTagged(level, f.tag).forEach(e => e.discard())
  let o = f.make(server, pos)
  o.x = pos.x + 0.5; o.y = pos.y; o.z = pos.z + 0.5; o.yaw = pos.yaw
  o.tags = [f.tag]
  pkNpcSpawn(level, o)
}

function pkFixedPlace(server, key, player, yaw) {
  let f = PK_FIXED[key], old = pkFixedLoad(server, key)
  if (old && server.getLevel(old.dim)) pkTagged(server.getLevel(old.dim), f.tag).forEach(e => e.discard())
  let pos = { dim: String(player.level.dimension), x: Math.floor(player.x), y: Math.floor(player.y), z: Math.floor(player.z), yaw: yaw }
  server.persistentData.putString('npc_' + key, JSON.stringify(pos))
  pkFixedRespawn(server, key)
}

function pkFixedRemove(server, key) {
  let f = PK_FIXED[key], pos = pkFixedLoad(server, key)
  if (pos && server.getLevel(pos.dim)) pkTagged(server.getLevel(pos.dim), f.tag).forEach(e => e.discard())
  server.persistentData.remove('npc_' + key)
}

// コマンドを打った人の向き
function pkYawOf(src, p) {
  let tries = [() => src.getRotation().y, () => src.rotation.y, () => p.yaw, () => p.getYHeadRot()]
  for (let i = 0; i < tries.length; i++) {
    try { let n = Number(tries[i]()); if (isFinite(n)) return Math.round(n) } catch (e) { }
  }
  return 0
}

// 5秒ごと：置き場所のチャンクが読み込まれていて、NPC がちょうど1人でなければ置き直す
let PK_FIXED_TICK = 0
ServerEvents.tick(event => {
  if (++PK_FIXED_TICK % 100 != 50) return
  let server = event.server
  for (let key in PK_FIXED) {
    try {
      let pos = pkFixedLoad(server, key)
      if (!pos) continue
      let level = server.getLevel(pos.dim)
      if (!level || !level.isLoaded(new GR_BlockPos(pos.x, pos.y, pos.z))) continue
      if (pkTagged(level, PK_FIXED[key].tag).length != 1) pkFixedRespawn(server, key)
    } catch (e) { console.error('[npc_util] 見回り(' + key + '): ' + e) }
  }
})

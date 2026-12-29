// ==========================================
// 🎁 ふしぎなおくりもの係（ショップに常駐する NPC）（2026-12-06）
// 通信機をメインハンドに持って話しかけると、1日1回だけ ふしぎなおくりもの と絆コインが届く。
// 称号の「おくりもの回数」には数える（「通信した相手の人数」には数えない）。NPC は右手に通信機を持っている。
// 一緒に通信する相手がいなくても、最低1日1回はできるようにするためのもの。
// 中身はプレイヤー同士の通信と同じ抽選（mystery_gift.js の giveMysteryGift）。
//
// 管理者コマンド:
//   /giftnpc place   … 今いる場所に置く（向いている方向を向く）
//   /giftnpc remove  … 消す
//   /giftnpc reset <プレイヤー名> … その人の今日の受取記録を消す（試験用）
// 置き場所は server.persistentData の giftnpc（JSON 文字列）。
// 5秒ごとに、置き場所のチャンクが読み込まれていれば NPC がちょうど1人いるか確かめて、いなければ置き直す。
// ==========================================

const GN = pkData('server/mystery_gift_npc', 'GN')
const GN_TAG = 'pk_gift_npc'
const GN_DAY_KEY = 'gift_npc_date'

function gnLoad(server) {
  let raw = server.persistentData.getString('giftnpc')
  if (!raw) return null
  try { return JSON.parse(String(raw)) } catch (e) { return null }
}
function gnTagged(level) {
  let out = []
  level.getEntities().forEach(e => { if (e.getTags().contains(GN_TAG)) out.push(e) })
  return out
}

// NPC を置き直す
function gnRespawn(server) {
  let pos = gnLoad(server)
  if (!pos) return
  let level = server.getLevel(pos.dim)
  if (!level) return
  gnTagged(level).forEach(e => e.discard())
  let npc = GR_NPC.builder()
    .name(Text.of('🎁 ' + GN.name))
    .renderingHandler(PkKit.look(GN.skin, !!GN.slim))
    .properties(GR_EntityProps.defaultProperties().makeInvulnerable().makeImmovable().withPushable(false))
    .position(pos.x + 0.5, pos.y, pos.z + 0.5)
    .noInteractions()
    .noTracking()
    .buildAndSpawn(level)
  npc.addTag(GN_TAG)
  let id = '@e[tag=' + GN_TAG + ',limit=1]'
  server.runCommandSilent('execute in ' + pos.dim + ' run data merge entity ' + id + ' {NoAI:1b,Invulnerable:1b,PersistenceRequired:1b,Silent:1b}')
  server.runCommandSilent('execute in ' + pos.dim + ' run tp ' + id + ' ' + (pos.x + 0.5) + ' ' + pos.y + ' ' + (pos.z + 0.5) + ' ' + pos.yaw + ' 0')
  // 右手に ふしぎな通信機 を持たせる（見た目だけ）
  try { npc.setItemSlot(GN_Slot.MAINHAND, Item.of(IR_ITEM)) } catch (e) { console.warn('[mystery_gift_npc] 通信機を持たせられない: ' + e) }
  server.runCommandSilent('execute in ' + pos.dim + ' run item replace entity ' + id + ' weapon.mainhand with ' + IR_ITEM)
}
const GN_Slot = Java.loadClass('net.minecraft.world.entity.EquipmentSlot')
// NPC のセリフ
function gnSay(player, msg) {
  player.tell(Text.of(`【${GN.name}】 `).lightPurple().append(Text.of(msg).white()))
}

// 話しかけた時
let GN_BUSY = {}        // 通信中のプレイヤー（3秒の間に重ねて話しかけても1回だけ）
let GN_LAST_CLICK = {}  // 同じクリックで2つのイベントが来るので、短時間の重複は無視する
pkForgetOnLogout(GN_LAST_CLICK, false)
function gnTalk(server, player) {
  let name = String(player.username)
  if (GN_BUSY[name]) return
  if (String(player.getMainHandItem().id) !== IR_ITEM) {
    gnSay(player, GN.talkNoItem)
    return
  }
  if (player.persistentData.getString(GN_DAY_KEY) === getTokyoDate()) {
    gnSay(player, GN.talkDone)
    return
  }
  GN_BUSY[name] = true
  let uuid = player.uuid
  player.tell(Text.of('【通信機】 通信しています……').aqua())
  player.playSound('minecraft:block.note_block.bit')
  server.scheduleInTicks(20, () => {
    let p = getOnlinePlayer(server, uuid)
    if (p) { p.tell(Text.of('【通信機】 通信しています…… ■').aqua()); p.playSound('minecraft:block.note_block.bit') }
  })
  server.scheduleInTicks(40, () => {
    let p = getOnlinePlayer(server, uuid)
    if (p) { p.tell(Text.of('【通信機】 通信しています…… ■■').aqua()); p.playSound('minecraft:block.note_block.bit') }
  })
  server.scheduleInTicks(60, () => {
    delete GN_BUSY[name]
    let p = getOnlinePlayer(server, uuid)
    if (!p) return
    // 3秒の間に日付が変わっていても、受け取っていなければ届ける
    if (p.persistentData.getString(GN_DAY_KEY) === getTokyoDate()) return
    p.persistentData.putString(GN_DAY_KEY, getTokyoDate())
    p.tell(Text.of('【通信機】 ピロリロリン♪ 通信が完了しました！').green())
    p.playSound('minecraft:block.note_block.chime')
    giveMysteryGift(p, GN.name, server)
    if (GN.countForTitles) kjsTitleCount(p, 'gifts', 1)
    if (GN.bondCoin > 0) {
      giveSafe(p, BOND_COIN, GN.bondCoin)
      p.tell(Text.of(`【ふしぎなおくりもの】 絆コイン ×${GN.bondCoin} をもらった！`).lightPurple())
    }
  })
}

// Pixelmon の NPC は KubeJS の entityInteracted が来ないので、NeoForge のイベントを直接受ける（ゴーストロードと同じ）
function gnOnClick(event) {
  let target = event.getTarget()
  if (!target || !target.getTags().contains(GN_TAG)) return
  event.setCanceled(true)
  try { event.setCancellationResult(GR_InteractionResult.SUCCESS) } catch (e) { }
  let player = event.getEntity()
  if (!player || player.level.isClientSide()) return
  if (String(event.getHand()) != 'MAIN_HAND') return
  let name = String(player.username), now = Date.now()
  if (GN_LAST_CLICK[name] && now - GN_LAST_CLICK[name] < 300) return
  GN_LAST_CLICK[name] = now
  gnTalk(player.server, player)
}
NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.PlayerInteractEvent$EntityInteractSpecific', event => {
  try { gnOnClick(event) } catch (e) { console.error('[mystery_gift_npc] 右クリック: ' + e) }
})
NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.PlayerInteractEvent$EntityInteract', event => {
  try { gnOnClick(event) } catch (e) { console.error('[mystery_gift_npc] 右クリック: ' + e) }
})

// 5秒ごと：NPC がちょうど1人いるか
let GN_TICK = 0
ServerEvents.tick(event => {
  if (++GN_TICK % 100 != 0) return
  try {
    let server = event.server, pos = gnLoad(server)
    if (!pos) return
    let level = server.getLevel(pos.dim)
    if (!level || !level.isLoaded(new GR_BlockPos(pos.x, pos.y, pos.z))) return
    if (gnTagged(level).length != 1) gnRespawn(server)
  } catch (e) { console.error('[mystery_gift_npc] 見回り: ' + e) }
})

ServerEvents.commandRegistry(event => {
  const Commands = event.commands
  const Arg = Java.loadClass('com.mojang.brigadier.arguments.StringArgumentType')
  let yawOf = (src, p) => {
    let tries = [() => src.getRotation().y, () => src.rotation.y, () => p.yaw, () => p.getYHeadRot()]
    for (let i = 0; i < tries.length; i++) {
      try { let n = Number(tries[i]()); if (isFinite(n)) return Math.round(n) } catch (e) { }
    }
    return 0
  }
  event.register(
    Commands.literal('giftnpc').requires(s => s.hasPermission(2))
      .then(Commands.literal('place').executes(ctx => {
        try {
          let p = ctx.source.getPlayer(), server = ctx.source.server
          if (!p) return 0
          // 前の場所の NPC を消してから置く
          let old = gnLoad(server)
          if (old && server.getLevel(old.dim)) gnTagged(server.getLevel(old.dim)).forEach(e => e.discard())
          let pos = { dim: String(p.level.dimension), x: Math.floor(p.x), y: Math.floor(p.y), z: Math.floor(p.z), yaw: yawOf(ctx.source, p) }
          server.persistentData.putString('giftnpc', JSON.stringify(pos))
          gnRespawn(server)
          p.tell('§a[ふしぎなおくりもの係] ここに置いた')
          return 1
        } catch (e) { console.error('[mystery_gift_npc] place: ' + e); if (ctx.source.getPlayer()) ctx.source.getPlayer().tell('§cエラー: ' + e); return 0 }
      }))
      .then(Commands.literal('remove').executes(ctx => {
        let server = ctx.source.server, pos = gnLoad(server)
        if (pos && server.getLevel(pos.dim)) gnTagged(server.getLevel(pos.dim)).forEach(e => e.discard())
        server.persistentData.remove('giftnpc')
        if (ctx.source.getPlayer()) ctx.source.getPlayer().tell('§a[ふしぎなおくりもの係] 消した')
        return 1
      }))
      .then(Commands.literal('reset').then(Commands.argument('player', Arg.word()).executes(ctx => {
        let t = ctx.source.server.getPlayerList().getPlayerByName(Arg.getString(ctx, 'player'))
        if (!t) return 0
        t.persistentData.remove(GN_DAY_KEY)
        if (ctx.source.getPlayer()) ctx.source.getPlayer().tell('§a[ふしぎなおくりもの係] ' + t.username + ' の今日の記録を消した')
        return 1
      })))
  )
})

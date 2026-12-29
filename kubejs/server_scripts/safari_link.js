// ==========================================
// 🌿 ポケクラダンジョン（MOD「pokecra_core」）と、このサーバーの仕組みをつなぐ（2026-12-26）
// ==========================================
// ・遊び方・記録・画面は MOD の側。調整値は config/pokecra/server/ の safari.json・safari_ranks.json・safari_evolved.json・safari_starter_gacha.json
// ・アイテムとブロックは startup_scripts/safari_registry.js
// ・ここでは、受付の人・称号の記録・もとのスクリプトの記録の引き継ぎだけを受け持つ
// ==========================================
const SafariApi = Java.loadClass('com.tameikegames.pokecracore.safari.Safari')
const SafariDesk = Java.loadClass('com.tameikegames.pokecracore.safari.SafariDesk')
const SafariVault = Java.loadClass('com.tameikegames.pokecracore.safari.SafariVault')

// ---- 受付の人 ----
PK_NPC_CLICK['safari_reception'] = (server, player, target) => { SafariDesk.open(player) }
pkFixedRegister('safari_reception', 'safari_reception', (server, pos) => {
  let r = pkData('server/safari', 'RECEPTION')
  return { name: r.name, skin: r.skin, slim: r.slim }
})
function safariDeskPlace(server) {
  let p = pkFixedLoad(server, 'safari_reception')
  if (p) SafariDesk.setReception(p.dim, p.x, p.y, p.z)
}
// /safarinpc … 受付の人を、いま立っている所に置く（管理者）
ServerEvents.commandRegistry(event => {
  event.register(event.commands.literal('safarinpc').requires(s => s.hasPermission(2)).executes(ctx => {
    let p = ctx.source.player
    if (!p) return 0
    pkFixedPlace(ctx.source.server, 'safari_reception', p, pkYawOf(ctx.source, p))
    safariDeskPlace(ctx.source.server)
    return 1
  }))
})

// ---- 称号の回数（titles.json の safari_〇〇） ----
NativeEvents.onEvent('com.tameikegames.pokecracore.safari.SafariCountEvent', event => {
  try { kjsTitleCount(event.getPlayer(), String(event.getKey()), 1) } catch (e) { console.error('[safari] 称号の記録: ' + e) }
})

// ---- もとの記録の引き継ぎ ----
// ランキング・掲示板の場所は、サーバーごとに1回だけ MOD へ写す。もとの記録は消さない
ServerEvents.loaded(event => {
  try {
    if (SafariApi.importRecords(event.server, String(event.server.persistentData))) console.info('[safari] もとの記録を引き継いだ')
    safariDeskPlace(event.server)
  } catch (e) { console.error('[safari] 記録の引き継ぎ: ' + e) }
})
// 切り替えの前に、中で切断したままの人の預かり物。MOD に渡すと、ログインの2秒後に返る
PlayerEvents.loggedIn(event => {
  let p = event.player, d = p.persistentData
  if (!d.contains('safari_stash') && !d.contains('safari_rec')) return
  try {
    if (d.contains('safari_stash') && !SafariVault.importOld(p, String(d))) return console.error('[safari] 預かり物を引き継げない: ' + p.username)
    d.remove('safari_stash'); d.remove('safari_rec')
    console.info('[safari] ' + p.username + ' の、もとの預かり物を引き継いだ')
  } catch (e) { console.error('[safari] 預かり物の引き継ぎ（' + p.username + '）: ' + e) }
})

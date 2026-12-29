// ==========================================
// 👻 ゴーストロード（MOD「pokecra_core」）と、このサーバーの仕組みをつなぐ
// ==========================================
// ・遊び方・記録・画面は MOD の側。調整値は config/pokecra/server/ghost_road.json と ghost_road_rules.json（champion_rules.json で上書き）
// ・ここでは、称号の記録と、もとのスクリプトの記録の引き継ぎだけを受け持つ
// ==========================================
const GrApi = Java.loadClass('com.tameikegames.pokecracore.ghost.GhostApi')

// 優勝の回数（titles.json の gr_champ_〇〇）
NativeEvents.onEvent('com.tameikegames.pokecracore.ghost.GhostRoadEvent', event => {
  try { kjsTitleCount(event.getPlayer(), String(event.getKey()), Number(event.getAmount())) } catch (e) { console.error('[ghost_road] 称号の記録: ' + e) }
})
// もとの記録（persistentData の ghostroad）を、1回だけ MOD へ写す。もとの記録は消さない（2026-12-24）
ServerEvents.loaded(event => {
  try { GrApi.importOld(event.server, event.server.persistentData.getString('ghostroad')) } catch (e) { console.error('[ghost_road] 記録の引き継ぎ: ' + e) }
})

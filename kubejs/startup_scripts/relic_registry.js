// ==========================================
// 🏺 未鑑定の遺物（2026-12-08）
// 資源ワールドの探索で手に入る。メインワールドのショップの鑑定士に見せると中身が決まる。
// 中身は server_scripts/relic.js と kubejs/config/pokecra/server/relic.json
// ==========================================
StartupEvents.registry('item', event => {
  event.create('unidentified_relic').displayName('未鑑定の遺物').rarity('uncommon')
    .tooltip('§7資源ワールドの探索で見つかる、土をかぶった古い品')
    .tooltip('§7ショップの鑑定士に見せると、中身が分かる')
  // エリア4でだけ、ごくまれに見つかる上位の遺物
  event.create('unidentified_treasure').displayName('未鑑定の秘宝').rarity('epic').glow(true)
    .tooltip('§7資源ワールドのいちばん奥でだけ、ごくまれに見つかる')
    .tooltip('§7ショップの鑑定士に見せると、中身が分かる')
})
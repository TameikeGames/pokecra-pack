// ==========================================
// 🪪 トレーナーカード（2026-12-06）
// 右クリックで自分のいろいろな記録（統計）を見るアイテム。中身は server_scripts/trainer_card.js
// ==========================================
StartupEvents.registry('item', event => {
  event.create('trainer_card').displayName('トレーナーカード').maxStackSize(1).rarity('uncommon')
    .tooltip('§7右クリック：自分の記録を見る')
    .tooltip('§7ほかの人に向けて右クリック：その人の記録を見る')
    .tooltip('§7しゃがんで右クリック：近くの人に自分のカードを見せる')
})

// ==========================================
// 🌿🏆 ダンジョントロフィー（ポケクラダンジョンの週間ランキング1位の賞品）
// ==========================================
// 銅 → （3個でショップ交換）→ 銀 → （3個でショップ交換）→ 金
// 見た目：assets/kubejs/models/block/trophies/dungeon_trophy_*_small.json（キーカードと門柱）
// 置くと正面（銘板）が置いた人の方を向く
// ==========================================
StartupEvents.registry('block', event => {
  const make = (id, name, rarity, lines, light) => {
    let b = event.create(id, 'cardinal')
      .displayName(name)
      .soundType('metal')
      .hardness(1.0)
      .resistance(6.0)
      .notSolid()
      .renderType('cutout')
      .box(2, 0, 2, 14, 16, 14, true)
      .item(item => {
        item.rarity(rarity)
        item.maxStackSize(16)
        lines.forEach(l => item.tooltip(l))
      })
    if (light > 0) b.lightLevel(light)
    return b
  }

  make('dungeon_trophy_copper', '銅のダンジョントロフィー', 'uncommon', [
    '§7ポケクラダンジョンの週間ランキングで1位になった証',
    '§e3個集めるとショップで「銀のダンジョントロフィー」と交換できる'
  ], 0)

  make('dungeon_trophy_silver', '銀のダンジョントロフィー', 'rare', [
    '§7何度もダンジョンの頂点に立った証',
    '§e3個集めるとショップで「金のダンジョントロフィー」と交換できる'
  ], 0)

  make('dungeon_trophy_gold', '金のダンジョントロフィー', 'epic', [
    '§6伝説のダンジョンマスターの証',
    '§7置くと金色に光る'
  ], 0.6)
})
// ==========================================
// ⛏🏆 採掘トロフィー（採掘場の週間ランキング1位の賞品）
// ==========================================
// 銅 → （3個でショップ交換）→ 銀 → （3個でショップ交換）→ 金
// 金の採掘トロフィーは 2×2×2 の大きさ。置いた場所が「左手前の角」になり、奥と右と上に広がる。
//   まわりの7マスには透明な当たり判定ブロック（dig_trophy_gold_part）を置く（server_scripts/dig_link.js）。
// 見た目：assets/kubejs/models/block/trophies/dig_trophy_*.json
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
      .item(item => {
        item.rarity(rarity)
        item.maxStackSize(16)
        lines.forEach(l => item.tooltip(l))
      })
    if (light > 0) b.lightLevel(light)
    return b
  }

  make('dig_trophy_copper', '銅の採掘トロフィー', 'uncommon', [
    '§7採掘場の週間ランキングで1位になった証',
    '§e3個集めるとショップで「銀の採掘トロフィー」と交換できる'
  ], 0).box(2, 0, 2, 14, 15, 14, true)

  make('dig_trophy_silver', '銀の採掘トロフィー', 'rare', [
    '§7何度も採掘場の頂点に立った証',
    '§e3個集めるとショップで「金の採掘トロフィー」と交換できる'
  ], 0).box(2, 0, 2, 14, 15, 14, true)

  make('dig_trophy_gold', '金の採掘トロフィー', 'epic', [
    '§6伝説の採掘王の証',
    '§e置くと 2×2×2 の大きさになる',
    '§7置いた場所が左手前の角。奥・右・上に空きが必要'
  ], 0.6).box(0, 0, 0, 16, 16, 16, true)

  // 金の採掘トロフィーの当たり判定（見えない）。壊すとトロフィーごと外れる
  event.create('dig_trophy_gold_part')
    .displayName('金の採掘トロフィー')
    .soundType('metal')
    .hardness(1.0)
    .resistance(6.0)
    .notSolid()
    .renderType('cutout')
    .noItem()
    .noDrops()
})

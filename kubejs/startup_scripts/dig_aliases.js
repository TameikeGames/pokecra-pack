// priority: 0
// 採掘場は 2026-12-24 に MOD「ランタンラッシュ」へ移した。それまでの名前（kubejs:dig_〇〇）の物を、MOD の物として読む
// （持ち物・チェスト・ショップ・置いてあるブロックが、そのまま新しい物に変わる）。金・銀・銅のトロフィーは dig_trophies.js のまま
const DigRegistries = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
const DigLocation = Java.loadClass('net.minecraft.resources.ResourceLocation')
const DIG_BLOCKS = ['stone', 'ore_1', 'ore_2', 'ore_3', 'ore_4', 'fuel', 'happening', 'key_ore', 'chest', 'chest_gold', 'gate', 'vendor']
const DIG_ALIASES = {
  dig_stone: 'stone', dig_ore_1: 'ore_1', dig_ore_2: 'ore_2', dig_ore_3: 'ore_3',
  dig_ore_4: 'ore_4', dig_fuel: 'fuel_ore', dig_happening: 'mystery_rock', dig_key_ore: 'key_rock',
  dig_chest: 'wood_chest', dig_chest_gold: 'gold_chest', dig_gate: 'gate', dig_vendor: 'counter',
  dig_pickaxe_1: 'pickaxe_1', dig_pickaxe_2: 'pickaxe_2', dig_pickaxe_3: 'pickaxe_3', dig_pickaxe_4: 'pickaxe_4',
  dig_pickaxe_5: 'pickaxe_5', dig_pickaxe_6: 'pickaxe_6', dig_pickaxe_7: 'pickaxe_7', dig_pickaxe_8: 'pickaxe_8',
  dig_pickaxe_9: 'pickaxe_9', dig_pickaxe_10: 'pickaxe_10', dig_lantern_1: 'lantern_1', dig_lantern_2: 'lantern_2',
  dig_lantern_3: 'lantern_3', dig_master_ticket: 'master_ticket', dig_key: 'vault_key', dig_permit_ticket: 'permit',
  dig_profile_card: 'profile_card'
}
Object.keys(DIG_ALIASES).forEach(old => {
  let from = DigLocation.parse('kubejs:' + old), to = DigLocation.parse('lantern_rush:' + DIG_ALIASES[old])
  DigRegistries.ITEM.addAlias(from, to)
  if (DIG_BLOCKS.indexOf(old.substring(4)) >= 0) DigRegistries.BLOCK.addAlias(from, to)
})

// MineVegas Casino (roulettecasino): restrict bets to casino chips only.
// The mod accepts items in #roulettecasino:bets, rejects #roulettecasino:not_bets first,
// and otherwise auto-accepts modded ingots/gems that have a storage block.
ServerEvents.tags('item', event => {
  const chips = [
    'kubejs:copper_casino_chip',
    'kubejs:iron_casino_chip',
    'kubejs:gold_casino_chip',
    'kubejs:emerald_casino_chip',
    'kubejs:diamond_casino_chip',
    'kubejs:netherite_casino_chip'
  ]

  event.removeAll('roulettecasino:bets')
  chips.forEach(c => event.add('roulettecasino:bets', c))

  // Block every ingot / gem / storage block / raw material so only chips remain.
  ;['#c:ingots', '#c:gems', '#c:storage_blocks', '#c:raw_materials', '#c:nuggets', '#c:dusts']
    .forEach(t => event.add('roulettecasino:not_bets', t))
})

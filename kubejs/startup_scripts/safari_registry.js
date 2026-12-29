// ==========================================
// 🌿 ポケクラダンジョンのアイテム・ブロック（2026-12-10）
// 中の動きは MOD「pokecra_core」、数字は config/pokecra/server/safari.json
// ==========================================

StartupEvents.registry('item', event => {
  // 入場券：受付の人に話しかけると使える
  event.create('safari_ticket').displayName('ダンジョン入場券').maxStackSize(64).rarity('uncommon')
    .tooltip('§7持ったままダンジョンの受付に話しかけると入場できる')
    .tooltip('§7中ではレンタルのポケモンだけで遊ぶ（手持ちは終わるまでPCで預かる）')
  // ダンジョンの中だけで使えるお金
  event.create('safari_coin').displayName('ダンジョンコイン').maxStackSize(99).rarity('uncommon')
    .tooltip('§7ポケクラダンジョンの行商人で使える')
    .tooltip('§7終わるとコインのまま持ち帰れる（2026-12-11）')
    .tooltip('§7クリア＝ぜんぶ ／ 帰る＝半分 ／ ゲームオーバー＝4分の1')
  // 宝箱の鍵
  event.create('safari_key').displayName('ダンジョンの宝箱の鍵').maxStackSize(16).rarity('rare')
    .tooltip('§7ポケクラダンジョンの宝箱を右クリックで開けられる（1本で1箱）')
    .tooltip('§8ダンジョンから出ると回収される')
  // キーカード：1フロアに1枚。持って出口に行くと、次のフロアへ進むか帰るかを選べる
  event.create('safari_floor_key').displayName('フロアのキーカード').maxStackSize(1).rarity('rare')
    .tooltip('§7このフロアの出口を開けられる')
  // 砂時計：右クリックで残り時間 +1分（中だけで使える）
  event.create('safari_timer').displayName('ダンジョンの砂時計').maxStackSize(16).rarity('uncommon')
    .tooltip('§7ポケクラダンジョンの中で右クリック → 残り時間 §a+1分')
    .tooltip('§8ダンジョンから出ると回収される')
})

// スターター帰還の印（2026-12-26）：中で使うと、帰る時にその子を連れて帰れる
StartupEvents.registry('item', event => {
  event.create('safari_takehome_charm').displayName('スターター帰還の印').maxStackSize(2).rarity('epic')
    .texture('minecraft:item/heart_of_the_sea')
    .tooltip('§7ダンジョンの中で右クリック → 持ち込んだ子を1匹選ぶ')
    .tooltip('§7クリアか帰還で、その子を連れて帰れる')
    .tooltip('§8ゲームオーバー・切断・外への持ち越しはできない')
})

StartupEvents.registry('block', event => {
  // ツボ：見た目は models/block/safari_pot.json（tools/gen_safari_props.ps1）。素手で1.5秒かけて割る（硬さ1.0 × 1.5 ＝ 1.5秒。2026-12-11）。中身は MOD の側
  event.create('safari_pot', 'cardinal').displayName('ダンジョンのツボ')
    .stoneSoundType().hardness(1.0).resistance(3600000).noDrops()
    .notSolid().renderType('cutout').box(3, 0, 3, 13, 15, 13, true).noItem()
  // 宝箱：鍵で開けるか、こじ開ける（残り時間が減る）
  // 見た目は models/block/safari_chest.json（tools/gen_safari_props.ps1）。向きはランダム
  event.create('safari_chest', 'cardinal').displayName('ダンジョンの宝箱')
    .woodSoundType().hardness(-1).resistance(3600000).noDrops().lightLevel(0.3).noItem()
    .notSolid().renderType('cutout').box(1, 0, 1, 15, 14, 15, true)
  // 回復の泉：右クリックで1回だけ手持ち全員を回復。見た目は models/block/safari_spring.json（tools/gen_relic_decor.ps1）
  event.create('safari_spring').displayName('回復の泉')
    .soundType('glass').hardness(-1).resistance(3600000).noDrops().lightLevel(1.0).noItem()
    .notSolid().renderType('translucent').box(1.5, 0, 1.5, 14.5, 15, 14.5, true)
  // 出口（次のフロアへ）。見た目は models/block/safari_exit.json
  event.create('safari_exit').displayName('ダンジョンの出口')
    .stoneSoundType().hardness(-1).resistance(3600000).noDrops().lightLevel(0.8).noItem()
    .notSolid().renderType('cutout').box(1, 0, 1, 15, 15, 15, true)
  // 帰還の扉（ボス部屋の手前。ここで帰るとクリア報酬なしで持ち帰り）。見た目は models/block/safari_return.json
  event.create('safari_return').displayName('帰還の扉')
    .soundType('metal').hardness(-1).resistance(3600000).noDrops().lightLevel(0.8).noItem()
    .notSolid().renderType('cutout').box(1, 0, 1, 15, 16, 15, true)
  // 草むら（原作風）。1＝ふつう・2＝深い・3＝あやしい。通り抜けられる。見た目は models/block/safari_grass_*.json
  ;[1, 2, 3].forEach(lv => {
    event.create('safari_grass_' + lv).displayName(['', 'ダンジョンの草むら', 'ダンジョンの深い草むら', 'ダンジョンのあやしい草むら'][lv])
      .soundType('grass').hardness(-1).resistance(3600000).noDrops().noCollision().notSolid().renderType('cutout')
      .box(0, 0, 0, 16, 14, 16, true).noItem()
  })
  // 壁・床（どちらも壊れない）。見た目は assets/kubejs/blockstates・models/block の safari_*.json
  event.create('safari_wall').displayName('ダンジョンの壁')
    .stoneSoundType().hardness(-1).resistance(3600000).noDrops().noItem()
  event.create('safari_floor').displayName('ダンジョンの床')
    .soundType('grass').hardness(-1).resistance(3600000).noDrops().noItem()
})

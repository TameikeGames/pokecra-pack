// ==========================================
// 🐠 水槽（2026-12-08）
// 釣った魚を入れてながめる飾り。S は1マス、L は横2マス（正面から見て右へのびる）。
// 大きい魚（kubejs/config/pokecra/server/fish_tank.json の bigOnlyL）と伝説の魚は L にしか入らない。
// 見た目は tools/gen_fish_tank.ps1 で作る。魚の出し入れ・泳ぐ動き・レシピは server_scripts/fish_tank.js
//   fish_tank_l_side ＝ L のとなりのマス（見えない当たり判定だけのブロック。アイテムはない）
// ==========================================
StartupEvents.registry('block', event => {
  event.create('fish_tank_s', 'cardinal')
    .displayName('水槽（S）')
    .soundType('glass')
    .hardness(0.6)
    .resistance(1200.0)   // 爆発で壊れて中の魚がなくならないように
    .notSolid()
    .renderType('translucent')
    .box(2, 0, 4, 14, 10, 12, true)
    .item(item => {
      item.tooltip('§7釣った魚を入れてながめる水槽')
      item.tooltip('§b魚を持って右クリック: 入れる ／ 素手で右クリック: 取り出す')
      item.tooltip('§b素手でしゃがんで右クリック: 中の魚と大きさを見る')
      item.tooltip('§8魚は1匹だけ。大きい魚は水槽（L）へ')
    })
  event.create('fish_tank_l', 'cardinal')
    .displayName('水槽（L）')
    .soundType('glass')
    .hardness(0.6)
    .resistance(1200.0)
    .notSolid()
    .renderType('translucent')
    .box(0, 0, 1, 16, 16, 15, true)
    .item(item => {
      item.tooltip('§7横2マスの大きな水槽。どの魚でも入る')
      item.tooltip('§b魚を持って右クリック: 入れる ／ 素手で右クリック: 取り出す')
      item.tooltip('§b素手でしゃがんで右クリック: 中の魚と大きさを見る')
      item.tooltip('§8魚は1匹だけ。置くと、正面から見て右のマスまで使う')
    })
  event.create('fish_tank_l_side', 'cardinal')
    .displayName('水槽（L）')
    .soundType('glass')
    .hardness(0.6)
    .resistance(1200.0)
    .notSolid()
    .renderType('translucent')
    .box(0, 0, 1, 16, 16, 15, true)
    .noItem()
    .noDrops()
})

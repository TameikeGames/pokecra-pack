// ==========================================
// 📮 投票箱・開票箱（2026-12-23）
// 投票箱：右クリックで意見を送れる ／ 開票箱：右クリックで結果を見る（管理者は届いた意見を読んで選ぶ）
// 中身の動きは server_scripts/idea_box.js、見た目は tools/gen_idea_boxes.ps1 で作る
// ロビーに置く物なので、サバイバルでは壊せない（クリエイティブで壊す）。管理者は /ideabox box で受け取る
// ==========================================
StartupEvents.registry('block', event => {
  event.create('idea_vote_box', 'cardinal').displayName('投票箱')
    .woodSoundType().hardness(-1).resistance(3600000).noDrops()
    .notSolid().renderType('cutout')
    .box(1.5, 0, 2.5, 14.5, 12, 13.5, true)
    .item(item => { item.tooltip('§7右クリックで、サーバーへの意見や要望を送れる') })

  event.create('idea_open_box', 'cardinal').displayName('開票箱')
    .woodSoundType().hardness(-1).resistance(3600000).noDrops()
    .notSolid().renderType('cutout')
    .box(1.5, 0, 2.5, 14.5, 12, 13.5, true)
    .item(item => { item.tooltip('§7右クリックで、みんなの意見の結果を見られる') })
})

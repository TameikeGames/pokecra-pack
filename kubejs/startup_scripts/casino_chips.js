// ==========================================
// 🎰 カジノチップ ＆ カジノチケットの登録
// ==========================================
// チップは LMC の独立した通貨チェーン "casino" として
// config/lightmanscurrency/MasterCoinList.json に登録している。
// 両替：どれも10枚で1つ上のチップ（銅→鉄→金→エメラルド→ダイヤ→ネザライト）
// LMC のメイン通貨（コイン）とは別のお金として扱われる。
StartupEvents.registry('item', event => {
    const chips = [
        ['copper_casino_chip',    '銅カジノチップ',       'common',   '§71枚 = 銅チップ1枚分'],
        ['iron_casino_chip',      '鉄カジノチップ',       'common',   '§71枚 = 銅チップ10枚分'],
        ['gold_casino_chip',      '金カジノチップ',       'uncommon', '§71枚 = 銅チップ100枚分'],
        ['emerald_casino_chip',   'エメラルドカジノチップ', 'rare',   '§71枚 = 銅チップ1,000枚分'],
        ['diamond_casino_chip',   'ダイヤカジノチップ',   'rare',     '§71枚 = 銅チップ10,000枚分'],
        ['netherite_casino_chip', 'ネザライトカジノチップ', 'epic',     '§71枚 = 銅チップ100,000枚分'],
    ];

    chips.forEach(([id, name, rarity, value]) => {
        event.create(id)
            .displayName(name)
            .rarity(rarity)
            .maxStackSize(64)
            .tooltip('§6カジノ専用のチップ')
            .tooltip(value)
            .tooltip('§8ATMで10枚ごとに両替できる');
    });

    // カジノチケット
    event.create('casino_ticket')
        .displayName('カジノチケット')
        .rarity('uncommon')
        .maxStackSize(64)
        .tooltip('§6カジノの景品と交換できるチケット');

    // レアカジノチケット
    event.create('rare_casino_ticket')
        .displayName('レアカジノチケット')
        .rarity('epic')
        .glow(true)
        .maxStackSize(64)
        .tooltip('§dカジノの特別な景品と交換できるチケット');
});

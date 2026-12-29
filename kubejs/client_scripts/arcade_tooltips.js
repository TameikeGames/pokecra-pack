// ビーンズアーケードの説明（ポケクラ仕様）
ItemEvents.modifyTooltips(event => {
    event.add('minigamesarcade:change_machine', [
        Text.gold('LMCのコインを手に持って右クリックでメダルに両替'),
        Text.gray('メダル1枚 = 銅硬貨5枚分（銅5枚／鉄1枚→2枚／金1枚→20枚）'),
        Text.gray('しゃがみ右クリックで手持ちをまとめて両替')
    ]);
    event.add('minigamesarcade:arcade_token', [
        Text.gray('両替機でLMCのコインから両替（1枚 = 銅硬貨5枚分）')
    ]);
});

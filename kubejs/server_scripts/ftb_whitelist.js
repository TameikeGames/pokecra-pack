// ==========================================
// 🌍 FTB Chunks 保護エリア内のアクセス許可
// ==========================================

// 🧱 1. ブロックのインタラクト（右クリック）許可
ServerEvents.tags('block', event => {
    const interactWhitelist = 'ftbchunks:interact_whitelist';

    // 🛑 ポケストップ各種
    event.add(interactWhitelist, /^pixelmon:.*pokestop$/);

    // 🛑 Waystones各種
    event.add(interactWhitelist, /^waystones:.*stone$/); 

    // 🛑 Pixelmonの主要施設（全カラー対応）
    event.add(interactWhitelist, /^pixelmon:.*healer$/);         // 回復装置（ヒーラー）
    event.add(interactWhitelist, /^pixelmon:.*pc$/);             // パソコン
    event.add(interactWhitelist, /^pixelmon:.*trade_machine$/);  // 通信交換機
});

// 🐾 2. エンティティ（モブ・乗り物・プレイヤー）へのインタラクト許可
// 【修正】エンティティ用のタグ名は entity_interact_whitelist（以前の名前は存在せず、効いていなかった）
ServerEvents.tags('entity_type', event => {
    const interactWhitelist = 'ftbchunks:entity_interact_whitelist';

    // 🛑 ポケモン（ライドする、話しかける等）
    event.add(interactWhitelist, 'pixelmon:pixelmon');

    // 🛑 PokeBike（自転車に乗る）
    event.add(interactWhitelist, /^pokebike:.*$/);

    // 🛑 プレイヤー（ふしぎなおくりものの通信など）
    event.add(interactWhitelist, 'minecraft:player');

    // 🛑 蘇生待機中のプレイヤー（Revive Me!の特殊判定対策）
    event.add(interactWhitelist, /^revive_me:.*$/);
});

// 🎒 3. アイテムの右クリック使用許可
ServerEvents.tags('item', event => {
    const rightClickWhitelist = 'ftbchunks:right_click_whitelist';

    // 🛑 PokeBikeのアイテムを使用する（自転車を取り出すアクション用）
    event.add(rightClickWhitelist, /^pokebike:.*$/);

    // 🛑 ふしぎなおくりもの通信機
    event.add(rightClickWhitelist, 'kubejs:ir_port');
});
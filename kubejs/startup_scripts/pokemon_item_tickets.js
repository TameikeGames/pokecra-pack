// ==========================================
// 🎟️ バトルアイテム / 進化アイテム / アーティファクト チケット
// ==========================================
// 使用時の処理は server_scripts/pokemon_item_ticket_use.js
// テクスチャ: kubejs/assets/kubejs/textures/item/<ID>.png
// ==========================================
StartupEvents.registry('item', event => {
    event.create('battle_item_ticket')
        .displayName('バトルアイテムチケット')
        .rarity('uncommon')
        .maxStackSize(64)
        .tooltip('§7右クリックでポケモンのバトル用の持ち物をランダムに入手')
        .tooltip('§8せんせいのツメ・くろいメガネ・こだわり系・いのちのたま など')
        .tooltip('§8※メガストーン・Zクリスタル・プレート・きのみは出ない');

    event.create('evolution_item_ticket')
        .displayName('進化アイテムチケット')
        .rarity('uncommon')
        .maxStackSize(64)
        .tooltip('§7右クリックでポケモンの進化に使うアイテムをランダムに入手')
        .tooltip('§8りゅうのウロコ・メタルコート・つながりのひも など')
        .tooltip('§8※進化の石・メガストーンは出ない');

    event.create('artifact_ticket')
        .displayName('アーティファクトチケット')
        .rarity('rare')
        .maxStackSize(64)
        .tooltip('§7右クリックでArtifactsのアクセサリーをランダムに入手');
});

// ==========================================
// 🚫 メインワールドの湧き制限
// ==========================================
// 【修正】以前は EntityEvents.spawned を使っていたが、これは
//   「チャンク読み込み・ディメンション移動でエンティティが世界に入る時」にも発火するため、
//   囲った動物・村人・ペットなどが読み込みのたびに50%ずつ消えていた。
//   新しく湧く瞬間だけ発火する checkSpawn に変更。
// ==========================================
EntityEvents.checkSpawn(event => {
    const entity = event.entity;
    const type = String(entity.type);

    // 🐟 【全ワールド共通】サケとタラの湧きを完全にブロック
    if (type === 'minecraft:salmon' || type === 'minecraft:cod') {
        event.cancel();
        return;
    }

    // メインワールド以外なら終了（以降はメインワールド専用）
    if (String(event.level.dimension) !== 'minecraft:overworld') return;

    // マイクラ純正のモブだけが対象（Pixelmon等はそのまま）
    if (!type.startsWith('minecraft:')) return;
    if (type === 'minecraft:armor_stand') return;

    // ⚠️ 敵対モブ（モンスター）はすべてキャンセル
    if (entity.isMonster()) {
        event.cancel();
        return;
    }

    // ⚠️ 友好モブは「自然湧き」のときだけ50%間引く
    //   （スポーンエッグ・繁殖・村の生成・ゴーレム召喚などは対象外）
    const reason = String(event.type);
    if (reason === 'NATURAL' || reason === 'CHUNK_GENERATION') {
        if (Math.random() < 0.5) {
            event.cancel();
        }
    }
});

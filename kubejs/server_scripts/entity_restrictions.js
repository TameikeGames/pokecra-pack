// ==========================================
// 🚫 モブ・エンティティに関する制限ルールを一括管理
// ==========================================

// ------------------------------------------
// 👾 エンダーマンのエンド湧き制限 (100%カット)
// ------------------------------------------
EntityEvents.spawned('minecraft:enderman', event => {
    const dimension = event.level.dimension.toString();

    // エンドに湧いた場合は100%スポーンをキャンセル
    if (dimension === 'minecraft:the_end') {
        event.cancel();
    }
});

// ------------------------------------------
// 🚫 友好モブ（動物）の繁殖禁止スクリプト
// ------------------------------------------
ItemEvents.entityInteracted(event => {
    const { target, item, player } = event;

    const animals = [
        'minecraft:cow', 'minecraft:mooshroom', 'minecraft:pig', 'minecraft:sheep',
        'minecraft:chicken', 'minecraft:rabbit', 'minecraft:horse', 'minecraft:donkey',
        'minecraft:mule', 'minecraft:llama', 'minecraft:trader_llama', 'minecraft:turtle',
        'minecraft:panda', 'minecraft:fox', 'minecraft:bee', 'minecraft:strider',
        'minecraft:hoglin', 'minecraft:axolotl', 'minecraft:goat', 'minecraft:frog',
        'minecraft:camel', 'minecraft:sniffer', 'minecraft:armadillo'
    ];

    if (!animals.includes(String(target.type))) return;

    // 【修正】以前は餌のリストを手書きしていたため、干し草の俵(ラマ)・サボテン(ラクダ)・
    //   ビートルートの種(ニワトリ)・ヒマワリ等の花(ミツバチ)などが漏れていて繁殖できた。
    //   ゲーム側の「その動物の餌か？」判定をそのまま使う。
    //   ただし馬・ラマ系は「回復用の餌」(リンゴ・砂糖・小麦など)まで止めないよう、
    //   繁殖に使う餌だけを止める。
    const breedOnly = {
        'minecraft:horse': ['minecraft:golden_apple', 'minecraft:enchanted_golden_apple', 'minecraft:golden_carrot'],
        'minecraft:donkey': ['minecraft:golden_apple', 'minecraft:enchanted_golden_apple', 'minecraft:golden_carrot'],
        'minecraft:mule': ['minecraft:golden_apple', 'minecraft:enchanted_golden_apple', 'minecraft:golden_carrot'],
        'minecraft:llama': ['minecraft:hay_block'],
        'minecraft:trader_llama': ['minecraft:hay_block']
    };

    let isFood = false;
    let typeId = String(target.type);
    if (breedOnly[typeId]) {
        isFood = breedOnly[typeId].includes(String(item.id));
    } else {
        try {
            isFood = target.isFood(item);
        } catch (e) {
            isFood = false;
        }
    }

    if (isFood) {
        event.cancel();
        player.displayClientMessage('§c[お知らせ] 友好モブの繁殖は禁止されています。', true);
    }
});

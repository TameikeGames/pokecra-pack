// ==========================================
// 🛠️ レシピの変更・削除を一括管理するファイル
// ==========================================
ServerEvents.recipes(event => {

    // ------------------------------------------
    // 🗑️ レシピの一括削除
    // ------------------------------------------
    
    // 🧸 ぬいぐるみModのクラフトを禁止
    event.remove({ mod: 'nenus_pop_plushies' });
    event.remove({ mod: 'plushies' });

    // 🚜 Easy Mob Farm の全アイテムのクラフトを禁止（※重複修正済み）
    event.remove({ mod: 'easy_mob_farm' });

    // 🎣 Stardew Fishing の全アイテムのクラフトを禁止（ウキ5種と魚の飾り台。2026-12-08）
    event.remove({ mod: 'stardew_fishing' });
    event.remove({ output: /^stardew_fishing:.*/ });

    // 🥛 特定の強力なアイテムのクラフトを禁止
    event.remove({ output: 'cookingforblockheads:cow_jar' }); // 瓶詰めの牛

    // ------------------------------------------
    // 🔨 レシピの修正・追加
    // ------------------------------------------
    
    // 🛤️ Railcraft等によるレールのレシピ変更をリセットしてバニラ仕様に戻す
    event.remove({ output: 'minecraft:rail' });
    event.remove({ output: 'minecraft:powered_rail' });
    event.remove({ output: 'minecraft:detector_rail' });
    event.remove({ output: 'minecraft:activator_rail' });

    // バニラの「レール」（鉄インゴット6、棒1で16個）
    event.shaped('16x minecraft:rail', [
        'I I',
        'ISI',
        'I I'
    ], {
        I: 'minecraft:iron_ingot',
        S: 'minecraft:stick'
    });

    // バニラの「パワードレール」（金インゴット6、棒1、レッドストーンダスト1で6個）
    event.shaped('6x minecraft:powered_rail', [
        'G G',
        'GSG',
        'GRG'
    ], {
        G: 'minecraft:gold_ingot',
        S: 'minecraft:stick',
        R: 'minecraft:redstone'
    });

    // バニラの「ディテクターレール」（鉄インゴット6、石の感圧板1、レッドストーンダスト1で6個）
    event.shaped('6x minecraft:detector_rail', [
        'I I',
        'IPI',
        'IRI'
    ], {
        I: 'minecraft:iron_ingot',
        P: 'minecraft:stone_pressure_plate',
        R: 'minecraft:redstone'
    });

    // バニラの「アクティベーターレール」（鉄インゴット6、棒2、レッドストーントーチ1で6個）
    event.shaped('6x minecraft:activator_rail', [
        'ISI',
        'ITI',
        'ISI'
    ], {
        I: 'minecraft:iron_ingot',
        S: 'minecraft:stick',
        T: 'minecraft:redstone_torch'
    });

});

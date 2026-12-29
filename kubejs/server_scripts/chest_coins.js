// ==========================================
// 💰 Modダンジョン別：LCコインドロップ設定 (最終確定・絶対安定版)
// ==========================================
LootJS.modifiers(event => {

    // ------------------------------------------
    // 🏆 ティア3（高難易度）
    // ------------------------------------------
    // 2026-12-01：ネザー砦（betterfortresses）・バスティオンはティア2へ、エンドシティは下の専用設定へ移した（稼ぎすぎ対策）
    const tier3 = [
        /^betterstrongholds:chests\/.*/,
        /^minecraft:chests\/ancient_city.*/
    ];

    tier3.forEach(pattern => {
        // 鉄コイン (100%の確率で 10枚)
        event.addTableModifier(pattern)
             .addLoot("10x lightmanscurrency:coin_iron");
             
        // 金コイン (50%の確率で 2枚)
        event.addTableModifier(pattern)
             .randomChance(0.50)
             .addLoot("2x lightmanscurrency:coin_gold");

        // ダイヤコイン (1%の確率で 1枚。2026-12-20 に5%から下げた)
        event.addTableModifier(pattern)
             .randomChance(0.01)
             .addLoot("lightmanscurrency:coin_diamond");
    });

    // ------------------------------------------
    // 🌌 エンドシティ（エリトラで大量に回れるので控えめ）
    // ------------------------------------------
    const endCity = /^minecraft:chests\/end_city.*/;
    // 鉄コイン (100%の確率で 4枚)
    event.addTableModifier(endCity).addLoot("4x lightmanscurrency:coin_iron");
    // 金コイン (20%の確率で 2枚)
    event.addTableModifier(endCity).randomChance(0.20).addLoot("2x lightmanscurrency:coin_gold");
    // ダイヤコイン (0.5%の確率で 1枚。2026-12-20 に2%から下げた)
    event.addTableModifier(endCity).randomChance(0.005).addLoot("lightmanscurrency:coin_diamond");

    // ------------------------------------------
    // ⚔️ ティア2（中難易度）
    // ------------------------------------------
    // 【修正】名前空間・テーブル名が実在のものと違い、以下4つは1つも当たっていなかった
    //   ・yungsbetterdungeons: → 正しくは betterdungeons:
    //   ・bettermineshafts は独自テーブルを持たず、バニラの廃坑テーブルを使う
    //   ・structory / structory_towers のテーブル名には "chest" が含まれない
    const tier2 = [
        // Incendium（城の樽が非常に多いため、ティア2扱い）
        // 【修正】以前のパターンは「防具立ての装備テーブル(chestplate)」にだけ当たっていて、
        //   実際の宝箱・樽には1つも当たっていなかった。実在するテーブル名に合わせて修正。
        /^incendium:(castle\/(barrel|base|tower_barrel|treasure)\/.*|castle\/tower_barrel|cvill\/(blacksmith|butcher|farmer|low|lumberjack|medium|wood)|lab\/.*|pipeline\/.*|quartz_flats\/kitchen.*|reactor\/.*|sanctum\/(brewery|coffin|common_loot|junk_loot|lower_loot|tax_collector))$/,
        /^betterdungeons:.*\/chests\/.*/,
        /^minecraft:chests\/abandoned_mineshaft$/,
        /^betterdeserttemples:chests\/.*/,
        /^betteroceanmonuments:chests\/.*/,
        /^structory:(extra|harvest|library|mood|outcast|ruin)\/.*/,
        /^structory_towers:((basic|top)\/.*|end_tower|workshop_minecart)$/,
        // ネザー（2026-12-01 にティア3から下げた）
        /^betterfortresses:chests\/.*/,
        /^minecraft:chests\/bastion.*/
    ];

    tier2.forEach(pattern => {
        // 銅コイン (80%の確率で 16枚)
        event.addTableModifier(pattern)
             .randomChance(0.80)
             .addLoot("16x lightmanscurrency:coin_copper");
             
        // 鉄コイン (40%の確率で 3枚)
        event.addTableModifier(pattern)
             .randomChance(0.40)
             .addLoot("3x lightmanscurrency:coin_iron");

        // 金コイン (3%の確率で 1枚)
        event.addTableModifier(pattern)
             .randomChance(0.03)
             .addLoot("lightmanscurrency:coin_gold");
    });

});
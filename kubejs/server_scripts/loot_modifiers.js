// priority: 10
// ※ priority を付けて chest_coins.js より先に読み込ませている。
//   （先に「既存コイン20%カット」を登録し、その後で chest_coins.js のコイン追加が入るようにするため。
//     以前は順番が逆で、chest_coins.js で足したコインまで20%に削られていた）
// ==========================================
// 💎 ルートテーブル（ドロップ・宝箱・釣り）の一括管理
// ==========================================
LootJS.modifiers(event => {

    // ------------------------------------------
    // 🗑️ 1. 基本ドロップ・宝箱からのアイテム削除
    // ------------------------------------------
    // ネザライト装備の直ドロップ・空のモブ捕獲アイテム・ゴミ（装備・ポーション等）をまとめて削除
    // 【軽量化】以前は全ルートテーブル対象（ブロックを壊すたびにも動く）の修正を3つに分けていたので1つにまとめた
    event.addTableModifier(/.*/)
        .removeLoot([
            'minecraft:netherite_sword',
            'minecraft:netherite_pickaxe',
            'minecraft:netherite_axe',
            'minecraft:netherite_shovel',
            'minecraft:netherite_hoe',
            'minecraft:netherite_helmet',
            'minecraft:netherite_chestplate',
            'minecraft:netherite_leggings',
            'minecraft:netherite_boots',
            'easy_mob_farm:blank_mob_capture_card',
            'easy_mob_farm:enduring_capture_net',
            'easy_mob_farm:ironbound_containment_cage',
            'easy_mob_farm:mystic_binding_crystal',
            'easy_mob_farm:void_binding_chain',
            'easy_mob_farm:creative_mob_catcher',
            'minecraft:potion',
            'minecraft:splash_potion',
            'minecraft:lingering_potion',
            'minecraft:golden_apple',
            'minecraft:enchanted_golden_apple',
            'minecraft:wooden_sword',
            'minecraft:wooden_pickaxe',
            'minecraft:wooden_axe',
            'minecraft:wooden_shovel',
            'minecraft:wooden_hoe',
            'minecraft:stone_sword',
            'minecraft:stone_pickaxe',
            'minecraft:stone_axe',
            'minecraft:stone_shovel',
            'minecraft:stone_hoe',
            'minecraft:leather_helmet',
            'minecraft:leather_chestplate',
            'minecraft:leather_leggings',
            'minecraft:leather_boots',
            'minecraft:chainmail_helmet',
            'minecraft:chainmail_chestplate',
            'minecraft:chainmail_leggings',
            'minecraft:chainmail_boots',
            'minecraft:golden_helmet',
            'minecraft:golden_chestplate',
            'minecraft:golden_leggings',
            'minecraft:golden_boots',
            'minecraft:iron_helmet',
            'minecraft:iron_chestplate',
            'minecraft:iron_leggings',
            'minecraft:iron_boots'
        ]);

    // ------------------------------------------
    // 💰 2. 既存ドロップの確率・個数調整（ナーフ）
    // ------------------------------------------
    // ① 世界中のコインのドロップ量を約20%にカット
    event.addTableModifier(/.*/)
        .modifyLoot("@lightmanscurrency", (itemStack) => {
            let newCount = Math.ceil(itemStack.getCount() * 0.2);
            itemStack.setCount(newCount);
            return itemStack;
        });

    // ② 村のチェストからPixelmon関連アイテムを50%の確率で消去
    event.addTableModifier(/minecraft:chests\/.*village.*/)
        .randomChance(0.5)
        .removeLoot(/pixelmon:.*/);

    // ------------------------------------------
    // 🎣 3. 釣りシステムのドロップ変更
    // ------------------------------------------
    // デフォルトの釣果（空のカード等）を消去
    event.addTableModifier(/minecraft:gameplay\/fishing.*/)
         .removeLoot(['easy_mob_farm:mob_capture_card', 'easy_mob_farm:blank_mob_capture_card']);

    // 🎁 釣りのレア枠（2026-12-08 作り直し）
    // 中身・確率は kubejs/config/pokecra/server/fishing.json の rare。
    // ふつうの釣り1回につき chance、Stardew Fishing の宝箱1回につき chestChance の確率でレア枠が当たり、list の重みで1つ選ばれる
    // （LootJS の都合で、1つずつ「枠の確率 × 重み ÷ 重みの合計」で入れている。ごくまれに2つ同時に出る）
    let FR = pkData('server/fishing', 'FISH').rare
    let frTotal = 0
    FR.list.forEach(e => { frTotal += Number(e[0]) })
    let frWaterMobs = [
        'minecraft:drowned', 'minecraft:guardian', 'minecraft:elder_guardian',
        'minecraft:squid', 'minecraft:glow_squid', 'minecraft:dolphin', 'minecraft:turtle',
        'minecraft:axolotl', 'minecraft:cod', 'minecraft:salmon', 'minecraft:pufferfish',
        'minecraft:tropical_fish', 'minecraft:tadpole', 'minecraft:frog'
    ]
    // 2026-12-20：宝箱の中身は kubejs/data/stardew_fishing/loot_table/treasure_chest(_nether).json の「1回の抽選」に移した。ここではふつうの釣り（chance）だけ
    let frTargets = [[/minecraft:gameplay\/fishing.*/, Number(FR.chance)]]
    frTargets.forEach(tg => {
        if (!(tg[1] > 0) || !(frTotal > 0)) return
        FR.list.forEach(e => {
            let p = Math.min(1, tg[1] * Number(e[0]) / frTotal)
            let id = String(e[1])
            if (id === '#tm_ticket') {
                // わざマシンチケットは第1〜9世代から同じ確率で
                for (let g = 1; g <= 9; g++) event.addTableModifier(tg[0]).randomChance(p / 9).addLoot('kubejs:tm_ticket_gen' + g)
            } else if (id === '#water_mob_card') {
                // 水棲モブの捕獲済みカード（チケット等と同じ getMobCard でカードを作る）
                frWaterMobs.forEach(mobId => { event.addTableModifier(tg[0]).randomChance(p / frWaterMobs.length).addLoot(getMobCard(mobId)) })
            } else {
                event.addTableModifier(tg[0]).randomChance(p).addLoot(id)
            }
        })
    })

    // 🎁 Stardew Fishing の宝箱（2026-12-20 作り直し。docs/operations/balance-06-fishing-mining-cooking.md・claude-balance-final.md）
    // 宝箱の表 treasure_chest(_nether).json は、1回の抽選で主景品を1つだけ選ぶ（重みの合計1000）:
    //   水棲カード14・人形20・家具20・装飾品20・わざマシン20（kubejs:fishing/treasure_tm、第1〜9世代を均等）・本60（エンチャント台と同じ低めのエンチャント）
    //   アルミ3個150・銀2個120・白金1個80・釣りの飾り物416（kubejs:fishing/treasure_decor。展示用の小物29.6%は未登録なので飾り物へ）・ウキ80（mod の表）
    //   金の宝箱は mod が表を2〜4回引く（もとのまま）。ファーム本体券・オーブ・ソウル・カケラ・一般の鉱石は宝箱から出ない
    // 水棲カードは表の中では目印（custom_data つきの structure_void）にしておき、ここで本物のカードに取り替える
    let fcWaterMobs = frWaterMobs
    event.addTableModifier(/stardew_fishing:treasure_chest.*/).modifyLoot('minecraft:structure_void', stack => {
        return getMobCard(fcWaterMobs[Math.floor(Math.random() * fcWaterMobs.length)])
    })
    // ※ Stardew Fishing のウキ5種類は、mod の宝箱（stardew_fishing:treasure/bobbers）にもともと 8% で入っている。こちらでは足していない
});

// ==========================================
// 📢 釣りでレアアイテムが釣れたときの全体チャット通知
// ==========================================
NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.ItemFishedEvent', event => {
    try {
        let player = event.getEntity();
        if (!player || !player.getServer()) return;

        let drops = event.getDrops();
        let notificationSent = false;
        try { pkFishRecord(player, drops) } catch (e2) { console.error('【Fishing Record Error】 ' + e2) }

        drops.forEach(itemStack => {
            if (notificationSent) return;

            let itemId = itemStack.getId();
            let itemName = itemStack.getHoverName().getString();

            let textComponent = null;
            let suffix = " を獲得！";
            let sound = 'minecraft:entity.player.levelup';

            if (itemId === 'easy_mob_farm:mob_capture_card') {
                textComponent = `{"text":"[レア！${kjsJsonEsc(itemName)}]","color":"aqua"}`;
            } else if (itemId === 'kubejs:dream_shard') {
                textComponent = `{"text":"[奇跡！夢のカケラ]","color":"gold","bold":true}`;
                suffix = " を獲得しました！！";
                sound = 'minecraft:ui.toast.challenge_complete';
            } else if (itemId.startsWith('easy_mob_farm:') && itemId.endsWith('_farm')) {
                textComponent = `{"text":"[レア！モブファームの本体]","color":"light_purple"}`;
                suffix = " を獲得！！";
                sound = 'minecraft:ui.toast.challenge_complete';
            } else if (itemId.startsWith('easy_mob_farm:') && (itemId.endsWith('_enhancement') || itemId.endsWith('_upgrade'))) {
                textComponent = `{"text":"[超レア！ファーム強化パーツ]","color":"light_purple"}`;
                suffix = " を獲得！！";
                sound = 'minecraft:ui.toast.challenge_complete';
            } else if (itemId === 'kubejs:poke_soul') {
                textComponent = `{"text":"[神秘！ポケソウル]","color":"gold","bold":true}`;
                suffix = " を獲得しました！！";
                sound = 'minecraft:ui.toast.challenge_complete';
                // 称号・トレーナーカードの「手に入れたポケソウル」に数える
                try { kjsTitleCount(player, 'souls', Number(itemStack.getCount())) } catch (e2) { }
            } else if (itemId === 'pixelmon:orb') {
                textComponent = `{"text":"[激レア！オーブ]","color":"gold"}`;
                suffix = " を獲得！！";
                sound = 'minecraft:ui.toast.challenge_complete';
            } else if (itemId === 'kubejs:mobfarm_base_ticket') {
                textComponent = `{"text":"[レア！モブファーム本体チケット]","color":"light_purple"}`;
            }

            if (textComponent) {
                // ブロックの中の const は Rhino の不具合で「redeclaration of var」になることがある（2026-12-09 に本番で発生）ので let にする
                let fishAnnName = player.getName().getString();
                let fishAnnServer = player.getServer();
                // 【修正】tellraw と say の二重表示をやめ、say（Discordにも流れる）だけにした
                let plainLabel = JSON.parse(textComponent).text;
                broadcastAnnouncement(fishAnnServer, null, `【お知らせ】 ${fishAnnName} が釣りで ${plainLabel}${suffix}`);
                fishAnnServer.runCommandSilent(`playsound ${sound} player ${fishAnnName}`);
                notificationSent = true;
            }
        });
    } catch (e) {
        console.error("【Fishing Drop Chat Error】 " + e);
    }
});

// ==========================================
// 🐟 釣った魚の記録（称号・トレーナーカード用）2026-12-08
// 自作の魚（kubejs/config/pokecra/server/fish_list.json）と、Stardew Fishing の伝説の魚を数える。
//   fish_rare＝珍しい魚・幻の魚の数 / fish_sr＝幻の魚の数 / fish_legend＝伝説の魚の数
//   fishk_<魚>＝その魚を釣ったことがある / fish_all＝自作の魚を全種類釣った / fish_nushi＝ためいけのヌシを釣った
// 幻の魚と伝説の魚は、釣れたら全体にお知らせする
// ==========================================
function pkFishRecord(player, drops) {
    let list = pkData('server/fish_list', 'FISH_LIST')
    let byId = {}
    list.forEach(f => { byId[String(f.id)] = f })
    let gotNew = false
    drops.forEach(st => {
        let id = String(st.getId())
        let n = Number(st.getCount()) || 1
        let f = byId[id]
        if (f) {
            let key = 'fishk_' + id.split(':')[1]
            if (!kjsTitleHasFlag(player, key)) {
                kjsTitleFlag(player, key)
                gotNew = true
                player.tell('§b[釣り] §fはじめて §e' + f.name + ' §fを釣った！' + (f.place ? ' §3（' + f.place + 'だけの魚）' : '') + ' §7（/fishdex で釣り図鑑）')
            }
            kjsTitleCount(player, 'fishn_' + id.split(':')[1], n)   // 釣り図鑑用：魚ごとの数
            try { wqOnFish(player, f, n) } catch (eWq) { console.warn('[fishing] 今週の依頼の記録に失敗: ' + eWq) }
            // 大きさを決める（銀・金サイズならアイテムを書き換える）。fish_size.js
            try { fszOnCatch(player, st, f) } catch (eSz) { console.warn('[fishing] 大きさの記録に失敗: ' + eSz) }
            if (f.tier === 'R' || f.tier === 'SR') kjsTitleCount(player, 'fish_rare', n)
            if (f.tier === 'SR') {
                kjsTitleCount(player, 'fish_sr', n)
                if (id === 'kubejs:fish_nushi') kjsTitleFlag(player, 'fish_nushi')
                broadcastAnnouncement(player.getServer(), null, '【お知らせ】 ' + player.getName().getString() + ' が幻の魚 ' + f.name + ' を釣り上げた！')
            }
        } else if (id.indexOf('stardew_fishing:') === 0 && st.hasTag('stardew_fishing:legendary_fish')) {
            kjsTitleCount(player, 'fish_legend', n)
            // 釣り図鑑用：伝説の魚も種類ごとに記録
            let lk = id.split(':')[1]
            if (!kjsTitleHasFlag(player, 'fishk_' + lk)) kjsTitleFlag(player, 'fishk_' + lk)
            kjsTitleCount(player, 'fishn_' + lk, n)
            broadcastAnnouncement(player.getServer(), null, '【お知らせ】 ' + player.getName().getString() + ' が伝説の魚 ' + st.getHoverName().getString() + ' を釣り上げた！！')
        }
    })
    if (gotNew && !kjsTitleHasFlag(player, 'fish_all')) {
        let all = true
        list.forEach(f => { if (!kjsTitleHasFlag(player, 'fishk_' + String(f.id).split(':')[1])) all = false })
        if (all) {
            kjsTitleFlag(player, 'fish_all')
            player.tell('§b[釣り] §e§lポケクラの魚を全種類釣り上げた！')
        }
    }
    // 場所限定の魚をぜんぶ釣った（fish_place_all）
    if (gotNew && !kjsTitleHasFlag(player, 'fish_place_all')) {
        let allPlace = true
        list.forEach(f => { if (f.place && !kjsTitleHasFlag(player, 'fishk_' + String(f.id).split(':')[1])) allPlace = false })
        if (allPlace) {
            kjsTitleFlag(player, 'fish_place_all')
            player.tell('§b[釣り] §e§l場所限定の魚をぜんぶ釣り上げた！')
        }
    }
}

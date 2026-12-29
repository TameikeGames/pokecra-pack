// ==========================================
// ⚔️ モブ討伐報酬（コイン・カード・チケット・ジャックポット等）
// ==========================================
// 共通関数（getMobCard / getPartyNumFromTags / broadcastAnnouncement）と
// スポナー湧きの印付けは 00_common.js に移動。
// ==========================================

// トラップで大量に倒せるので、カードと鉄コインの確率を半分にするモブ（2026-12-01）
const KJS_TRAP_MOBS = pkData('server/coin_drops', 'KJS_TRAP_MOBS');

// 確率・個数は kubejs/config/pokecra/server/coin_drops.json の CD（2026-12-06 データ化）
// champ の表は Mob Champions のランク（1=アンコモン 2=レア 3=エピック 4=レジェンダリー）ごとの値。書いていないランクは通常の値
const CD = pkData('server/coin_drops', 'CD');

// ==========================================
// ⚔️ モブドロップメイン処理
// ==========================================
EntityEvents.drops(event => {

    let entity = event.entity;
    // プレイヤー自身の死亡は対象外（以前は死んだプレイヤーの鉄防具・弓なども「ゴミ」として消していた）
    if (!entity || entity.isPlayer()) return;
    let sourceEntity = event.source.actual;

    let player = null;


    // ==========================================
    // 🗑️ ゴミアイテムの強制消去
    // ==========================================

    const trashList = CD.trashItems;


    if (event.getDrops()) {

        event.getDrops().forEach(drop => {

            if (
                drop &&
                drop.getItem()
            ) {

                let itemStack =
                    drop.getItem();

                if (
                    trashList.includes(
                        String(itemStack.getId())
                    )
                ) {

                    itemStack.setCount(0);
                }
            }
        });
    }


    // ==========================================
    // 👤 討伐プレイヤー取得
    // ==========================================

    if (
        sourceEntity &&
        sourceEntity.isPlayer()
    ) {

        player = sourceEntity;

    }

    else if (
        sourceEntity &&
        sourceEntity.owner &&
        sourceEntity.owner.isPlayer()
    ) {

        player = sourceEntity.owner;

        sourceEntity = player;
    }


    let modItems = KJS_MOD_ITEMS || {};


    if (!player) {
        return;
    }


    let mobType =
        String(entity.type);

    // ポケモンの討伐報酬は pixelmon_level_rewards.js が担当（二重抽選防止）
    if (mobType.startsWith('pixelmon:')) {
        return;
    }

    let playerName =
        player.username;

    let mobNameDisplay =
        entity.displayName
            ? entity.displayName.getString()
            : mobType;

    let isSpawnerMob =
        entity.tags.contains(
            'from_spawner'
        );


    // ==========================================
    // 🤝 パーティメンバー取得
    // ==========================================

    let teamId =
        getPartyNumFromTags(player);

    let partyMembersInRange = [];


    if (teamId !== '') {

        let playersInLevel =
            event.level.getPlayers();

        playersInLevel.forEach(p => {

            if (
                p.username !== playerName &&
                getPartyNumFromTags(p) === teamId
            ) {

                if (
                    p.distanceToEntity(player) <= CD.partyRange
                ) {

                    partyMembersInRange.push(p);

                }
            }
        });
    }


    let partySize =
        partyMembersInRange.length + 1;


    // ==========================================
    // 🤝 パーティ人数による通常ドロップ補正
    // ==========================================

    let partyBonus = 1.0;

    if (partySize === 2) {

        partyBonus = CD.partyBonus2;

    }

    else if (partySize >= 3) {

        partyBonus = CD.partyBonus3;

    }


    let dropMultiplier =
        (
            isSpawnerMob
                ? CD.spawnerMultiplier
                : 1.0
        )
        *
        partyBonus;


    let gainedCoins = {
        gold: 0,
        iron: 0,
        copper: 0
    };

    let gainedTickets = [];

    // レアなドロップ（20%の確率で、範囲内のパーティ全員に同じものが渡る。2026-12-12）。{ id, name, shared }
    let rareDrops = [];


    // ==========================================
    // 👑 Mob Champions ランク判定
    // ==========================================

    // Mob Champions はランクを「mobchampions:mob_champion_data_attachment」に保存している。
    // 以前はエンティティNBT全体を文字列化して "RARE" 等を探していたため、
    // 装備品や他MODのデータに同じ文字列があると誤判定し得た。該当データだけを見るように変更。
    let champRank = 0;

    try {
        let rankStr = '';
        let nbt = entity.nbt;
        let attachments = nbt ? nbt.get('neoforge:attachments') : null;
        let champData = attachments ? attachments.get('mobchampions:mob_champion_data_attachment') : null;
        if (champData) rankStr = String(champData.toString()).toUpperCase();

        if (rankStr.indexOf('LEGENDARY') >= 0) champRank = 4;
        else if (rankStr.indexOf('EPIC') >= 0) champRank = 3;
        else if (rankStr.indexOf('UNCOMMON') >= 0) champRank = 1;
        else if (rankStr.indexOf('RARE') >= 0) champRank = 2;
    }
    catch (e) {
        console.warn('[coin_drops] Mob Champions ランク判定に失敗: ' + e);
    }


    let hostileRankC =
        modItems.mobfarm_mobs_c || [];

    let hostileRankB =
        modItems.mobfarm_mobs_b || [];

    let hostileRankA =
        modItems.mobfarm_mobs_a || [];

    let passiveMobs =
        modItems.mobfarm_mobs_passive || [];


    // 【修正】以前は「動物カテゴリ以外は全部敵対扱い」だったため、
    // イカ・コウモリ・魚・イルカ・ウーパールーパー等でも敵対モブ報酬（ジャックポット等）が出ていた。
    // 敵対モブ = MONSTERカテゴリ、または mod_items.json のランク表に載っているモブ、に限定。
    let isHostile =
        entity.isMonster()
        || hostileRankC.includes(mobType)
        || hostileRankB.includes(mobType)
        || hostileRankA.includes(mobType);

    // 資源ワールドの敵モブは、元のドロップ（腐った肉・骨・装備など）を全部消して、銅・鉄コインに置き換える（2026-12-12）
    // コインの数は CD.zoneCoins（エリアごと）。スポナー産・エリートは今までのコインのまま
    let zoneArea = -1;
    try { zoneArea = dzAreaOf(entity); } catch (eZone) { }
    // 敵の落とし物をコインに替えるのは資源ワールドだけ（ネザー・エンドは、ブレイズロッドなどがそのまま落ちる）
    let inResource = false;
    try { inResource = dzIsResource(entity.level); } catch (eRes) { }
    let zoneCoin = (isHostile && inResource && zoneArea >= 0 && !isSpawnerMob && CD.zoneCoins[zoneArea]) ? CD.zoneCoins[zoneArea] : null;
    if (isHostile && inResource && zoneArea >= 0 && event.getDrops()) {
        event.getDrops().forEach(drop => {
            if (drop && drop.getItem()) drop.getItem().setCount(0);
        });
    }
    // 🏆 称号用の記録（title_unlocks.js）
    if (isHostile) {
        kjsTitleCount(player, 'kills', 1);
        kjsTitleCount(player, teamId !== '' ? 'party_kills' : 'solo_kills', 1);
    }
    if (champRank > 0) kjsTitleCount(player, 'champ_kills', 1);
    if (champRank === 4) kjsTitleFlag(player, 'champ_legendary');
    if (mobType === 'minecraft:ender_dragon') kjsTitleFlag(player, 'dragon');
    if (['minecraft:wither', 'minecraft:warden', 'minecraft:elder_guardian', 'minecraft:ender_dragon'].includes(mobType)) {
        kjsTitleFlag(player, 'boss');
    }


    // ==========================================
    // 🏷️ 1. モブカード
    // ==========================================

    let cardDropChance = 0;

    let rarityColor = "aqua";


    if (
        hostileRankC.includes(mobType)
    ) {

        cardDropChance = CD.card.rankC;
        rarityColor = "light_purple";

    }

    else if (
        hostileRankB.includes(mobType)
    ) {

        cardDropChance = CD.card.rankB;
        rarityColor = "yellow";

    }

    else if (
        hostileRankA.includes(mobType)
    ) {

        cardDropChance = CD.card.rankA;
        rarityColor = "gold";

    }

    else if (
        passiveMobs.includes(mobType) ||
        isHostile
    ) {

        cardDropChance = CD.card.other;
        rarityColor = "aqua";

    }


    // 2026-12-01：トラップで大量に倒せるモブ（エンダーマン・ゾンビピグリン）はカードの確率を半分に
    if (KJS_TRAP_MOBS.includes(mobType)) cardDropChance *= CD.card.trapMultiplier;

    // 2026-12-12：資源ワールドは奥のエリアほど、自分のカードの確率が少し上がる（CD.card.areaMult。エリア0・資源ワールドの外は1倍）
    let cardArea = -1;
    try { cardArea = dzAreaOf(entity); } catch (eArea) { }
    let areaMult = (cardArea >= 0 && CD.card.areaMult[cardArea] !== undefined) ? Number(CD.card.areaMult[cardArea]) : 1;
    cardDropChance *= areaMult;


    if (champRank === 1) {

        cardDropChance =
            Math.min(
                1.0,
                cardDropChance * CD.card.champMultiplier[1]
            );

    }

    else if (champRank === 2) {

        cardDropChance =
            Math.min(
                1.0,
                cardDropChance * CD.card.champMultiplier[2]
            );

    }

    else if (champRank === 3) {

        cardDropChance =
            Math.min(
                1.0,
                cardDropChance * CD.card.champMultiplier[3]
            );

    }

    else if (champRank === 4) {

        cardDropChance =
            Math.min(
                1.0,
                cardDropChance * CD.card.champMultiplier[4]
            );

    }


    if (
        cardDropChance > 0 &&
        Math.random() <
        cardDropChance *
        dropMultiplier
    ) {

        event.addDrop(
            getMobCard(mobType)
        );
        rareDrops.push({ id: 'kubejs:mob_card', name: mobNameDisplay + 'のモブカード', stack: getMobCard(mobType), assist: false, rare: true });


        if (
            champRank >= 3 ||
            hostileRankA.includes(mobType)
        ) {

            broadcastAnnouncement(

                event.server,

                `[{"text":"【お知らせ】 ","color":"yellow"},{"text":"${playerName} が ${kjsJsonEsc(mobNameDisplay)} を倒して "},{"text":"[激レア！${kjsJsonEsc(mobNameDisplay)}のモブカード]","color":"${rarityColor}","bold":true},{"text":" を手に入れた！！"}]`,

                `【お知らせ】 ${playerName} が ${mobNameDisplay} を倒して [激レア！${mobNameDisplay}のモブカード] を手に入れた！！`

            );


            player.playSound(
                'minecraft:ui.toast.challenge_complete'
            );

        }

        else {

            event.server.runCommandSilent(

                `tellraw @a [{"text":"【お知らせ】 ","color":"yellow"},{"text":"${playerName} が ${kjsJsonEsc(mobNameDisplay)} を倒して "},{"text":"[レア！${kjsJsonEsc(mobNameDisplay)}のモブカード]","color":"${rarityColor}"},{"text":" を手に入れた！"}]`

            );


            player.playSound(
                'minecraft:entity.player.levelup'
            );

        }
    }


    // 🎲 資源ワールドの敵対モブ：ポケモンと共通のドロップ表で1回抽選（2026-12-12）
//    ボール・各レアリティのチケット・ノーマル/レアの捕獲カードパック。夢のカケラだけは敵モブ側（ポケモンはポケソウル）。
//    確率はいるエリアの rate（pixelmon_level_rewards.json の PLR.drop）。パーティ・スポナー産（少なく）・エリート（多く）の倍率が掛かる。資源ワールドの外では何も出ない
if (isHostile && zoneArea >= 0) {
    let dropMult = dropMultiplier;
    let cm = PLR.drop.champMult ? PLR.drop.champMult[champRank] : undefined;
    if (cm !== undefined) dropMult *= Number(cm);
    let dropped = null;
    try { dropped = plrRollDrop(player, entity, dropMult, 'mob'); }
    catch (eRoll) { console.error('[coin_drops] ドロップ抽選に失敗: ' + eRoll); }
    if (dropped) {
        plrNotify(event.server, player, dropped, 'モブ');
        rareDrops.push({ id: dropped.id, name: dropped.name, count: dropped.count, assist: (dropped.group !== 'ball' && dropped.group !== 'card'), rare: plrIsRare(dropped) });
    }
}
// 🃏 レジェンダリーのエリートモブから、レジェンダリーの捕獲カードパック（2026-12-12）
    // ぬしもレジェンダリーのエリートだが、ぬしは danger_zones.js で必ず渡すので、ここでは出さない
    // 資源ワールドの外（メインワールド・ネザー・エンドなど）は、そのモブ自身のカード（上の抽選）だけ。ほかの報酬（コイン・ジャックポット・神話級・パックなど）は出ない（2026-12-12）
    let rewardsOn = zoneArea >= 0;

    if (rewardsOn && champRank === 4 && !entity.tags.contains('dz_nushi') && Math.random() < CP.legendDrop.eliteLegendary) {
        cpGiveLegend(player, 1, 'レジェンダリーのエリートモブ');
        rareDrops.push({ id: 'kubejs:card_pack_legend', name: 'レジェンダリー捕獲カードパック', assist: false, rare: true });
    }


    // 🎫 チケット・採掘許可証・ダンジョン入場券は、共通ドロップ表（上）に統合（2026-12-12）


    // ==========================================
    // ⚔️ 敵対モブ限定処理
    // ==========================================

    if (isHostile && rewardsOn) {

        let allUpgrades =
            modItems.mobfarm_upgrades || [];

        let farmBases =
            modItems.mobfarm_farms || [];


        // 夢のカケラ・帽子袋・モブファーム土台も共通ドロップ表（上）に統合（2026-12-12）

        // ⚙️ 6. モブファームアップグレード：廃止（2026/11）


        // ==========================================
        // 🎰 7. 連チャン式ジャックポット（2026-12-12 作り直し）
        // ==========================================
        // 確率はいるエリアごと（CD.jackpot.base）。エピック・レジェンダリーのエリートは champ の確率
        // 3連鎖までは必ず続き、その後は continue の確率で続く（上限 maxChain 連鎖）。
        // 1連鎖ごとに「そのエリアのドロップ表を必ず当たりで1回」＋エリアごとのコイン。上限まで続いたらスーパーレア枠を1つ確定
        // 中身は、パーティの範囲内の全員に同じものが渡る

        let jackpotChance =
            Number(CD.jackpot.base[zoneArea] !== undefined ? CD.jackpot.base[zoneArea] : CD.jackpot.base[CD.jackpot.base.length - 1]) *
            dropMultiplier;

        if (CD.jackpot.champ[champRank] !== undefined) {
            jackpotChance = Number(CD.jackpot.champ[champRank]);
        }

        // 2026-12-20：資源ワールドのスポナー産は、どのランクでもジャックポットを起こさない（通常の硬貨・景品は変えない）
        if (!(isSpawnerMob && CD.jackpot.noSpawner !== false) && Math.random() < jackpotChance) {

            let JP = CD.jackpot;
            let jc = JP.coins[Math.min(zoneArea, JP.coins.length - 1)];
            let chain = 0;
            let copperTotal = 0, ironTotal = 0, goldTotal = 0;
            let jpItems = [];     // { id, name, count }

            while (true) {
                chain++;

                // 🎁 ドロップ表を必ず当たりで1回
                let dj = null;
                try { dj = plrRollDrop(player, entity, 1e9, 'mob'); }
                catch (eJp) { console.error('[coin_drops] ジャックポットの抽選に失敗: ' + eJp); }
                if (dj) jpItems.push({ id: dj.id, name: dj.name, count: dj.count });

                // 💰 コイン
                copperTotal += Math.floor(Math.random() * (Number(jc[1]) - Number(jc[0]) + 1)) + Number(jc[0]);
                if (Math.random() < Number(jc[2])) ironTotal += Math.floor(Math.random() * (Number(jc[4]) - Number(jc[3]) + 1)) + Number(jc[3]);
                if (Math.random() < Number(jc[5])) goldTotal += Math.floor(Math.random() * (Number(jc[7]) - Number(jc[6]) + 1)) + Number(jc[6]);

                if (chain >= Number(JP.maxChain)) break;
                if (chain < Number(JP.minChain)) continue;
                let cont = Number(JP["continue"][chain - Number(JP.minChain)]);
                if (!(Math.random() < cont)) break;
            }

            // 🌟 上限まで続いたらスーパーレア枠を1つ確定
            let superName = '';
            if (chain >= Number(JP.maxChain)) {
                let sl = (PLR.drop.lists.super || []).filter(r => !r[3] || r[3] === 'mob');
                if (sl.length > 0) {
                    let it = plrPick(sl, 2);
                    player.give(Item.of(it[0]));
                    jpItems.push({ id: it[0], name: it[1], count: 1 });
                    superName = it[1];
                }
            }

            if (copperTotal > 0) kjsGiveSplit(player, 'lightmanscurrency:coin_copper', copperTotal);
            if (ironTotal > 0) kjsGiveSplit(player, 'lightmanscurrency:coin_iron', ironTotal);
            if (goldTotal > 0) kjsGiveSplit(player, 'lightmanscurrency:coin_gold', goldTotal);
            gainedCoins.copper += copperTotal;
            gainedCoins.iron += ironTotal;
            gainedCoins.gold += goldTotal;

            // パーティの範囲内の全員に、同じアイテムが渡る（コインは討伐した本人だけ）
            partyMembersInRange.forEach(member => {
                jpItems.forEach(ji => {
                    member.give(Item.of(ji.id, ji.count || 1));
                });
                member.playSound('minecraft:ui.toast.challenge_complete');
            });

            // 🏆 称号用の記録
            kjsTitleCount(player, 'jackpots', 1);
            if (chain >= 7) kjsTitleFlag(player, 'jackpot7');

            let coinText = `(銅${copperTotal}枚 鉄${ironTotal}枚 金${goldTotal}枚)`;
            let itemText = jpItems.map(ji => ji.name + (ji.count > 1 ? ' x' + ji.count : '')).join('、');
            let partyText = partyMembersInRange.length > 0 ? '（パーティ全員に同じアイテム）' : '';

            // 演出：画面の表示と粒子
            let pu = player.username;
            event.server.runCommandSilent(`title ${pu} times 5 50 15`);
            event.server.runCommandSilent(`title ${pu} subtitle {"text":"${chain}連鎖！","color":"yellow"}`);
            event.server.runCommandSilent(`title ${pu} title {"text":"★ JACKPOT ★","color":"gold","bold":true}`);
            event.server.runCommandSilent(`execute at ${pu} run particle minecraft:totem_of_undying ~ ~1 ~ 0.5 0.8 0.5 0.3 ${20 + chain * 8}`);

            player.tell(`§6【🎰JACKPOT】 §e${chain}連鎖！ §fコイン${coinText} と §b${itemText} §fを手に入れた！${partyText}`);

            if (chain >= Number(JP.maxChain)) {
                broadcastAnnouncement(
                    event.server,
                    `[{"text":"【🌟JACKPOT】 ","color":"light_purple","bold":true},{"text":"${playerName} が驚異の ","color":"yellow"},{"text":"${chain}連鎖","color":"red","bold":true},{"text":" を達成！ ","color":"yellow"},{"text":"[激レア！${kjsJsonEsc(superName)}]","color":"light_purple","bold":true},{"text":" とコイン${coinText}を引き当てました！！","color":"yellow"}]`,
                    `【🌟JACKPOT】 ${playerName} が驚異の ${chain}連鎖 を達成！ [激レア！${superName}] とコイン${coinText}を引き当てました！！`
                );
                player.playSound('minecraft:ui.toast.challenge_complete');
            }
            else if (chain >= 5) {
                broadcastAnnouncement(
                    event.server,
                    `[{"text":"【🔥JACKPOT】 ","color":"red","bold":true},{"text":"${playerName} が大爆発！ ","color":"aqua"},{"text":"${chain}連鎖","color":"gold","bold":true},{"text":" でコイン${coinText}とアイテムをGET！！","color":"aqua"}]`,
                    `【🔥JACKPOT】 ${playerName} が大爆発！ ${chain}連鎖 でコイン${coinText}とアイテムをGET！！`
                );
                player.playSound('minecraft:entity.player.levelup');
            }
            else {
                player.playSound('minecraft:entity.player.levelup');
            }
        }

            // ==========================================
        // 💰 9. 通貨
        // ==========================================

        let coinMsgArr = [];


        if (
            champRank > 0
        ) {

            let goldC =
                champRank >= 3
                    ?
                    Math.floor(
                        Math.random() *
                        champRank
                    )
                    +
                    1
                    :
                    (
                        Math.random() < CD.champCoins.lowRankGoldChance
                            ? 1
                            : 0
                    );


            let ironC =
                Math.floor(
                    Math.random() *
                    (
                        champRank * CD.champCoins.ironPerRank
                    )
                )
                +
                champRank;


            let copperC =
                Math.floor(
                    Math.random() *
                    (
                        champRank * CD.champCoins.copperPerRank
                    )
                )
                +
                CD.champCoins.copperBase;


            if (
                goldC > 0
            ) {

                kjsGiveSplit(player, 'lightmanscurrency:coin_gold', goldC);


                gainedCoins.gold +=
                    goldC;


                coinMsgArr.push(
                    `§6金コイン x${goldC}`
                );

            }


            if (
                ironC > 0
            ) {

                kjsGiveSplit(player, 'lightmanscurrency:coin_iron', ironC);


                gainedCoins.iron +=
                    ironC;


                coinMsgArr.push(
                    `§7鉄コイン x${ironC}`
                );

            }


            if (
                copperC > 0
            ) {

                kjsGiveSplit(player, 'lightmanscurrency:coin_copper', copperC);


                gainedCoins.copper +=
                    copperC;


                coinMsgArr.push(
                    `§e銅コイン x${copperC}`
                );

            }

        }

        else if (zoneCoin) {

            // 資源ワールド：エリアごとの枚数（銅または鉄）。0枚のこともある
            let zn = Math.floor(Math.random() * (Number(zoneCoin.max) - Number(zoneCoin.min) + 1)) + Number(zoneCoin.min);

            if (zn > 0) {

                kjsGiveSplit(player, 'lightmanscurrency:coin_' + zoneCoin.coin, zn);

                gainedCoins[zoneCoin.coin] += zn;

                coinMsgArr.push(
                    (zoneCoin.coin === 'iron' ? '§7鉄コイン x' : '§e銅コイン x') + zn
                );

            }
        }

        else {

            let copperAmount =
                Math.floor(
                    Math.random() * (CD.normalCoins.copperMax - CD.normalCoins.copperMin + 1)
                )
                +
                CD.normalCoins.copperMin;


            if (isSpawnerMob) {

                copperAmount = CD.normalCoins.spawnerCopper;

            }


            kjsGiveSplit(player, 'lightmanscurrency:coin_copper', copperAmount);


            gainedCoins.copper +=
                copperAmount;


            coinMsgArr.push(
                `§e銅コイン x${copperAmount}`
            );


            let ironChance =
                isSpawnerMob
                    ? CD.normalCoins.spawnerIronChance
                    : CD.normalCoins.ironChance;

            // 2026-12-01：トラップで大量に倒せるモブは鉄コインの確率を半分に（10%→5%）
            if (!isSpawnerMob && KJS_TRAP_MOBS.includes(mobType)) ironChance = CD.normalCoins.trapIronChance;


            if (
                Math.random() <
                ironChance
            ) {

                kjsGiveSplit(player, 'lightmanscurrency:coin_iron', 1);


                gainedCoins.iron += 1;


                coinMsgArr.push(
                    `§7鉄コイン x1`
                );

            }
        }


        if (
            coinMsgArr.length > 0
        ) {

            player.tell(

                `§a【ドロップ】 §7[${mobNameDisplay}]§f ${coinMsgArr.join('、')} を手に入れた！`

            );


            player.playSound(
                'minecraft:entity.experience_orb.pickup'
            );

        }


        // 🌟 神話級アイテム（幻の宝物）は廃止（2026-12-12）
    }


    // ⚠ 資源ワールドの危険度エリア：敵モブのコインが少し増える（danger_zones.js）
    if (isHostile) {
        try { wqOnKill(player, entity); } catch (eWq) { console.warn('[coin_drops] 今週の依頼の記録に失敗: ' + eWq); }
        try { if (!(zoneCoin && champRank === 0)) dzCoinBonus(player, entity, gainedCoins); dzMobKill(player, entity, champRank); }
        catch (e) { console.warn('[coin_drops] 危険度エリアのコイン追加に失敗: ' + e); }
    }

    // 🏆 称号用の記録：報酬コインの累計（銅換算: 鉄=10, 金=100）
    kjsTitleCount(player, 'coin_value', gainedCoins.copper + gainedCoins.iron * 10 + gainedCoins.gold * 100);


    // ==========================================
    // 🎁 パーティアシスト報酬
    // ==========================================
    //
    // 2人:
    //   チケット 22%
    //   コイン   15%
    //
    // 3人:
    //   チケット 24%
    //   コイン   17%
    //
    // 4人以上:
    //   チケット 26%
    //   コイン   18%
    //
    // 5～6人でも4人時から増えない
    // ==========================================


    let cappedAssistPartySize =
        Math.min(
            partySize,
            CD.assistMaxParty
        );


    let assistTicketChance =
        CD.assist[2].ticket;

    let assistCoinChance =
        CD.assist[2].coin;


    if (
        cappedAssistPartySize === 3
    ) {

        assistTicketChance =
            CD.assist[3].ticket;

        assistCoinChance =
            CD.assist[3].coin;

    }

    else if (
        cappedAssistPartySize >= 4
    ) {

        assistTicketChance =
            CD.assist[4].ticket;

        assistCoinChance =
            CD.assist[4].coin;

    }


    // コインのおこぼれは廃止（2026-12-12）。チケットなどのおこぼれは続ける
    // 🌟 レアなドロップ（チケット・夢のカケラ・ファーム本体・幻の宝物・レア/レジェンダリーのパック）は、
    //    CD.sharedRareChance の確率で、範囲内のパーティメンバー全員に同じものが渡る。渡った分は、個別のおこぼれ抽選をしない
    if (
        partyMembersInRange.length > 0
    ) {

        rareDrops.forEach(r => {
            r.shared = Math.random() < Number(CD.sharedRareChance);
            if (r.shared) {
                partyMembersInRange.forEach(member => {
                    member.give(r.stack ? r.stack.copy() : Item.of(r.id, r.count || 1));
                    kjsTitleCount(member, 'assist_recv', 1);
                    kjsTitleCount(player, 'assist_given', 1);
                    member.playSound('minecraft:ui.toast.challenge_complete');
                });
                // レア以上だけ全体チャット。それ以外はパーティ全員にだけ知らせる（2026-12-12）
                (r.rare ? ['@a'] : partyMembersInRange.map(m => String(m.username)).concat([String(playerName)])).forEach(tg => event.server.runCommandSilent(`tellraw ${tg} [{"text":"【🎁みんなでゲット！】 ","color":"light_purple","bold":true},{"text":"${playerName} の${kjsJsonEsc(mobNameDisplay)}討伐で、パーティ全員が ","color":"yellow"},{"text":"[${kjsJsonEsc(r.name)}]","color":"aqua","bold":true},{"text":" をゲット！","color":"yellow"}]`));
            }
        });

        partyMembersInRange.forEach(
            member => {

                // ==========================================
                // 🎫 チケットおこぼれ（全員に渡った分は除く）
                // ==========================================

                rareDrops.forEach(
                    ticket => {

                        if (ticket.shared || ticket.assist === false) return;

                        if (
                            Math.random() <
                            assistTicketChance
                        ) {

                            member.give(
                                Item.of(ticket.id, ticket.count || 1)
                            );
                            kjsTitleCount(member, 'assist_recv', 1);
                            kjsTitleCount(player, 'assist_given', 1);


                            if (!ticket.rare) { member.tell('§d【🎁おこぼれチャンス！】 §f' + playerName + ' の討伐によるおこぼれで §b[' + ticket.name + '] §fをゲット！'); member.playSound('minecraft:ui.toast.challenge_complete'); return; }
                            broadcastAnnouncement(

                                event.server,

                                `[{"text":"【🎁おこぼれチャンス！】 ","color":"light_purple","bold":true},{"text":"${playerName} の${kjsJsonEsc(mobNameDisplay)}討伐によるおこぼれで、","color":"yellow"},{"text":"${member.username}","color":"green","bold":true},{"text":" が "},{"text":"[${ticket.name}]","color":"aqua","bold":true},{"text":" をゲット！","color":"yellow"}]`,

                                `【🎁おこぼれチャンス！】 ${playerName} の${mobNameDisplay}討伐によるおこぼれで、 ${member.username} が [${ticket.name}] をゲット！`

                            );


                            member.playSound(
                                'minecraft:ui.toast.challenge_complete'
                            );

                        }
                    }
                );
            }
        );
    }
});
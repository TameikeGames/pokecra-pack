// ==========================================
// 🎟️ ガチャチケット使用時の処理
// ==========================================
// 【修正】
// ・mod_items.json は 00_common.js で読み込み済みのもの(KJS_MOD_ITEMS)を使う
//   （以前は右クリックのたびにファイルを読み直していた）
// ・景品を渡せたときだけチケットを消費する
//   （以前は先にチケットを減らしていたため、無効なIDを引くとチケットだけ消えていた）
// ・「ticket」を含む他MODのアイテムに反応しないよう、自作チケットのIDで完全一致判定
// ※ getMobCard は 00_common.js に移動
// ==========================================

const KJS_TICKET_IDS = pkData('server/ticket_use', 'KJS_TICKET_IDS');

// ------------------------------------------
// ⚔️ 武器チケットの出現率
// ------------------------------------------
// ランクごとの確率（合計100）。ルーン = ルーンの力が付いたネザライト級武器
// 通常の武器チケット（渋め）
const WEAPON_TIER_RATES = pkData('server/ticket_use', 'WEAPON_TIER_RATES');
// 上武器チケット（鉄なし・伝説は約20回に1回）
const PREMIUM_WEAPON_TIER_RATES = pkData('server/ticket_use', 'PREMIUM_WEAPON_TIER_RATES');

// 通常武器：武器種ごとの重み（重い・高火力の武器種ほど小さい＝出にくい）
const WEAPON_TYPE_WEIGHTS = pkData('server/ticket_use', 'WEAPON_TYPE_WEIGHTS');

// 伝説（ユニーク）武器：★1〜★4。★が高いほど出にくい
// ★の重み: ★1=8 / ★2=4 / ★3=2 / ★4=1（伝説ランク内での比率）
const UNIQUE_STAR_WEIGHTS = pkData('server/ticket_use', 'UNIQUE_STAR_WEIGHTS');
const UNIQUE_STARS = pkData('server/ticket_use', 'UNIQUE_STARS');

function weaponWeight(id) {
    let name = String(id).split(':')[1] || '';
    if (UNIQUE_STARS[name] !== undefined) return UNIQUE_STAR_WEIGHTS[UNIQUE_STARS[name]];
    let m = name.match(/^(?:iron|gold|diamond|netherite|runic)_(.+)$/);
    if (m && WEAPON_TYPE_WEIGHTS[m[1]] !== undefined) return WEAPON_TYPE_WEIGHTS[m[1]];
    return UNIQUE_STAR_WEIGHTS[2]; // 表にない武器は★2扱い
}

// 重み付き抽選（weightFn が各要素の重みを返す）
function weightedPick(arr, weightFn) {
    if (!arr || arr.length === 0) return null;
    let total = 0;
    arr.forEach(x => total += weightFn(x));
    let r = Math.random() * total;
    for (let i = 0; i < arr.length; i++) {
        r -= weightFn(arr[i]);
        if (r < 0) return arr[i];
    }
    return arr[arr.length - 1];
}

// すべてのチケット：この確率で「当たり！」になり、使ったのと同じチケットがもう1枚もらえる（2026-12-12。以前は中身が2個になる仕組みだった）
const KJS_TICKET_DOUBLE_CHANCE = pkData('server/ticket_use', 'KJS_TICKET_DOUBLE_CHANCE');
// 続けて使う時の待ち時間（ミリ秒）。二重に反応するのを防ぐだけの短い時間。右クリックを押しっぱなしにすると約200ミリ秒ごとに使うので、それより短くしておく
const KJS_TICKET_COOL_MS = pkData('server/ticket_use', 'KJS_TICKET_COOL_MS');
const KJS_TICKET_LAST = {};   // UUID → 最後に使った時刻
const KJS_TICKET_MSG = {};    // UUID → 「空きがない」と最後に言った時刻（言いすぎ防止）
pkForgetOnLogout(KJS_TICKET_LAST, true);
pkForgetOnLogout(KJS_TICKET_MSG, true);

// 連打よけ。使ってよければ true
function kjsTicketCool(player) {
    let id = String(player.uuid), now = Date.now();
    if (KJS_TICKET_LAST[id] && now - KJS_TICKET_LAST[id] < Number(KJS_TICKET_COOL_MS)) return false;
    KJS_TICKET_LAST[id] = now;
    return true;
}
function kjsTicketFull(player) {
    let id = String(player.uuid), now = Date.now();
    if (KJS_TICKET_MSG[id] && now - KJS_TICKET_MSG[id] < 1500) return;
    KJS_TICKET_MSG[id] = now;
    player.tell('§c持ち物に空きがありません。1マス空けてから使ってください。§7（チケットは減っていません）');
}
// どのチケットも、使う前（抽選の前）に必ずこれを通す。使ってよければ true
// 空きは、手に持っているチケットのマスのほかに1マス。景品と「当たり！」の両方がこれで必ず入る
//   （2枚以上：当たりは手元の束に戻り、景品が空きへ ／ 最後の1枚：使って空いたマスと、もう1マスに入る）
function kjsTicketReady(player) {
    if (!kjsTicketCool(player)) return false;
    if (pkBagFree(pkBagOpen(player)) >= 1) return true;
    kjsTicketFull(player);
    return false;
}

// 装飾品チケット：帽子袋が出る確率と、帽子袋のレアリティ（割合。合計1）
const COSMETIC_HATBAG = pkData('server/ticket_use', 'COSMETIC_HATBAG');
// 旧モブファームチケット：アップグレードが出る確率（残りは本体）
const OLD_MOBFARM_UPGRADE_CHANCE = pkData('server/ticket_use', 'OLD_MOBFARM_UPGRADE_CHANCE');

// 当たり！：KJS_TICKET_DOUBLE_CHANCE の確率で、使ったのと同じチケットをもう1枚渡して演出を出す。当たったら true
// （各チケットの使用処理から、景品を渡したあとに呼ぶ。色違い引換券など「券」には呼ばない）
function kjsTicketBonus(player, ticketId) {
    if (!(Math.random() < Number(KJS_TICKET_DOUBLE_CHANCE))) return false;
    player.give(Item.of(ticketId));
    kjsTicketBonusShow(player, ticketId, 1);
    return true;
}
// 当たり！の演出だけ（渡すのは呼ぶ側。count＝もらえた枚数）
function kjsTicketBonusShow(player, ticketId, count) {
    let nm = ticketId;
    try { nm = Item.of(ticketId).getHoverName().getString(); } catch (e) { }
    let u = player.username;
    player.server.runCommandSilent(`title ${u} times 5 40 15`);
    player.server.runCommandSilent(`title ${u} subtitle {"text":"${kjsJsonEsc(nm)} が${count === 1 ? 'もう1' : count}枚！","color":"yellow"}`);
    player.server.runCommandSilent(`title ${u} title {"text":"★ 当たり！ ★","color":"gold","bold":true}`);
    player.server.runCommandSilent(`execute at ${u} run particle minecraft:totem_of_undying ~ ~1 ~ 0.4 0.6 0.4 0.3 40`);
    player.tell('§e§l[当たり！] §r§f' + nm + ' §fが' + (count === 1 ? 'もう1' : count) + '枚もらえた！');
    player.playSound('minecraft:ui.toast.challenge_complete');
    player.playSound('minecraft:entity.firework_rocket.twinkle');
}
ItemEvents.rightClicked(event => {
    let player = event.player;
    if (String(event.hand) !== 'MAIN_HAND') return;
    let itemId = String(event.item.id);
    if (!KJS_TICKET_IDS.includes(itemId)) return;

    let lists = KJS_MOD_ITEMS;
    if (!lists) {
        player.tell('§c[システムエラー] mod_items.json が読み込めていません！');
        return;
    }
    // 色違いポケモン引換券はポケモンが出るだけなので、持ち物の空きは見ない
    if (itemId === 'kubejs:shiny_pokemon_ticket' ? !kjsTicketCool(player) : !kjsTicketReady(player)) return;
    // チケットを消費して景品を渡す。15%で当たり！（同じチケットがもう1枚）。色違いポケモン引換券は「～券」なので当たりなし
    if (kjsTicketOnce(player, itemId, lists, event.item) === false) return;
    if (itemId !== 'kubejs:shiny_pokemon_ticket') kjsTicketBonus(player, itemId);
});

// チケット1回分の抽選。item を渡したときだけチケットを1枚消費する。失敗したら false
function kjsTicketOnce(player, itemId, lists, item) {

    // --- 🪑 家具チケット ---
    if (itemId === 'kubejs:furniture_ticket') {
        let reward = pickRandom(lists.tanuki_decor);
        if (!reward) {
            player.tell('§c[家具チケット] 景品リストが空です。管理者に連絡してください。');
            return false;
        }
        if (item) item.shrink(1);
        if (item) kjsTitleCount(player, 'tickets', 1);
        player.give(reward);
        player.playSound('minecraft:entity.player.levelup');
        player.tell('§a[家具チケット] §fガチャから家具を手に入れた！');
        return;
    }

    // --- ⚔️ 武器チケット ---
    if (itemId === 'kubejs:weapon_ticket') {
        // ランク → 武器 の2段階抽選。ランク内も強い武器ほど出にくい（WEAPON_* の表で調整）
        let tier = weightedPick(WEAPON_TIER_RATES.filter(t => lists[t.list] && lists[t.list].length > 0), t => t.weight);
        let isJackpot = tier && tier.list === 'swords_mythic';
        let isIron = tier && tier.list === 'swords_iron';
        let reward = tier ? weightedPick(lists[tier.list], weaponWeight) : null;
        if (!reward) {
            player.tell('§c[武器チケット] 景品リストが空です。管理者に連絡してください。');
            return false;
        }
        if (item) item.shrink(1);
        if (item) kjsTitleCount(player, 'tickets', 1);
        player.give(reward);
        if (isJackpot) {
            player.tell('§6[武器チケット] §e超大当たり！伝説の武器を引き当てた！');
        }

        // 🏆 称号用の記録（鉄の武器の回数・連続記録、伝説なしの連続記録）
        if (isIron) kjsTitleCount(player, 'weapon_iron', 1);
        kjsTitleSet(player, 'weapon_iron_streak', isIron ? kjsTitleGet(player, 'weapon_iron_streak') + 1 : 0);
        kjsTitleSet(player, 'weapon_no_mythic_streak', isJackpot ? 0 : kjsTitleGet(player, 'weapon_no_mythic_streak') + 1);
        kjsTitleSet(player, 'weapon_iron_streak_max', Math.max(kjsTitleGet(player, 'weapon_iron_streak_max'), kjsTitleGet(player, 'weapon_iron_streak')));
        kjsTitleSet(player, 'weapon_no_mythic_streak_max', Math.max(kjsTitleGet(player, 'weapon_no_mythic_streak_max'), kjsTitleGet(player, 'weapon_no_mythic_streak')));
        if (isJackpot) kjsTitleFlag(player, 'mythic_sword');
        player.playSound(isJackpot ? 'minecraft:ui.toast.challenge_complete' : 'minecraft:entity.player.levelup');
        return;
    }

    // --- 👑 上武器チケット ---
    if (itemId === 'kubejs:premium_weapon_ticket') {
        let tier = weightedPick(PREMIUM_WEAPON_TIER_RATES.filter(t => lists[t.list] && lists[t.list].length > 0), t => t.weight);
        let isJackpot = tier && tier.list === 'swords_mythic';
        let reward = tier ? weightedPick(lists[tier.list], weaponWeight) : null;
        if (!reward) {
            player.tell('§c[上武器チケット] 景品リストが空です。管理者に連絡してください。');
            return false;
        }
        if (item) item.shrink(1);
        if (item) kjsTitleCount(player, 'tickets', 1);
        kjsTitleCount(player, 'premium_tickets', 1);
        player.give(reward);
        if (isJackpot) {
            kjsTitleFlag(player, 'mythic_sword');
            let star = UNIQUE_STARS[String(reward).split(':')[1]] || 2;
            let stars = '';
            for (let i = 0; i < star; i++) stars += '★';
            player.tell('§6[上武器チケット] §e大当たり！伝説の武器を引き当てた！ §6' + stars);
            if (star >= 4) {
                broadcastAnnouncement(player.server, null, '【上武器チケット】' + player.username + ' さんが ★4 の伝説の武器を引き当てた！');
            }
        } else {
            player.tell('§d[上武器チケット] §f武器を手に入れた！');
        }
        player.playSound(isJackpot ? 'minecraft:ui.toast.challenge_complete' : 'minecraft:entity.player.levelup');
        return;
    }

    // --- 🌟 色違いポケモン引換券 ---
    if (itemId === 'kubejs:shiny_pokemon_ticket') {
        let pick = pickRandom(SHINY_POOL);
        if (!pick) {
            player.tell('§c[色違い引換券] 抽選対象が空です。管理者に連絡してください。');
            return false;
        }
        // ※コマンドの戻り値は成功時も0になり得るので判定に使わない（増殖防止のため先に消費する）
        if (item) item.shrink(1);
        player.server.runCommandSilent(`pokegive ${player.username} ${pick[0]} shiny lvl:5`);
        console.info('[ticket_use] 色違い引換券: ' + player.username + ' → No.' + pick[0] + ' ' + pick[1]);
        if (item) kjsTitleCount(player, 'tickets', 1);
        kjsTitleCount(player, 'shiny_tickets', 1);
        player.tell('§b[色違い引換券] §e✨色違いの §f' + pick[1] + ' §e(Lv5) を手に入れた！ §7手持ちかPCを確認してね');
        player.playSound('minecraft:ui.toast.challenge_complete');
        return;
    }

    // --- 🎩 装飾品チケット ---
    if (itemId === 'kubejs:cosmetic_ticket') {
        let roll = Math.random();

        if (roll < COSMETIC_HATBAG.chance) {
            let hatBags = ['simplehats:hatbag_common', 'simplehats:hatbag_uncommon', 'simplehats:hatbag_rare', 'simplehats:hatbag_epic'];
            let bagRoll = Math.random();
            let w = COSMETIC_HATBAG.weights, c1 = w.common, c2 = Math.round((c1 + w.uncommon) * 1e9) / 1e9, c3 = Math.round((c2 + w.rare) * 1e9) / 1e9;
            let reward = bagRoll < c1 ? hatBags[0] : (bagRoll < c2 ? hatBags[1] : (bagRoll < c3 ? hatBags[2] : hatBags[3]));

            if (item) item.shrink(1);
            if (item) kjsTitleCount(player, 'tickets', 1);
            player.give(reward);
            player.tell('§d[装飾品チケット] §e帽子袋を入手しました！');
        } else {
            let reward = pickRandom(lists.weavers_cosmetics);
            if (!reward) {
                player.tell('§c[装飾品チケット] 景品リストが空です。管理者に連絡してください。');
                return false;
            }
            if (item) item.shrink(1);
            if (item) kjsTitleCount(player, 'tickets', 1);
            player.give(reward);
            player.tell('§a[装飾品チケット] §e装飾品を入手しました！');
        }
        player.playSound('minecraft:entity.player.levelup');
        return;
    }

    // --- 🐄 モブファームチケット ---
    // mobfarm_base_ticket = 本体だけ / mobfarm_upgrade_ticket = アップグレードだけ / 旧 mobfarm_ticket = 半々
    if (itemId === 'kubejs:mobfarm_ticket' || itemId === 'kubejs:mobfarm_base_ticket' || itemId === 'kubejs:mobfarm_upgrade_ticket') {
        let isUpgrade = itemId === 'kubejs:mobfarm_upgrade_ticket'
            ? true
            : (itemId === 'kubejs:mobfarm_base_ticket' ? false : Math.random() < OLD_MOBFARM_UPGRADE_CHANCE);
        let reward = pickRandom(isUpgrade ? lists.mobfarm_upgrades : lists.mobfarm_farms);
        if (!reward) {
            player.tell('§c[モブファームチケット] 景品リストが空です。管理者に連絡してください。');
            return false;
        }
        if (item) item.shrink(1);
        if (item) kjsTitleCount(player, 'tickets', 1);
        player.give(reward);
        if (isUpgrade) {
            player.tell('§b[モブファームチケット] §fファーム用のアップグレードを手に入れた！');
        } else {
            player.tell('§a[モブファームチケット] §fファームの土台を手に入れた！');
        }
        player.playSound('minecraft:entity.player.levelup');
    }
}

// ==========================================
// ⚔️ ポケモン討伐報酬（アイテムのドロップ ＋ コイン ＋ アシストシステム）
// ==========================================
// 2026-12-12 作り直し：
//   アイテムは「1体倒すごとにエリアごとの確率（rate）で1回だけ抽選」→ 当たったら種類（ボール・レアリティ別チケット・捕獲カード）を決めて1つ出す。
//   確率と中身は kubejs/config/pokecra/server/pixelmon_level_rewards.json の PLR.drop
//   （コインは今までどおり、倒したポケモンのレベル帯ごと）

// getPartyNumFromTags は 00_common.js に移動
const PLR = pkData('server/pixelmon_level_rewards', 'PLR');

// 重みつきで1つ選ぶ。list の要素の idx 番目が重み
function plrPick(list, idx) {
    let total = 0;
    list.forEach(e => { total += Number(e[idx]); });
    let r = Math.random() * total;
    for (let i = 0; i < list.length; i++) {
        if (r < Number(list[i][idx])) return list[i];
        r -= Number(list[i][idx]);
    }
    return list[list.length - 1];
}

// ドロップ抽選（ポケモンも資源ワールドの敵モブも同じ表を使う。2026-12-12）。
//   kind    ：'pokemon' か 'mob'。表の中で「mob」「pokemon」と書いてある行は、その種類のときだけ出る（夢のカケラ＝敵モブ、ポケソウル＝ポケモン）
//   mult    ：当たる確率に掛ける倍率（パーティ・スポナー・エリートなど）
//   資源ワールドの外では何も出ない（null を返す）
// 当たったら player に渡して、{ group, name, id, count, area } を返す（外れなら null）
function plrRollDrop(player, entity, mult, kind) {
    let D = PLR.drop;
    let area = -1;
    try { area = dzAreaOf(entity); } catch (e) { }
    if (area < 0) return null;
    if (area >= D.areas.length) area = D.areas.length - 1;
    let A = D.areas[area];

    if (!(Math.random() < Number(A.rate) / 100 * mult)) return null;

    // 種類（ball / common〜legend / card）
    let gl = [];
    for (let k in A.groups) gl.push([k, A.groups[k]]);
    let group = plrPick(gl, 1)[0];

    if (group === 'ball') {
        // ボールはボールチケットで出る（右クリックでボールに。ball_ticket.js）
        let dc = pkData('server/ball_ticket', 'BT').dropCount;
        let n = Number(dc[0]) + Math.floor(Math.random() * (Number(dc[1]) - Number(dc[0]) + 1));
        player.give(Item.of('kubejs:ball_ticket', n));
        return { group: group, name: 'ボールチケット x' + n, id: 'kubejs:ball_ticket', count: n, area: area };
    }
    if (group === 'card') {
        // 捕獲カードパック（ノーマル・レア）が出る。中身は開けたときに決まる（card_packs.js）
        let packKey = String(plrPick(A.cards, 1)[0]);
        player.give(Item.of('kubejs:card_pack_' + packKey));
        return { group: group, name: pkData('server/card_packs', 'CP').packs[packKey].name, id: 'kubejs:card_pack_' + packKey, count: 1, area: area };
    }

    // チケットなど（レアリティ別の表。種類が違う行は除く）
    let list = (D.lists[group] || []).filter(r => !r[3] || r[3] === kind);
    // 2026-12-20：敵モブのレア枠だけ、別の表（mobRare）を使う。ポケモンの表と、スーパーレア枠は変えない
    if (group === 'rare' && kind === 'mob' && D.mobRare && D.mobRare.length > 0) list = D.mobRare;
    if (list.length === 0) return null;
    let it = plrPick(list, 2);
    let id = it[0], name = it[1];
    if (id === '#tm_ticket') {
        let gen = Math.floor(Math.random() * 9) + 1;
        id = 'kubejs:tm_ticket_gen' + gen;
        name = '技マシンチケット・第' + gen + '世代';
    } else if (id === '#hat_bag') {
        let hr = Math.random() * 100;
        let hw = PLR.hatBagWeights;   // 合計100
        let bag = hr < hw.common ? 'common' : hr < hw.common + hw.uncommon ? 'uncommon' : hr < hw.common + hw.uncommon + hw.rare ? 'rare' : 'epic';
        id = 'simplehats:hatbag_' + bag;
        name = { common: 'コモン', uncommon: 'アンコモン', rare: 'レア', epic: 'エピック' }[bag] + 'の帽子袋';
    }
    player.give(id);
    if (id === 'kubejs:poke_soul') kjsTitleCount(player, 'souls', 1);
    if (id === 'kubejs:dream_shard') kjsTitleCount(player, 'dreams', 1);
    return { group: group, name: name, id: id, count: 1, area: area };
}

// レア以上（全体チャットに出す）か。レア・スーパーレア・レジェンドの枠と、レア・レジェンダリーのパック（2026-12-12）
function plrIsRare(d) {
    return d.group === 'rare' || d.group === 'super' || d.group === 'legend' || d.id === 'kubejs:card_pack_rare' || d.id === 'kubejs:card_pack_legend';
}

// 当たったドロップをチャットで知らせる（2026-12-12 書き方を統一）
//   ふつう（ボール・普通・アンコモン・ノーマルのパック）：本人だけに「○○をドロップした！」
//   レア（レアの枠・レアのパック）：全体チャットに「[レア！○○]」
//   スーパーレア以上：全体チャットに「[激レア！○○]」
//   who = 「ポケモン」「モブ」など。全体向けのお知らせでは、エリアの後ろに付く
function plrNotify(server, player, dropped, who) {
    let g = dropped.group;
    if (g === 'card' && dropped.id === 'kubejs:card_pack_rare') g = 'rare';
    let playerName = player.username;
    let nameEsc = kjsJsonEsc(dropped.name);
    if (g === 'super' || g === 'legend') {
        server.runCommandSilent(`tellraw @a [{"text":"【お知らせ】 ","color":"yellow"},{"text":"${playerName} がエリア${dropped.area}の${who}から "},{"text":"[激レア！${nameEsc}]","color":"light_purple","bold":true},{"text":" をドロップした！！"}]`);
        player.playSound('minecraft:ui.toast.challenge_complete');
    } else if (g === 'rare') {
        server.runCommandSilent(`tellraw @a [{"text":"【お知らせ】 ","color":"yellow"},{"text":"${playerName} がエリア${dropped.area}の${who}から "},{"text":"[レア！${nameEsc}]","color":"aqua","bold":true},{"text":" をドロップした！","color":"white"}]`);
        player.playSound('minecraft:entity.player.levelup');
    } else {
        server.runCommandSilent(`tellraw ${playerName} [{"text":"【ドロップ】 ","color":"green"},{"text":"[${nameEsc}]","color":"aqua"},{"text":" をドロップした！","color":"white"}]`);
        player.playSound('minecraft:entity.experience_orb.pickup');
    }
}
EntityEvents.drops(event => {
    const entity = event.entity;

    // Pixelmon以外は無視
    if (!entity || !entity.type.startsWith('pixelmon:')) return;
    // ポケクラダンジョンの中で倒したポケモンからは、ふだんの報酬を出さない（2026-12-10）
    if (entity.tags.contains('safari_wild')) return;

    const source = event.source.actual;
    let player = null;

    // プレイヤー自身、もしくは「自分のポケモン」が倒したか判定
    if (source && source.isPlayer()) {
        player = source;
    } else if (source && source.owner && source.owner.isPlayer()) {
        player = source.owner;
    }

    if (!player) return;

    let playerName = player.username;

    // ==========================================
    // 🤝 チーム（パーティ）判定とマルチボーナスの計算
    // ==========================================
    let teamId = getPartyNumFromTags(player);
    let partyMembersInRange = [];

    if (teamId !== '') {
        let playersInLevel = event.level.getPlayers();
        playersInLevel.forEach(p => {
            if (p.username !== playerName && getPartyNumFromTags(p) === teamId) {
                if (p.distanceToEntity(player) <= 50) {
                    partyMembersInRange.push(p);
                }
            }
        });
    }

    let partySize = partyMembersInRange.length + 1;
    let partyBonus = 1.0;
    if (partySize === 2) partyBonus = PLR.partyBonus2;
    else if (partySize >= 3) partyBonus = PLR.partyBonus3;

    let gainedCoins = { gold: 0, iron: 0, copper: 0 };
    let gainedTickets = [];

    let pokeLevel = 1;
    // ポケモンのレベルは Pixelmon の API から取る（以前はエンティティのNBTを毎回まるごと4回作っていて重かった）
    try {
        pokeLevel = Number(entity.getPokemon().getPokemonLevel()) || 1;
    } catch (e) {
        let nbt = entity.nbt;
        if (nbt && nbt.Level) pokeLevel = Number(nbt.Level) || 1;
    }

    // ==========================================
    // 🎁 アイテムのドロップ（エリアごとの確率で1回だけ抽選）
    // ==========================================
    let dropped = null;
    try {
        dropped = plrRollDrop(player, entity, partyBonus, 'pokemon');
    } catch (e) {
        console.error('[pixelmon_level_rewards] ドロップ抽選に失敗: ' + e);
    }

    if (dropped) {
        plrNotify(event.server, player, dropped, 'ポケモン');
        // パーティのおこぼれ・全員共有の対象：コイン以外のアイテムすべて（ボール・パックも）
        gainedTickets.push({ id: dropped.id, name: dropped.name, count: dropped.count, rare: plrIsRare(dropped), isItem: (dropped.group !== 'ball' && dropped.group !== 'card') });
    }
    // ==========================================
    // 💰 コインの抽選（レベル帯ごと）
    // ==========================================
    let giveGold = false, goldMin = 0, goldMax = 0, goldChance = 0;
    let giveIron = false, ironMin = 0, ironMax = 0, ironChance = 0;
    let giveCopper = false, copperMin = 0, copperMax = 0, copperChance = 0;

    // レベル帯は JSON の levelBands（上から順に、minLevel 以上なら使う）。gold/iron/copper が null ならそのコインは出ない
    let band = PLR.levelBands.find(b => pokeLevel >= b.minLevel) || PLR.levelBands[PLR.levelBands.length - 1];
    if (band.gold) { giveGold = true; goldChance = band.gold.chance; goldMin = band.gold.min; goldMax = band.gold.max; }
    if (band.iron) { giveIron = true; ironChance = band.iron.chance; ironMin = band.iron.min; ironMax = band.iron.max; }
    if (band.copper) { giveCopper = true; copperChance = band.copper.chance; copperMin = band.copper.min; copperMax = band.copper.max; }

    let coinMsg = "", coinColor = "white";

    if (giveGold && Math.random() < (goldChance * partyBonus)) {
        let count = Math.floor(Math.random() * (goldMax - goldMin + 1)) + goldMin;
        player.give(Item.of('lightmanscurrency:coin_gold', count));
        coinMsg = `金コイン x${count}`; coinColor = "gold"; gainedCoins.gold += count;
    }
    else if (giveIron && Math.random() < (ironChance * partyBonus)) {
        let count = Math.floor(Math.random() * (ironMax - ironMin + 1)) + ironMin;
        player.give(Item.of('lightmanscurrency:coin_iron', count));
        coinMsg = `鉄コイン x${count}`; coinColor = "gray"; gainedCoins.iron += count;
    }
    else if (giveCopper && Math.random() < (copperChance * partyBonus)) {
        let count = Math.floor(Math.random() * (copperMax - copperMin + 1)) + copperMin;
        player.give(Item.of('lightmanscurrency:coin_copper', count));
        coinMsg = `銅コイン x${count}`; coinColor = "yellow"; gainedCoins.copper += count;
    }

    if (coinMsg !== "") {
        event.server.runCommandSilent(`tellraw ${playerName} [{"text":"【ドロップ】 ","color":"green"},{"text":"${coinMsg}","color":"${coinColor}"},{"text":" を手に入れた！","color":"white"}]`);
        player.playSound('minecraft:entity.experience_orb.pickup');
    }

    // 🏆 称号用の記録：報酬コインの累計（銅換算）
    kjsTitleCount(player, 'coin_value', gainedCoins.copper + gainedCoins.iron * 10 + gainedCoins.gold * 100);

    // ==========================================
    // 🎁 パーティのおこぼれ（アイテムだけ。コインのおこぼれは 2026-12-12 に廃止）
    // ==========================================
    // ・コイン以外のドロップは、PLR.sharedRareChance の確率で、範囲内のパーティ全員に同じものが渡る
    // ・共有されなかったチケット類は（ボール・パックを除く）、パーティ仲間ごとに assistTicketChance の確率
    if (partyMembersInRange.length > 0) {
        gainedTickets.forEach(ticket => {
            if (Math.random() < PLR.sharedRareChance) {
                partyMembersInRange.forEach(member => {
                    member.give(Item.of(ticket.id, ticket.count || 1));
                    kjsTitleCount(member, 'assist_recv', 1);
                    kjsTitleCount(player, 'assist_given', 1);
                    member.playSound('minecraft:ui.toast.challenge_complete');
                });
                // レア以上だけ全体チャット。それ以外はパーティ全員にだけ知らせる（2026-12-12）
                let shareSel = ticket.rare ? '@a' : partyMembersInRange.map(m => String(m.username)).concat([String(playerName)]).join(',');
                if (ticket.rare) event.server.runCommandSilent(`tellraw @a [{"text":"【🎁みんなでゲット！】 ","color":"light_purple","bold":true},{"text":"${playerName} のLv${pokeLevel}ポケモン討伐で、パーティ全員が ","color":"yellow"},{"text":"[${kjsJsonEsc(ticket.name)}]","color":"aqua","bold":true},{"text":" をゲット！","color":"yellow"}]`);
                else shareSel.split(',').forEach(nm => event.server.runCommandSilent(`tellraw ${nm} [{"text":"【🎁みんなでゲット！】 ","color":"light_purple"},{"text":"パーティ全員が "},{"text":"[${kjsJsonEsc(ticket.name)}]","color":"aqua"},{"text":" をゲット！"}]`));
                ticket.shared = true;
            }
        });

        partyMembersInRange.forEach(member => {
            gainedTickets.forEach(ticket => {
                if (ticket.shared || !ticket.isItem) return;
                if (Math.random() < PLR.assistTicketChance) {
                    member.give(Item.of(ticket.id));
                    kjsTitleCount(member, 'assist_recv', 1);
                    kjsTitleCount(player, 'assist_given', 1);
                    event.server.runCommandSilent(`tellraw ${ticket.rare ? '@a' : member.username} [{"text":"【🎁おこぼれチャンス！】 ","color":"light_purple","bold":true},{"text":"${playerName} のLv${pokeLevel}ポケモン討伐によるおこぼれで、","color":"yellow"},{"text":"${member.username}","color":"green","bold":true},{"text":" が "},{"text":"[${kjsJsonEsc(ticket.name)}]","color":"aqua","bold":true},{"text":" をゲット！","color":"yellow"}]`);
                    member.playSound('minecraft:ui.toast.challenge_complete');
                }
            });
        });
    }
});
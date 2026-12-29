// ==========================================
// 🎱 ボールチケット（2026-12-12）
// ==========================================
// kubejs:ball_ticket を右クリックすると、ボールが1個ランダムに出る（しゃがんで右クリックで、持っている分をまとめて開ける）。
// 0.5%（BT.masterChance）でマスターボール。ほかのボール（クイックボール・古代のボール3種を含む）はすべて同じ確率。
// 15%で「当たり！」：同じチケットがもう1枚もらえる（kjsTicketBonus は ticket_use.js）
// 中身・確率は kubejs/config/pokecra/server/ball_ticket.json の BT。出荷箱では鉄コイン1枚に売れる（extra/pokecra_shipping.zip）
// ==========================================
const BT = pkData('server/ball_ticket', 'BT');

ItemEvents.rightClicked(event => {
    let player = event.player;
    if (String(event.hand) !== 'MAIN_HAND') return;
    if (String(event.item.id) !== 'kubejs:ball_ticket') return;

    if (!kjsTicketCool(player)) return;

    // 1枚ずつ下書きして、最後に1回で書きこむ。空きは抽選の前に見る（00_common.js の「持ち物の下書き」）
    let want = player.crouching ? Number(event.item.count) : 1, slot = Number(player.inventory.selected);
    let bag = pkBagOpen(player), used = 0, master = 0, bonus = 0;
    let got = {};      // ボールの名前 → 数
    try {
        for (; used < want; used++) {
            // ボールに1マス。最後の1枚を使う時は「当たり！」にもう1マス（使って空くマスも数える）
            if (pkBagFree(bag) < 1) break;
            pkBagTake(bag, slot, 1);
            let ball = BT.master;
            if (Math.random() < Number(BT.masterChance)) master++;
            else {
                ball = BT.balls[Math.floor(Math.random() * BT.balls.length)];
                got[ball[1]] = (got[ball[1]] || 0) + 1;
            }
            let hit = Math.random() < Number(KJS_TICKET_DOUBLE_CHANCE);
            if (!pkBagPut(bag, Item.of(ball[0])) || (hit && !pkBagPut(bag, Item.of('kubejs:ball_ticket')))) throw new Error('入りきらない');
            if (hit) bonus++;
        }
    } catch (e) {
        console.error('[ball_ticket] 失敗（何も減らしていない）: ' + e);
        player.tell('§c[ボールチケット] うまく開けられませんでした。チケットは減っていません。');
        return;
    }
    if (used === 0) { kjsTicketFull(player); return; }
    if (!pkBagSave(player, bag)) { player.tell('§c[ボールチケット] うまく開けられませんでした。チケットは減っていません。'); return; }

    kjsTitleCount(player, 'tickets', used);
    for (let name in got) player.tell('§b[ボールチケット] §f' + name + ' x' + got[name] + ' §fを手に入れた！');
    if (used < want) player.tell('§e[ボールチケット] 持ち物がいっぱいなので、' + used + '枚で止めました。残りのチケットは減っていません。');
    if (master > 0) {
        pkTellraw(player.server, '@a', [{ text: '【お知らせ】 ', color: 'yellow' }, { text: player.username + ' が ' }, { text: '[激レア！マスターボール]', color: 'light_purple', bold: true }, { text: ' をボールチケットから引き当てた！！' }]);
        player.playSound('minecraft:ui.toast.challenge_complete');
    } else {
        player.playSound('minecraft:entity.experience_orb.pickup');
    }
    // 15%で当たり！（開けた枚数ぶん抽選した結果を、まとめて1回だけ見せる）
    if (bonus > 0) kjsTicketBonusShow(player, 'kubejs:ball_ticket', bonus);
});

// ==========================================
// 🏪 LMC自販機の在庫補充用（管理者のみ・OP権限2）
// ==========================================
// /lmcstock farms [個数]          … モブファーム本体 全10種を指定個数ずつ（省略時5）
// /lmcstock bond [個数]           … 絆コインの景品交換所の景品 全種類を指定個数ずつ（省略時5）
// /lmcstock cards <ランク> [枚数]  … 捕獲カードをランク別に指定枚数ずつ（省略時5）
//    ランク: c（15種）/ b（16種）/ a（7種）/ passive（動物 30種）/ water（魚 3種）
//
// 捕獲カードは、モブのドロップ・チケットと同じ getMobCard（00_common.js）で作るので、
// 自販機の取引に登録したカードと、実際に出回っているカードが同じ物として扱われる。
// （JEI からドラッグした見本はカードの中身が空なので、在庫と一致せず「取引できない」になる）
// 一覧は kubejs/config/mod_items.json の mobfarm_* を使う（ドロップと同じ表）
// ==========================================

const LMCSTOCK_WATER = pkData('server/lmc_stock_give', 'LMCSTOCK_WATER');

// /lmcstock bond [個数] … 絆コインの景品交換所に並べる物を全種類、指定個数ずつ（省略時5）
// 値段（絆コイン）の目安はコメントの数字。自販機の取引に登録するときに使う
const LMCSTOCK_BOND = pkData('server/lmc_stock_give', 'LMCSTOCK_BOND');

function lmcstockLists() {
    let m = KJS_MOD_ITEMS || {};   // 00_common.js で読み込み済み（存在しないIDは除外済み）
    let arr = k => (m[k] ? m[k].slice() : []);
    let passive = arr('mobfarm_mobs_passive');
    return {
        farms: arr('mobfarm_farms'),
        c: arr('mobfarm_mobs_c'),
        b: arr('mobfarm_mobs_b'),
        a: arr('mobfarm_mobs_a'),
        passive: passive,
        water: LMCSTOCK_WATER.filter(id => passive.indexOf(id) < 0)
    };
}

function lmcstockGive(player, stacks) {
    let free = 0;
    let inv = player.inventory;
    for (let i = 0; i < 36; i++) if (inv.getItem(i).isEmpty()) free++;
    stacks.forEach(s => player.give(s));
    if (stacks.length > free) {
        player.tell('§e[在庫補充] 持ち物に入りきらなかった分は足元に落としました');
    }
}

ServerEvents.commandRegistry(event => {
    const Commands = event.commands;
    const Arguments = event.arguments;

    let farms = ctx => {
        let player = ctx.source.getPlayer();
        if (!player) return 0;
        let n = 5;
        try { n = Arguments.INTEGER.getResult(ctx, 'count'); } catch (e) { n = 5; }
        let list = lmcstockLists().farms;
        lmcstockGive(player, list.map(id => Item.of(id, n)));
        player.tell('§a[在庫補充] モブファーム本体 ' + list.length + '種を ' + n + '個ずつ渡しました');
        return 1;
    };

    let cards = (ctx, rank) => {
        let player = ctx.source.getPlayer();
        if (!player) return 0;
        let n = 5;
        try { n = Arguments.INTEGER.getResult(ctx, 'count'); } catch (e) { n = 5; }
        let list = lmcstockLists()[rank] || [];
        let stacks = [];
        list.forEach(id => {
            try {
                let card = getMobCard(id);
                card.setCount(n);
                stacks.push(card);
            } catch (e) {
                console.error('[lmcstock] カードを作れませんでした: ' + id + ' ' + e);
            }
        });
        lmcstockGive(player, stacks);
        player.tell('§a[在庫補充] 捕獲カード（' + rank + '）' + stacks.length + '種を ' + n + '枚ずつ渡しました');
        return 1;
    };

    let bond = ctx => {
        let player = ctx.source.getPlayer();
        if (!player) return 0;
        let n = 5;
        try { n = Arguments.INTEGER.getResult(ctx, 'count'); } catch (e) { n = 5; }
        let list = LMCSTOCK_BOND.filter(id => kjsItemExists(id));
        lmcstockGive(player, list.map(id => Item.of(id, n)));
        player.tell('§a[在庫補充] 絆コインの景品 ' + list.length + '種を ' + n + '個ずつ渡しました');
        return 1;
    };

    let cardRank = rank => Commands.literal(rank)
        .executes(ctx => cards(ctx, rank))
        .then(Commands.argument('count', Arguments.INTEGER.create(event)).executes(ctx => cards(ctx, rank)));

    event.register(
        Commands.literal('lmcstock')
            .requires(src => src.hasPermission(2))
            .then(Commands.literal('farms')
                .executes(farms)
                .then(Commands.argument('count', Arguments.INTEGER.create(event)).executes(farms)))
            .then(Commands.literal('bond')
                .executes(bond)
                .then(Commands.argument('count', Arguments.INTEGER.create(event)).executes(bond)))
            .then(Commands.literal('cards')
                .then(cardRank('c'))
                .then(cardRank('b'))
                .then(cardRank('a'))
                .then(cardRank('passive'))
                .then(cardRank('water')))
    );
});

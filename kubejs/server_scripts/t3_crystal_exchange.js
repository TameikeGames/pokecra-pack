// ==========================================
// 💎 モブの結晶の交換所（2026-12-20）
// ==========================================
// /kesshou で一覧を出し、[交換] を押すと、結晶を払って品物を1個もらう。
// 交換表は kubejs/config/pokecra/server/t3_exchange.json の TX（claude-balance-final.md a52b563）。
// ・結晶は持ち物（ホットバーと中身の36マス）に散らばっていてもよい。100個なら 64＋36 のように2マス以上から払える
// ・払う前に「足りるか」「品物の置き場所があるか」を確かめる。どちらかがだめなら、何も減らさない
// ・払う → 渡す → 確かめる を1回の処理で行う。途中で失敗したら、元の持ち物に戻す
// ・お金・出荷・分解とはつながっていない。T3の直ドロップの限定品14種は交換に出さない
// ==========================================
const TX = pkData('server/t3_exchange', 'TX');

// 交換表から1件探す（なければ null）
function txFind(key) {
    for (let i = 0; i < TX.items.length; i++) if (String(TX.items[i][0]) === key) return TX.items[i];
    return null;
}

// 持ち物の結晶の数
function txCount(inv) {
    let n = 0;
    for (let i = 0; i < 36; i++) { let s = inv.getItem(i); if (!s.isEmpty() && String(s.id) === String(TX.crystal)) n += Number(s.count); }
    return n;
}

// 品物を入れられるマス（同じ品で空きのある束、なければ空きマス）。なければ -1
function txRoom(inv, stack) {
    for (let i = 0; i < 36; i++) {
        let s = inv.getItem(i);
        if (!s.isEmpty() && String(s.id) === String(stack.id) && Number(s.count) + Number(stack.count) <= Number(s.maxStackSize)) {
            try { if (String(s.getComponentsPatch()) !== String(stack.getComponentsPatch())) continue; } catch (e) { }
            return i;
        }
    }
    for (let i = 0; i < 36; i++) if (inv.getItem(i).isEmpty()) return i;
    return -1;
}

function txShow(player) {
    let inv = player.inventory, have = txCount(inv);
    player.tell('§b§l=== 💎 モブの結晶の交換所 ===');
    player.tell('§7持っている結晶: §f' + have + '個　§8（最高ティアのモブファームから、まれに出る）');
    let tmShown = false;
    TX.items.forEach(it => {
        let key = String(it[0]);
        if (key.indexOf('tm') === 0) {
            // 技マシンは1行にまとめて、世代を選ぶ
            if (tmShown) return;
            tmShown = true;
            let parts = [Text.of('  技マシンチケット（世代を選ぶ）　').color('white'), Text.of('結晶' + it[3] + '個　').color(have >= Number(it[3]) ? 'aqua' : 'gray')];
            TX.items.forEach(t2 => {
                let k2 = String(t2[0]);
                if (k2.indexOf('tm') !== 0) return;
                parts.push(Text.of('[' + k2.substring(2) + ']').color('green').clickRunCommand('/kesshou buy ' + k2).hover(t2[4] + ' と交換（結晶' + t2[3] + '個）'));
                parts.push(Text.of(' '));
            });
            player.tell(Text.of(parts));
            return;
        }
        let ok = have >= Number(it[3]);
        player.tell(Text.of([
            Text.of('  ' + it[4] + '　').color('white'),
            Text.of('結晶' + it[3] + '個　').color(ok ? 'aqua' : 'gray'),
            Text.of('[交換]').color('green').bold(true).clickRunCommand('/kesshou buy ' + key).hover(it[4] + ' と交換（結晶' + it[3] + '個）')
        ]));
    });
    player.tell('§8品物を受け取る空きを1マス作ってから交換してください。');
}

// 交換する。成功したら true（失敗したら持ち物は何も変わらない）
function txBuy(player, key) {
    let it = txFind(key);
    if (!it) { player.tell('§c[結晶の交換所] その品物はありません。'); return false; }
    let need = Number(it[3]);
    let inv = player.inventory;
    let have = txCount(inv);
    if (have < need) { player.tell('§c[結晶の交換所] 結晶が足りません（' + have + '／' + need + '個）。'); return false; }
    let give = Item.of(String(it[1]), Number(it[2]));
    if (give.isEmpty()) { console.error('[t3_crystal_exchange] 品物が登録されていない: ' + it[1]); player.tell('§c[結晶の交換所] この品物は準備中です。管理者に連絡してください。'); return false; }
    let room = txRoom(inv, give);
    if (room < 0) { player.tell('§c[結晶の交換所] 持ち物に空きがありません。1マス空けてから、もう一度押してください。'); return false; }
    // 変更前を控える
    let backup = [];
    for (let i = 0; i < 36; i++) backup.push(inv.getItem(i).copy());
    try {
        let left = need;
        for (let i = 0; i < 36 && left > 0; i++) {
            let s = inv.getItem(i);
            if (s.isEmpty() || String(s.id) !== String(TX.crystal)) continue;
            let take = Math.min(left, Number(s.count));
            s.shrink(take);
            left -= take;
        }
        if (left !== 0) throw new Error('結晶を払いきれない');
        let cur = inv.getItem(room);
        if (cur.isEmpty()) inv.setItem(room, give.copy()); else cur.grow(Number(give.count));
        // 確かめる
        if (txCount(inv) !== have - need) throw new Error('結晶の数が合わない');
        let got = inv.getItem(room);
        if (got.isEmpty() || String(got.id) !== String(give.id)) throw new Error('品物が入っていない');
    } catch (e) {
        console.error('[t3_crystal_exchange] 交換に失敗。元に戻します: ' + e);
        for (let i = 0; i < 36; i++) inv.setItem(i, backup[i]);
        try { player.inventoryMenu.broadcastChanges(); } catch (eS) { }
        player.tell('§c[結晶の交換所] うまく交換できませんでした。持ち物は元に戻しました。');
        return false;
    }
    try { player.inventoryMenu.broadcastChanges(); } catch (eS) { }
    player.playSound('minecraft:block.amethyst_block.chime', 1.0, 1.2);
    player.tell('§b[結晶の交換所] §f' + it[4] + ' §fと交換した！（結晶 -' + need + '個、残り ' + (have - need) + '個）');
    console.info('[t3_crystal_exchange] ' + player.username + ' ' + key + ' -' + need);
    return true;
}

ServerEvents.commandRegistry(event => {
    let Commands = event.commands;
    let Arguments = event.arguments;
    event.register(
        Commands.literal('kesshou')
            .executes(ctx => { let p = ctx.source.getPlayer(); if (!p) return 0; if (!TX.enabled) { p.tell('§7[結晶の交換所] 準備中です。'); return 0; } txShow(p); return 1; })
            .then(Commands.literal('buy').then(Commands.argument('key', Arguments.STRING.create(event)).executes(ctx => {
                let p = ctx.source.getPlayer();
                if (!p) return 0;
                if (!TX.enabled) { p.tell('§7[結晶の交換所] 準備中です。'); return 0; }
                return txBuy(p, String(Arguments.STRING.getResult(ctx, 'key'))) ? 1 : 0;
            })))
    );
});

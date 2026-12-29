// ==========================================
// 🎰 カジノの勝ち負け検出 ＆ 大当たり通知 ＆ 称号引換券
// ==========================================
// カジノmod側に「勝った」というイベントが無いため、
// 「カジノ台の近くにいる間に、インベントリのカジノチップの合計額がどれだけ増減したか」で判定する。
//  ・増えた → 勝ち（払い戻し）として記録。一度に CASINO_BIG_WIN 以上増えたら全体通知＋花火
//  ・減った → 賭けた額として記録
//  ・拾った/捨てたチップと、カジノ以外の画面（チェスト・バックパック・ATM・ショップなど）を開いた間の増減は数えない
// 金額はすべて「銅チップ換算」（銅1・鉄10・金100・エメラルド1000・ダイヤ10000・ネザライト100000）
// 記録は title_unlocks.js の称号条件（カジノ系）で使う
// ==========================================

const CASINO_CHIP_VALUES = pkData('server/casino_titles', 'CASINO_CHIP_VALUES');

// カジノ台とみなすブロックの名前空間（この中のブロックが近くにあれば「カジノで遊んでいる」）
const CASINO_BLOCK_NAMESPACES = pkData('server/casino_titles', 'CASINO_BLOCK_NAMESPACES');
const CASINO_RADIUS = pkData('server/casino_titles', 'CASINO_RADIUS');          // カジノ台を探す範囲（ブロック）
const CASINO_BIG_WIN = pkData('server/casino_titles', 'CASINO_BIG_WIN');     // 全体通知する一度の勝ち額（ダイヤチップ1枚分）
const CASINO_HUGE_WIN = pkData('server/casino_titles', 'CASINO_HUGE_WIN');   // 特大の当たり（ネザライトチップ1枚分）
const CASINO_CHECK_TICKS = pkData('server/casino_titles', 'CASINO_CHECK_TICKS');    // 何tickごとに調べるか

const kjsCasinoLast = {};       // プレイヤー名 -> 前回のチップ合計
const kjsCasinoAdjust = {};     // プレイヤー名 -> 拾った(+)/捨てた(-)チップの合計（次回の差分から除外）

function kjsCasinoChipValue(player) {
    let total = 0;
    let inv = player.inventory;
    let size = inv.getContainerSize();
    for (let i = 0; i < size; i++) {
        let st = inv.getItem(i);
        if (st.isEmpty()) continue;
        let v = CASINO_CHIP_VALUES[String(st.id)];
        if (v) total += v * st.count;
    }
    // カーソルで持っているチップ（ゲーム画面でつまんでいる最中）も数える
    try {
        let carried = player.containerMenu.getCarried();
        if (carried && !carried.isEmpty()) {
            let v = CASINO_CHIP_VALUES[String(carried.id)];
            if (v) total += v * carried.count;
        }
    } catch (e) {}
    return total;
}

function kjsCasinoNear(player) {
    let level = player.level;
    let bx = Math.floor(player.x), by = Math.floor(player.y), bz = Math.floor(player.z);
    for (let x = -CASINO_RADIUS; x <= CASINO_RADIUS; x++) {
        for (let y = -3; y <= 3; y++) {
            for (let z = -CASINO_RADIUS; z <= CASINO_RADIUS; z++) {
                let id = String(level.getBlock(bx + x, by + y, bz + z).id);
                let ns = id.split(':')[0];
                if (CASINO_BLOCK_NAMESPACES.indexOf(ns) >= 0) return true;
            }
        }
    }
    return false;
}

// カジノ以外の画面（チェスト・バックパック・ATM・ショップなど）を開いているか
// 2026-12-23：以前は LMC の画面だけを getClass() で見分けていた。自己試験では画面の getClass() が失敗し、チェストなどは初めから見ていなかった
const CASINO_MENUS = pkData('server/casino_titles', 'CASINO_MENUS');
const kjsCasinoOtherMenu = {};   // プレイヤー名 -> 前回の確認のあと、カジノ以外の画面を開いた
function kjsCasinoIsOtherMenu(player) {
    let cls = String(player.containerMenu);   // クラス名@番号
    if (cls.indexOf('net.minecraft.world.inventory.InventoryMenu') === 0) return false;   // 何も開いていない（自分の持ち物）
    return !CASINO_MENUS.some(m => cls.indexOf(m) === 0);
}

function kjsCasinoFireworks(player) {
    let fw = '{LifeTime:30,FireworksItem:{id:"minecraft:firework_rocket",count:1,components:{"minecraft:fireworks":{flight_duration:1,explosions:[{shape:"large_ball",colors:[I;16766720,16729344,16777215],fade_colors:[I;16711935],has_twinkle:true,has_trail:true}]}}}}';
    let fw2 = '{LifeTime:20,FireworksItem:{id:"minecraft:firework_rocket",count:1,components:{"minecraft:fireworks":{flight_duration:1,explosions:[{shape:"star",colors:[I;65535,16776960],has_twinkle:true}]}}}}';
    let at = `execute at ${player.uuid} run summon minecraft:firework_rocket`;
    player.server.runCommandSilent(`${at} ~ ~1 ~ ${fw}`);
    player.server.runCommandSilent(`${at} ~2 ~1 ~ ${fw2}`);
    player.server.runCommandSilent(`${at} ~-2 ~1 ~ ${fw2}`);
}

function kjsCasinoFormat(v) {
    // 銅換算の額を「ネザライト◯ ダイヤ◯ …」ではなく分かりやすく「銅チップ◯枚分」で表示
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '枚分(銅チップ換算)';
}

function kjsCasinoOnWin(player, amount) {
    kjsTitleCount(player, 'casino_won', amount);
    kjsTitleCount(player, 'casino_wins', 1);
    if (amount > kjsTitleGet(player, 'casino_best_win')) kjsTitleSet(player, 'casino_best_win', amount);
    if (amount >= CASINO_BIG_WIN) {
        kjsTitleCount(player, 'casino_big_wins', 1);
        let label = amount >= CASINO_HUGE_WIN ? '超特大の大当たり' : '大当たり';
        broadcastAnnouncement(player.server, null, `【カジノ】${player.username} さんが${label}！ ${kjsCasinoFormat(amount)}を獲得！`);
        kjsCasinoFireworks(player);
        player.playSound('minecraft:ui.toast.challenge_complete');
    }
}

let kjsCasinoTick = 0;
ServerEvents.tick(event => {
    kjsCasinoTick++;
    // 確認の合間に開いて閉じた画面も見のがさないように、毎tick見る
    event.server.getPlayers().forEach(player => { if (!kjsCasinoOtherMenu[player.username] && kjsCasinoIsOtherMenu(player)) kjsCasinoOtherMenu[player.username] = true; });
    if (kjsCasinoTick % CASINO_CHECK_TICKS !== 0) return;
    event.server.getPlayers().forEach(player => {
        try {
            let name = player.username;
            let now = kjsCasinoChipValue(player);
            let last = kjsCasinoLast[name];
            let adjust = kjsCasinoAdjust[name] || 0;
            kjsCasinoLast[name] = now;
            kjsCasinoAdjust[name] = 0;
            let other = !!kjsCasinoOtherMenu[name];
            kjsCasinoOtherMenu[name] = false;
            if (last === undefined) return;          // ログイン直後は基準値を取るだけ
            let delta = now - last - adjust;
            if (delta === 0) return;
            if (other) return;                       // チェストの出し入れ・ATM両替・ショップでの売買は数えない
            if (!kjsCasinoNear(player)) return;      // カジノ台の近く以外の増減は数えない
            if (delta > 0) {
                kjsCasinoOnWin(player, delta);
            } else {
                kjsTitleCount(player, 'casino_wagered', -delta);
            }
        } catch (e) {
            console.error('[casino_titles] ' + e);
        }
    });
});

// 拾った・捨てたチップは勝ち負けに数えない
ItemEvents.pickedUp(event => {
    let v = CASINO_CHIP_VALUES[String(event.item.id)];
    if (!v || !event.player) return;
    let name = event.player.username;
    kjsCasinoAdjust[name] = (kjsCasinoAdjust[name] || 0) + v * event.item.count;
});

ItemEvents.dropped(event => {
    let v = CASINO_CHIP_VALUES[String(event.item.id)];
    if (!v || !event.player) return;
    let name = event.player.username;
    kjsCasinoAdjust[name] = (kjsCasinoAdjust[name] || 0) - v * event.item.count;
});

PlayerEvents.loggedOut(event => {
    delete kjsCasinoLast[event.player.username];
    delete kjsCasinoAdjust[event.player.username];
    delete kjsCasinoOtherMenu[event.player.username];
});

// 死亡でチップを落とした分も負けに数えない
PlayerEvents.respawned(event => {
    delete kjsCasinoLast[event.player.username];
});

// ==========================================
// 🏷️ 称号引換券（カジノの景品交換所で、チップと交換で手に入れる想定）
// ==========================================
// startup_scripts/extra_tickets.js の vouchers と合わせること
const TITLE_VOUCHERS = {};   // 引換券のアイテムID -> 称号（server/titles.json の voucher）
pkData('server/titles', 'TITLES').list.forEach(t => { if (t.voucher) TITLE_VOUCHERS[t.voucher] = t.name; });

ItemEvents.rightClicked(event => {
    if (String(event.hand) !== 'MAIN_HAND') return;
    let title = TITLE_VOUCHERS[String(event.item.id)];
    if (!title) return;
    let player = event.player;
    if (getPlayerTitles(player).indexOf(title) >= 0) {
        player.tell('§e[称号引換券] §fすでに [' + title + '] を持っています。');
        return;
    }
    event.item.shrink(1);
    unlockTitle(player, title);
    if (title === 'カジノの帝王') {
        broadcastAnnouncement(player.server, null, `【カジノ】${player.username} さんが称号 [カジノの帝王] を手に入れた！`);
        kjsCasinoFireworks(player);
    }
    if (title === '永遠の絆') {
        broadcastAnnouncement(player.server, null, `【絆】${player.username} さんが称号 [永遠の絆] を手に入れた！`);
        kjsCasinoFireworks(player);
    }
});

// ==========================================
// ⏳ パラドックス引換券
// ==========================================
// パラドックスポケモンからランダムに1匹
// 2026-12-03：5%で伝説のコライドンかミライドン（半々）。残り95%は下の PARADOX_POOL から
//   レベル・色違いの確率はほかのパラドックスと同じ
// ～券なのでチケットの「10%で2個」は付けない
// ==========================================

const PARADOX_LEVEL = pkData('server/paradox_voucher', 'PARADOX_LEVEL');
const PARADOX_SHINY_CHANCE = pkData('server/paradox_voucher', 'PARADOX_SHINY_CHANCE');   // 5%で色違い
const PARADOX_LEGEND_CHANCE = pkData('server/paradox_voucher', 'PARADOX_LEGEND_CHANCE');  // 5%でコライドン・ミライドン
const PARADOX_LEGENDS = pkData('server/paradox_voucher', 'PARADOX_LEGENDS');
const PARADOX_POOL = pkData('server/paradox_voucher', 'PARADOX_POOL');

ItemEvents.rightClicked('kubejs:paradox_voucher', event => {
    if (String(event.hand) !== 'MAIN_HAND') return;
    let player = event.player;
    let legend = Math.random() < PARADOX_LEGEND_CHANCE;
    let pool = legend ? PARADOX_LEGENDS : PARADOX_POOL;
    let pick = pool[Math.floor(Math.random() * pool.length)];
    // ※コマンドの戻り値は成功時も0になり得るので判定に使わない（増殖防止のため先に消費する）
    event.item.shrink(1);
    let shiny = Math.random() < PARADOX_SHINY_CHANCE;
    player.server.runCommandSilent(`pokegive ${player.username} ${pick[0]}${shiny ? ' shiny' : ''} lvl:${PARADOX_LEVEL}`);
    console.info('[paradox_voucher] ' + player.username + ' → No.' + pick[0] + ' ' + pick[1] + (shiny ? ' (色違い)' : ''));
    if (shiny) {
        player.tell('§5[パラドックス引換券] §d時空のゆがみから §e§l✨色違いの ' + pick[1] + '✨ §d(Lv' + PARADOX_LEVEL + ') が現れた！ §7手持ちかPCを確認してね');
        player.server.tell('§5§l[パラドックス引換券] §r§e' + player.username + ' §fが §e§l✨色違いの ' + pick[1] + '✨ §fを手に入れた！');
        player.playSound('minecraft:ui.toast.challenge_complete');
    } else if (legend) {
        player.tell('§5[パラドックス引換券] §d時空のゆがみから §6§l伝説の ' + pick[1] + ' §d(Lv' + PARADOX_LEVEL + ') が現れた！ §7手持ちかPCを確認してね');
        player.server.tell('§5§l[パラドックス引換券] §r§e' + player.username + ' §fが §6§l伝説の ' + pick[1] + ' §fを手に入れた！');
        player.playSound('minecraft:ui.toast.challenge_complete');
    } else {
        player.tell('§5[パラドックス引換券] §d時空のゆがみから §f' + pick[1] + ' §d(Lv' + PARADOX_LEVEL + ') が現れた！ §7手持ちかPCを確認してね');
    }
    player.playSound('minecraft:block.end_portal.spawn');
    event.cancel();
});

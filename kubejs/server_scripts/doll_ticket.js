// ==========================================
// 🧸 人形チケット
// ==========================================
// MinePOP! / Plushies / POP!Plushies のぬいぐるみ・人形からランダムに1個（10%で2個）
// 中身は起動時にアイテム一覧から自動で集める（MODを更新して増えた分も勝手に入る）
//  ・minepop     : ミステリーボックス以外の全部
//  ・plushies    : 「_plushie」で終わる全部
//  ・nenus_pop_plushies : 「_plushie」「_plush」で終わるもの（素材・アイコンは除く）
// ==========================================

const DOLL_EXCLUDE = pkData('server/doll_ticket', 'DOLL_EXCLUDE');

let DOLL_POOL = null;

function dollBuildPool() {
    let pool = [];
    let reg = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries').ITEM;
    reg.keySet().forEach(rl => {
        let id = String(rl);
        let ns = id.split(':')[0];
        let path = id.split(':')[1] || '';
        if (DOLL_EXCLUDE.indexOf(id) >= 0) return;
        if (ns === 'minepop') {
            if (path.indexOf('mystery_box') < 0) pool.push(id);
        } else if (ns === 'plushies') {
            if (/_plushie$/.test(path)) pool.push(id);
        } else if (ns === 'nenus_pop_plushies') {
            if (/_plushie$|_plush$/.test(path)) pool.push(id);
        }
    });
    console.info('[doll_ticket] 人形チケットの中身: ' + pool.length + ' 種類');
    return pool;
}

ServerEvents.loaded(event => {
    DOLL_POOL = dollBuildPool();
});

ItemEvents.rightClicked('kubejs:doll_ticket', event => {
    if (String(event.hand) !== 'MAIN_HAND') return;
    let player = event.player;
    if (!DOLL_POOL) DOLL_POOL = dollBuildPool();
    if (DOLL_POOL.length === 0) {
        player.tell('§c[人形チケット] 景品リストが空です。管理者に連絡してください。');
        return;
    }
    if (!kjsTicketReady(player)) return;
    event.item.shrink(1);
    kjsTitleCount(player, 'tickets', 1);
    player.give(DOLL_POOL[Math.floor(Math.random() * DOLL_POOL.length)]);
    player.tell('§d[人形チケット] §fぬいぐるみ・人形を手に入れた！');
    player.playSound('minecraft:entity.player.levelup');
    kjsTicketBonus(player, 'kubejs:doll_ticket');
    event.cancel();
});

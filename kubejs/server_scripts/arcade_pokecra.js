// ==========================================
// 🕹 ビーンズアーケード（Beans' Arcade）のポケクラ仕様
// ==========================================
// ① 両替機：エメラルドではなく LMC のコインでメダルに両替する
//    ・コインを手に持って両替機を右クリック（しゃがみながらだと手持ちの束を全部）
//    ・メダル1枚 = 銅硬貨5枚分（銅5枚→1枚／鉄1枚→2枚／金1枚→20枚／エメラルド硬貨1枚→200枚）
//    ・元の両替画面（エメラルド）は開かないようにしている
// ※ プライズカウンターの標準の景品は全部消してある（kubejs/data/pokecra/arcade_prizes/shelf.json）
//    景品を足す時は、OPがカウンター画面の ADMIN ボタンから登録する。クレーンゲームの中身はMODのまま
// ==========================================

const ARC_MEDAL = pkData('server/arcade_pokecra', 'ARC_MEDAL');
const ARC_MEDAL_PRICE = pkData('server/arcade_pokecra', 'ARC_MEDAL_PRICE'); // メダル1枚 = 銅硬貨5枚分

// 手に持ったコイン → 1枚あたりの銅換算
const ARC_COIN_VALUE = pkData('server/arcade_pokecra', 'ARC_COIN_VALUE');

function arcGiveMedals(player, n) {
    while (n > 0) {
        let c = Math.min(64, n);
        player.give(Item.of(ARC_MEDAL, c));
        n -= c;
    }
}

BlockEvents.rightClicked('minigamesarcade:change_machine', event => {
    if (String(event.hand) != 'MAIN_HAND') return event.cancel();
    let player = event.player;
    let held = player.mainHandItem;
    let id = String(held.id);
    let value = ARC_COIN_VALUE[id];

    if (!value) {
        if (id == 'lightmanscurrency:coin_diamond' || id == 'lightmanscurrency:coin_netherite') {
            player.tell('§c[両替機] ダイヤ・ネザライト硬貨は大きすぎて両替できません。ATMで細かくしてから使ってね');
        } else {
            player.tell('§6[両替機] §fLMC のコインを手に持って右クリックすると、メダルに両替できます');
            player.tell('§7メダル1枚 = 銅硬貨5枚分（銅5枚→1枚／鉄1枚→2枚／金1枚→20枚／エメラルド硬貨1枚→200枚）');
            player.tell('§7しゃがみながら右クリックすると、手に持っている分をまとめて両替します');
        }
        return event.cancel();
    }

    let have = held.count;
    // 1回で使うコインの枚数（銅は5枚単位）
    let unit = value >= ARC_MEDAL_PRICE ? 1 : Math.ceil(ARC_MEDAL_PRICE / value);
    let use = player.isCrouching() ? Math.floor(have / unit) * unit : unit;
    if (use < unit || have < unit) {
        player.tell('§c[両替機] 銅硬貨は5枚からメダル1枚に両替できます');
        return event.cancel();
    }
    let medals = Math.floor(use * value / ARC_MEDAL_PRICE);
    held.shrink(use);
    arcGiveMedals(player, medals);
    player.tell('§a[両替機] §fメダルを §e' + medals + '枚 §f受け取りました');
    event.server.runCommandSilent('execute as ' + player.username + ' at @s run playsound minecraft:entity.experience_orb.pickup block @s ~ ~ ~ 0.6 1.4');
    return event.cancel();
});

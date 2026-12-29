// ==========================================
// 💿 技マシンチケット使用時の処理
// ==========================================
// アイテム登録は startup_scripts/tm_tickets.js
// Pixelmon 9.3.16 の わざマシンは「pixelmon:tm_genN」に custom_data の tm（技番号, short）を付けて区別する。
//   ・第1〜7世代・第9世代 … 1 〜 種類数（第9世代は Gen9Offset:1b を付けないと番号が1つずれる）
//   ・第8世代 わざマシン / わざレコード（tr_gen8）… 0 〜 99（TM00 / TR00 がある）
// 種類数は Pixelmon の Gen1〜9TechnicalMachines / Gen8TechnicalRecords から確認済み。
// ※ KubeJS のサーバースクリプトは全ファイルで名前を共有するので、トップレベルの名前は kjsTm で始める
// ==========================================

// 世代 → 抽選プール [アイテムID, 最小番号, 最大番号]
const KJS_TM_TICKET_POOLS = pkData('server/tm_ticket_use', 'KJS_TM_TICKET_POOLS');

// プール全体から1枚を均等に抽選して ItemStack を返す
function kjsTmTicketRoll(gen) {
    let pool = KJS_TM_TICKET_POOLS[gen];
    if (!pool) return null;
    let total = 0;
    pool.forEach(p => total += p[2] - p[1] + 1);
    let r = Math.floor(Math.random() * total);
    for (let i = 0; i < pool.length; i++) {
        let size = pool[i][2] - pool[i][1] + 1;
        if (r < size) {
            let num = pool[i][1] + r;
            return Item.of(`${pool[i][0]}[minecraft:custom_data={Gen9Offset:1b,tm:${num}s}]`);
        }
        r -= size;
    }
    return null;
}

ItemEvents.rightClicked(event => {
    if (String(event.hand) !== 'MAIN_HAND') return;
    let m = String(event.item.id).match(/^kubejs:tm_ticket_gen([1-9])$/);
    if (!m) return;

    let player = event.player;
    if (!kjsTicketReady(player)) return;
    let gen = parseInt(m[1]);
    let reward = kjsTmTicketRoll(gen);
    if (!reward || reward.isEmpty()) {
        player.tell('§c[技マシンチケット] 景品が作れませんでした。管理者に連絡してください。');
        return;
    }

    event.item.shrink(1);
    if (typeof kjsTitleCount === 'function') kjsTitleCount(player, 'tickets', 1);
    player.give(reward);
    // 技名はクライアント側で翻訳されるので、アイテム名(Component)をそのまま付ける
    try {
        player.tell(Text.aqua('[技マシンチケット] ').append(Text.white('')).append(reward.hoverName).append(Text.white(' を手に入れた！')));
    } catch (e) {
        player.tell('§b[技マシンチケット] §f第' + gen + '世代の技マシンを手に入れた！');
    }
    player.playSound('minecraft:entity.player.levelup');
    // 15%で当たり！（同じチケットがもう1枚。ticket_use.js）
    kjsTicketBonus(player, 'kubejs:tm_ticket_gen' + gen);
});

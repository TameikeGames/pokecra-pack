// ==========================================
// 🎟️ バトルアイテム / 進化アイテム / アーティファクト チケットの使用処理
// ==========================================
// アイテム登録は startup_scripts/pokemon_item_tickets.js
// IDは Pixelmon 9.3.16 / Artifacts 13.2.5 の jar で確認済み。存在しないIDは自動で抽選から外す。
// 1枠 = 次のどれか（どの枠も同じ確率で選ばれる）
//   'pixelmon:xxx'                         … そのアイテム1個
//   { ids: [...], min: 1, max: 1 }         … ids の中から1種類（似たものをまとめて1枠にする）
// ※ KubeJS のサーバースクリプトは全ファイルで名前を共有するので、トップレベルの名前は kjsPit で始める
// ==========================================

const KJS_PIT_POOLS = pkData('server/pokemon_item_ticket_use', 'KJS_PIT_POOLS');

// 存在しないIDを外したプール（初回使用時に作る）
let kjsPitChecked = {};
function kjsPitPool(ticketId) {
    if (kjsPitChecked[ticketId]) return kjsPitChecked[ticketId];
    let def = KJS_PIT_POOLS[ticketId];
    let out = [];
    def.pool.forEach(e => {
        if (typeof e === 'string') {
            if (kjsItemExists(e)) out.push({ ids: [e], min: 1, max: 1 });
            else console.warn('[pokemon_item_ticket] 存在しないID: ' + e);
        } else {
            let ids = e.ids.filter(id => kjsItemExists(id));
            if (ids.length < e.ids.length) console.warn('[pokemon_item_ticket] 存在しないIDを除外: ' + e.ids.filter(id => ids.indexOf(id) < 0).join(', '));
            if (ids.length > 0) out.push({ ids: ids, min: e.min, max: e.max });
        }
    });
    console.info('[pokemon_item_ticket] ' + def.label + ': ' + out.length + '枠');
    kjsPitChecked[ticketId] = out;
    return out;
}

// 1回分を抽選して ItemStack を返す
function kjsPitRoll(ticketId) {
    let slot = pickRandom(kjsPitPool(ticketId));
    if (!slot) return null;
    let id = pickRandom(slot.ids);
    let count = slot.min + Math.floor(Math.random() * (slot.max - slot.min + 1));
    return Item.of(id, count);
}

function kjsPitTell(player, def, stack) {
    try {
        let msg = Text.of(def.color + '[' + def.label + '] ').append(stack.hoverName);
        if (stack.count > 1) msg = msg.append(Text.white(' ×' + stack.count));
        player.tell(msg.append(Text.white(' を手に入れた！')));
    } catch (e) {
        player.tell(def.color + '[' + def.label + '] §fアイテムを手に入れた！');
    }
}

ItemEvents.rightClicked(event => {
    if (String(event.hand) !== 'MAIN_HAND') return;
    let ticketId = String(event.item.id);
    let def = KJS_PIT_POOLS[ticketId];
    if (!def) return;

    let player = event.player;
    if (!kjsTicketReady(player)) return;
    let reward = kjsPitRoll(ticketId);
    if (!reward || reward.isEmpty()) {
        player.tell('§c[' + def.label + '] 景品リストが空です。管理者に連絡してください。');
        return;
    }
    event.item.shrink(1);
    if (typeof kjsTitleCount === 'function') kjsTitleCount(player, 'tickets', 1);

    player.give(reward);
    kjsPitTell(player, def, reward);
    player.playSound('minecraft:entity.player.levelup');
    // 15%で当たり！（同じチケットがもう1枚。ticket_use.js）
    kjsTicketBonus(player, ticketId);
});

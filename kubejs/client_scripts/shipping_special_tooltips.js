// 出荷箱の説明（0時の自動出荷・Easy Mob Farm の特別な交換）
ItemEvents.modifyTooltips(event => {
    event.add('shippingbin:shipping_bin', [
        Text.gold('毎日マイクラ世界の0時に、中身が自動で出荷されます'),
        Text.gray('（夜にベッドで寝て0時を飛ばした時も出荷されます）'),
        Text.gray('売れた硬貨などは出荷箱の受け取り側に入ります')
    ]);
    // 捕獲カード：中のモブのランクは、表示するときに見分ける（ship_card）
    event.modify('easy_mob_farm:mob_capture_card', t => t.dynamic('ship_card'));
    let farms = ['animal_plains_farm', 'bee_hive_farm', 'desert_farm', 'iron_golem_farm', 'jungle_farm',
        'lucky_drop_farm', 'monster_plains_cave_farm', 'nether_fortress_farm', 'ocean_farm', 'swamp_farm'];
    farms.forEach(f => {
        try {
            event.add('easy_mob_farm:' + f, [
                Text.of('§6[出荷箱] §e同じ種類・同じティア3個 → 1つ上のティア1個'),
                Text.of('§7（ティア3まで。毎日0時の出荷の直前に交換）')
            ]);
        } catch (e) { }
    });
});

// 捕獲カードのランク表（サーバーと同じ kubejs/config/mod_items.json の mobfarm_mobs_a / mobfarm_mobs_b を読む）
// ※ポイントはサーバーの shipping_special.js（SHIPSP_VALUE）と合わせること
let SHIPCARD_RANKS = null;
function shipcardRanks() {
    if (SHIPCARD_RANKS) return SHIPCARD_RANKS;
    SHIPCARD_RANKS = { a: [], b: [] };
    try {
        let j = JsonIO.read('kubejs/config/mod_items.json');
        ['a', 'b'].forEach(k => {
            let arr = j.get('mobfarm_mobs_' + k);
            if (arr) arr.forEach(id => SHIPCARD_RANKS[k].push(String(id)));
        });
    } catch (e) {
        console.warn('[shipping_special_tooltips] mod_items.json を読めませんでした: ' + e);
    }
    return SHIPCARD_RANKS;
}

ItemEvents.dynamicTooltips('ship_card', event => {
    let mob = null;
    try {
        // データの文字列「MobCaptureData{type=minecraft:zombie, ...」からモブIDを取り出す
        // （なければ entityType の「entity.minecraft.zombie」の形から）
        let s = String(event.item.getComponentsPatch());
        let m = s.match(/MobCaptureData\{[^}]*?type=([a-z0-9_.-]+:[a-z0-9_/.-]+)/);
        if (m) mob = m[1];
        else {
            m = s.match(/entity\.([a-z0-9_-]+)\.([a-z0-9_/]+)/);
            if (m) mob = m[1] + ':' + m[2];
        }
    } catch (e) { mob = null; }
    if (!mob) {
        event.add(Text.of('§6[出荷箱] §e捕獲カード → 夢のカケラ（4ptで1個）'));
        event.add(Text.of('§7ランクC・友好モブ 1pt／ランクB 2pt／ランクA 4pt'));
        return;
    }
    let r = shipcardRanks();
    let line;
    if (r.a.indexOf(mob) >= 0) line = '§d§lランクA §r§7（出荷箱で 4pt）';
    else if (r.b.indexOf(mob) >= 0) line = '§b§lランクB §r§7（出荷箱で 2pt）';
    else line = '§a§lランクC §r§7（出荷箱で 1pt）';
    event.add(Text.of('§fこのカードは ' + line));
    event.add(Text.of('§6[出荷箱] §e4ptで夢のカケラ1個 §7（毎日0時に交換・端数は持ち越し）'));
});

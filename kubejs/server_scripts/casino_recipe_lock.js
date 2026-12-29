// ==========================================
// 🔒 カジノ・アーケード・装飾品のクラフト禁止
// ==========================================
// カジノやアーケードの台・家具・看板・小物・衣装はクラフトできないようにする
// （景品交換所やショップで手に入れる想定）。
// ただし建築用の「普通のブロック・ハーフブロック・階段・カーペット・床・壁パネル」はクラフトできるまま。
// クラフト可能に戻したいものは、各MODの KEEP リストに ID を追加する。
// ==========================================

// MOD（レシピの名前空間） → クラフト可能のまま残すアイテム
const CRAFT_LOCK_KEEP = pkData('server/casino_recipe_lock', 'CRAFT_LOCK_KEEP');

ServerEvents.recipes(event => {
    Object.keys(CRAFT_LOCK_KEEP).forEach(ns => {
        let keep = CRAFT_LOCK_KEEP[ns].map(name => (name.indexOf(':') >= 0 ? name : ns + ':' + name));
        if (keep.length === 0) {
            event.remove({ mod: ns });
        } else {
            event.remove({ mod: ns, not: { output: keep } });
        }
    });

    // Kirri's Casino のタキシード（装飾品）は KEEP に無いので上で削除済み
});

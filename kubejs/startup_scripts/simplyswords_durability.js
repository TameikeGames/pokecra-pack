// ==========================================
// ⚔️ Simply Swords の耐久値を下げる
// ==========================================
// 元の耐久値 × SS_DURABILITY_RATIO に変更する（例: ネザライト 2031 → 約1016）
// ※ startup スクリプトなので、変更後はゲーム（サーバー）の再起動が必要。サーバーにも同じファイルを置くこと
// ==========================================
const SS_DURABILITY_RATIO = 0.75;

// 種類ごとに個別に倍率を変えたいときはここに書く（ID末尾の前方一致。空なら全部 SS_DURABILITY_RATIO）
// 例: { 'iron_': 0.6, 'netherite_': 0.4 }
const SS_DURABILITY_RATIO_BY_PREFIX = {};

ItemEvents.modification(event => {
    let changed = 0;
    Item.getTypeList().forEach(rawId => {
        let id = String(rawId);
        if (id.indexOf('simplyswords:') !== 0) return;
        try {
            let orig = Item.of(id).maxDamage;
            if (!orig || orig <= 1) return; // 耐久値のないアイテム（素材など）は対象外
            let name = id.split(':')[1];
            let ratio = SS_DURABILITY_RATIO;
            Object.keys(SS_DURABILITY_RATIO_BY_PREFIX).forEach(p => {
                if (name.indexOf(p) === 0) ratio = SS_DURABILITY_RATIO_BY_PREFIX[p];
            });
            let dur = Math.max(1, Math.round(orig * ratio));
            event.modify(id, item => { item.maxDamage = dur; });
            changed++;
        } catch (e) {
            console.warn('[simplyswords_durability] ' + id + ': ' + e);
        }
    });
    console.info('[simplyswords_durability] ' + changed + ' 個の武器の耐久値を ' + SS_DURABILITY_RATIO + ' 倍にしました');
});

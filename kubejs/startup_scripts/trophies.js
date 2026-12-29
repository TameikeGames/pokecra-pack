// ==========================================
// 🏆 飾れるトロフィー
// ==========================================
// クラフト不可。カジノの景品交換所・イベントの賞品などで配る想定。
// 置くと正面（銘板）が置いた人の方を向く。
// 見た目のファイル（作り込み版）:
//   ・3Dモデル        assets/kubejs/models/block/trophies/<ID>.json
//   ・向き            assets/kubejs/blockstates/<ID>.json
//   ・専用テクスチャ  assets/kubejs/textures/block/trophy/
//   ・アイテム表示    assets/kubejs/models/item/<ID>.json
// ==========================================
const KJS_TROPHIES = [
    // [ID, 名前, レア度, 説明, 明るさ(0〜1)]
    ['trophy_copper',    '銅のトロフィー',           'common',   '小さな勝利の記念', 0],
    ['trophy_iron',      '鉄のトロフィー',           'common',   'がんばった証', 0],
    ['trophy_gold',      '金のトロフィー',           'uncommon', '優勝の証', 0],
    ['trophy_diamond',   'ダイヤのトロフィー',       'rare',     '一流の証', 0],
    ['trophy_netherite', 'ネザライトのトロフィー',   'epic',     '頂点に立つ者の証', 0],
    ['trophy_emerald',   'エメラルドのトロフィー',   'rare',     '商売繁盛の証', 0],
    ['trophy_amethyst',  'アメジストのトロフィー',   'rare',     '神秘の輝き', 0],
    ['trophy_poke_ball',   'モンスターボールのトロフィー', 'common',   'トレーナーの第一歩', 0],
    ['trophy_great_ball',  'スーパーボールのトロフィー',   'uncommon', '一人前のトレーナーの証', 0],
    ['trophy_ultra_ball',  'ハイパーボールのトロフィー',   'rare',     '熟練トレーナーの証', 0],
    ['trophy_master_ball', 'マスターボールのトロフィー',   'epic',     '伝説のトレーナーの証', 0],
    ['trophy_jackpot',   'ジャックポットのトロフィー', 'epic',     'カジノで大当たりを引いた者の証', 0.8],
    ['trophy_ocean',     '深海のトロフィー',         'rare',     '海の覇者の証', 0.4],
    ['trophy_moonlight', '月光のトロフィー',         'rare',     '夜空のように静かな輝き', 0.6],
    ['trophy_crimson',   '紅蓮のトロフィー',         'epic',     '燃えるような闘志の証', 0.4],
    // 採掘場限定：レア4（虹晶の岩）を初めて掘り当てたときにもらえる
    ['trophy_rainbow',   '虹晶のトロフィー',         'epic',     '採掘場の奥深くで虹晶を掘り当てた者の証', 1.0],
    // 絆コインの景品交換所限定（ハート型）
    ['trophy_bond',         '絆のトロフィー',       'rare', 'たくさんの仲間と通信した証', 0.5],
    ['trophy_bond_eternal', '永遠の絆のトロフィー', 'epic', 'みんなとの絆が永遠に続く証', 1.0]
];

StartupEvents.registry('block', event => {
    KJS_TROPHIES.forEach(t => {
        let b = event.create(t[0], 'cardinal')
            .displayName(t[1])
            .soundType('metal')
            .hardness(1.0)
            .resistance(6.0)
            .notSolid()
            .renderType('cutout')
            .box(2, 0, 2, 14, 15, 14, true)
            .item(item => {
                item.rarity(t[2]);
                item.maxStackSize(16);
                item.tooltip('§7' + t[3]);
                item.tooltip('§8飾って自慢しよう！');
            });
        if (t[4] > 0) b.lightLevel(t[4]);
    });
});

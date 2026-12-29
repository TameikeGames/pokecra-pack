// ==========================================
// 🏺 遺物・秘宝から出る飾り（2026-12-08）
// クラフト不可。未鑑定の遺物／未鑑定の秘宝を鑑定した時に、まれに出る（kubejs/config/pokecra/server/relic.json）。
// 置くと正面が置いた人の方を向く。
// 見た目は tools/gen_relic_decor.ps1 で作る（バニラのブロックの絵を使った、箱の組み合わせ）:
//   ・3Dモデル     assets/kubejs/models/block/relic_decor/<ID>.json
//   ・向き         assets/kubejs/blockstates/<ID>.json
//   ・アイテム表示 assets/kubejs/models/item/<ID>.json
// ==========================================
const KJS_RELIC_DECOR = [
  // [ID, 名前, レア度, 説明, 明るさ(0〜1), 音, どこから出るか]
  ['relic_decor_pot',         'こだいの土器',           'uncommon', '大昔の人が使っていたうつわ', 0, 'stone', 'relic'],
  ['relic_decor_pillar',      'こだいの石柱',           'uncommon', 'こけむした、折れた柱', 0, 'stone', 'relic'],
  ['relic_decor_tablet',      'こだいの石板',           'uncommon', '読めない文字がきざまれている', 0, 'stone', 'relic'],
  ['relic_decor_candlestick', 'こだいの燭台',           'rare',     '金でできた、ろうそく立て', 0.8, 'metal', 'relic'],
  ['relic_decor_fossil',      '化石の標本',             'rare',     '大昔の生き物の骨', 0, 'stone', 'relic'],
  ['relic_decor_gold_urn',    'こだいの金のつぼ',       'rare',     '王さまの宝物だったらしい', 0, 'metal', 'relic'],
  ['relic_decor_sword',       '岩にささった古代の剣',   'rare',     'だれにも抜けなかった剣', 0, 'stone', 'relic'],
  ['relic_decor_mask',        'こだいの仮面',           'rare',     '祭りで使われていた仮面', 0, 'metal', 'relic'],
  // ---- カセキのフィギュア（2026-12-09）。採掘アトラクション専用（config/lantern_rush/rewards.json の @fossil_figure）。3Dモデルは assets/kubejs/models/block/fossil_figure/<ID>.json ----
  ['fossil_figure_trex_skull', 'ティラノの頭骨',        'rare',     '大きく口をあけた、肉食恐竜の頭の骨', 0, 'stone', 'dig'],
  ['fossil_figure_tricera_skull', 'トリケラの頭骨',     'rare',     '3本の角と、大きなえりかざりのある頭の骨', 0, 'stone', 'dig'],
  ['fossil_figure_ammonite',  'アンモナイト',           'rare',     '岩にうまった、うずまきの貝の化石', 0, 'stone', 'dig'],
  ['fossil_figure_trilobite', '三葉虫',                 'rare',     '岩の板にうきでた、節のある虫の化石', 0, 'stone', 'dig'],
  ['fossil_figure_ptera',     '翼竜の骨格',             'rare',     'つばさを広げた、空飛ぶ恐竜の骨', 0, 'stone', 'dig'],
  ['fossil_figure_stego',     'ステゴのしっぽ',         'rare',     '背中の板と、とげのついたしっぽの骨', 0, 'stone', 'dig'],
  ['fossil_figure_mammoth',   'マンモスの頭骨',         'rare',     '大きく曲がった2本のキバのある頭の骨', 0, 'stone', 'dig'],
  ['fossil_figure_egg',       '恐竜のたまご',           'rare',     'わらの巣にのこった、ひびだらけのたまご', 0, 'stone', 'dig'],
  ['treasure_decor_statue',   '黄金の像',              'epic',     '全身が金でできた像', 0.3, 'metal', 'treasure'],
  ['treasure_decor_crown',    '秘宝の王冠',             'epic',     '宝石をちりばめた王冠', 0.4, 'metal', 'treasure'],
  ['treasure_decor_crystal',  '星の水晶',               'epic',     '夜空のように光る水晶', 1.0, 'amethyst', 'treasure'],
  ['treasure_decor_orb',      '虹色の宝珠',             'epic',     'やさしく光りつづける玉', 1.0, 'glass', 'treasure'],
  ['treasure_decor_lantern',  '深淵のランタン',         'epic',     '資源ワールドのいちばん奥の光', 1.0, 'metal', 'treasure'],
  // ---- 釣りの宝箱から（2026-12-08）。確率は kubejs/config/pokecra/server/fishing.json の decor ----
  ['fish_decor_bowl',         '金魚ばち',               'uncommon', '小さな魚が泳いでいる', 0, 'glass', 'fishing'],
  ['fish_decor_cooler',       'クーラーボックス',       'uncommon', '釣った魚を冷やしておく箱', 0, 'stone', 'fishing'],
  ['fish_decor_buoy',         '港のうき',               'uncommon', '夜になるとぼんやり光る', 0.8, 'wood', 'fishing'],
  ['fish_decor_gyotaku',      '大物の魚拓',             'rare',     '釣り上げた大物の記念', 0, 'wood', 'fishing'],
  ['fish_decor_trophy',       '釣り大会のトロフィー',   'epic',     '金色にかがやく魚のトロフィー', 0.3, 'metal', 'fishing'],
  ['fish_decor_nushi',        'ヌシの像',               'epic',     'ためいけのヌシをかたどった像', 0.5, 'stone', 'fishing'],
  // ---- 旅の雑貨屋で買える（2026-12-09）。遭遇イベント「雑貨屋」がランダムで1つ売る（encounters.json の zakka）。見た目は tools/gen_fish_decor.ps1 ----
  ['zakka_ball_clock',        'ボールの置き時計',       'uncommon', 'モンスターボールの形の、ベルつき時計', 0, 'metal', 'zakka'],
  ['zakka_gramophone',        '古い蓄音機',             'rare',     '金のラッパから、なつかしい曲が流れる', 0, 'wood', 'zakka'],
  ['zakka_pokedex',           '古い型の図鑑',           'rare',     'むかしのトレーナーが使っていた図鑑', 0, 'metal', 'zakka'],
  ['zakka_candy_jar',         'ふしぎなアメのびん',     'uncommon', '青いアメがぎっしりつまったびん', 0, 'glass', 'zakka'],
  ['zakka_berry_basket',      'きのみのかご',           'uncommon', 'いろんなきのみを入れたあみかご', 0, 'wood', 'zakka'],
  ['zakka_egg_incubator',     'タマゴのふ化器',         'uncommon', 'ポケモンのタマゴを、やさしく温める機械', 0.4, 'glass', 'zakka'],
  ['zakka_badge_case',        'ジムバッジのケース',     'rare',     'むかしのトレーナーが集めた、8つのバッジ', 0, 'wood', 'zakka'],
  ['zakka_heal_machine',      '回復マシンの模型',       'rare',     'ポケモンセンターのあの機械の模型', 0.3, 'metal', 'zakka'],
  ['zakka_hourglass',         'アンティークの砂時計',   'uncommon', '砂がさらさらと落ちつづける', 0, 'wood', 'zakka'],
  ['zakka_ball_shelf',        'ボールのコレクション台', 'epic',     'マスターボールまでそろった飾り台', 0, 'wood', 'zakka'],
  // ---- ポケクラダンジョンの闇商人で買える（2026-12-11）。見た目は tools/gen_relic_decor.ps1 ----
  ['dungeon_decor_pot',       'ダンジョンのツボ',       'uncommon', 'ダンジョンでよく見かける、もようのツボ', 0, 'stone', 'dungeon'],
  ['dungeon_decor_grass',     '三色草むらの鉢',         'uncommon', '緑・黄金・紫の草むらを植えた鉢', 0, 'wood', 'dungeon'],
  ['dungeon_decor_lantern',   '迷宮のランタン',         'uncommon', '迷路の通路を照らしていた明かり', 1.0, 'metal', 'dungeon'],
  ['dungeon_decor_signpost',  '迷路の道しるべ',         'uncommon', 'どっちに行けばいいのかは書いていない', 0, 'wood', 'dungeon'],
  ['dungeon_decor_chest',     'ミニ宝箱',               'rare',     'ダンジョンの宝箱を小さくした置物', 0, 'wood', 'dungeon'],
  ['dungeon_decor_hourglass', 'ダンジョンの大砂時計',   'rare',     '残り時間を見守ってきた大きな砂時計', 0, 'glass', 'dungeon'],
  ['dungeon_decor_keycard',   'キーカードの展示台',     'rare',     'フロアのキーカードをかざる台', 0.3, 'stone', 'dungeon'],
  ['dungeon_decor_trophy',    '踏破のトロフィー',       'epic',     'ダンジョンをきわめた人のトロフィー', 0.3, 'metal', 'dungeon'],
  // ---- ポケクラ食堂のスタンプ景品（2026-12-20）。cafeteria.json の stampRewards。見た目は tools/gen_fish_decor.ps1。飾りだけで、機能・レシピ・出荷はなし ----
  ['cafeteria_harvest_basket', '豊穣の食卓かご',         'rare',     '赤いギンガムの布に、小麦とトマトを盛った編みかご', 0, 'wood', 'cafeteria'],
  ['cafeteria_chef_stove',    '料理長の琺瑯ストーブ',   'epic',     '深緑の琺瑯に真鍮の取っ手。銅の鍋がのっている', 0.4, 'metal', 'cafeteria'],
  // ---- 最高ティア（T3）のモブファームの限定品（2026-12-20）。抽選は config/easy_mob_farm/mob_farm_bonus.cfg（tools/gen_t3_bonus.py）。
  //      見た目は tools/gen_t3_trophy.py（docs/operations/tier3-atelier.md の造形原案から作る）。飾りだけで、機能・レシピ・出荷・交換はなし ----
  ['t3_trophy_zombie',       '夜更かしの庭師',   'rare', '継ぎはぎの頬と芽吹く帽子', 0, 'wool', 't3'],                 // ゾンビ 1/2500
  ['t3_trophy_skeleton',     '月詠みの楽士',     'rare', '三日月の帽子と小さな竪琴', 0, 'wool', 't3'],                 // スケルトン 1/2500
  ['t3_trophy_cow',          '牧場の読書席',     'rare', '真鍮の角とミルク色の革張り', 0, 'wool', 't3'],               // ウシ 1/2500
  ['t3_trophy_sheep',        '雲ひつじ',         'rare', 'ふわふわの巻き毛とキャラメル色の角', 0, 'wool', 't3'],       // ヒツジ 1/2500
  ['t3_trophy_rabbit',       'いちご大福',       'rare', '苺の飾りと左右非対称のたれ耳', 0, 'wool', 't3'],             // ウサギ 1/2500
  ['t3_trophy_chicken',      '朝いちばん',       'rare', '卵の振り子と鶏冠の屋根', 0, 'metal', 't3'],                  // ニワトリ 1/2500
  ['t3_trophy_bee',          '黄金のひとしずく', 'rare', 'とろける蜂蜜と青いガラスの羽', 0.6, 'stone', 't3'],          // ハチ 1/2500
  ['t3_trophy_husk',         '砂海の番人',       'rare', '青金石の冠と太陽の杖', 0, 'stone', 't3'],                    // ハスク 1/2500
  ['t3_trophy_creeper',      '花火師の火薬壺',   'epic', '星形の火花と銅の導火管', 0, 'stone', 't3'],                  // クリーパー 1/5000
  ['t3_trophy_enderman',     '夜渡りの灯',       'epic', '黒曜石の細いアーチと紫水晶の灯芯', 0.6, 'amethyst', 't3'],   // エンダーマン 1/5000
  ['t3_trophy_iron_golem',   '庭園の重騎士',     'epic', '肩を渡るツタと差し出した一輪の花', 0, 'metal', 't3'],        // アイアンゴーレム 1/5000
  ['t3_trophy_guardian',     '潮騒の神殿',       'epic', 'サンゴと潮の渦に包まれた真珠', 0.4, 'amethyst', 't3'],       // ガーディアン 1/5000
  ['t3_trophy_wither',       '三蝕の聖杯',       'epic', '三つの黒い日輪と宙に浮く星核', 0, 'metal', 't3'],            // ウィザー 1/10000
  ['t3_trophy_ender_dragon', '星喰いの飛竜',     'epic', '翼に星図を刻み、天球儀を抱く飛竜', 0, 'amethyst', 't3'],     // エンダードラゴン 1/10000
  // ---- モブの結晶の交換所だけで手に入る2点（2026-12-20。server_scripts/t3_crystal_exchange.js）。直ドロップ14種とは別ID ----
  ['t3_exchange_fox',        '結晶を抱く白狐のぬいぐるみ', 'epic', 'ふわふわの尾で青い結晶を包む白狐', 0, 'wool', 't3x'],          // 結晶50個
  ['t3_exchange_globe',      '星巡りの結晶天球儀',         'epic', '金の二重環と、宙に浮かぶ青い結晶', 0.5, 'amethyst', 't3x']   // 結晶100個
]

// 秘宝の飾りは、右クリックで見た目が変わる（server_scripts/relic_decor.js）。その「変わった後」のブロック。
// アイテムはなく、壊すと元の飾りを落とす（落とす処理も server_scripts/relic_decor.js）
const KJS_RELIC_DECOR_VARIANTS = [
  // [ID, 名前, 明るさ, 音]
  ['treasure_decor_statue_b',    '黄金の像',       0.3, 'metal'],
  ['treasure_decor_crown_b',     '秘宝の王冠',     0.6, 'metal'],
  ['treasure_decor_crystal_b',   '星の水晶',       1.0, 'amethyst'],
  ['treasure_decor_crystal_c',   '星の水晶',       1.0, 'amethyst'],
  ['treasure_decor_orb_b',       '虹色の宝珠',     1.0, 'glass'],
  ['treasure_decor_orb_c',       '虹色の宝珠',     1.0, 'glass'],
  ['treasure_decor_orb_d',       '虹色の宝珠',     1.0, 'glass'],
  ['treasure_decor_lantern_off', '深淵のランタン', 0,   'metal']
]

const KJS_RELIC_TRANSLUCENT = {
  fish_decor_bowl: true,
  dungeon_decor_hourglass: true,
  dungeon_decor_keycard: true,
  treasure_decor_orb: true,
  treasure_decor_orb_b: true,
  treasure_decor_orb_c: true,
  treasure_decor_orb_d: true
}

StartupEvents.registry('block', event => {
  KJS_RELIC_DECOR_VARIANTS.forEach(t => {
    let b = event.create(t[0], 'cardinal')
      .displayName(t[1])
      .soundType(t[3])
      .hardness(1.0)
      .resistance(1200.0)
      .notSolid()
      .renderType(KJS_RELIC_TRANSLUCENT[t[0]] ? 'translucent' : 'cutout')
      .box(3, 0, 3, 13, 15, 13, true)
      .noItem()
      .noDrops()
    if (t[2] > 0) b.lightLevel(t[2])
  })
  KJS_RELIC_DECOR.forEach(t => {
    let b = event.create(t[0], 'cardinal')
      .displayName(t[1])
      .soundType(t[5])
      .hardness(1.0)
      .resistance(t[6] === 'treasure' ? 1200.0 : 6.0)   // 秘宝の飾りは爆発で壊れない
      .notSolid()
      .renderType(KJS_RELIC_TRANSLUCENT[t[0]] ? 'translucent' : 'cutout')   // ガラス・水・宝珠はすける
      .box(3, 0, 3, 13, 15, 13, true)
      .item(item => {
        item.rarity(t[2])
        item.maxStackSize(16)
        item.tooltip('§7' + t[3])
        item.tooltip(t[6] === 'treasure' ? '§d未鑑定の秘宝から見つかった飾り' : t[6] === 'fishing' ? '§b釣りの宝箱から見つかった飾り' : t[6] === 'zakka' ? '§a旅の雑貨屋で買った飾り' : t[6] === 'dig' ? '§6採掘アトラクションで掘り出した飾り' : t[6] === 'dungeon' ? '§5ポケクラダンジョンの闇商人で買った飾り' : t[6] === 'cafeteria' ? '§6ポケクラ食堂のスタンプでもらった飾り' : t[6] === 't3' ? '§d最高ティアのモブファームから、まれに出る限定品' : t[6] === 't3x' ? '§bモブの結晶の交換所でだけ手に入る限定品' : '§8未鑑定の遺物から見つかった飾り')
        if (t[6] !== 'cafeteria' && t[6] !== 't3' && t[6] !== 't3x') item.tooltip('§e置いて右クリックすると、何かが起きる')
      })
    if (t[4] > 0) b.lightLevel(t[4])
  })
})

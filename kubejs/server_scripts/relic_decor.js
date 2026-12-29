// ==========================================
// 🏺 秘宝の飾りを右クリックした時の演出（2026-12-08）
// 未鑑定の秘宝から出る5種類の飾りは、置いて右クリックすると見た目が変わったり、音や光が出たりする。
// 役に立つ効果はない（見て楽しむだけ）。だれが右クリックしてもよい。
//   ・黄金の像     … ばんざい ⇔ 元のポーズ
//   ・秘宝の王冠   … 押した人の頭の上に光が舞う
//   ・星の水晶     … 色が変わる（むらさき → 青 → 緑 → むらさき）
//   ・虹色の宝珠   … 色が変わる（水色 → ピンク → 緑 → 黄 → 水色）
//   ・深淵のランタン … 明かりがつく ⇔ 消える
//   ・カセキのフィギュア … 鳴き声を出す（ティラノ＝ガチゴラス、トリケラ＝トリデプス、アンモナイト＝オムスター、三葉虫＝カブトプス、翼竜＝プテラ、ステゴ＝ラムパルド、マンモス＝マンムー、たまご＝チゴラス）。同じ場所では2.5秒あける
//   ・釣りの飾り   … 音と光（金魚ばち＝泡、クーラー＝魚がはねる、うき＝鐘、魚拓＝紙の音、トロフィー＝ファンファーレ、ヌシ＝水しぶき＋ギャラドスの声）
//   ・雑貨屋の飾り … 音と光（置き時計＝ベル、蓄音機＝和音、図鑑＝電子音、回復マシン＝ポケモンセンターの音、ふ化器＝タマゴが動く など）
// しゃがんでいる時は何も起きない（飾りの横にブロックを置けるように）。
// 「変わった後」のブロックは startup_scripts/relic_decor.js、見た目は tools/gen_relic_decor.ps1
// ==========================================

// ブロックID → { next: 次のブロックID（変わらないなら自分）, base: 壊した時に落とす飾り, fx: 演出の名前, msg: 画面に出す文 }
const RDECOR = {}
function rdecorChain(ids, fx, msgs) {
  for (let i = 0; i < ids.length; i++) {
    RDECOR['kubejs:' + ids[i]] = { next: 'kubejs:' + ids[(i + 1) % ids.length], base: 'kubejs:' + ids[0], fx: fx, msg: msgs[(i + 1) % msgs.length] }
  }
}
rdecorChain(['treasure_decor_statue', 'treasure_decor_statue_b'], 'statue', ['§6黄金の像は、すました顔にもどった', '§6黄金の像が、ばんざいをした！'])
rdecorChain(['treasure_decor_crown', 'treasure_decor_crown_b'], 'crown', ['§e秘宝の王冠は、しずかにクッションへもどった', '§e👑 秘宝の王冠が、ふわりと浮き上がった！'])
rdecorChain(['treasure_decor_crystal', 'treasure_decor_crystal_b', 'treasure_decor_crystal_c'], 'crystal', ['§d星の水晶が、むらさき色に光った', '§b星の水晶が、青く光った', '§a星の水晶が、緑色に光った'])
rdecorChain(['treasure_decor_orb', 'treasure_decor_orb_b', 'treasure_decor_orb_c', 'treasure_decor_orb_d'], 'orb', ['§b虹色の宝珠が、水色にかわった', '§d虹色の宝珠が、ピンクにかわった', '§a虹色の宝珠が、緑にかわった', '§e虹色の宝珠が、黄色にかわった'])
rdecorChain(['treasure_decor_lantern', 'treasure_decor_lantern_off'], 'lantern', ['§9深淵のランタンに、明かりがともった', '§8深淵のランタンの明かりが、ふっと消えた'])
// カセキのフィギュア（2026-12-09）。見た目は変わらず、鳴き声だけ出す
rdecorChain(['fossil_figure_trex_skull'], 'roar_trex', ['§6🦖 ティラノの頭骨が、大きくほえた！'])
rdecorChain(['fossil_figure_tricera_skull'], 'roar_tricera', ['§6🦕 トリケラの頭骨が、低くうなった！'])
rdecorChain(['fossil_figure_ammonite'], 'roar_ammonite', ['§6🐚 アンモナイトから、遠い海の音がする……'])
rdecorChain(['fossil_figure_trilobite'], 'roar_trilobite', ['§6🪨 三葉虫が、カサカサッと動いた……気がする'])
rdecorChain(['fossil_figure_ptera'], 'roar_ptera', ['§6🦅 翼竜の骨格が、甲高く鳴いた！'])
rdecorChain(['fossil_figure_stego'], 'roar_stego', ['§6🦕 ステゴのしっぽが、ブンッとふられた！'])
rdecorChain(['fossil_figure_mammoth'], 'roar_mammoth', ['§6🦣 マンモスの頭骨が、パオーンとほえた！'])
rdecorChain(['fossil_figure_egg'], 'roar_egg', ['§6🥚 たまごの中で、なにかがピィと鳴いた……！'])
// 釣りの飾り（2026-12-09）。見た目は変わらず、音と光だけ
rdecorChain(['fish_decor_bowl'], 'fish_bowl', ['§b🐟 金魚が、くるりと泳いで泡をはいた'])
rdecorChain(['fish_decor_cooler'], 'fish_cooler', ['§b🧊 クーラーの中で、魚がピチピチはねた！'])
rdecorChain(['fish_decor_buoy'], 'fish_buoy', ['§b🔔 うきの鐘が、カラーンと鳴った'])
rdecorChain(['fish_decor_gyotaku'], 'fish_gyotaku', ['§b🖌 「ためいけ 大物 釣りあげ記念」と書いてある'])
rdecorChain(['fish_decor_trophy'], 'fish_trophy', ['§e🏆 トロフィーが、金色にかがやいた！'])
rdecorChain(['fish_decor_nushi'], 'roar_nushi', ['§d🎏 ヌシの像の目が、きらりと光った……'])
// 旅の雑貨屋の飾り（2026-12-09）。見た目は変わらず、音と光だけ。長い音のもの（roar_ で始まる）は場所ごとに2.5秒あける
rdecorChain(['zakka_ball_clock'], 'zakka_clock', ['§a⏰ ボールの置き時計が、ジリリリと鳴った！'])
rdecorChain(['zakka_gramophone'], 'roar_gramophone', ['§a🎵 蓄音機から、なつかしい曲が流れた……'])
rdecorChain(['zakka_pokedex'], 'zakka_dex', ['§a📕 図鑑の画面が光った。「データが ありません」'])
rdecorChain(['zakka_candy_jar'], 'zakka_candy', ['§a🍬 びんの中で、アメがカラカラと鳴った'])
rdecorChain(['zakka_berry_basket'], 'zakka_berry', ['§a🍇 きのみの、あまずっぱいにおいがする'])
rdecorChain(['zakka_egg_incubator'], 'zakka_egg', ['§a🥚 タマゴが、ことことと動いた……！'])
rdecorChain(['zakka_badge_case'], 'zakka_badge', ['§a🏅 バッジが、きらりと光った'])
rdecorChain(['zakka_heal_machine'], 'roar_heal', ['§a💖 テレレレッテッテッテー♪ ポケモンは元気になった！（気がする）'])
rdecorChain(['zakka_hourglass'], 'zakka_hourglass', ['§a⏳ 砂時計をひっくり返した。さらさら……'])
rdecorChain(['zakka_ball_shelf'], 'zakka_shelf', ['§a✨ マスターボールが、きらりと光った'])
// 未鑑定の遺物の飾り（2026-12-11）。音と光とひとこと演出
rdecorChain(['relic_decor_pot'], 'relic_pot', ['§6🏺 土器のなかから、大昔のたき火のにおいがした……'])
rdecorChain(['relic_decor_pillar'], 'relic_pillar', ['§7🏛 折れた石柱をなでると、遠い神殿の風がふいた……'])
rdecorChain(['relic_decor_tablet'], 'relic_tablet', ['§b📜 石板の古代文字が、青白くぼんやりと浮かび上がった！'])
rdecorChain(['relic_decor_candlestick'], 'relic_candle', ['§e🕯 3本のろうそくの炎が、パチパチとあたたかく揺れた'])
rdecorChain(['relic_decor_fossil'], 'relic_fossil', ['§6🐟 岩のなかの古代魚が、ピチッと尾をふった……気がする'])
rdecorChain(['relic_decor_gold_urn'], 'relic_urn', ['§e✨ 金のつぼが、澄んだ音色でキーンと鳴りひびいた！'])
rdecorChain(['relic_decor_sword'], 'relic_sword', ['§b⚔ 剣をにぎってみた……びくともしないが、刀身がキラリと光った！'])
rdecorChain(['relic_decor_mask'], 'relic_mask', ['§2🎭 仮面の翡翠の目が、妖しくキラリと光った……！'])
// ポケクラダンジョンの闇商人の飾り（2026-12-11）。音と光とひとこと演出
rdecorChain(['dungeon_decor_pot'], 'dng_pot', ['§a🏺 ツボのなかで、ダンジョンコインがチャリンと鳴った！'])
rdecorChain(['dungeon_decor_grass'], 'dng_grass', ['§a🌿 ガサガサッ……！ 草むらの奥で、なにかが動いた気配がする！'])
rdecorChain(['dungeon_decor_lantern'], 'dng_lantern', ['§6🏮 迷宮のランタンが、あたたかい光でまわりを照らした'])
rdecorChain(['dungeon_decor_signpost'], 'dng_sign', ['§e🪧 「← あっち」「こっち →」「たぶんそっち」……やっぱり分からない！'])
rdecorChain(['dungeon_decor_chest'], 'dng_chest', ['§6📦 ミニ宝箱のすき間から、金貨と宝石がまぶしくかがやいた！'])
rdecorChain(['dungeon_decor_hourglass'], 'dng_hourglass', ['§e⏳ 大砂時計の魔法の砂が、きらめきながら流れ落ちていく……'])
rdecorChain(['dungeon_decor_keycard'], 'dng_keycard', ['§b💳 ピピッ♪ キーカードが認証音を鳴らして青く光った！'])
rdecorChain(['dungeon_decor_trophy'], 'dng_trophy', ['§6🏆 踏破の栄光をたたえるファンファーレが鳴りひびいた！'])

const RDECOR_LAST = {}   // 名前 → 最後に押した時刻（連打で音が重ならないように）
const RDECOR_ROAR_LAST = {}   // 置いた場所 → 最後にほえた時刻（鳴き声は長いので、場所ごとに間をあける）
const RDECOR_ROAR_GAP_MS = 2500

// 演出。x y z はブロックの真ん中
function rdecorFx(server, level, player, kind, nextId, x, y, z) {
  let at = 'execute in ' + String(level.dimension) + ' positioned ' + x + ' ' + y + ' ' + z + ' run '
  let run = cmd => server.runCommandSilent(at + cmd)
  if (kind === 'statue') {
    run('particle minecraft:wax_on ~ ~0.6 ~ 0.3 0.5 0.3 0 25')
    run('playsound minecraft:block.bell.use block @a[distance=..16] ~ ~ ~ 0.6 1.6')
  } else if (kind === 'crown') {
    // 王冠がクッションから浮く／もどる。光は王冠のまわりに出す（自分の頭の上だと自分では見えない）
    if (nextId.endsWith('_b')) {
      run('particle minecraft:totem_of_undying ~ ~0.6 ~ 0.25 0.2 0.25 0.15 25')
      run('particle minecraft:wax_off ~ ~0.7 ~ 0.3 0.2 0.3 0 25')
      run('playsound minecraft:ui.toast.challenge_complete block @a[distance=..16] ~ ~ ~ 0.4 1.4')
    } else {
      run('particle minecraft:glow ~ ~0.5 ~ 0.3 0.3 0.3 0 15')
      run('playsound minecraft:block.amethyst_block.place block @a[distance=..16] ~ ~ ~ 1 0.8')
    }
  } else if (kind === 'crystal') {
    run('particle minecraft:end_rod ~ ~0.6 ~ 0.3 0.5 0.3 0.03 30')
    run('particle minecraft:firework ~ ~1.2 ~ 0.1 0.6 0.1 0.01 12')
    run('playsound minecraft:block.amethyst_block.chime block @a[distance=..16] ~ ~ ~ 2 ' + (nextId.endsWith('_b') ? '1.2' : nextId.endsWith('_c') ? '1.5' : '0.9'))
  } else if (kind === 'orb') {
    // 虹の7色の粉
    // 色は全部小数で書く（1 と 0.2 を混ぜると「型がちがう」とコマンドが失敗する）
    let cols = ['1.0 0.2 0.2', '1.0 0.6 0.1', '1.0 1.0 0.2', '0.2 1.0 0.3', '0.2 0.8 1.0', '0.3 0.3 1.0', '0.8 0.3 1.0']
    for (let i = 0; i < cols.length; i++) run('particle minecraft:dust{color:[' + cols[i].split(' ').join(',') + '],scale:1.2} ~ ~0.6 ~ 0.4 0.4 0.4 0 8')
    run('playsound minecraft:block.note_block.chime block @a[distance=..16] ~ ~ ~ 1.5 ' + (0.8 + Math.random() * 0.8).toFixed(2))
  } else if (kind === 'lantern') {
    if (nextId.endsWith('_off')) {
      run('particle minecraft:smoke ~ ~0.4 ~ 0.15 0.2 0.15 0.01 15')
      run('playsound minecraft:block.fire.extinguish block @a[distance=..16] ~ ~ ~ 0.5 0.7')
    } else {
      run('particle minecraft:soul_fire_flame ~ ~0.4 ~ 0.15 0.2 0.15 0.02 20')
      run('particle minecraft:sculk_soul ~ ~0.6 ~ 0.3 0.3 0.3 0.02 8')
      run('playsound minecraft:block.respawn_anchor.charge block @a[distance=..16] ~ ~ ~ 0.6 0.8')
    }
  } else if (kind === 'roar_trex') {
    // ガチゴラスの鳴き声に、低いうなり（ラヴェジャー）を重ねて迫力を出す。骨の粉がぱらぱら落ちる
    run('playsound pixelmon:pixelmon.mob.tyrantrum block @a[distance=..24] ~ ~ ~ 1.2 0.9')
    run('playsound minecraft:entity.ravager.roar block @a[distance=..24] ~ ~ ~ 0.5 0.7')
    run('particle minecraft:white_ash ~ ~0.7 ~ 0.3 0.3 0.3 0 30')
    run('particle minecraft:block{block_state:{Name:"minecraft:bone_block"}} ~ ~0.6 ~ 0.2 0.2 0.2 0 12')
  } else if (kind === 'roar_tricera') {
    // トリデプスの鳴き声に、牛の低い声を重ねる。骨の粉がぱらぱら落ちる
    run('playsound pixelmon:pixelmon.mob.bastiodon block @a[distance=..24] ~ ~ ~ 1.2 0.85')
    run('playsound minecraft:entity.cow.ambient block @a[distance=..24] ~ ~ ~ 0.4 0.5')
    run('particle minecraft:white_ash ~ ~0.7 ~ 0.3 0.3 0.3 0 30')
    run('particle minecraft:block{block_state:{Name:"minecraft:bone_block"}} ~ ~0.6 ~ 0.2 0.2 0.2 0 12')
  } else if (kind === 'roar_ammonite') {
    // オムスターの鳴き声に、貝がらを耳にあてたような波の音を重ねる。泡がふわっと出る
    run('playsound pixelmon:pixelmon.mob.omastar block @a[distance=..24] ~ ~ ~ 1.0 0.9')
    run('playsound minecraft:ambient.underwater.loop.additions block @a[distance=..24] ~ ~ ~ 0.8 1.0')
    run('particle minecraft:bubble_pop ~ ~0.6 ~ 0.25 0.25 0.25 0.02 20')
    run('particle minecraft:white_ash ~ ~0.7 ~ 0.3 0.3 0.3 0 15')
  } else if (kind === 'roar_trilobite') {
    // カブトプスの鳴き声に、虫が動くカサカサ音を重ねる。岩の粉がぱらぱら落ちる
    run('playsound pixelmon:pixelmon.mob.kabutops block @a[distance=..24] ~ ~ ~ 1.0 1.0')
    run('playsound minecraft:entity.silverfish.step block @a[distance=..24] ~ ~ ~ 0.8 0.8')
    run('particle minecraft:block{block_state:{Name:"minecraft:tuff"}} ~ ~0.6 ~ 0.25 0.3 0.25 0 15')
    run('particle minecraft:white_ash ~ ~0.7 ~ 0.3 0.3 0.3 0 15')
  } else if (kind === 'roar_ptera') {
    // プテラの鳴き声に、はばたきの音を重ねる。つばさの高さで風と骨の粉が舞う
    run('playsound pixelmon:pixelmon.mob.aerodactyl block @a[distance=..24] ~ ~ ~ 1.2 1.0')
    run('playsound minecraft:entity.ender_dragon.flap block @a[distance=..24] ~ ~ ~ 0.5 1.4')
    run('particle minecraft:cloud ~ ~0.7 ~ 0.4 0.05 0.4 0.02 8')
    run('particle minecraft:white_ash ~ ~0.7 ~ 0.4 0.3 0.4 0 30')
  } else if (kind === 'roar_stego') {
    // ラムパルドの鳴き声に、しっぽをふる風切り音を重ねる。骨の粉が舞う
    run('playsound pixelmon:pixelmon.mob.rampardos block @a[distance=..24] ~ ~ ~ 1.1 0.9')
    run('playsound minecraft:entity.player.attack.sweep block @a[distance=..24] ~ ~ ~ 0.8 0.7')
    run('particle minecraft:sweep_attack ~ ~0.5 ~ 0.2 0.1 0.2 0 1')
    run('particle minecraft:block{block_state:{Name:"minecraft:bone_block"}} ~ ~0.6 ~ 0.3 0.2 0.3 0 12')
  } else if (kind === 'roar_mammoth') {
    // マンムーの鳴き声に、低いうなり（ラヴェジャー）を重ねる。氷河時代らしく雪がちらつく
    run('playsound pixelmon:pixelmon.mob.mamoswine block @a[distance=..24] ~ ~ ~ 1.2 0.85')
    run('playsound minecraft:entity.ravager.roar block @a[distance=..24] ~ ~ ~ 0.4 0.6')
    run('particle minecraft:snowflake ~ ~0.8 ~ 0.4 0.3 0.4 0.01 25')
    run('particle minecraft:white_ash ~ ~0.7 ~ 0.3 0.3 0.3 0 20')
  } else if (kind === 'roar_egg') {
    // たまごにひびが入る音のあと、チゴラス（ガチゴラスの子ども）の小さな鳴き声。わらくずが舞う
    run('playsound minecraft:entity.turtle.egg_crack block @a[distance=..16] ~ ~ ~ 1.0 0.9')
    run('playsound pixelmon:pixelmon.mob.tyrunt block @a[distance=..16] ~ ~ ~ 0.8 1.3')
    run('particle minecraft:block{block_state:{Name:"minecraft:hay_block"}} ~ ~0.3 ~ 0.3 0.1 0.3 0 15')
    run('particle minecraft:white_ash ~ ~0.4 ~ 0.25 0.2 0.25 0 15')
  } else if (kind === 'fish_bowl') {
    // 泡の音と、水面から泡
    run('playsound minecraft:block.bubble_column.upwards_inside block @a[distance=..16] ~ ~ ~ 0.8 1.4')
    run('playsound minecraft:entity.fish.swim block @a[distance=..16] ~ ~ ~ 0.6 1.2')
    run('particle minecraft:bubble_pop ~ ~0.35 ~ 0.15 0.05 0.15 0 12')
  } else if (kind === 'fish_cooler') {
    // ふたがカタッと動いて、魚がはねる音
    run('playsound minecraft:block.chest.open block @a[distance=..16] ~ ~ ~ 0.5 1.6')
    run('playsound minecraft:entity.cod.flop block @a[distance=..16] ~ ~ ~ 1.0 1.0')
    run('particle minecraft:splash ~ ~0.5 ~ 0.2 0.05 0.2 0 15')
  } else if (kind === 'fish_buoy') {
    // 港の鐘と波の音。ランプのあたりに光
    run('playsound minecraft:block.bell.use block @a[distance=..24] ~ ~ ~ 0.8 0.7')
    run('playsound minecraft:ambient.underwater.exit block @a[distance=..16] ~ ~ ~ 0.5 1.2')
    run('particle minecraft:end_rod ~ ~0.75 ~ 0.1 0.05 0.1 0.02 8')
    run('particle minecraft:splash ~ ~ ~ 0.4 0 0.4 0 20')
  } else if (kind === 'fish_gyotaku') {
    run('playsound minecraft:item.book.page_turn block @a[distance=..16] ~ ~ ~ 1.0 0.9')
  } else if (kind === 'fish_trophy') {
    run('playsound minecraft:entity.player.levelup block @a[distance=..16] ~ ~ ~ 0.6 1.3')
    run('particle minecraft:wax_on ~ ~0.7 ~ 0.25 0.3 0.25 0 20')
    run('particle minecraft:totem_of_undying ~ ~0.8 ~ 0.2 0.2 0.2 0.1 12')
  } else if (kind === 'roar_nushi') {
    // 大きな水しぶきと、低いうなり声（ギャラドス）。同じ場所では2.5秒あける
    run('playsound minecraft:entity.generic.splash block @a[distance=..24] ~ ~ ~ 1.0 0.6')
    run('playsound pixelmon:pixelmon.mob.gyarados block @a[distance=..24] ~ ~ ~ 0.7 0.7')
    run('particle minecraft:splash ~ ~0.4 ~ 0.4 0.1 0.4 0 40')
    run('particle minecraft:glow ~ ~0.9 ~ 0.15 0.1 0.15 0 6')
  } else if (kind === 'zakka_clock') {
    // 目覚ましのベル
    run('playsound minecraft:block.note_block.bell block @a[distance=..16] ~ ~ ~ 0.8 1.6')
    run('playsound minecraft:block.bell.resonate block @a[distance=..16] ~ ~ ~ 0.4 2.0')
    run('particle minecraft:note ~ ~0.8 ~ 0.3 0.1 0.3 1 5')
  } else if (kind === 'roar_gramophone') {
    // 和音をならして、音符を出す（長い曲は止められないので、レコードは使わない）
    run('playsound minecraft:block.note_block.flute block @a[distance=..16] ~ ~ ~ 0.8 0.84')
    run('playsound minecraft:block.note_block.flute block @a[distance=..16] ~ ~ ~ 0.6 1.06')
    run('playsound minecraft:block.note_block.harp block @a[distance=..16] ~ ~ ~ 0.6 1.26')
    run('particle minecraft:note ~0.1 ~0.6 ~-0.3 0.3 0.2 0.3 1 8')
  } else if (kind === 'zakka_dex') {
    run('playsound minecraft:block.note_block.bit block @a[distance=..16] ~ ~ ~ 0.7 1.5')
    run('playsound minecraft:block.note_block.bit block @a[distance=..16] ~ ~ ~ 0.7 2.0')
    run('particle minecraft:glow ~ ~0.4 ~ 0.15 0.15 0.15 0 6')
  } else if (kind === 'zakka_candy') {
    run('playsound minecraft:block.amethyst_cluster.hit block @a[distance=..16] ~ ~ ~ 0.8 1.6')
    run('particle minecraft:dust{color:[0.4,0.7,1.0],scale:0.8} ~ ~0.5 ~ 0.2 0.2 0.2 0 10')
  } else if (kind === 'zakka_berry') {
    run('playsound minecraft:block.sweet_berry_bush.pick_berries block @a[distance=..16] ~ ~ ~ 0.8 1.1')
    run('particle minecraft:happy_villager ~ ~0.5 ~ 0.3 0.2 0.3 0 8')
  } else if (kind === 'zakka_egg') {
    // タマゴがことこと動く音と、あたたかい光
    run('playsound minecraft:entity.turtle.egg_crack block @a[distance=..16] ~ ~ ~ 0.5 1.6')
    run('playsound minecraft:block.note_block.chime block @a[distance=..16] ~ ~ ~ 0.5 1.8')
    run('particle minecraft:happy_villager ~ ~0.5 ~ 0.2 0.2 0.2 0 6')
    run('particle minecraft:dust{color:[1.0,0.85,0.5],scale:0.8} ~ ~0.4 ~ 0.15 0.15 0.15 0 10')
  } else if (kind === 'zakka_badge') {
    run('playsound minecraft:block.amethyst_block.chime block @a[distance=..16] ~ ~ ~ 1.0 1.3')
    run('playsound minecraft:block.chest.open block @a[distance=..16] ~ ~ ~ 0.3 1.8')
    run('particle minecraft:wax_on ~ ~0.3 ~ 0.3 0.05 0.25 0 15')
  } else if (kind === 'roar_heal') {
    // ポケモンセンターの回復の音。ボールが光る
    run('playsound pixelmon:pixelmon.block.healeractivate block @a[distance=..16] ~ ~ ~ 0.8 1.0')
    run('particle minecraft:heart ~ ~0.6 ~ 0.25 0.15 0.25 0 5')
    run('particle minecraft:wax_off ~ ~0.45 ~ 0.25 0.05 0.25 0 15')
  } else if (kind === 'zakka_hourglass') {
    run('playsound minecraft:block.sand.fall block @a[distance=..16] ~ ~ ~ 0.8 1.2')
    run('particle minecraft:falling_dust{block_state:{Name:"minecraft:sand"}} ~ ~0.4 ~ 0.05 0.1 0.05 0 6')
  } else if (kind === 'zakka_shelf') {
    run('playsound pixelmon:pixelmon.block.pokeballcapturesuccess block @a[distance=..16] ~ ~ ~ 0.6 1.0')
    run('particle minecraft:dust{color:[0.7,0.3,1.0],scale:1.0} ~ ~0.4 ~ 0.2 0.15 0.2 0 15')
    run('particle minecraft:end_rod ~ ~0.4 ~ 0.15 0.1 0.15 0.01 5')
  } else if (kind === 'relic_pot') {
    run('playsound minecraft:block.decorated_pot.insert block @a[distance=..16] ~ ~ ~ 1.0 0.85')
    run('playsound minecraft:item.brush.brushing.generic block @a[distance=..16] ~ ~ ~ 0.8 1.0')
    run('particle minecraft:campfire_cosy_smoke ~ ~0.75 ~ 0.12 0.15 0.12 0.01 6')
    run('particle minecraft:white_ash ~ ~0.6 ~ 0.25 0.25 0.25 0 15')
  } else if (kind === 'relic_pillar') {
    run('playsound minecraft:block.stone.hit block @a[distance=..16] ~ ~ ~ 0.7 0.8')
    run('playsound minecraft:item.brush.brushing.sand.complete block @a[distance=..16] ~ ~ ~ 0.7 1.1')
    run('particle minecraft:white_ash ~ ~0.65 ~ 0.3 0.35 0.3 0 20')
    run('particle minecraft:spore_blossom_air ~ ~0.6 ~ 0.25 0.3 0.25 0 10')
  } else if (kind === 'relic_tablet') {
    run('playsound minecraft:block.enchantment_table.use block @a[distance=..16] ~ ~ ~ 0.8 1.3')
    run('particle minecraft:sculk_soul ~ ~0.55 ~ 0.25 0.3 0.15 0.02 10')
    run('particle minecraft:enchant ~ ~0.7 ~ 0.3 0.35 0.2 0.2 25')
  } else if (kind === 'relic_candle') {
    run('playsound minecraft:block.candle.ambient block @a[distance=..16] ~ ~ ~ 1.2 1.1')
    run('playsound minecraft:block.amethyst_block.chime block @a[distance=..16] ~ ~ ~ 0.6 1.5')
    run('particle minecraft:flame ~ ~0.82 ~ 0.28 0.08 0.08 0.01 12')
    run('particle minecraft:wax_on ~ ~0.55 ~ 0.25 0.25 0.2 0 10')
  } else if (kind === 'relic_fossil') {
    run('playsound minecraft:block.bone_block.hit block @a[distance=..16] ~ ~ ~ 0.9 1.1')
    run('playsound minecraft:ambient.underwater.enter block @a[distance=..16] ~ ~ ~ 0.4 1.5')
    run('particle minecraft:bubble_pop ~ ~0.5 ~ 0.28 0.2 0.15 0.01 14')
    run('particle minecraft:white_ash ~ ~0.5 ~ 0.3 0.25 0.2 0 15')
  } else if (kind === 'relic_urn') {
    run('playsound minecraft:block.bell.resonate block @a[distance=..16] ~ ~ ~ 0.7 1.5')
    run('playsound minecraft:block.amethyst_block.chime block @a[distance=..16] ~ ~ ~ 1.0 1.2')
    run('particle minecraft:wax_on ~ ~0.6 ~ 0.25 0.3 0.25 0 20')
    run('particle minecraft:glow ~ ~0.75 ~ 0.2 0.2 0.2 0 10')
  } else if (kind === 'relic_sword') {
    run('playsound minecraft:item.trident.return block @a[distance=..16] ~ ~ ~ 0.8 1.3')
    run('playsound minecraft:block.anvil.place block @a[distance=..16] ~ ~ ~ 0.25 1.8')
    run('particle minecraft:electric_spark ~ ~0.65 ~ 0.18 0.3 0.18 0.03 18')
    run('particle minecraft:end_rod ~ ~0.75 ~ 0.15 0.25 0.15 0.01 8')
  } else if (kind === 'relic_mask') {
    run('playsound minecraft:block.conduit.ambient.short block @a[distance=..16] ~ ~ ~ 0.9 0.85')
    run('playsound minecraft:block.amethyst_block.resonate block @a[distance=..16] ~ ~ ~ 0.8 0.75')
    run('particle minecraft:happy_villager ~ ~0.6 ~ 0.22 0.2 0.15 0 12')
    run('particle minecraft:soul_fire_flame ~ ~0.65 ~ 0.2 0.2 0.15 0.01 8')
  } else if (kind === 'dng_pot') {
    run('playsound minecraft:block.decorated_pot.hit block @a[distance=..16] ~ ~ ~ 0.9 1.1')
    run('playsound minecraft:entity.experience_orb.pickup block @a[distance=..16] ~ ~ ~ 0.6 1.5')
    run('particle minecraft:wax_on ~ ~0.75 ~ 0.18 0.15 0.18 0 14')
  } else if (kind === 'dng_grass') {
    run('playsound minecraft:block.azalea_leaves.hit block @a[distance=..16] ~ ~ ~ 1.0 1.1')
    run('playsound minecraft:block.grass.step block @a[distance=..16] ~ ~ ~ 0.8 1.2')
    run('particle minecraft:dust{color:[0.3,0.9,0.35],scale:0.9} ~-0.15 ~0.55 ~-0.1 0.12 0.15 0.12 0 8')
    run('particle minecraft:dust{color:[1.0,0.85,0.25],scale:0.9} ~0.15 ~0.55 ~-0.1 0.12 0.15 0.12 0 8')
    run('particle minecraft:dust{color:[0.75,0.35,1.0],scale:0.9} ~ ~0.65 ~0.12 0.12 0.18 0.12 0 10')
  } else if (kind === 'dng_lantern') {
    run('playsound minecraft:block.lantern.hit block @a[distance=..16] ~ ~ ~ 0.9 1.1')
    run('playsound minecraft:block.fire.ambient block @a[distance=..16] ~ ~ ~ 0.7 1.3')
    run('particle minecraft:flame ~ ~0.5 ~ 0.18 0.2 0.18 0.01 14')
    run('particle minecraft:glow ~ ~0.55 ~ 0.25 0.25 0.25 0 10')
  } else if (kind === 'dng_sign') {
    run('playsound minecraft:block.wood.hit block @a[distance=..16] ~ ~ ~ 0.9 1.3')
    run('playsound minecraft:entity.item.pickup block @a[distance=..16] ~ ~ ~ 0.5 0.8')
    run('particle minecraft:cloud ~ ~0.65 ~ 0.25 0.2 0.25 0.01 6')
  } else if (kind === 'dng_chest') {
    run('playsound minecraft:block.chest.open block @a[distance=..16] ~ ~ ~ 0.6 1.5')
    run('playsound minecraft:entity.player.levelup block @a[distance=..16] ~ ~ ~ 0.4 1.8')
    run('particle minecraft:totem_of_undying ~ ~0.45 ~ 0.2 0.15 0.2 0.08 14')
    run('particle minecraft:wax_on ~ ~0.4 ~ 0.22 0.15 0.22 0 12')
  } else if (kind === 'dng_hourglass') {
    run('playsound minecraft:block.sand.fall block @a[distance=..16] ~ ~ ~ 0.9 1.1')
    run('playsound minecraft:block.note_block.chime block @a[distance=..16] ~ ~ ~ 0.7 1.6')
    run('particle minecraft:dust{color:[0.95,0.82,0.35],scale:0.8} ~ ~0.5 ~ 0.12 0.25 0.12 0 12')
    run('particle minecraft:happy_villager ~ ~0.5 ~ 0.18 0.25 0.18 0 6')
  } else if (kind === 'dng_keycard') {
    run('playsound minecraft:block.note_block.bit block @a[distance=..16] ~ ~ ~ 0.7 1.7')
    run('playsound minecraft:block.note_block.bit block @a[distance=..16] ~ ~ ~ 0.7 2.0')
    run('particle minecraft:dust{color:[0.25,0.92,0.95],scale:0.9} ~ ~0.55 ~ 0.18 0.22 0.18 0 14')
    run('particle minecraft:end_rod ~ ~0.55 ~ 0.15 0.2 0.15 0.01 6')
  } else if (kind === 'dng_trophy') {
    run('playsound minecraft:ui.toast.challenge_complete block @a[distance=..16] ~ ~ ~ 0.5 1.3')
    run('playsound minecraft:entity.player.levelup block @a[distance=..16] ~ ~ ~ 0.7 1.4')
    run('particle minecraft:totem_of_undying ~ ~0.7 ~ 0.25 0.25 0.25 0.12 20')
    run('particle minecraft:wax_on ~ ~0.6 ~ 0.25 0.3 0.25 0 18')
  }
}

BlockEvents.rightClicked(event => {
  let block = event.block
  let def = RDECOR[String(block.id)]
  if (!def) return
  let player = event.player
  if (!player || player.isCrouching()) return
  // 飾りにさわった時は、手に持っている物を使わない（両手とも止める）。演出は利き手の分で1回だけ
  // ※ event.cancel() は呼んだ所で処理が打ち切られるので、かならず最後に呼ぶ
  let name = String(player.username), now = Date.now()
  if (String(event.hand) !== 'MAIN_HAND' || (RDECOR_LAST[name] && now - RDECOR_LAST[name] < 400)) return event.cancel()
  RDECOR_LAST[name] = now
  // 鳴き声は、同じ場所では2.5秒あける（だれが押しても）
  if (def.fx.startsWith('roar')) {
    let key = String(event.level.dimension) + ' ' + block.x + ' ' + block.y + ' ' + block.z
    if (RDECOR_ROAR_LAST[key] && now - RDECOR_ROAR_LAST[key] < RDECOR_ROAR_GAP_MS) return event.cancel()
    // 記録がたまりすぎないよう、古いものを捨てる
    if (Object.keys(RDECOR_ROAR_LAST).length > 200) {
      for (let k in RDECOR_ROAR_LAST) if (now - RDECOR_ROAR_LAST[k] > RDECOR_ROAR_GAP_MS) delete RDECOR_ROAR_LAST[k]
    }
    RDECOR_ROAR_LAST[key] = now
  }
  try {
    let x = block.x + 0.5, y = block.y + 0.2, z = block.z + 0.5
    let level = event.level, server = event.server
    if (def.next !== String(block.id)) {
      let facing = String(block.properties.get('facing') || 'north')
      let before = String(block.id)
      block.set(def.next, { facing: facing })
      // 切り替え先が無い（ゲームを再起動していない等）と空気になってしまうので、その時は元に戻す
      if (String(event.level.getBlock(block.x, block.y, block.z).id) !== def.next) {
        event.level.getBlock(block.x, block.y, block.z).set(before, { facing: facing })
        player.tell('§c[飾り] 見た目の切り替えに失敗した（ゲームの再起動が必要かも）')
        def = null
      }
    }
    if (def) {
      rdecorFx(server, level, player, def.fx, def.next, x, y, z)
      player.setStatusMessage(Text.of(def.msg))
    }
  } catch (e) { console.error('[relic_decor] 演出に失敗: ' + e) }
  event.cancel()
})

// 「変わった後」のブロックを壊したら、元の飾りを落とす（クリエイティブでは落とさない）
BlockEvents.broken(event => {
  let id = String(event.block.id)
  let def = RDECOR[id]
  if (!def || def.base === id) return
  if (!(event.player && event.player.isCreative())) event.block.popItem(Item.of(def.base))
})

PlayerEvents.loggedOut(event => { delete RDECOR_LAST[String(event.player.username)] })

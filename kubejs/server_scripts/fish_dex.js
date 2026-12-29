// ==========================================
// 🎣 釣り図鑑（2026-12-08）
// /fishdex で、釣ったことのある魚・まだの魚・釣った数を見られる。
// 記録は loot_modifiers.js の pkFishRecord が付ける（fishk_<魚> ＝釣ったことがある、fishn_<魚> ＝釣った数）
// 大きさの最大記録・銀金サイズは fish_size.js（fsz_<魚>・fcr_<魚>）
// 魚の一覧は kubejs/config/pokecra/server/fish_list.json（tools/gen_pokecra_fish.ps1 が作る）
// ==========================================
const FISHDEX_TIERS = [['C', 'よく釣れる', 'white'], ['U', 'すこし珍しい', 'green'], ['R', '珍しい　　', 'aqua'], ['SR', '幻　　　　', 'light_purple']]
// 伝説の魚（Stardew Fishing の10種類。出荷箱に入れると夢のカケラになる）
const FISHDEX_LEGENDS = ['goliath_grouper', 'vampire_payara', 'golden_snook', 'sabretoothed_tigerfish', 'chromatic_arapaima', 'cyclops_mahimahi', 'storm_tarpon', 'blazing_oarfish', 'crystalline_snakehead', 'demon_gar']

// 大きさの記録（fish_size.js が付ける）。mark＝名前の後ろに付ける印、hover＝説明に足す行
function fishDexSize(player, key) {
  let r = null
  try { r = fszRange(key) } catch (e) { r = null }
  if (!r) return { mark: '', hover: '' }
  let pd = player.persistentData
  let rec = Number(pd.getInt('fsz_' + key)) || 0, cr = Number(pd.getInt('fcr_' + key)) || 0
  let hover = rec > 0 ? '\n最大記録 ' + fszCm(rec) + 'cm（' + ['ふつう', '銀', '金', '虹'][cr] + 'サイズ）' : '\n大きさの記録はまだない'
  hover += '\n銀サイズ ' + fszCm(r[1]) + 'cm以上 ／ 金サイズ ' + fszCm(r[2]) + 'cm以上 ／ 虹サイズ ' + fszCm(r[3] + 1) + 'cm以上'
  return { mark: cr === 3 ? ' 🌈虹' : cr === 2 ? ' ★金' : cr === 1 ? ' ☆銀' : '', hover: hover }
}

function fishDexShow(player) {
  let list = pkData('server/fish_list', 'FISH_LIST')
  let got = 0, gotLegend = 0
  list.forEach(f => { if (kjsTitleHasFlag(player, 'fishk_' + String(f.id).split(':')[1])) got++ })
  FISHDEX_LEGENDS.forEach(k => { if (kjsTitleHasFlag(player, 'fishk_' + k)) gotLegend++ })
  kjsTitleBookSend(player, ['', { text: '━━━ 🎣 釣り図鑑 ━━━', color: 'aqua', bold: true }, { text: '　ポケクラの魚 ' + got + '/' + list.length + '種類　伝説の魚 ' + gotLegend + '/' + FISHDEX_LEGENDS.length + '種類', color: 'gray' }])

  FISHDEX_TIERS.forEach(tr => {
    let row = ['', { text: ' ' + tr[1] + '：', color: 'gray' }]
    list.forEach(f => {
      if (String(f.tier) !== tr[0] || f.place) return
      let key = String(f.id).split(':')[1]
      if (kjsTitleHasFlag(player, 'fishk_' + key)) {
        let n = kjsTitleGet(player, 'fishn_' + key)
        let sz = fishDexSize(player, key)
        row.push({ text: '[' + f.name + ' ×' + n + sz.mark + ']', color: tr[2], hoverEvent: { action: 'show_text', contents: f.name + '\n' + tr[1].trim() + '魚\nこれまでに ' + n + '匹 釣った' + sz.hover } })
      } else {
        row.push({ text: '[？？？]', color: 'dark_gray', hoverEvent: { action: 'show_text', contents: 'まだ釣っていない\n（' + tr[1].trim() + '魚）' } })
      }
      row.push({ text: ' ' })
    })
    kjsTitleBookSend(player, row)
  })

  // 場所限定の魚（まだ釣っていなくても、どこで釣れるかは見える）。4つずつ1行
  let prow = ['', { text: ' 場所限定　：', color: 'gray' }]
  let places = list.filter(f => !!f.place)
  for (let i = 0; i < places.length; i++) {
    let f = places[i], key = String(f.id).split(':')[1], tier = 'すこし珍しい', color = 'green'
    FISHDEX_TIERS.forEach(tr => { if (tr[0] === String(f.tier)) { tier = tr[1].trim(); color = tr[2] } })
    if (kjsTitleHasFlag(player, 'fishk_' + key)) {
      let n = kjsTitleGet(player, 'fishn_' + key)
      let sz = fishDexSize(player, key)
      prow.push({ text: '[' + f.name + ' ×' + n + sz.mark + ']', color: color, hoverEvent: { action: 'show_text', contents: f.name + '\n' + f.place + 'でだけ釣れる（' + tier + '魚）\nこれまでに ' + n + '匹 釣った' + sz.hover } })
    } else {
      prow.push({ text: '[？？？：' + f.place + ']', color: 'dark_gray', hoverEvent: { action: 'show_text', contents: 'まだ釣っていない\n' + f.place + 'でだけ釣れる（' + tier + '魚）' } })
    }
    prow.push({ text: ' ' })
    if (prow.length >= 10 || i === places.length - 1) { kjsTitleBookSend(player, prow); prow = ['', { text: ' 　　　　　　', color: 'gray' }] }
  }

  let row = ['', { text: ' 伝説　　　：', color: 'gray' }], shown = 0
  FISHDEX_LEGENDS.forEach(k => {
    if (!kjsTitleHasFlag(player, 'fishk_' + k)) return
    let name = Item.of('stardew_fishing:' + k).getHoverName().getString()
    let n = kjsTitleGet(player, 'fishn_' + k)
    row.push({ text: '[' + name + ' ×' + n + ']', color: 'gold', hoverEvent: { action: 'show_text', contents: name + '\n伝説の魚\nこれまでに ' + n + '匹 釣った' } })
    row.push({ text: ' ' }); shown++
  })
  if (shown < FISHDEX_LEGENDS.length) row.push({ text: '[？？？ ×' + (FISHDEX_LEGENDS.length - shown) + '種類]', color: 'dark_gray', hoverEvent: { action: 'show_text', contents: 'まだ釣っていない伝説の魚\n（ミニゲームでごくまれに釣れる）' } })
  kjsTitleBookSend(player, row)
  kjsTitleBookSend(player, ['', { text: ' 珍しい魚 ' + kjsTitleGet(player, 'fish_rare') + '匹　幻の魚 ' + kjsTitleGet(player, 'fish_sr') + '匹　伝説の魚 ' + kjsTitleGet(player, 'fish_legend') + '匹　銀サイズ ' + kjsTitleGet(player, 'fish_silver') + '匹　金サイズ ' + kjsTitleGet(player, 'fish_gold') + '匹　虹サイズ ' + kjsTitleGet(player, 'fish_rainbow') + '匹', color: 'gray' }])
  kjsTitleBookSend(player, ['', { text: ' 魚の名前にカーソルを合わせると、最大記録と銀・金・虹サイズの大きさが見られる', color: 'dark_gray' }])
}

ServerEvents.commandRegistry(event => {
  const Commands = event.commands
  event.register(Commands.literal('fishdex').executes(ctx => { let p = ctx.source.getPlayer(); if (!p) return 0; fishDexShow(p); return 1 }))
})
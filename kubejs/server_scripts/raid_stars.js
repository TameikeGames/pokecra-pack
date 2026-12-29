// ==========================================
// ⭐ マックスレイドの☆の出やすさ（2026-12-23）
// ==========================================
// Pixelmon 9.3.16 は raids.yml の den-star-weights を読まない。☆はポケモンごとの出現データの範囲から決まり、☆5が約24%も出ていた。
//   1. ポケモンを選ぶ直前に、先に☆を重みで決め、その☆で出られるポケモンだけを候補に残す
//   2. ☆を決める時に、1で決めた☆を入れる
// 候補から、設定で出さないことにした伝説・ウルトラビーストも除く
//   （Pixelmon は出せないポケモンを引くと引き直しを続けるので、候補がそれだけだと終わらずにサーバーが固まる）
// 数字は kubejs/config/pokecra/server/raid_stars.json。イベントにつなぐ所は startup_scripts/raid_stars_hook.js
// ==========================================
const RAID_STARS = pkData('server/raid_stars', 'RAID_STARS')
const RS_Config = Java.loadClass('com.pixelmonmod.pixelmon.api.config.PixelmonConfigProxy')
const RS_KIND = {}      // 種類の指定 -> { leg: 伝説か, ub: ウルトラビーストか }
let RS_PICK = null      // { den: 巣, star: 決めた☆ }

function rsKind(spawn) {
  let key = String(spawn.spec())
  if (!RS_KIND[key]) { let pk = spawn.spec().create(); RS_KIND[key] = { leg: !!pk.isLegendary(), ub: !!pk.isUltraBeast() } }
  return RS_KIND[key]
}

global.pkRaidStars.select = ev => {
  RS_PICK = null
  let set = ev.getSpawns(), raids = RS_Config.getRaids()
  let noLeg = !raids.isRaidHaveLegendaries(), noUb = !raids.isRaidHaveUltraBeasts()
  let list = [], has = [0, 0, 0, 0, 0, 0]
  let it = set.iterator()
  while (it.hasNext()) {
    let sp = it.next(), w = Number(set.getWeight(sp))
    if (!(w > 0)) continue
    let k = rsKind(sp)
    if ((noLeg && k.leg) || (noUb && k.ub)) continue
    let lo = Math.max(1, Number(sp.stars().getMinValue())), hi = Math.min(5, Number(sp.stars().getMaxValue()))
    if (hi < lo) continue
    let each = w / (hi - lo + 1)
    list.push({ sp: sp, lo: lo, hi: hi, w: each })
    for (let s = lo; s <= hi; s++) has[s] += each
  }
  if (list.length === 0) { ev.setCanceled(true); return }   // 出せるポケモンがいない場所
  if (!RAID_STARS.enabled) return
  let total = 0
  for (let s = 1; s <= 5; s++) if (has[s] > 0) total += Number(RAID_STARS.weights[s - 1])
  if (!(total > 0)) return
  let r = Math.random() * total, star = 0
  for (let s = 1; s <= 5; s++) {
    let sw = Number(RAID_STARS.weights[s - 1])
    if (!(has[s] > 0) || !(sw > 0)) continue
    star = s
    if (r < sw) break
    r -= sw
  }
  set.clear()
  list.forEach(o => { if (star >= o.lo && star <= o.hi) set.add(o.w, o.sp) })
  RS_PICK = { den: ev.getDen(), star: star }
}

global.pkRaidStars.choose = ev => {
  let pick = RS_PICK
  RS_PICK = null
  if (pick && pick.den === ev.getDen()) ev.setStars(pick.star)
}

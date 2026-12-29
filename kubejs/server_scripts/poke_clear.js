// ==========================================
// 🧹 野生ポケモンを一括で消す（2026-12-08）
// コマンド（権限2）:
//   /pokeclear      … 今いるワールドの野生ポケモンを消す。伝説・幻・ウルトラビースト・ボス・色違いは残す
//   /pokeclear all  … 伝説・幻・ウルトラビースト・ボス・色違いも消す
// 消さないもの：だれかのポケモン（ボールから出しているもの・乗っているもの）、バトル中のポケモン、
//               スクリプトが目印（タグ）を付けたポケモン（危険度エリアの目印 dz_set・dz_sync と from_spawner だけのものは消す）
// アイテムは落とさない（倒したことにはならないので、コイン・チケット・称号の数にも入らない）
// ==========================================
const PKC_OK_TAGS = ['dz_set', 'dz_sync', 'from_spawner']

// 消してよいなら true。all＝伝説・ボス・色違いなども消す
function pkcCanClear(e, all) {
  if (String(e.type) !== 'pixelmon:pixelmon' || e.isRemoved()) return false
  let pk = e.getPokemon()
  if (!pk) return false
  // 人のポケモン・NPC トレーナーのポケモン・バトル中のポケモンは消さない（判定は danger_zones.js の dzOwnedPokemon と同じ。確かめられなかった時も消さない）
  if (dzOwnedPokemon(e, pk) != null) return false
  let other = false
  e.getTags().forEach(t => { if (PKC_OK_TAGS.indexOf(String(t)) < 0) other = true })
  if (other) return false
  if (all) return true
  if (e.isBossPokemon() || pk.isShiny() || pk.isLegendary() || pk.isMythical()) return false
  try { if (pk.isUltraBeast()) return false } catch (err2) { }
  return true
}

function pkcRun(ctx, all) {
  let src = ctx.source, p = src.getPlayer(), level = src.getLevel()
  let say = msg => { if (p) p.tell(msg); else console.info(msg) }
  try {
    let list = [], kept = 0
    level.getEntities().forEach(e => {
      if (String(e.type) !== 'pixelmon:pixelmon') return
      let ok = false
      try { ok = pkcCanClear(e, all) } catch (err) { ok = false }
      if (ok) list.push(e); else kept++
    })
    list.forEach(e => e.discard())
    say('§a[ポケモン一括消去] ' + String(level.dimension) + ' の野生ポケモン ' + list.length + ' 匹を消した' + (kept > 0 ? '（残した数 ' + kept + '：だれかのポケモン・バトル中' + (all ? '' : '・伝説／幻／ボス／色違い') + 'など）' : ''))
    return 1
  } catch (e) { say('§c[ポケモン一括消去] エラー: ' + e); console.error('[poke_clear] ' + e); return 0 }
}

ServerEvents.commandRegistry(event => {
  const Commands = event.commands
  event.register(Commands.literal('pokeclear').requires(s => s.hasPermission(2))
    .executes(ctx => pkcRun(ctx, false))
    .then(Commands.literal('all').executes(ctx => pkcRun(ctx, true))))
})

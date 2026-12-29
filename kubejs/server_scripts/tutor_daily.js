// ==========================================
// 📚 わざ教えNPCの日替わり（2026-12-13）
// Pixelmon のわざ教えNPCはそのまま使い、教えられるわざの一覧を「今日の6つ」に絞る。
//   - 日付（日本時間・朝5時で切り替え）とわざの名前から決まるので、全員同じ・再起動しても変わらない
//   - 設定は kubejs/config/pokecra/server/tutor_daily.json（候補・数・時刻）
//   - つなぎ口は startup_scripts/tutor_daily_hook.js（global.pkTutor.fn に下の関数を入れる）
// ==========================================
const TD = pkData('server/tutor_daily', 'TUTOR')
const TD_ArrayList = Java.loadClass('java.util.ArrayList')

// 今日の通し番号（日本時間で resetHour 時に切り替わる）
function tdDayNo() {
  let h = Number(TD.resetHour); if (!isFinite(h)) h = 5
  return Math.floor((Date.now() + (9 - h) * 3600000) / 86400000)
}

// 文字列 → 0以上の整数（単純なハッシュ。毎回同じ値になればよい）
function tdHash(s) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0 }
  return h >>> 0
}

// 今日の分として選ばれた「わざの名前」の集合（names = 候補の名前の配列）
function tdTodayPicks(names) {
  let day = tdDayNo(), salt = String(TD.salt || '')
  let ranked = names.slice().sort((a, b) => {
    let ha = tdHash(salt + ':' + day + ':' + a), hb = tdHash(salt + ':' + day + ':' + b)
    return ha !== hb ? ha - hb : (a < b ? -1 : 1)
  })
  let pick = {}
  ranked.slice(0, Number(TD.count) || 6).forEach(n => { pick[n] = true })
  return pick
}

// この印（タグ）が付いたわざ教えNPCだけを日替わりにする（付いていないNPCは今までどおり全部のわざ）
const TD_TAG = 'pk_daily_tutor'

const TD_LearnableMove = Java.loadClass('com.pixelmonmod.pixelmon.api.tutor.LearnableMove')
const TD_TutorFactory = Java.loadClass('com.pixelmonmod.pixelmon.api.tutor.TutorFactory')
const TD_Moves = Java.loadClass('com.pixelmonmod.pixelmon.api.pokemon.species.moves.Moves')
const TD_LearnType = Java.loadClass('com.pixelmonmod.pixelmon.api.pokemon.stats.BaseStatsLearnType')
const TD_BAD = {}   // 名前が合わなくて使えなかったわざ（ログに1回だけ出す）

// 追加わざを、ポケモンに見せる一覧(src/all)と、教える時に使う一覧（TutorBuilder）の両方に足す。
// 教える時の値段や確認は TutorBuilder の一覧を見るので、そちらにも入れないと「教えられない」になる
function tdAddExtras(ev, src, all) {
  let extra = TD.EXTRA || []
  if (extra.length === 0) return
  let builder = TD_TutorFactory.getTutor(ev.getPlayer())
  let pokemon = ev.getPokemon()
  let have = {}; all.forEach(n => { have[n.toLowerCase()] = true })
  let bl = new TD_ArrayList(builder.learnableMoves())
  extra.forEach(x => {
    let name = String(x.move)
    if (have[name.toLowerCase()] || TD_BAD[name]) return
    let costs = new TD_ArrayList()
    ;(x.cost || []).forEach(c => costs.add(Item.of(String(c[0]), Number(c[1]))))
    let probe = new TD_LearnableMove(name, costs, true)
    let atk = probe.attack()
    if (!atk) { TD_BAD[name] = true; console.warn('[tutor_daily] 追加わざの名前が見つからない: ' + name); return }
    let ok = !!TD_Moves.canLearn(pokemon.getForm(), atk, TD_LearnType.values())   // 覚え方は Pixelmon のわざ教えの標準（すべて）と同じ
    bl.add(probe)
    src.add(new TD_LearnableMove(atk, costs, ok))
    all.push(String(atk.getAttackName()))
  })
  builder.learnableMoves(bl)
}

global.pkTutor.fn = ev => {
  if (!TD.enabled) return
  let npc = ev.getNpc()
  if (!npc || !npc.getTags().contains(TD_TAG)) return
  let src = ev.getLearnableMoves()
  let all = []
  for (let i = 0; i < src.size(); i++) all.push(String(src.get(i).attack().getAttackName()))
  // 日替わり専用の追加わざ（tutor_daily.json の EXTRA）をここで足す。NPC に登録してあるわざは増やさない
  try { tdAddExtras(ev, src, all) } catch (eEx) { console.warn('[tutor_daily] 追加わざを足せなかった: ' + eEx) }
  // pool が指定されていれば、その中でNPCが持っているものだけを候補にする
  let cand = all
  let pool = TD.pool || []
  if (pool.length > 0) {
    let want = {}; pool.forEach(n => { want[String(n).toLowerCase()] = true })
    cand = all.filter(n => want[n.toLowerCase()])
    if (cand.length === 0) cand = all   // 指定が全部NPCに登録されていない時は、絞らずに全部から選ぶ
  }
  let pick = tdTodayPicks(cand)
  let out = new TD_ArrayList()
  for (let i = 0; i < src.size(); i++) {
    if (pick[String(src.get(i).attack().getAttackName())]) out.add(src.get(i))
  }
  ev.setLearnableMoves(out)
  let names = []; for (let i = 0; i < out.size(); i++) names.push(String(out.get(i).attack().getAttackName()) + (out.get(i).learnable() ? '○' : '×'))
  console.info('[tutor_daily] 今日の' + out.size() + 'つ（候補' + cand.length + '）: ' + names.join(', '))
}

// ---- 管理者コマンド：目の前のわざ教えNPCに印を付ける／外す ----
//   /tutordaily set    … いちばん近い（6ブロック以内の）NPC を日替わりにする
//   /tutordaily unset  … 近くの日替わりNPC を普通のわざ教えに戻す
function tdNearestNpc(p) {
  let best = null, bd = 6
  p.level.getEntities().forEach(e => {
    if (!(e instanceof GR_NPC)) return
    let d = e.distanceTo(p)
    if (d < bd) { bd = d; best = e }
  })
  return best
}
ServerEvents.commandRegistry(event => {
  const C = event.commands
  event.register(C.literal('tutordaily').requires(s => s.hasPermission(2))
    .then(C.literal('set').executes(ctx => {
      let p = ctx.source.getPlayer(); if (!p) return 0
      let n = tdNearestNpc(p)
      if (!n) { p.tell('§c[わざ教え] 6ブロック以内にNPCがいません'); return 0 }
      n.addTag(TD_TAG)
      p.tell('§a[わざ教え] ' + String(n.getName().getString()) + ' を日替わりにしました')
      return 1
    }))
    .then(C.literal('unset').executes(ctx => {
      let p = ctx.source.getPlayer(); if (!p) return 0
      let n = tdNearestNpc(p)
      if (!n) { p.tell('§c[わざ教え] 6ブロック以内にNPCがいません'); return 0 }
      n.removeTag(TD_TAG)
      p.tell('§a[わざ教え] ' + String(n.getName().getString()) + ' を普通のわざ教えに戻しました')
      return 1
    })))
})
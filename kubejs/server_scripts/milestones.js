// ==========================================
// 🎉 節目の全体通知（2026-12-06）
// 「〇〇さんが ポケモン捕獲 1,000匹 達成！」を全体に流す。節目は kubejs/config/pokecra/server/milestones.json の MS_LIST
// 1分ごとにオンラインの人を確かめる。記録の読み方はトレーナーカードと同じ（trainer_card.js の pkStatRead / pkStatFormat）
// 流した節目は player.persistentData の ms_<種類>_<名前>（いちばん大きい流した節目）に覚える。
// はじめて確かめる人は、今までに越えていた節目を流さずに覚えるだけ（入れた日に昔の記録がまとめて流れないように）。
// ==========================================

const MS_LIST = pkData('server/milestones', 'MS_LIST')

function msCheck(server, p) {
  let pd = p.persistentData
  let first = !pd.getBoolean('ms_init')
  MS_LIST.forEach((m, i) => {
    let v = 0
    try { v = pkStatRead(p, m[1], m[2]) } catch (e) { return }
    let key = 'ms_' + m[1] + '_' + m[2], done = Number(pd.getLong(key))
    let hit = 0
    m[4].forEach(t => { if (v >= t && t > done) hit = Math.max(hit, t) })
    if (hit <= 0) return
    pd.putLong(key, hit)
    if (first) return
    let msg = Text.of('🎉 ').gold()
      .append(Text.of(String(p.username)).yellow())
      .append(Text.of(' さんが ').white())
      .append(Text.of(m[0] + ' ' + pkStatFormat(hit, m[3])).aqua().bold())
      .append(Text.of(' 達成！').white())
    server.getPlayerList().getPlayers().forEach(q => q.tell(msg))
    p.playSound('minecraft:ui.toast.challenge_complete')
  })
  if (first) pd.putBoolean('ms_init', true)
}

let MS_TICK = 0
ServerEvents.tick(event => {
  if (++MS_TICK % 1200 != 900) return   // 1分ごと
  let server = event.server
  server.getPlayerList().getPlayers().forEach(p => {
    try { msCheck(server, p) } catch (e) { console.error('[milestones] ' + p.username + ': ' + e) }
  })
})

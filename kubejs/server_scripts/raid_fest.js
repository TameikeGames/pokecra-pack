// ==========================================
// ⭐ ☆5マックスレイド撃破のお祝い（2026-12-24）
// ==========================================
// レイドに勝った時、☆が minStars 以上なら、倒した人の名前とボスの名前を全体のチャットに出す（Discord にも流れる）。
// 数えるのは Pixelmon の統計（five_star_max_raid_battles_won）。ここでは数えない。称号も同じ統計から解放される
// 文と音は kubejs/config/pokecra/server/raid_fest.json。イベントにつなぐ所は startup_scripts/raid_fest_hook.js
// ==========================================
const RAID_FEST = pkData('server/raid_fest', 'RAID_FEST')
const RF_PlayerSide = Java.loadClass('com.pixelmonmod.pixelmon.battles.controller.participants.PlayerParticipant')
const RF_DONE = []   // お祝いしたレイドの ID（同じレイドで2回出さない。新しい20件だけ覚える）

global.pkRaidFest.end = ev => {
  if (!RAID_FEST.enabled || !ev.didRaidersWin()) return
  let raid = ev.getRaid(), stars = Number(raid.getStars())
  if (stars < Number(RAID_FEST.minStars)) return
  let id = String(raid.uuid)
  if (RF_DONE.indexOf(id) >= 0) return
  RF_DONE.push(id)
  if (RF_DONE.length > 20) RF_DONE.shift()

  // 倒した人（統計が付くのと同じ、バトルに参加しているプレイヤー）
  let list = [], server = null, it = ev.getAllyParticipants().iterator()
  while (it.hasNext()) {
    let side = it.next()
    if (!(side instanceof RF_PlayerSide)) continue
    let p = side.getPlayer()
    if (!p) continue
    server = p.server
    list.push({ uuid: p.uuid, name: getPlayerName(p) })
  }
  if (!server || list.length === 0) return
  let boss = pkPokeName(raid.getPokemon())
  broadcastAnnouncement(server, null, String(RAID_FEST.chat).replace('{names}', () => list.map(o => o.name).join('・')).replace('{stars}', String(stars)).replace('{boss}', () => boss))
  if (RAID_FEST.sound) server.runCommandSilent('execute as @a at @s run playsound ' + RAID_FEST.sound + ' master @s ~ ~ ~ 0.7 1')

  // 本人たちへ：回数と花火の粒（本物の花火はけがをするので使わない）。統計が付くのを待ってから
  server.scheduleInTicks(20, () => {
    list.forEach(o => {
      try {
        let p = getOnlinePlayer(server, o.uuid)
        if (!p) return
        let n = kjsStat(p, 'five_star_max_raid_battles_won')
        if (stars === 5 && n > 0) pkTellraw(server, p.username, [{ text: '⭐ ' + (n === 1 ? RAID_FEST.first : String(RAID_FEST.count).replace('{n}', String(n))), color: 'gold' }])
        server.runCommandSilent('execute at ' + p.username + ' run particle minecraft:firework ~ ~2.5 ~ 0.6 0.6 0.6 0.15 80 force')
        kjsCheckTitles(p)
      } catch (e) { console.error('[raid_fest] 本人へのお祝いに失敗: ' + e) }
    })
  })
}

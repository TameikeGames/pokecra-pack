// ==========================================
// 📦 ぬしを倒した場所に出る Lootr のチェスト（2026-12-12）
// ==========================================
// ・ぬしを倒した時に、その場所に Lootr のチェストを置く（danger_zones.js の dzNushiKilled から nsChestPlace）
// ・Lootr なので、開けた人ごとに別々の中身になる（パーティでなくても、近くにいた人は開けられる）
// ・中身は kubejs/data/pokecra/loot_table/nushi_chest_<エリア>.json（遺物 エリア2:1〜2個・3:2〜3個・4:1〜2個で5%は秘宝 / 金コイン 1〜3 / 鉄コイン 5〜7（1個ずつばらばらに入る）/ 7%でレジェンダリーのチケット枠）
// ・設定（置くか・消えるまでの分数・ルートテーブル）は danger_zones.json の DZ.nushi.chest
// ・チェストは lifeMin 分で消える。置いた場所と消す時刻は server.persistentData の ns_chests（JSON）に覚えておく
//   （再起動をまたいでも消える。チャンクが読み込まれていない間は、読み込まれるまで待つ）
// ==========================================
let NS_CHEST_CACHE = null
let NS_CHEST_TICK = 0

function nsChestList(server) {
  if (NS_CHEST_CACHE == null) {
    let raw = server.persistentData.getString('ns_chests')
    try { NS_CHEST_CACHE = raw ? JSON.parse(String(raw)) : [] } catch (e) { NS_CHEST_CACHE = [] }
  }
  return NS_CHEST_CACHE
}
function nsChestSave(server) { server.persistentData.putString('ns_chests', JSON.stringify(NS_CHEST_CACHE || [])) }

// boss（倒されたぬし）のいる場所にチェストを置く。置いたら { x, y, z } を返す
function nsChestPlace(server, boss) {
  let C = DZ.nushi.chest
  if (!C || !C.enabled) return null
  let level = boss.level, dim = String(level.dimension)
  let x = Math.floor(boss.x), z = Math.floor(boss.z), y = Math.floor(boss.y)
  // 立っていた場所が空気でなければ、少し上にずらす
  for (let i = 0; i < 4; i++) {
    let id = String(level.getBlock(x, y + i, z).id)
    if (id === 'minecraft:air' || id === 'minecraft:cave_air' || id === 'minecraft:void_air') { y = y + i; break }
  }
  // ぬしを倒した場所のエリアで、ルートテーブル（遺物の個数）が変わる
  let area = -1
  try { area = dzAreaOf(boss) } catch (e) { }
  let table = (C.tables && C.tables[String(area)]) || C.defaultTable
  server.runCommandSilent('execute in ' + dim + ' run setblock ' + x + ' ' + y + ' ' + z + ' lootr:lootr_chest{LootTable:"' + table + '"} replace')
  server.runCommandSilent('execute in ' + dim + ' run particle minecraft:end_rod ' + (x + 0.5) + ' ' + (y + 1) + ' ' + (z + 0.5) + ' 0.4 0.6 0.4 0.05 40 force')
  let list = nsChestList(server)
  list.push({ dim: dim, x: x, y: y, z: z, until: Date.now() + Number(C.lifeMin) * 60000 })
  nsChestSave(server)
  return { x: x, y: y, z: z }
}

// 時間が来たチェストを消す（5秒に1回見る）
ServerEvents.tick(event => {
  NS_CHEST_TICK++
  if (NS_CHEST_TICK % 100 !== 0) return
  let server = event.server
  let list = nsChestList(server)
  if (list.length === 0) return
  let now = Date.now(), keep = [], changed = false
  list.forEach(c => {
    if (now < Number(c.until)) { keep.push(c); return }
    let level = server.getLevel(c.dim)
    if (!level || !level.isLoaded(new DZ_BlockPos(c.x, c.y, c.z))) { keep.push(c); return }   // 読み込まれるまで待つ
    try {
      if (String(level.getBlock(c.x, c.y, c.z).id).indexOf('lootr:') === 0) {
        server.runCommandSilent('execute in ' + c.dim + ' run particle minecraft:poof ' + (c.x + 0.5) + ' ' + (c.y + 0.5) + ' ' + (c.z + 0.5) + ' 0.3 0.3 0.3 0.02 20 force')
        server.runCommandSilent('execute in ' + c.dim + ' run setblock ' + c.x + ' ' + c.y + ' ' + c.z + ' minecraft:air replace')
      }
    } catch (e) { console.warn('[nushi_chest] チェストを消せなかった: ' + e) }
    changed = true
  })
  if (changed || keep.length !== list.length) { NS_CHEST_CACHE = keep; nsChestSave(server) }
})

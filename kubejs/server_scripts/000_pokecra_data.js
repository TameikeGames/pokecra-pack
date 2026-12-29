// priority: 1000
// ==========================================
// 📦 データファイルの読み込み（2026-12-06）
// 確率・報酬・称号などの「中身」は kubejs/config/pokecra/ の JSON に分けてある。
// 数値を変えるときは JSON を書き換えて /reload するだけでよい（スクリプトは触らない）。
// JSON の "_説明" は人が読むためのメモで、スクリプトは使わない。
// ==========================================

const PK_DATA_CACHE = {}

// pkData('server/ticket_use', 'WEAPON_TIER_RATES') → kubejs/config/pokecra/server/ticket_use.json の WEAPON_TIER_RATES
function pkData(file, key) {
  let d = PK_DATA_CACHE[file]
  if (d === undefined) {
    let path = 'kubejs/config/pokecra/' + file + '.json'
    let txt = null
    try { txt = JsonIO.readString(path) } catch (e) { throw new Error('[pokecra] データファイルが読めない: ' + path + ' : ' + e) }
    if (txt == null) throw new Error('[pokecra] データファイルがない: ' + path)
    try { d = JSON.parse(String(txt)) } catch (e) { throw new Error('[pokecra] データファイルの書き方が間違っている: ' + path + ' : ' + e) }
    PK_DATA_CACHE[file] = d
  }
  if (!(key in d)) throw new Error('[pokecra] ' + file + '.json に ' + key + ' がない')
  return d[key]
}

// チケット表 [[ID, 名前, 重み], ...] から重みで1つ選ぶ → { id, name }（2026-12-06）
// ID が '#tm_ticket' なら、技マシンチケットの第1〜9世代からさらに1つ選ぶ
function pkPickTicket(list) {
  let total = 0
  list.forEach(e => { total += Number(e[2]) })
  let r = Math.random() * total
  let pick = list[list.length - 1]
  for (let i = 0; i < list.length; i++) {
    if (r < Number(list[i][2])) { pick = list[i]; break }
    r -= Number(list[i][2])
  }
  if (pick[0] === '#tm_ticket') {
    let gen = Math.floor(Math.random() * 9) + 1
    return { id: 'kubejs:tm_ticket_gen' + gen, name: '技マシンチケット・第' + gen + '世代' }
  }
  return { id: pick[0], name: pick[1] }
}

// ポケモンの日本語名（2026-12-10）。サーバーの言語は英語なので、getDisplayName() だと英語になる。
// config/pokecra/server/pokemon_ja.json の表から引く。表にない時は null
function pkJaSpecies(species) {
  try {
    let t = pkData('server/pokemon_ja', 'NAMES')
    let key = String(species).toLowerCase().replace(/[^a-z0-9]/g, '')
    return t[key] || null
  } catch (e) { return null }
}
// 手持ちなどのポケモンの名前：ニックネームがあればそれ、なければ日本語の種族名
function pkPokeName(p) {
  try { let nk = p.getNickname(); if (nk != null) { let t = String(nk.getString ? nk.getString() : nk); if (t.length > 0) return t } } catch (e) { }
  try { let sp = String(p.getSpecies().getName()); return pkJaSpecies(sp) || sp } catch (e) { }
  try { return String(p.getDisplayName().getString()) } catch (e) { return '???' }
}

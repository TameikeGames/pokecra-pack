// ==========================================
// 📏 魚の大きさと銀・金サイズ（2026-12-08）
// 釣るたびに大きさ（cm）が決まる。図鑑（/fishdex）に魚ごとの最大記録が残る。
// アイテムに大きさが付くのは銀・金サイズの時だけ（ふつうサイズは今まで通り重なる）。
// 数字は kubejs/config/pokecra/server/fish_size.json
//   ・釣った時：loot_modifiers.js の pkFishRecord から fszOnCatch
//   ・出荷：銀・金サイズが売れたら、増えた分の硬貨を出荷箱の受け取り側に追加で入れる
//           （売れた数の数え方は weekly_quests.js と同じ。0時の出荷の直前と直後の中身をくらべる）
// 記録：player.persistentData の fsz_<魚>（最大の大きさ。0.1cm 単位）・fcr_<魚>（いちばん良いサイズ 0ふつう 1銀 2金 3虹）
//       称号用の数 fish_silver / fish_gold / fish_rainbow（kjsTitleCount）
// アイテムのデータ：custom_data の pk_size（0.1cm 単位）・pk_crown（1銀 2金 3虹）
// 虹サイズ（2026-12-09）：金のさらに上。「いちばん大きい」を超える大きさ。必ず全体にお知らせ
// ==========================================
const FSZ = pkData('server/fish_size', 'FISH_SIZE')
const FSZ_Inventories = Java.loadClass('tfar.shippingbin.level.ShippingBinInventories')
const FSZ_DataComponents = Java.loadClass('net.minecraft.core.component.DataComponents')
const FSZ_UUID = Java.loadClass('java.util.UUID')
const FSZ_CROWN = ['ふつう', '銀', '金', '虹']
// 虹サイズ（2026-12-09）：金サイズのさらに上。crown 3。名前は1文字ずつ虹色
const FSZ_RAINBOW = ['red', 'gold', 'yellow', 'green', 'aqua', 'blue', 'light_purple']
function fszRainbowText(s, bold) {
  let extra = []
  for (let i = 0; i < s.length; i++) extra.push({ text: s.charAt(i), color: FSZ_RAINBOW[i % FSZ_RAINBOW.length], bold: !!bold })
  return { text: '', italic: false, extra: extra }
}
// チャット用（§ の色を1文字ずつ）
function fszRainbowChat(s) {
  let codes = ['§c', '§6', '§e', '§a', '§b', '§9', '§d'], out = ''
  for (let i = 0; i < s.length; i++) out += codes[i % codes.length] + '§l' + s.charAt(i)
  return out + '§r'
}

// 0.1cm 単位の数 → 「34.2」
function fszCm(t) {
  let n = Math.round(Number(t))
  return Math.floor(n / 10) + '.' + (n % 10)
}

// その魚の [最小, 銀, 金, 最大, 虹サイズの最大]（0.1cm 単位）。設定がなければ null
//   虹サイズは「最大」より大きく、最大×rainbowScale まで
function fszRange(key) {
  let r = FSZ.sizes[key]
  if (!r || r.length < 4) return null
  let max = Math.round(Number(r[3]) * 10)
  return [Math.round(Number(r[0]) * 10), Math.round(Number(r[1]) * 10), Math.round(Number(r[2]) * 10), max, Math.round(max * (Number(FSZ.rainbowScale) || 1.15))]
}

// 大きさを決める。{ size: 0.1cm 単位, crown: 0ふつう/1銀/2金/3虹 }
function fszRoll(key) {
  let r = fszRange(key)
  if (!r) return null
  let x = Math.random(), crown = 0, lo = r[0], hi = r[1] - 1
  let rc = Number(FSZ.rainbowChance) || 0
  if (x < rc) { crown = 3; lo = r[3] + 1; hi = Math.max(r[3] + 1, r[4]) }
  else if (x < rc + Number(FSZ.goldChance)) { crown = 2; lo = r[2]; hi = r[3] }
  else if (x < rc + Number(FSZ.goldChance) + Number(FSZ.silverChance)) { crown = 1; lo = r[1]; hi = r[2] - 1 }
  // ふつうサイズは真ん中あたりが出やすい。銀・金はその中でまんべんなく
  let k = crown === 0 ? (Math.random() + Math.random()) / 2 : Math.random()
  let size = Math.round(lo + (hi - lo) * k)
  return { size: Math.max(lo, Math.min(hi, size)), crown: crown }
}

// アイテムに付いている大きさを読む。なければ null
function fszRead(stack) {
  try {
    if (!stack || stack.isEmpty()) return null
    let cd = stack.get(FSZ_DataComponents.CUSTOM_DATA)
    if (!cd) return null
    let tag = cd.copyTag()
    if (!tag.contains('pk_size')) return null
    return { size: Number(tag.getInt('pk_size')), crown: Number(tag.getInt('pk_crown')) }
  } catch (e) { return null }
}

// 銀・金サイズの魚のアイテムを作る（名前と大きさの説明つき）
function fszMake(f, size, crown) {
  let nameObj = crown === 3 ? fszRainbowText(f.name + '【虹サイズ】', false) : { text: f.name + '【' + FSZ_CROWN[crown] + 'サイズ】', color: crown === 2 ? 'gold' : 'white', italic: false }
  let name = JSON.stringify(nameObj).replace(/'/g, "\\'")
  let lore = JSON.stringify({ text: '大きさ ' + fszCm(size) + 'cm', color: crown === 3 ? 'light_purple' : crown === 2 ? 'yellow' : 'gray', italic: false }).replace(/'/g, "\\'")
  return Item.of(String(f.id) + "[custom_data={pk_size:" + size + ",pk_crown:" + crown + "},item_name='" + name + "',lore=['" + lore + "']]")
}

// 釣った時（pkFishRecord から）。st＝釣れたアイテム（その場で銀・金サイズに書き換える）、f＝fish_list.json の1件
function fszOnCatch(player, st, f) {
  if (!FSZ.enabled || !f) return
  let key = String(f.id).split(':')[1]
  let n = Number(st.getCount()) || 1
  let best = null
  for (let i = 0; i < n; i++) { let r = fszRoll(key); if (r && (!best || r.size > best.size)) best = r }
  if (!best) return
  let pd = player.persistentData
  let old = Number(pd.getInt('fsz_' + key)) || 0
  let isRecord = best.size > old
  if (isRecord) pd.putInt('fsz_' + key, best.size)
  if (best.crown > (Number(pd.getInt('fcr_' + key)) || 0)) pd.putInt('fcr_' + key, best.crown)

  // サーバー記録（魚の記録掲示板。fish_board.js）
  try { fbOnCatch(player, f, key, best) } catch (eFb) { console.warn('[fish_size] サーバー記録の更新に失敗: ' + eFb) }

  if (best.crown > 0 && n === 1) {
    // アイテムを銀・金サイズに書き換える
    try {
      let made = fszMake(f, best.size, best.crown)
      st.set(FSZ_DataComponents.CUSTOM_DATA, made.get(FSZ_DataComponents.CUSTOM_DATA))
      st.set(FSZ_DataComponents.ITEM_NAME, made.get(FSZ_DataComponents.ITEM_NAME))
      st.set(FSZ_DataComponents.LORE, made.get(FSZ_DataComponents.LORE))
    } catch (e) { console.error('[fish_size] アイテムの書き換えに失敗: ' + e) }
  }
  if (best.crown === 1) {
    kjsTitleCount(player, 'fish_silver', 1)
    player.tell('§b[釣り] §f§l銀サイズ！ §r§f' + f.name + ' §e' + fszCm(best.size) + 'cm' + (isRecord ? ' §a（最大記録）' : ''))
    player.server.runCommandSilent('execute as ' + player.username + ' at @s run playsound minecraft:entity.experience_orb.pickup master @s ~ ~ ~ 0.8 0.8')
  } else if (best.crown === 2) {
    kjsTitleCount(player, 'fish_gold', 1)
    player.tell('§b[釣り] §6§l金サイズ！！ §r§f' + f.name + ' §e' + fszCm(best.size) + 'cm' + (isRecord ? ' §a（最大記録）' : ''))
    player.server.runCommandSilent('execute as ' + player.username + ' at @s run playsound minecraft:ui.toast.challenge_complete master @s ~ ~ ~ 0.7 1.2')
    if (FSZ.announceGold) broadcastAnnouncement(player.server, null, '【お知らせ】 ' + player.getName().getString() + ' が金サイズの ' + f.name + '（' + fszCm(best.size) + 'cm）を釣り上げた！')
  } else if (best.crown === 3) {
    // 虹サイズ：本人に大きく見せて、全体にもお知らせ
    kjsTitleCount(player, 'fish_rainbow', 1)
    let srv = player.server, who = player.username
    player.tell('§b[釣り] ' + fszRainbowChat('虹サイズ！！！') + ' §f' + f.name + ' §e' + fszCm(best.size) + 'cm' + (isRecord ? ' §a（最大記録）' : ''))
    srv.runCommandSilent('title ' + who + ' times 5 50 15')
    srv.runCommandSilent('title ' + who + ' subtitle ' + JSON.stringify({ text: f.name + ' ' + fszCm(best.size) + 'cm', color: 'white' }))
    srv.runCommandSilent('title ' + who + ' title ' + JSON.stringify(fszRainbowText('虹サイズ！', true)))
    srv.runCommandSilent('execute as ' + who + ' at @s run playsound minecraft:ui.toast.challenge_complete master @s ~ ~ ~ 1 1')
    srv.runCommandSilent('execute as ' + who + ' at @s run playsound minecraft:entity.firework_rocket.twinkle master @a ~ ~ ~ 1 1')
    srv.runCommandSilent('execute as ' + who + ' at @s run particle minecraft:end_rod ~ ~1.5 ~ 0.6 0.6 0.6 0.08 40')
    srv.runCommandSilent('execute as ' + who + ' at @s run particle minecraft:totem_of_undying ~ ~1 ~ 0.5 0.5 0.5 0.3 40')
    broadcastAnnouncement(srv, null, '【お知らせ】 ' + player.getName().getString() + ' が、めったに出ない虹サイズの ' + f.name + '（' + fszCm(best.size) + 'cm）を釣り上げた！！')
  } else {
    // ふつうサイズは画面の下に小さく出すだけ
    player.server.runCommandSilent('title ' + player.username + ' actionbar ' + JSON.stringify({ text: f.name + ' ' + fszCm(best.size) + 'cm' + (isRecord && old > 0 ? '（最大記録を更新！）' : ''), color: isRecord && old > 0 ? 'yellow' : 'white' }))
  }
}

// ---- 出荷箱：銀・金サイズが売れた時のおまけ ----
// だれの出荷箱（入れる側）に、銀・金サイズの魚が何匹あるか。{ uuid: { '魚ID|1か2': 匹数 } }
function fszShipCount(server) {
  let out = {}
  let it = FSZ_Inventories.getOrCreateInstance(server).getHandlerMap().entrySet().iterator()
  while (it.hasNext()) {
    let entry = it.next(), input = entry.getValue().getLeft(), counts = {}, any = false
    for (let s = 0; s < input.$getSlotCount(); s++) {
      let stack = input.$getStack(s)
      if (stack.isEmpty()) continue
      let r = fszRead(stack)
      if (!r || !(r.crown > 0)) continue
      let k = String(stack.id) + '|' + r.crown
      counts[k] = (counts[k] || 0) + Number(stack.count)
      any = true
    }
    if (any) out[String(entry.getKey())] = counts
  }
  return out
}

// 銅硬貨に直した数 → 硬貨のアイテムにして出荷箱の受け取り側へ。入りきらない分は足元に（本人がいない時は捨てずに次回へ持ち越し）
function fszShipPay(server, uuid, copper) {
  let coins = [['lightmanscurrency:coin_gold', Math.floor(copper / 100)], ['lightmanscurrency:coin_iron', Math.floor((copper % 100) / 10)], ['lightmanscurrency:coin_copper', copper % 10]]
  let player = null
  try { player = server.getPlayerList().getPlayer(FSZ_UUID.fromString(uuid)) } catch (e) { player = null }
  let output = null
  try { output = FSZ_Inventories.getOrCreateInstance(server).getInventory(FSZ_UUID.fromString(uuid)).getRight() } catch (e) { output = null }
  let lost = 0
  coins.forEach(c => {
    if (!(c[1] > 0)) return
    let left = c[1]
    if (output) {
      try {
        // 受け取り側のマスに順番に入れていく（戻り値＝入りきらなかった分）
        let rem = Item.of(c[0], left)
        for (let s = 0; s < output.$getSlotCount() && !rem.isEmpty(); s++) rem = output.$insertStack(s, rem, false)
        left = rem.isEmpty() ? 0 : Number(rem.count)
      } catch (e) { console.warn('[fish_size] 出荷箱に入れられなかった: ' + e) }
    }
    if (left > 0) {
      if (player) kjsGiveSplit(player, c[0], left)
      else lost += left * (c[0].indexOf('gold') >= 0 ? 100 : c[0].indexOf('iron') >= 0 ? 10 : 1)
    }
  })
  if (lost > 0) {
    // 本人がいなくて入りきらなかった分は、次にログインした時に渡す
    let tag = server.persistentData.getCompound('fsz_owed')
    tag.putInt(uuid, (Number(tag.getInt(uuid)) || 0) + lost)
    server.persistentData.put('fsz_owed', tag)
  }
  if (player) player.tell('§b[釣り] §f銀・金・虹サイズの魚が売れた！ おまけ §e銅硬貨' + copper + '枚ぶん §fが出荷箱に入った')
}

function fszShipSettle(server, snap) {
  let after = fszShipCount(server)
  let list = pkData('server/fish_list', 'FISH_LIST'), price = {}
  list.forEach(f => { price[String(f.id)] = Number(f.price) || 0 })
  Object.keys(snap).forEach(uuid => {
    let copper = 0
    Object.keys(snap[uuid]).forEach(k => {
      let sold = Number(snap[uuid][k]) - Number((after[uuid] || {})[k] || 0)
      if (!(sold > 0)) return
      let id = k.split('|')[0], crown = Number(k.split('|')[1])
      let mult = crown === 3 ? Number(FSZ.rainbowPrice) : crown === 2 ? Number(FSZ.goldPrice) : Number(FSZ.silverPrice)
      copper += Math.round((price[id] || 0) * (mult - 1) * sold)
    })
    if (copper > 0) {
      try { fszShipPay(server, uuid, copper) } catch (e) { console.error('[fish_size] おまけの支払いに失敗: ' + e) }
    }
  })
}

let FSZ_SNAP = null
let FSZ_LAST_SELLDAY = null
let FSZ_SETTLING = false
// 出荷の直前の中身を数えておく（resource_bed.js が、資源ワールドのベッドで出荷する直前に呼ぶ。2026-12-23）
function fszShipSnapshot(server) { if (FSZ.enabled && !FSZ_SETTLING) FSZ_SNAP = fszShipCount(server) }

ServerEvents.tick(event => {
  let server = event.server
  if (!FSZ.enabled || server.tickCount % 10 != 5) return
  try {
    let t = Number(server.overworld().getDayTime())
    let sellDay = Math.floor((t + 6000) / 24000), inDay = t % 24000
    if (FSZ_LAST_SELLDAY !== null && sellDay !== FSZ_LAST_SELLDAY && FSZ_SNAP && !FSZ_SETTLING) {
      let snap = FSZ_SNAP
      FSZ_SNAP = null; FSZ_SETTLING = true
      server.scheduleInTicks(40, () => { try { fszShipSettle(server, snap) } catch (e) { console.error('[fish_size] 出荷の集計に失敗: ' + e) } FSZ_SETTLING = false })
    }
    FSZ_LAST_SELLDAY = sellDay
    if (FSZ_SETTLING) return
    let watch = inDay >= 17000 && inDay < 18000
    if (!watch && inDay >= 12000 && inDay < 17000) {
      server.players.forEach(p => { if (p.isSleeping()) watch = true })
    }
    if (watch) FSZ_SNAP = fszShipCount(server)
    else if (inDay < 12000) FSZ_SNAP = null
  } catch (e) { console.error('[fish_size] ' + e) }
})

// 本人がいなくて渡せなかったおまけを、ログインした時に渡す
PlayerEvents.loggedIn(event => {
  let p = event.player, server = event.server
  server.scheduleInTicks(120, () => {
    try {
      if (!p || p.isRemoved()) return
      let tag = server.persistentData.getCompound('fsz_owed'), uuid = String(p.uuid)
      let c = Number(tag.getInt(uuid)) || 0
      if (!(c > 0)) return
      tag.remove(uuid)
      server.persistentData.put('fsz_owed', tag)
      kjsGiveSplit(p, 'lightmanscurrency:coin_gold', Math.floor(c / 100))
      kjsGiveSplit(p, 'lightmanscurrency:coin_iron', Math.floor((c % 100) / 10))
      kjsGiveSplit(p, 'lightmanscurrency:coin_copper', c % 10)
      p.tell('§b[釣り] §f銀・金・虹サイズの魚のおまけ §e銅硬貨' + c + '枚ぶん §fを受け取った')
    } catch (e) { console.warn('[fish_size] ログイン時の処理に失敗: ' + e) }
  })
})

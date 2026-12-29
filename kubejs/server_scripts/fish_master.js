// ==========================================
// 🎣 釣りマスター（2026-12-08）
// 釣り小屋にいる NPC。右クリックすると、
//   ・持っているポケクラの魚（ふつう・銀サイズ）を、出荷箱と同じ値段でその場で買い取る（銀サイズは fish_size.json の silverPrice 倍）
//   ・金サイズの魚は売らずに残し、手に持って話しかけると夢のカケラ（fish_master.json の goldReward）と交換できる
//   ・虹サイズ（2026-12-09）も同じ。もらえるのは rainbowReward（夢のカケラ3個）
// 名前・見た目・セリフは kubejs/config/pokecra/server/fish_master.json
// 置き場所は1か所だけ（01_npc_util.js の pkFixed）。/fishhut build で小屋の中に立つ。手で置くなら /fishmaster place
// 出荷箱ではないので、今週の依頼の「出荷箱で売る」には数えない
//
// コマンド:
//   /fishmaster sell   … だれでも（釣りマスターの近くで）。魚を売る
//   /fishmaster gold   … だれでも（釣りマスターの近くで）。手に持った金サイズの魚を交換する
//   /fishmaster place  … 管理者。今いる場所に釣りマスターを置く（前の場所からは消える）
//   /fishmaster remove … 管理者。釣りマスターを消す
// ==========================================
const FM = pkData('server/fish_master', 'FISH_MASTER')
const FM_TAG = 'pk_fish_master'

function fmName() { return '🎣 ' + FM.name }

// 釣りマスターが近くにいるか
function fmNear(player) {
  let ok = false, r = Number(FM.range) || 8
  pkTagged(player.level, FM_TAG).forEach(e => { if (Math.abs(e.x - player.x) <= r && Math.abs(e.y - player.y) <= r && Math.abs(e.z - player.z) <= r) ok = true })
  return ok
}

// 銅硬貨に直した数 → 「金硬貨2枚・鉄硬貨3枚・銅硬貨4枚」
function fmCoinText(c) {
  let out = []
  if (Math.floor(c / 100) > 0) out.push('金硬貨' + Math.floor(c / 100) + '枚')
  if (Math.floor((c % 100) / 10) > 0) out.push('鉄硬貨' + Math.floor((c % 100) / 10) + '枚')
  if (c % 10 > 0) out.push('銅硬貨' + (c % 10) + '枚')
  return out.length > 0 ? out.join('・') : '0枚'
}

// 持ち物を調べる。sell=true なら、売れる魚（ふつう・銀サイズ）を実際に持ち物から消す。
// 戻り値 { count: 売れる魚の数, silver: そのうち銀サイズ, copper: 合計（銅硬貨に直した数）, gold: 金サイズの数 }
function fmScan(player, sell) {
  let list = pkData('server/fish_list', 'FISH_LIST'), byId = {}
  list.forEach(f => { byId[String(f.id)] = f })
  let inv = player.getInventory(), r = { count: 0, silver: 0, copper: 0, gold: 0 }
  for (let i = 0; i < inv.getContainerSize(); i++) {
    let st = inv.getItem(i)
    if (!st || st.isEmpty()) continue
    let f = byId[String(st.id)]
    if (!f) continue
    let n = Number(st.count), sz = fszRead(st)
    if (sz && sz.crown >= 2) { r.gold += n; continue }   // 金・虹サイズは売らない
    let mult = sz && sz.crown === 1 ? Number(FSZ.silverPrice) : 1
    r.count += n
    if (sz && sz.crown === 1) r.silver += n
    r.copper += Math.round((Number(f.price) || 0) * mult * n)
    if (sell) st.setCount(0)
  }
  return r
}

function fmPay(player, copper) {
  kjsGiveSplit(player, 'lightmanscurrency:coin_gold', Math.floor(copper / 100))
  kjsGiveSplit(player, 'lightmanscurrency:coin_iron', Math.floor((copper % 100) / 10))
  kjsGiveSplit(player, 'lightmanscurrency:coin_copper', copper % 10)
}

// 手に持っているのが金サイズの魚なら、その大きさのデータ。ちがえば null
function fmHeldGold(player) {
  let st = player.getMainHandItem()
  if (!st || st.isEmpty()) return null
  let sz = fszRead(st)
  if (!sz || sz.crown < 2) return null   // 金（2）と虹（3）
  let ok = false
  pkData('server/fish_list', 'FISH_LIST').forEach(f => { if (String(f.id) === String(st.id)) ok = true })
  return ok ? sz : null
}

// 交換でもらえるもの（虹サイズは rainbowReward）
function fmReward(crown) { return crown === 3 && FM.rainbowReward ? FM.rainbowReward : FM.goldReward }
function fmRewardText(crown) { return fmReward(crown).map(r => r[2] + '×' + r[1]).join('・') }

// 右クリックした時：今の持ち物でできることを見せる
function fmTalk(server, player) {
  let r = fmScan(player, false), held = fmHeldGold(player)
  if (held) {
    pkNpcSay(player, fmName(), held.crown === 3 && FM.talkRainbow ? FM.talkRainbow : FM.talkGold)
    kjsTitleBookSend(player, ['', { text: ' ' + player.getMainHandItem().getHoverName().getString() + '（' + fszCm(held.size) + 'cm）→ ' + fmRewardText(held.crown) + '　', color: 'yellow' },
      kjsTitleBookButton('[交換する]', 'gold', '/fishmaster gold', 'この' + (held.crown === 3 ? '虹' : '金') + 'サイズの魚1匹を ' + fmRewardText(held.crown) + ' と交換する（魚はなくなる）')])
  }
  if (r.count > 0) {
    if (!held) pkNpcSay(player, fmName(), FM.talkSell)
    kjsTitleBookSend(player, ['', { text: ' 魚 ' + r.count + '匹' + (r.silver > 0 ? '（うち銀サイズ ' + r.silver + '匹）' : '') + ' → ' + fmCoinText(r.copper) + '　', color: 'white' },
      kjsTitleBookButton('[ぜんぶ売る]', 'green', '/fishmaster sell', '持っているポケクラの魚（ふつう・銀サイズ）をぜんぶ売る\n金・虹サイズの魚は売らずに残る')])
  }
  if (!held && r.count === 0) pkNpcSay(player, fmName(), r.gold > 0 ? FM.talkHoldGold : FM.talkNothing)
  else if (!held && r.gold > 0) player.tell('§7 金・虹サイズの魚 ' + r.gold + '匹は売らずに残る。手に持って話しかけると、夢のカケラと交換できる')
}

PK_NPC_CLICK[FM_TAG] = (server, player, npc) => fmTalk(server, player)
pkFixedRegister('fishmaster', FM_TAG, (server, pos) => {
  return { name: fmName(), skin: FM.skin, slim: FM.slim, hand: 'minecraft:fishing_rod' }
})

// 場所を指定して置く（釣り小屋 fish_hut.js から）
function fmPlaceAt(server, dim, x, y, z, yaw) {
  let old = pkFixedLoad(server, 'fishmaster')
  if (old && server.getLevel(old.dim)) pkTagged(server.getLevel(old.dim), FM_TAG).forEach(e => e.discard())
  server.persistentData.putString('npc_fishmaster', JSON.stringify({ dim: dim, x: x, y: y, z: z, yaw: yaw }))
  pkFixedRespawn(server, 'fishmaster')
}

ServerEvents.commandRegistry(event => {
  const Commands = event.commands
  event.register(
    Commands.literal('fishmaster')
      .then(Commands.literal('sell').executes(ctx => {
        let p = ctx.source.getPlayer()
        if (!p) return 0
        if (!fmNear(p)) { p.tell('§c[釣りマスター] 釣りマスターの近くで使ってね'); return 0 }
        let r = fmScan(p, true)
        if (r.count === 0) { pkNpcSay(p, fmName(), FM.talkNothing); return 0 }
        fmPay(p, r.copper)
        pkNpcSay(p, fmName(), FM.talkSold)
        p.tell('§b[釣りマスター] §f魚 ' + r.count + '匹を売った → §e' + fmCoinText(r.copper))
        ctx.source.server.runCommandSilent('execute as ' + p.username + ' at @s run playsound minecraft:entity.experience_orb.pickup master @s ~ ~ ~ 0.8 1')
        return 1
      }))
      .then(Commands.literal('gold').executes(ctx => {
        let p = ctx.source.getPlayer()
        if (!p) return 0
        if (!fmNear(p)) { p.tell('§c[釣りマスター] 釣りマスターの近くで使ってね'); return 0 }
        let held = fmHeldGold(p)
        if (!held) { pkNpcSay(p, fmName(), FM.talkHoldGold); return 0 }
        let name = p.getMainHandItem().getHoverName().getString()
        p.getMainHandItem().shrink(1)
        fmReward(held.crown).forEach(r => kjsGiveSplit(p, String(r[0]), Number(r[1])))
        kjsTitleCount(p, 'fish_gold_trade', 1)
        pkNpcSay(p, fmName(), FM.talkGoldDone)
        p.tell('§b[釣りマスター] §f' + name + '（' + fszCm(held.size) + 'cm）を §d' + fmRewardText(held.crown) + ' §fと交換した')
        ctx.source.server.runCommandSilent('execute as ' + p.username + ' at @s run playsound minecraft:entity.player.levelup master @s ~ ~ ~ 0.8 1.3')
        return 1
      }))
      .then(Commands.literal('place').requires(s => s.hasPermission(2)).executes(ctx => {
        let p = ctx.source.getPlayer()
        if (!p) return 0
        try { pkFixedPlace(ctx.source.server, 'fishmaster', p, pkYawOf(ctx.source, p)); p.tell('§a[釣りマスター] ここに置いた'); return 1 }
        catch (e) { p.tell('§cエラー: ' + e); return 0 }
      }))
      .then(Commands.literal('remove').requires(s => s.hasPermission(2)).executes(ctx => {
        pkFixedRemove(ctx.source.server, 'fishmaster')
        if (ctx.source.getPlayer()) ctx.source.getPlayer().tell('§a[釣りマスター] 消した')
        return 1
      }))
  )
})

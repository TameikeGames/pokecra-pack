// ==========================================
// 🏺 未鑑定の遺物と鑑定士（2026-12-08）
// 資源ワールドで拾った「未鑑定の遺物」を、メインワールドのショップの鑑定士に見せると中身が決まる。
//   ・遺物を手に持って右クリック：1個鑑定 ／ しゃがんで右クリック：持っている分をまとめて鑑定
//   ・中身と確率は kubejs/config/pokecra/server/relic.json（どこで拾っても同じ）
//   ・こだいのせきぞう：鑑定士がひと言（全体通知なし）／ 種類が announce の物：全体と Discord に通知
//   ・未鑑定の秘宝：資源ワールドの全エリアで、遺物1個ごとにごくまれに代わりに手に入る上位の遺物（relic.json の rare）。同じ鑑定士が鑑定する
// 管理者コマンド：/relicnpc place ・ /relicnpc remove ・ /relicnpc give <数> ・ /relicnpc giverare <数>（試験用）
// ほかのスクリプトからは relicGive(player, 数, 理由) で遺物を渡す
// ==========================================

const RELIC = pkData('server/relic', 'RELIC')
const RELIC_TAG = 'pk_relic_npc'
const RELIC_BUSY = {}

const RELIC_NAME = '未鑑定の遺物'
// 遺物・秘宝をドロップしたお知らせ（2026-12-12）：レア！・激レア！は全体チャットへ。reason がない（試験用のコマンドなど）ときは本人だけ
function relicNotice(player, label, color, reason) {
  let why = reason ? '（' + reason + '）' : ''
  if (reason) pkTellraw(player.server, '@a', [{ text: '【お知らせ】 ', color: 'yellow' }, { text: player.username + ' が ' }, { text: '[' + label + ']', color: color, bold: true }, { text: ' をドロップした！' + why }])
  else player.tell(Text.of('【ドロップ】 ').green().append(Text.of('[' + label + ']').aqua()).append(Text.of(' をドロップした！').white()))
}

// 遺物を渡す（数が0なら何もしない）。reason があれば「どこで手に入れたか」をチャットに出す
// noRare=true なら、秘宝への抽選をしない（試験用のコマンドなど）
// rareMult：秘宝になる確率を何倍にするか（エリートを倒した時など）
function relicGive(player, count, reason, noRare, rareMult) {
  count = Math.floor(count)
  if (count <= 0) return
  // 資源ワールドの全エリアで、1個ごとにごくまれに「未鑑定の秘宝」になる
  let rare = 0
  if (!noRare) { let area = dzAreaOf(player); for (let i = 0; i < count; i++) if (relicIsRare(area, rareMult)) rare++ }
  let normal = count - rare, why = ' を手に入れた！' + (reason ? '（' + reason + '）' : '')
  if (normal > 0) {
    kjsGiveSplit(player, RELIC.item, normal)
    relicNotice(player, 'レア！' + RELIC_NAME + ' ×' + normal, 'aqua', reason)
  }
  if (rare > 0) relicGiveRare(player, rare, reason)
  player.playSound('minecraft:entity.experience_orb.pickup')
}

// このエリアで手に入る遺物1個が、秘宝になるか（エリアは dzAreaOf の番号）
//   mult：確率を何倍にするか（エリートを倒した時など。なければ1倍）
function relicIsRare(area, mult) {
  let R = RELIC.rare
  return !!R && Number(area) >= 0 && (Number(R.area) < 0 || Number(area) === Number(R.area)) && Math.random() < Number(R.chance) * (Number(mult) > 0 ? Number(mult) : 1)
}

// 秘宝を渡す（抽選なし）
function relicGiveRare(player, count, reason) {
  count = Math.floor(count)
  if (count <= 0) return
  kjsGiveSplit(player, RELIC.rare.item, count)
  relicNotice(player, '激レア！' + RELIC.rare.name + ' ×' + count, 'light_purple', reason)
  player.playSound('minecraft:block.amethyst_block.chime')
  player.server.runCommandSilent('execute at ' + player.username + ' run particle minecraft:end_rod ~ ~1 ~ 0.3 0.5 0.3 0.05 30')
}

// 重みで1つ選ぶ → table の行
function relicRoll(table) {
  let t = table || RELIC.table, total = 0
  for (let i = 0; i < t.length; i++) total += Number(t[i][2])
  let r = Math.random() * total
  for (let i = 0; i < t.length; i++) { r -= Number(t[i][2]); if (r < 0) return t[i] }
  return t[t.length - 1]
}

// エンチャントの本を1冊作る（loot give と同じ表から）
function relicBook(server, player) {
  const Params = Java.loadClass('net.minecraft.world.level.storage.loot.LootParams$Builder')
  const Keys = Java.loadClass('net.minecraft.world.level.storage.loot.parameters.LootContextParams')
  const Sets = Java.loadClass('net.minecraft.world.level.storage.loot.parameters.LootContextParamSets')
  let key = Java.loadClass('net.minecraft.resources.ResourceKey').create(Java.loadClass('net.minecraft.core.registries.Registries').LOOT_TABLE, Java.loadClass('net.minecraft.resources.ResourceLocation').parse('pokecra:relic_book'))
  let list = server.reloadableRegistries().getLootTable(key).getRandomItems(new Params(player.level).withParameter(Keys.ORIGIN, player.position()).create(Sets.CHEST))
  return list.get(0)
}

// 1個ぶんの中身を作る（まだ渡さない）→ { name: 表示する名前, n: 個数, stack }
function relicMake(server, player, row) {
  let id = row[0], name = row[1], n = 1, stack = null
  if (row[4]) n = Math.max(1, dzRand(row[4]))     // 5つ目に [最小,最大] があれば、その個数
  if (id === '#tm_ticket') {
    let pick = pkPickTicket([['#tm_ticket', '', 1]])
    stack = Item.of(pick.id); name = pick.name
  } else if (id === '#fossil') {
    // ポケモンのカセキ：fossils のどれか1つ
    let f = RELIC.fossils[Math.floor(Math.random() * RELIC.fossils.length)]
    stack = Item.of(f[0]); name = f[1]
  } else if (id === '#book') {
    stack = relicBook(server, player)
  } else {
    stack = Item.of(id, n)
  }
  if (!stack || stack.isEmpty()) throw new Error('中身を作れない: ' + id)
  return { name: name, n: n, stack: stack }
}

// 鑑定。遺物を減らすのと中身を渡すのは、話しかけたその場で1回で済ませる。1.5秒後に出すのは結果の表示だけ
// （以前は減らした1.5秒後に渡していたので、その間にログアウトすると全部消えた。2026-12-24）
function relicTalk(server, player) {
  let name = String(player.username), npcName = RELIC.npc.name
  if (RELIC_BUSY[name]) return
  let inv = player.inventory, slot = Number(inv.selected), handId = String(player.getMainHandItem().id)
  let rareItem = RELIC.rare ? String(RELIC.rare.item) : ''
  if (handId !== RELIC.item && handId !== rareItem) { pkNpcSay(player, npcName, RELIC.npc.talkNoItem); return }

  // 鑑定する物 [マス, 数, 秘宝か]。しゃがんでいれば持っている分を全部。秘宝から先に見る
  let src = []
  if (player.isCrouching()) {
    for (let i = 0; i < 41; i++) {
      let s = inv.getItem(i), sid = String(s.id)
      if (rareItem && sid === rareItem) src.unshift([i, Number(s.count), true])
      else if (sid === RELIC.item) src.push([i, Number(s.count), false])
    }
  } else src.push([slot, 1, handId === rareItem])

  let bag = pkBagOpen(player), count = 0, rareCount = 0, full = false
  let got = {}, order = [], statue = false, rare = []   // rare の中身 = [表示する文, 秘宝からか]
  try {
    for (let k = 0; k < src.length && !full; k++) {
      for (let j = 0; j < src[k][1]; j++) {
        // 抽選の前に、空きが1マスあるかを見る（使い切って空くマスも数える）。なければ、ここまでで止める
        if (pkBagFree(bag) + (bag[src[k][0]].n === 1 && src[k][0] < 36 ? 1 : 0) < 1) { full = true; break }
        pkBagTake(bag, src[k][0], 1)
        let row = relicRoll(src[k][2] ? RELIC.rare.table : RELIC.table)
        let g = relicMake(server, player, row), label = g.name
        if (!pkBagPut(bag, g.stack)) throw new Error('入りきらない: ' + label)
        if (src[k][2]) rareCount++; else count++
        if (got[label] === undefined) { got[label] = 0; order.push(label) }
        got[label] += g.n
        if (row[3] === 'statue') statue = true
        if (row[3] === 'announce') rare.push([label + (g.n > 1 ? ' ×' + g.n : ''), src[k][2]])
      }
    }
  } catch (e) {
    console.error('[relic] 鑑定に失敗（何も減らしていない）: ' + e)
    player.tell('§c鑑定でエラーが起きた。遺物は減っていないよ。管理者に知らせてね')
    return
  }
  if (count + rareCount <= 0) { pkNpcSay(player, npcName, RELIC.npc.talkFull); return }
  if (!pkBagSave(player, bag)) { player.tell('§c鑑定でエラーが起きた。遺物は減っていないよ。管理者に知らせてね'); return }
  kjsTitleCount(player, 'relics', count + rareCount)

  // ここから先は表示だけ
  RELIC_BUSY[name] = true
  let uuid = player.uuid, shown = getPlayerName(player)
  pkNpcSay(player, npcName, RELIC.npc.talkStart)
  player.playSound('minecraft:item.brush.brushing.generic')
  server.scheduleInTicks(30, () => {
    delete RELIC_BUSY[name]
    try {
      let p = getOnlinePlayer(server, uuid)
      if (p) {
        pkNpcSay(p, npcName, rareCount > 0 ? RELIC.rare.talkResult : (statue ? RELIC.npc.talkStatue : RELIC.npc.talkResult))
        order.forEach(label => {
          p.tell(Text.of('【鑑定】 ').gold().append(Text.of('[' + label + ']' + (got[label] > 1 ? ' ×' + got[label] : '')).aqua()).append(Text.of(' だった！').white()))
        })
        if (full) pkNpcSay(p, npcName, RELIC.npc.talkFull)
        if (statue || rare.length > 0) {
          p.playSound('minecraft:ui.toast.challenge_complete')
          server.runCommandSilent('execute at ' + p.username + ' run particle minecraft:totem_of_undying ~ ~1 ~ 0.4 0.6 0.4 0.2 40')
        } else p.playSound('minecraft:entity.player.levelup')
      }
      rare.forEach(r => {
        broadcastAnnouncement(server, null, '【🔍鑑定】 ' + shown + ' さんが' + (r[1] ? RELIC.rare.name : '未鑑定の遺物') + 'から [' + r[0] + '] を鑑定した！')
      })
    } catch (e) { console.error('[relic] 結果の表示に失敗（中身は渡してある）: ' + e) }
  })
}

PK_NPC_CLICK[RELIC_TAG] = (server, player, npc) => relicTalk(server, player)
pkFixedRegister('relic', RELIC_TAG, (server, pos) => {
  return { name: '🔍 ' + RELIC.npc.name, skin: RELIC.npc.skin, slim: RELIC.npc.slim, hand: 'minecraft:brush' }
})

ServerEvents.commandRegistry(event => {
  const Commands = event.commands
  const IntArg = Java.loadClass('com.mojang.brigadier.arguments.IntegerArgumentType')
  event.register(
    Commands.literal('relicnpc').requires(s => s.hasPermission(2))
      .then(Commands.literal('place').executes(ctx => {
        let p = ctx.source.getPlayer()
        if (!p) return 0
        try { pkFixedPlace(ctx.source.server, 'relic', p, pkYawOf(ctx.source, p)); p.tell('§a[鑑定士] ここに置いた'); return 1 }
        catch (e) { console.error('[relic] place: ' + e); p.tell('§cエラー: ' + e); return 0 }
      }))
      .then(Commands.literal('remove').executes(ctx => {
        pkFixedRemove(ctx.source.server, 'relic')
        if (ctx.source.getPlayer()) ctx.source.getPlayer().tell('§a[鑑定士] 消した')
        return 1
      }))
      .then(Commands.literal('give').then(Commands.argument('count', IntArg.integer(1, 640)).executes(ctx => {
        let p = ctx.source.getPlayer()
        if (!p) return 0
        relicGive(p, IntArg.getInteger(ctx, 'count'), '試験用', true)
        return 1
      })))
      .then(Commands.literal('giverare').then(Commands.argument('count', IntArg.integer(1, 640)).executes(ctx => {
        let p = ctx.source.getPlayer()
        if (!p) return 0
        relicGiveRare(p, IntArg.getInteger(ctx, 'count'), '試験用')
        return 1
      })))
  )
})

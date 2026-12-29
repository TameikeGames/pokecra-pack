// priority: 95
// ==========================================
// ⚔️ Pixelmon の共通部品（2026-12-24。ゴーストロードの MOD 化で、ここへ分けた）
// ==========================================
// ・NPC の出し方と戦闘の見張りの中身は、MOD「pokecra_core」にある（PokemonKit・BattleWatch）
// ・GR_ / gr で始まる名前は、もとの ghost_road.js のまま。ダンジョン・NPC・掲示板のスクリプトが使う
// ==========================================
const PkKit = Java.loadClass('com.tameikegames.pokecracore.battle.PokemonKit')
const PkBattle = Java.loadClass('com.tameikegames.pokecracore.battle.BattleWatch')   // clear・watch・kind・ack・askAgain

const GR_PokemonFactory = Java.loadClass('com.pixelmonmod.pixelmon.api.pokemon.PokemonFactory')
const GR_SpecProxy = Java.loadClass('com.pixelmonmod.api.pokemon.PokemonSpecificationProxy')
const GR_StorageProxy = Java.loadClass('com.pixelmonmod.pixelmon.api.storage.StorageProxy')
const GR_PartyStorage = Java.loadClass('com.pixelmonmod.pixelmon.api.storage.PartyStorage')
const GR_NPC = Java.loadClass('com.pixelmonmod.pixelmon.entities.npcs.NPC')
const GR_EntityProps = Java.loadClass('com.pixelmonmod.pixelmon.api.npc.entity.EntityProperties')
const GR_BattleBuilder = Java.loadClass('com.pixelmonmod.pixelmon.battles.api.BattleBuilder')
const GR_BattleRegistry = Java.loadClass('com.pixelmonmod.pixelmon.battles.BattleRegistry')
const GR_PlayerParticipant = Java.loadClass('com.pixelmonmod.pixelmon.battles.controller.participants.PlayerParticipant')
const GR_EntityParticipant = Java.loadClass('com.pixelmonmod.pixelmon.battles.controller.participants.EntityParticipant')
const GR_BattleAI = Java.loadClass('com.pixelmonmod.pixelmon.battles.controller.ai.BattleAI')
const GR_BattleType = Java.loadClass('com.pixelmonmod.pixelmon.api.battles.BattleType')
const GR_InteractionResult = Java.loadClass('net.minecraft.world.InteractionResult')
const GR_TagParser = Java.loadClass('net.minecraft.nbt.TagParser')
const GR_ArrayList = Java.loadClass('java.util.ArrayList')
const GR_BlockPos = Java.loadClass('net.minecraft.core.BlockPos')
const GR_UUID = Java.loadClass('java.util.UUID')

// PlayerParticipant のコンストラクタは Collection 版と Pokemon[] 版があって曖昧になるので、
// Collection 版を明示して呼ぶ。だめなら Pokemon[] 配列を作って渡す
function grNewPlayerParticipant(player, list, team) {
  let errs = []
  try {
    let C = GR_PlayerParticipant['(net.minecraft.server.level.ServerPlayer,java.util.Collection)']
    return new C(player, list)
  } catch (e) { errs.push(String(e)) }
  try {
    let RA = Java.loadClass('java.lang.reflect.Array')
    let arr = RA.newInstance(team[0].getClass(), team.length)
    team.forEach((p, i) => RA.set(arr, i, p))
    return new GR_PlayerParticipant(player, arr)
  } catch (e) { errs.push(String(e)) }
  throw new Error('PlayerParticipant を作れない: ' + errs.join(' / '))
}
// 手持ちの先頭から、タマゴ・ひんし以外を size 匹
function grPickTeam(player, size) {
  let out = []
  PkKit.firstOf(player, size).forEach(p => out.push(p))
  return out
}
function grToSnbt(server, p) { return String(PkKit.save(server, p)) }
function grPokeName(p) { return pkPokeName(p) }   // 日本語名（000_pokecra_data.js）

// 日本時間
function grJst() {
  let d = new Date(Date.now() + 9 * 3600 * 1000)
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours() }
}
// コマンドを実行して結果の数（成功数）を返す。失敗・書式エラーは 0
// ※ server.runCommandSilent は戻り値なし（void）なので、成否の判定には使えない
function grRunCount(server, cmd) {
  try {
    let src = server.createCommandSourceStack().withSuppressedOutput()
    return Number(server.getCommands().getDispatcher().execute(cmd, src)) || 0
  } catch (e) { console.warn('[pixelmon_util] コマンド失敗: ' + e + ' / ' + cmd); return 0 }
}
// エンティティの UUID 文字列。KubeJS では getUUID が見えないことがあるので順番に試す
function grEntUuid(e) {
  let tries = [() => e.uuid, () => e.getUuid(), () => e.stringUUID, () => e.getStringUUID(), () => e.getUUID()]
  for (let i = 0; i < tries.length; i++) {
    try { let v = tries[i](); if (v != null && String(v) != 'undefined') return String(v) } catch (x) { }
  }
  return null
}
// § 付きの行 → JSON テキスト（掲示板）
const GR_COLORS = {
  '0': 'black', '1': 'dark_blue', '2': 'dark_green', '3': 'dark_aqua', '4': 'dark_red', '5': 'dark_purple', '6': 'gold', '7': 'gray',
  '8': 'dark_gray', '9': 'blue', a: 'green', b: 'aqua', c: 'red', d: 'light_purple', e: 'yellow', f: 'white'
}
function grComponent(lines) {
  let extra = []
  lines.forEach((line, li) => {
    if (li > 0) extra.push({ text: '\n' })
    let color = 'white', bold = false
    let parts = String(line).split(/§([0-9a-fklmnor])/)
    for (let i = 0; i < parts.length; i++) {
      if (i % 2 == 1) {
        let c = parts[i]
        if (GR_COLORS[c]) { color = GR_COLORS[c]; bold = false }
        else if (c == 'l') bold = true
        else if (c == 'r') { color = 'white'; bold = false }
      } else if (parts[i]) {
        let seg = { text: parts[i], color: color }
        if (bold) seg.bold = true
        extra.push(seg)
      }
    }
  })
  return { text: '', extra: extra }
}

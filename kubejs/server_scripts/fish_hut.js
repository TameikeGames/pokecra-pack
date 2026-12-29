// ==========================================
// 🛖 釣り小屋（2026-12-08）
// 管理者が /fishhut build を打つと、向いている方向へ釣り小屋が建つ（入口と桟橋が手前、奥の壁に魚の記録掲示板）。
//   ・建物そのもの：kubejs/data/pokecra/structure/fishing_hut.nbt（横17×奥行13×高さ11。小屋そのものは横15マスで、中は13マス。tools/gen_fishing_hut.ps1 で作る）
//   ・釣りマスター（fish_master.js）も小屋の中に立つ（1人だけ。別の場所に小屋を建てると、そちらへ移る）
//   ・水槽6つ（L4・S2）、飾り、魚の記録掲示板2枚、入口の看板は、建物を置いたあとにこのスクリプトが置く（向きを合わせるため）
// 立っている場所の1つ下の高さが床になる。建物が入る範囲（左右8マスずつ・奥行13マス・高さ10マス）は空気で上書きされるので、建てる前に場所を確かめること。
// 展示する魚を入れたら /fishtank lock で持ち出せないようにできる（fish_tank.js）
// ==========================================
const HUT_DIRS = ['north', 'east', 'south', 'west']
// 向いている方角 → [建物の回転, 回転の回数（時計回り90度ごと）, 立っている場所から建物の角までのずれ x, z]
const HUT_ROT = {
  south: ['none', 0, -8, 1],
  west: ['clockwise_90', 1, -1, -8],
  north: ['180', 2, 8, -1],
  east: ['counterclockwise_90', 3, 1, 8]
}
// 水槽・飾り：[ブロック, 小屋の中の x, 床からの高さ, z, 向き]（x は左の壁が0、z は入口の壁が0）
const HUT_BLOCKS = [
  ['kubejs:fish_tank_l', 1, 2, 1, 'east'], ['kubejs:fish_tank_l', 1, 2, 3, 'east'], ['kubejs:fish_tank_s', 1, 2, 5, 'east'],
  ['kubejs:fish_tank_l', 13, 2, 2, 'west'], ['kubejs:fish_tank_l', 13, 2, 4, 'west'], ['kubejs:fish_tank_s', 13, 2, 5, 'west'],
  ['kubejs:fish_decor_trophy', 1, 2, 6, 'east'], ['kubejs:fish_decor_cooler', 13, 2, 6, 'west'],
  ['kubejs:fish_decor_buoy', 1, 2, -1, 'north'], ['kubejs:fish_decor_bowl', 13, 2, -1, 'north']
]

// 回転：ブロックの位置（建物の角を0とした x, z）
function hutRotBlock(k, x, z) { return k === 1 ? [-z, x] : k === 2 ? [-x, -z] : k === 3 ? [z, -x] : [x, z] }
// 回転：こまかい位置（文字の表示など）
function hutRotPoint(k, x, z) { return k === 1 ? [1 - z, x] : k === 2 ? [1 - x, 1 - z] : k === 3 ? [z, 1 - x] : [x, z] }
function hutRotDir(k, dir) { return HUT_DIRS[(HUT_DIRS.indexOf(dir) + k) % 4] }

function hutBuild(player) {
  let server = player.server, level = player.level, dim = String(level.dimension)
  // 向いている方角（yaw：0＝南、90＝西、180＝北、270＝東）
  let yawNow = ((Number(player.yaw) % 360) + 360) % 360
  let facing = ['south', 'west', 'north', 'east'][Math.round(yawNow / 90) % 4]
  let rot = HUT_ROT[facing]
  if (!rot) { player.tell('§c[釣り小屋] 向きが分からなかった'); return 0 }
  let k = rot[1]
  let ox = Math.floor(player.x) + rot[2], oy = Math.floor(player.y) - 1, oz = Math.floor(player.z) + rot[3]
  let run = cmd => {
    let r = 0
    try { r = Number(server.getCommands().getDispatcher().execute('execute in ' + dim + ' run ' + cmd, server.createCommandSourceStack().withSuppressedOutput())) || 0 } catch (e) { console.warn('[fish_hut] ' + cmd + ' → ' + e) }
    return r
  }
  if (run('place template pokecra:fishing_hut ' + ox + ' ' + oy + ' ' + oz + ' ' + rot[0]) <= 0) {
    player.tell('§c[釣り小屋] 建物を置けなかった（サーバーログを見てね）')
    return 0
  }
  // 建物の角を0とした位置 → ワールドの位置。小屋の中の (x, z) は、建物の角から (x+1, z+4)
  let blockAt = (lx, lz) => { let r = hutRotBlock(k, lx + 1, lz + 4); return [ox + r[0], oz + r[1]] }
  let pointAt = (lx, lz) => { let r = hutRotPoint(k, lx + 1, lz + 4); return [ox + r[0], oz + r[1]] }

  HUT_BLOCKS.forEach(b => {
    let pos = blockAt(b[1], b[3]), dir = hutRotDir(k, b[4])
    run('setblock ' + pos[0] + ' ' + (oy + b[2]) + ' ' + pos[1] + ' ' + b[0] + '[facing=' + dir + ']')
    if (b[0] === 'kubejs:fish_tank_l') {
      // 水槽（L）は、となりのマスも置く
      let d = TANK_DIR[dir]
      run('setblock ' + (pos[0] + d[0]) + ' ' + (oy + b[2]) + ' ' + (pos[1] + d[1]) + ' kubejs:fish_tank_l_side[facing=' + dir + ']')
    }
  })

  // 魚の記録掲示板（奥の壁。入口の方を向く）と、入口の看板
  let yaw = (180 + 90 * k) % 360
  let b1 = pointAt(4.2, 6.94), b2 = pointAt(10.8, 6.94), sg = pointAt(7.5, -0.06)   // 掲示板は釣りマスター（真ん中）の左右に分けて置く
  let ok1 = fbSummonAt(server, dim, b1[0], oy + 1.45, b1[1], yaw, 0, 0.55)
  let ok2 = fbSummonAt(server, dim, b2[0], oy + 1.45, b2[1], yaw, 1, 0.55)
  run('summon minecraft:text_display ' + sg[0].toFixed(3) + ' ' + (oy + 3.1).toFixed(3) + ' ' + sg[1].toFixed(3) + ' {Tags:["pk_fishhut_sign"],Rotation:[' + yaw.toFixed(1) + 'f,0f],billboard:"fixed",alignment:"center",background:-1072689136,shadow:1b,'
    + 'transformation:{left_rotation:[0f,0f,0f,1f],right_rotation:[0f,0f,0f,1f],translation:[0f,0f,0f],scale:[1.3f,1.3f,1.3f]},text:\'{"text":"🎣 釣り小屋","color":"aqua","bold":true}\'}')

  // 釣りマスター（奥の掲示板の前。入口の方を向く）
  try { let m = blockAt(7, 5); fmPlaceAt(server, dim, m[0], oy + 1, m[1], yaw) } catch (e) { console.warn('[fish_hut] 釣りマスターを置けなかった: ' + e) }

  player.tell('§a[釣り小屋] 建てた！ ' + (ok1 && ok2 ? '' : '§c（掲示板が置けなかった。サーバーログを見てね）§a ') + '水槽に展示する魚を入れたら /fishtank lock で持ち出せないようにできる')
  return 1
}

ServerEvents.commandRegistry(event => {
  const Commands = event.commands
  event.register(Commands.literal('fishhut').requires(s => s.hasPermission(2))
    .then(Commands.literal('build').executes(ctx => {
      let p = ctx.source.getPlayer()
      if (!p) return 0
      try { return hutBuild(p) } catch (e) { p.tell('§cエラー: ' + e); console.error('[fish_hut] ' + e); return 0 }
    }))
    // 近く（16ブロック）の釣り小屋の看板と掲示板を消す（建物のブロックと水槽はそのまま残る）
    .then(Commands.literal('removetext').executes(ctx => {
      let p = ctx.source.getPlayer()
      if (!p) return 0
      let tags = ['pk_fishhut_sign', 'pk_fishboard1', 'pk_fishboard2']
      tags.forEach(t => ctx.source.server.runCommandSilent('execute at ' + p.username + ' run kill @e[type=minecraft:text_display,tag=' + t + ',distance=..16]'))
      p.tell('§a[釣り小屋] 近くの看板と掲示板を消した')
      return 1
    })))
})

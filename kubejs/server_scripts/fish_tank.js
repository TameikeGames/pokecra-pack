// ==========================================
// 🐠 水槽（2026-12-08）
// ブロックの登録は startup_scripts/fish_tank.js、数字は kubejs/config/pokecra/server/fish_tank.json
//   ・魚を持って右クリック＝入れる ／ 素手で右クリック＝取り出す ／ 素手でしゃがんで右クリック＝中の魚と大きさを見る
//   ・中の魚は「アイテムを表示するだけのエンティティ（item_display、タグ pk_tank）」。魚のアイテムそのもの（大きさのデータごと）を持っている
//     エンティティは水槽のまん中に置いたまま、表示の位置だけを動かして泳がせる
//   ・水槽がなくなったのに魚だけ残った時は、次に泳ぐタイミングで魚をアイテムにして落とす
//   ・金サイズの魚が入っている水槽には、金色の粒が舞う（fish_tank.json の sparkle）
//   ・展示用のロック：管理者が /fishtank lock を打つと、近くの水槽の魚にタグ pk_tank_lock が付き、管理者（権限2）以外は取り出せない・水槽を壊せない
//   ・L は横2マス：fish_tank_l（本体）＋ fish_tank_l_side（となりのマス）。どちらを壊しても両方なくなる
// ==========================================
const TANK = pkData('server/fish_tank', 'FISH_TANK')
const TANK_ItemStack = Java.loadClass('net.minecraft.world.item.ItemStack')
// 本体の向き → となりのマスの方向（正面から見て右）
const TANK_DIR = { north: [1, 0], east: [0, 1], south: [-1, 0], west: [0, -1] }
const TANK_IDS = ['kubejs:fish_tank_s', 'kubejs:fish_tank_l', 'kubejs:fish_tank_l_side']

function tankFacing(block) {
  let f = 'north'
  try { f = String(block.properties.get('facing')) } catch (e) { f = 'north' }
  return TANK_DIR[f] ? f : 'north'
}

// そのブロックが水槽なら「本体」のブロックを返す。水槽でなければ null
function tankMain(block) {
  let id = String(block.id)
  if (id === 'kubejs:fish_tank_s' || id === 'kubejs:fish_tank_l') return block
  if (id === 'kubejs:fish_tank_l_side') {
    let d = TANK_DIR[tankFacing(block)]
    let m = block.offset(-d[0], 0, -d[1])
    return String(m.id) === 'kubejs:fish_tank_l' ? m : null
  }
  return null
}

// 水槽の形。cx,cy,cz＝魚のエンティティを置く場所（水のまん中）、ax,az＝長い方の向き、half＝泳げる長さの半分、depth＝奥行きの半分、bob＝上下の幅
function tankGeom(main) {
  let large = String(main.id) === 'kubejs:fish_tank_l'
  let d = TANK_DIR[tankFacing(main)]
  if (large) return { large: true, cap: Number(TANK.capL), cx: main.x + 0.5 + d[0] * 0.5, cy: main.y + 0.53, cz: main.z + 0.5 + d[1] * 0.5, ax: d[0], az: d[1], half: 0.92, depth: 0.28, bob: 0.2 }
  return { large: false, cap: Number(TANK.capS), cx: main.x + 0.5, cy: main.y + 0.37, cz: main.z + 0.5, ax: d[0], az: d[1], half: 0.3, depth: 0.12, bob: 0.1 }
}

// 水槽に入れられるアイテムか。入れられるなら { name, big, scale }、だめなら null
function tankFishInfo(stack) {
  if (!stack || stack.isEmpty()) return null
  let id = String(stack.id)
  let list = pkData('server/fish_list', 'FISH_LIST'), f = null
  list.forEach(x => { if (String(x.id) === id) f = x })
  if (f) {
    let key = id.split(':')[1], r = fszRange(key), gold = r ? r[2] / 10 : 40
    let scale = Math.max(0.3, Math.min(1.0, 0.28 + gold / 260))
    let sz = fszRead(stack)
    if (sz && sz.crown === 1) scale *= 1.1
    if (sz && sz.crown === 2) scale *= 1.2
    if (sz && sz.crown === 3) scale *= 1.3
    return { name: f.name, big: TANK.bigOnlyL.indexOf(id) >= 0, scale: scale, size: sz }
  }
  if (TANK.legends && id.indexOf('stardew_fishing:') === 0 && stack.hasTag('stardew_fishing:legendary_fish')) {
    return { name: stack.getHoverName().getString(), big: true, scale: 0.95, size: null }
  }
  return null
}

// その水槽の中の魚（エンティティ）
function tankFishOf(level, g) {
  let out = []
  level.getEntitiesWithin(AABB.of(g.cx - 0.2, g.cy - 0.2, g.cz - 0.2, g.cx + 0.2, g.cy + 0.2, g.cz + 0.2)).forEach(e => {
    if (String(e.type) === 'minecraft:item_display' && e.tags.contains('pk_tank')) out.push(e)
  })
  return out
}

// 魚のエンティティが持っているアイテム
function tankStackOf(level, e) {
  try { return TANK_ItemStack.parseOptional(level.registryAccess(), e.nbt.getCompound('item')) } catch (err) { console.warn('[fish_tank] 魚のアイテムを読めなかった: ' + err); return null }
}

// 魚1匹の説明（「金 いかいシーラカンス 232.4cm」）
function tankFishLine(stack) {
  let info = tankFishInfo(stack)
  if (!info) return stack.getHoverName().getString()
  if (info.size && info.size.crown === 3) return fszRainbowChat('虹') + ' §f' + info.name + ' §e' + fszCm(info.size.size) + 'cm'
  if (info.size && info.size.crown === 2) return '§6§l金 §r§f' + info.name + ' §e' + fszCm(info.size.size) + 'cm'
  if (info.size && info.size.crown === 1) return '§f§l銀 §r§f' + info.name + ' §e' + fszCm(info.size.size) + 'cm'
  return '§f' + info.name + ' §7（ふつうサイズ）'
}

function tankShow(player, level, g) {
  let fish = tankFishOf(level, g)
  if (fish.length === 0) { player.tell('§b[水槽] §7からっぽ（魚を持って右クリックで入れられる）'); return }
  player.tell('§b[水槽] §f中の魚 ' + fish.length + '/' + g.cap + '匹')
  fish.forEach(e => { let st = tankStackOf(level, e); if (st && !st.isEmpty()) player.tell(' §7・' + tankFishLine(st)) })
}

// コマンドに書く座標。整数のまま書くと 0.5 足されてしまうので、必ず小数にする
function tankPos(n) { return Number(n).toFixed(3) }

// ---- 金・虹サイズのきらめき ----（虹サイズも同じ粒）
// 金サイズの魚が入っている水槽の中に、金色の粒を舞わせるコマンド。n＝1回に出す粒の数
function tankSparkleCmd(level, g, n) {
  let sp = TANK.sparkle
  let dx = (Math.abs(g.ax) * g.half + Math.abs(g.az) * g.depth) * 0.5, dz = (Math.abs(g.az) * g.half + Math.abs(g.ax) * g.depth) * 0.5
  return 'execute in ' + String(level.dimension) + ' run particle minecraft:dust{color:[' + sp.color.map(v => Number(v).toFixed(2)).join(',') + '],scale:' + Number(sp.scale).toFixed(2) + '} '
    + tankPos(g.cx) + ' ' + tankPos(g.cy) + ' ' + tankPos(g.cz) + ' ' + dx.toFixed(3) + ' ' + (g.bob * 0.9).toFixed(3) + ' ' + dz.toFixed(3) + ' 0 ' + n
}
// 今、金サイズの魚が入っている水槽のコマンドの一覧（魚が泳ぐタイミングで作り直す）
let TANK_SPARKLE = []

function tankFmt(n) { return (Math.round(n * 1000) / 1000) + 'f' }

// 魚の表示の位置・向き・大きさ（transformation）。t＝長い方向の位置、y＝高さ、w＝奥行き、head＝頭の向き（+1 か -1）
function tankTransform(g, t, y, w, head, scale) {
  let tx = g.ax * t - g.az * w, tz = g.az * t + g.ax * w
  // 絵の魚は頭が -x を向いている。頭を (hx, hz) に向ける回転（Y軸まわり）
  let hx = g.ax * head, hz = g.az * head
  let phi = Math.atan2(hz, -hx)
  return 'transformation:{left_rotation:[0f,' + tankFmt(Math.sin(phi / 2)) + ',0f,' + tankFmt(Math.cos(phi / 2)) + '],right_rotation:[0f,0f,0f,1f],translation:[' + tankFmt(tx) + ',' + tankFmt(y) + ',' + tankFmt(tz) + '],scale:[' + tankFmt(scale) + ',' + tankFmt(scale) + ',' + tankFmt(scale) + ']}'
}

// 水槽の中での見た目の大きさ（S では小さめに表示）
// L でも、水槽の高さからはみ出さない大きさまで
function tankScale(g, info) { return g.large ? Math.min(info.scale, 0.8) : Math.min(info.scale, 0.42) }
// 上下に動ける幅（大きい魚ほど小さく。水面から飛び出さないように）
function tankBob(g, scale) { return g.bob * Math.max(0.1, 1 - scale * 1.1) }

function tankInsert(player, level, main, g, stack, info) {
  if (info.big && !g.large) { player.tell('§b[水槽] §c' + info.name + ' は大きすぎて水槽（S）には入らない。水槽（L）に入れよう'); return false }
  let fish = tankFishOf(level, g)
  if (fish.length >= g.cap) { player.tell(g.cap <= 1 ? '§b[水槽] §cこの水槽にはもう魚がいる（素手で右クリックすると取り出せる）' : '§b[水槽] §cこの水槽はもういっぱい（' + g.cap + '匹まで）'); return false }
  let near = 0
  level.getEntitiesWithin(AABB.of(g.cx - 24, g.cy - 24, g.cz - 24, g.cx + 24, g.cy + 24, g.cz + 24)).forEach(e => { if (String(e.type) === 'minecraft:item_display' && e.tags.contains('pk_tank')) near++ })
  if (near >= Number(TANK.nearLimit)) { player.tell('§b[水槽] §cこのあたりは魚がいっぱい（まわりに' + TANK.nearLimit + '匹まで）'); return false }

  let one = stack.copyWithCount(1)
  let snbt = String(one.save(level.registryAccess()))
  let scale = tankScale(g, info)
  let range = Math.max(0, g.half - scale * 0.45)
  let t = (Math.random() * 2 - 1) * range, y = (Math.random() * 2 - 1) * tankBob(g, scale), w = (Math.random() * 2 - 1) * g.depth
  let head = Math.random() < 0.5 ? 1 : -1
  let cmd = 'execute in ' + String(level.dimension) + ' run summon minecraft:item_display ' + tankPos(g.cx) + ' ' + tankPos(g.cy) + ' ' + tankPos(g.cz)
    + ' {item:' + snbt + ',Tags:["pk_tank"],' + tankTransform(g, t, y, w, head, scale) + '}'
  player.server.runCommandSilent(cmd)
  // 本当に入ったか確かめてから、手のアイテムを減らす
  let after = tankFishOf(level, g)
  if (after.length <= fish.length) { player.tell('§b[水槽] §c魚を入れられなかった'); console.error('[fish_tank] summon に失敗: ' + cmd); return false }
  after.forEach(e => { if (!e.persistentData.contains('t')) { e.persistentData.putDouble('t', t); e.persistentData.putInt('h', head); e.persistentData.putDouble('s', scale) } })
  stack.shrink(1)
  player.server.runCommandSilent('execute in ' + String(level.dimension) + ' run playsound minecraft:item.bucket.empty_fish block @a ' + g.cx + ' ' + g.cy + ' ' + g.cz + ' 0.7 1.1')
  if (TANK.sparkle && TANK.sparkle.enabled && info.size && info.size.crown >= 2) {
    // 金サイズを入れた時は、ぱっと多めに
    player.server.runCommandSilent(tankSparkleCmd(level, g, Number(TANK.sparkle.count) * 8))
    TANK_SPARKLE.push(tankSparkleCmd(level, g, Number(TANK.sparkle.count)))
  }
  player.tell('§b[水槽] §f入れた： ' + tankFishLine(one))
  return true
}

function tankTakeOut(player, level, g) {
  let fish = tankFishOf(level, g)
  if (fish.length === 0) { player.tell('§b[水槽] §7からっぽ（魚を持って右クリックで入れられる）'); return }
  let e = fish[fish.length - 1]
  if (e.tags.contains('pk_tank_lock') && !player.hasPermissions(2)) { player.tell('§b[水槽] §7これは展示中の魚（取り出せない）'); tankShow(player, level, g); return }
  let st = tankStackOf(level, e)
  e.discard()
  if (st && !st.isEmpty()) {
    player.give(st)
    player.tell('§b[水槽] §f取り出した： ' + tankFishLine(st))
  }
  player.server.runCommandSilent('execute in ' + String(level.dimension) + ' run playsound minecraft:item.bucket.fill_fish block @a ' + g.cx + ' ' + g.cy + ' ' + g.cz + ' 0.7 1.1')
}

// 水槽の中の魚をぜんぶアイテムにして落とす（壊した時）
function tankDropAll(level, main, g) {
  tankFishOf(level, g).forEach(e => {
    let st = tankStackOf(level, e)
    e.discard()
    if (st && !st.isEmpty()) main.popItem(st)
  })
}

TANK_IDS.forEach(tankId => {
  BlockEvents.rightClicked(tankId, event => {
    if (String(event.hand) !== 'MAIN_HAND') return
    let player = event.player, level = event.level
    let main = tankMain(event.block)
    if (!main) return
    let g = tankGeom(main)
    let stack = event.item
    let done = false
    try {
      if (!stack || stack.isEmpty()) {
        if (player.isCrouching()) tankShow(player, level, g)
        else tankTakeOut(player, level, g)
        done = true
      } else {
        let info = tankFishInfo(stack)
        if (info) { tankInsert(player, level, main, g, stack, info); done = true }
      }
    } catch (e) { console.error('[fish_tank] ' + e) }
    // 魚でも素手でもない時は何もしない（水槽の横にブロックを置けるように）
    if (done) event.cancel()
  })

  // 壊した時：中の魚を落とす。L は、もう片方のマスもなくす
  BlockEvents.broken(tankId, event => {
    let block = event.block, level = event.level, server = event.server
    let main = tankMain(block)
    if (!main) return
    let g = tankGeom(main)
    // 展示中の魚が入っている水槽は、管理者しか壊せない
    let locked = false
    try { tankFishOf(level, g).forEach(e => { if (e.tags.contains('pk_tank_lock')) locked = true }) } catch (e) { locked = false }
    if (locked && !(event.player && event.player.hasPermissions(2))) {
      try { if (event.player) event.player.tell('§b[水槽] §7展示中の水槽は壊せない') } catch (e) { }
      return event.cancel()
    }
    try { tankDropAll(level, main, g) } catch (e) { console.error('[fish_tank] ' + e) }
    if (!g.large) return
    let dim = String(level.dimension), d = TANK_DIR[tankFacing(main)]
    let creative = false
    try { creative = event.player && event.player.isCreative() } catch (e) { creative = false }
    if (String(block.id) === 'kubejs:fish_tank_l') {
      // 本体を壊した → となりのマスを消す
      let sx = main.x + d[0], sy = main.y, sz = main.z + d[1]
      server.scheduleInTicks(1, () => server.runCommandSilent('execute in ' + dim + ' if block ' + sx + ' ' + sy + ' ' + sz + ' kubejs:fish_tank_l_side run setblock ' + sx + ' ' + sy + ' ' + sz + ' minecraft:air'))
    } else {
      // となりのマスを壊した → 本体も壊す（クリエイティブでなければ水槽のアイテムを落とす）
      let mx = main.x, my = main.y, mz = main.z
      server.scheduleInTicks(1, () => server.runCommandSilent('execute in ' + dim + ' if block ' + mx + ' ' + my + ' ' + mz + ' kubejs:fish_tank_l run setblock ' + mx + ' ' + my + ' ' + mz + ' minecraft:air' + (creative ? '' : ' destroy')))
    }
  })
})

// L を置いた時：となりのマスが空いていなければ置けない。空いていれば、となりのマスも水槽にする
BlockEvents.placed('kubejs:fish_tank_l', event => {
  let block = event.block
  let f = tankFacing(block), d = TANK_DIR[f]
  let side = block.offset(d[0], 0, d[1])
  let sid = String(side.id)
  if (sid !== 'minecraft:air' && sid !== 'minecraft:cave_air' && sid !== 'minecraft:void_air') {
    try { if (event.player) event.player.tell('§b[水槽] §c水槽（L）は横2マス使う。右どなりのマスを空けてから置こう') } catch (e) { }
    return event.cancel()
  }
  side.set('kubejs:fish_tank_l_side', { facing: f })
})

// ---- 泳ぐ動き ----
// 一定の間隔で、魚ごとに次の行き先を決める。向きが変わる時は、先にその場でくるっと回ってから進む
function tankSwimOne(server, level, e) {
  let block = level.getBlock(Math.floor(e.x), Math.floor(e.y), Math.floor(e.z))
  let main = tankMain(block)
  if (!main) {
    // 水槽がなくなっていた → アイテムにして落とす
    let st = tankStackOf(level, e)
    e.discard()
    if (st && !st.isEmpty()) block.popItem(st)
    return
  }
  if (Math.random() < 0.25) return   // たまに休む
  let g = tankGeom(main), pd = e.persistentData
  let scale = pd.contains('s') ? Number(pd.getDouble('s')) : 0.4
  let oldT = pd.contains('t') ? Number(pd.getDouble('t')) : 0
  let oldH = pd.contains('h') ? Number(pd.getInt('h')) : 1
  let range = Math.max(0, g.half - scale * 0.45)
  let t = (Math.random() * 2 - 1) * range
  // 少ししか動かないと見ばえがしないので、なるべく反対側へ
  if (range > 0.05 && Math.abs(t - oldT) < range * 0.5) t = oldT > 0 ? -Math.random() * range : Math.random() * range
  let head = range > 0.05 ? (t >= oldT ? 1 : -1) : (Math.random() < 0.3 ? -oldH : oldH)
  let y = (Math.random() * 2 - 1) * tankBob(g, scale), w = (Math.random() * 2 - 1) * g.depth
  let uuid = String(e.uuid), dur = Math.max(20, Number(TANK.swimEvery) - 25)
  pd.putDouble('t', t); pd.putInt('h', head)
  let move = () => server.runCommandSilent('data merge entity ' + uuid + ' {start_interpolation:0,interpolation_duration:' + dur + ',' + tankTransform(g, t, y, w, head, scale) + '}')
  if (head !== oldH) {
    // その場で向きだけ変える（今の位置のまま）→ 少し待ってから進む
    let cur = e.nbt.getCompound('transformation').getList('translation', 5)
    let cx = Number(cur.getFloat(0)), cy = Number(cur.getFloat(1)), cz = Number(cur.getFloat(2))
    let curT = g.ax * cx + g.az * cz, curW = -g.az * cx + g.ax * cz
    server.runCommandSilent('data merge entity ' + uuid + ' {start_interpolation:0,interpolation_duration:8,' + tankTransform(g, curT, cy, curW, head, scale) + '}')
    server.scheduleInTicks(12, move)
  } else move()
}

ServerEvents.tick(event => {
  let server = event.server
  if (server.tickCount % Math.max(20, Number(TANK.swimEvery)) != 0) return
  try {
    let sparkle = []
    server.getAllLevels().forEach(level => {
      level.getEntities().forEach(e => {
        if (String(e.type) !== 'minecraft:item_display' || !e.tags.contains('pk_tank')) return
        // 金サイズの魚がいる水槽をおぼえておく（きらめき用）
        try {
          if (TANK.sparkle && TANK.sparkle.enabled) {
            let sz = fszRead(tankStackOf(level, e))
            let m = sz && sz.crown >= 2 ? tankMain(level.getBlock(Math.floor(e.x), Math.floor(e.y), Math.floor(e.z))) : null
            if (m) sparkle.push(tankSparkleCmd(level, tankGeom(m), Number(TANK.sparkle.count)))
          }
        } catch (err) { }
        try { tankSwimOne(server, level, e) } catch (err) { console.warn('[fish_tank] 泳ぐ動きに失敗: ' + err) }
      })
    })
    TANK_SPARKLE = sparkle
  } catch (e) { console.error('[fish_tank] ' + e) }
})

// 金サイズの魚がいる水槽に、金色の粒を舞わせる
ServerEvents.tick(event => {
  let sp = TANK.sparkle
  if (!sp || !sp.enabled || TANK_SPARKLE.length === 0) return
  if (event.server.tickCount % Math.max(2, Number(sp.every)) != 1) return
  TANK_SPARKLE.forEach(cmd => event.server.runCommandSilent(cmd))
})

// ---- 展示用のロック（管理者）----
//   /fishtank lock   … 近く（12ブロック）の水槽の魚を展示用にする（管理者以外は取り出せない・壊せない）
//   /fishtank unlock … 近くの水槽の魚のロックを外す
ServerEvents.commandRegistry(event => {
  const Commands = event.commands
  let run = (ctx, lock) => {
    let p = ctx.source.getPlayer()
    if (!p) return 0
    let n = 0
    p.level.getEntitiesWithin(AABB.of(p.x - 12, p.y - 8, p.z - 12, p.x + 12, p.y + 8, p.z + 12)).forEach(e => {
      if (String(e.type) !== 'minecraft:item_display' || !e.tags.contains('pk_tank')) return
      if (lock) e.addTag('pk_tank_lock'); else e.removeTag('pk_tank_lock')
      n++
    })
    p.tell(lock ? '§b[水槽] §f近くの魚 ' + n + '匹を展示用にした（管理者以外は取り出せない・水槽も壊せない）' : '§b[水槽] §f近くの魚 ' + n + '匹のロックを外した')
    return 1
  }
  event.register(Commands.literal('fishtank').requires(s => s.hasPermission(2))
    .then(Commands.literal('lock').executes(ctx => run(ctx, true)))
    .then(Commands.literal('unlock').executes(ctx => run(ctx, false))))
})

// ---- レシピ ----
ServerEvents.recipes(event => {
  // 水槽（S）：ガラス板・水入りバケツ・砂
  event.shaped('kubejs:fish_tank_s', ['G G', 'GWG', 'GSG'], { G: 'minecraft:glass_pane', W: 'minecraft:water_bucket', S: 'minecraft:sand' })
  // 水槽（L）：水槽（S）2つとガラス
  event.shapeless('kubejs:fish_tank_l', ['kubejs:fish_tank_s', 'kubejs:fish_tank_s', 'minecraft:glass', 'minecraft:glass'])
})

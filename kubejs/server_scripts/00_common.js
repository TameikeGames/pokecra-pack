// priority: 100
// ==========================================
// 🧰 共通ヘルパー（他のスクリプトより先に読み込まれる）
// ==========================================
// ・server_scripts は全ファイルが同じスコープで動くため、
//   ここで定義した関数は他のファイルからそのまま使える。
// ・以前は各ファイルに同じ関数が重複していたので、ここに一本化した。
// ・mod_items.json は /reload 時に1回だけ読み込み、KJS_MOD_ITEMS に保持する。
//   （以前はモブを倒すたび・チケットを使うたびにファイルを読み直していた）
// ==========================================

// Javaのリスト / JS配列のどちらでも、文字列のJS配列に変換する
function kjsToStringArray(list) {
    let out = [];
    if (!list) return out;
    let hasLength = (list.length !== undefined);
    let n = hasLength ? list.length : list.size();
    for (let i = 0; i < n; i++) {
        let v = hasLength ? list[i] : list.get(i);
        if (v != null) out.push(String(v));
    }
    return out;
}

// アイテムIDが実在するか（[コンポーネント] 付きでもOK）
function kjsItemExists(id) {
    try {
        let baseId = String(id).split('[')[0];
        return Item.exists(baseId);
    } catch (e) {
        return false;
    }
}

// mod_items.json を読み込み、存在しないIDを除外してから保持する
function kjsLoadModItems() {
    let raw = null;
    try {
        raw = JsonIO.read('kubejs/config/mod_items.json');
    } catch (e) {
        console.error('[common] mod_items.json の読み込みに失敗: ' + e);
    }
    let result = {};
    if (!raw) {
        console.error('[common] mod_items.json が空、または見つかりません');
        return result;
    }
    // Java Map / JSオブジェクトのどちらで返ってきても扱えるようにする
    let isJavaMap = (raw.keySet !== undefined);
    let keys = isJavaMap ? kjsToStringArray(raw.keySet().toArray()) : Object.keys(raw);
    keys.forEach(k => {
        let value = isJavaMap ? raw.get(k) : raw[k];
        if (value == null || typeof value === 'string' || typeof value === 'number') return;
        let arr = kjsToStringArray(value);
        let valid = [];
        arr.forEach(id => {
            // 図鑑・モブ種別のリストはアイテムではないので存在チェックしない
            if (k.indexOf('mobfarm_mobs_') === 0 || kjsItemExists(id)) {
                valid.push(id);
            } else {
                console.warn('[common] mod_items.json の ' + k + ' に存在しないアイテムIDがあります: ' + id);
            }
        });
        result[k] = valid;
    });
    return result;
}

// ※ server_scripts では global への代入が禁止されているため、全スクリプト共通の定数に保持する
const KJS_MOD_ITEMS = kjsLoadModItems();

// 配列からランダムに1つ（空なら null）
function pickRandom(arr) {
    if (!arr || arr.length === 0) return null;
    return arr[Math.floor(Math.random() * arr.length)];
}

// ==========================================
// 🔒 tellraw の JSON に文字列を埋め込むときのエスケープ
// ==========================================
// モブの名前（名札で自由に付けられる）をそのまま tellraw に入れると、
// 名前に " や } を仕込んで「クリックするとコマンドが実行される文字」を作れてしまう。
// （OPがクリックすると、そのコマンドがOP権限で実行される）
// 埋め込む前に必ずこれを通す。
function kjsJsonEsc(str) {
    let s = JSON.stringify(String(str == null ? '' : str));
    return s.substring(1, s.length - 1);
}

// ==========================================
// 🪙 大量のアイテムを64個ずつに分けて渡す
// ==========================================
// ジャックポット等で100枚超のコインを1スタックで渡すと、インベントリが満杯の時に
// 上限超えのスタックが地面に落ち、保存時にエラーになって消えることがある。
function kjsGiveSplit(player, id, count) {
    let left = Math.floor(count);
    while (left > 0) {
        let n = Math.min(64, left);
        player.give(Item.of(id, n));
        left -= n;
    }
}

// ==========================================
// 📨 色つきのお知らせ（2026-12-24）
// ==========================================
// 文字列をつないで JSON を作らず、部品のまま渡す。名前に " などが入っていても壊れない
//   pkTellraw(server, '@a', [{ text: '【お知らせ】 ', color: 'yellow' }, { text: 名前 + ' が ' }])
function pkTellraw(server, target, parts) {
    server.runCommandSilent('tellraw ' + target + ' ' + JSON.stringify(parts));
}

// ==========================================
// 🎒 持ち物の下書き（2026-12-24）
// ==========================================
// 「使う物を減らす」と「もらう物を入れる」を先に下書きし、最後に1回でまとめて書きこむ。
// 途中で失敗したら、本物の持ち物は何も変わらない（減ったのに届かない・足もとに落ちる、を防ぐ）。
// ※ 空きを確かめるのは、必ず抽選の前にする。抽選の後に確かめると、持ち物をわざと埋めて、
//    ほしい物だけ入る状態で何度でも引き直せてしまう。
const PK_ItemStack = Java.loadClass('net.minecraft.world.item.ItemStack');

// 下書きを始める。0〜35＝ふつうの持ち物、36〜39＝防具、40＝左手
function pkBagOpen(player) {
    let bag = [];
    for (let i = 0; i < 41; i++) {
        let st = player.inventory.getItem(i), empty = st.isEmpty();
        bag.push({ st: empty ? null : st, n: empty ? 0 : Number(st.count), changed: false, kept: !empty });
    }
    return bag;
}
// 空きマスの数（ふつうの持ち物だけ）
function pkBagFree(bag) {
    let n = 0;
    for (let i = 0; i < 36; i++) if (bag[i].n <= 0) n++;
    return n;
}
function pkBagTake(bag, slot, n) {
    let s = bag[slot];
    s.n -= n; s.changed = true;
    if (s.n <= 0) { s.n = 0; s.st = null; s.kept = false; }
}
// 入れる。全部入れば true
function pkBagPut(bag, stack) {
    let left = Number(stack.count), max = Number(stack.getMaxStackSize());
    for (let i = 0; i < 36 && left > 0; i++) {
        let s = bag[i];
        if (s.n <= 0 || s.n >= max || !PK_ItemStack.isSameItemSameComponents(s.st, stack)) continue;
        let add = Math.min(left, max - s.n);
        s.n += add; s.changed = true; left -= add;
    }
    for (let i = 0; i < 36 && left > 0; i++) {
        let s = bag[i];
        if (s.n > 0) continue;
        s.st = stack; s.n = Math.min(left, max); s.changed = true; s.kept = false; left -= s.n;
    }
    return left <= 0;
}
// 書きこむ。失敗したら元に戻して false
function pkBagSave(player, bag) {
    let inv = player.inventory, before = [];
    for (let i = 0; i < 41; i++) if (bag[i].changed) before.push([i, inv.getItem(i).copy()]);
    let ok = true;
    try {
        before.forEach(b => {
            let s = bag[b[0]], cur = inv.getItem(b[0]);
            if (s.kept) { cur.setCount(s.n); return; }        // 同じ物の数だけ変える
            cur.setCount(0);
            inv.setItem(b[0], s.n > 0 ? s.st.copyWithCount(s.n) : PK_ItemStack.EMPTY);
        });
        before.forEach(b => { if (Number(inv.getItem(b[0]).count) !== bag[b[0]].n) throw new Error('数が合わない マス' + b[0]); });
    } catch (e) {
        ok = false;
        console.error('[common] 持ち物の書きこみに失敗したので元に戻す（' + player.username + '）: ' + e);
        before.forEach(b => inv.setItem(b[0], b[1]));
    }
    try { player.inventoryMenu.broadcastChanges(); } catch (e) { }
    return ok;
}

// ==========================================
// 🚪 ログアウトした人の、一時的な記録を消す（2026-12-24）
// ==========================================
// 連打よけの時刻や「もう1回押すと決定」の状態など、消えても困らない物だけを登録する
//   pkForgetOnLogout(表, true)  … UUID で引く表　／　pkForgetOnLogout(表, false) … 名前で引く表
const PK_FORGET = [];
function pkForgetOnLogout(map, byUuid) { PK_FORGET.push([map, byUuid]); }
PlayerEvents.loggedOut(event => {
    let name = String(event.player.username), uuid = String(event.player.uuid);
    PK_FORGET.forEach(f => { delete f[0][f[1] ? uuid : name]; });
});

// ==========================================
// 🤝 パーティ番号取得（kero_pt_1〜5 タグ）
// ==========================================
function getPartyNumFromTags(p) {
    if (!p || !p.tags) return '';
    for (let i = 1; i <= 5; i++) {
        if (p.tags.contains(`kero_pt_${i}`)) return String(i);
    }
    return '';
}

// player と同じパーティで、同じワールドの「パーティの範囲」にいる「ほかの人」
// （生きている人だけ。パーティに入っていなければ空）
// range を省くと、モブ討伐と同じ範囲（coin_drops.json の partyRange）
function pkPartyNear(player, range) {
    if (range === undefined || range === null) range = pkData('server/coin_drops', 'CD').partyRange;
    let out = [];
    let team = getPartyNumFromTags(player);
    if (team === '') return out;
    player.level.getPlayers().forEach(p => {
        if (String(p.uuid) === String(player.uuid)) return;
        if (p.isSpectator() || !p.isAlive()) return;
        if (getPartyNumFromTags(p) !== team) return;
        if (p.distanceToEntity(player) <= Number(range)) out.push(p);
    });
    return out;
}

// ==========================================
// 📢 全体通知
// ==========================================
// 【修正】以前は色付きの tellraw と say の両方を送っていて、ゲーム内では同じお知らせが2回出ていた。
//   Discord Integration は /say を乗っ取って Discord にも送る作りなので、say だけにした。
//   （rawMessage 引数は互換のため残しているが使っていない）
// ・say はメッセージ中の @a / @e 等を展開してしまうため、@ は全角に置き換える
//   （モブに「@e」と名付けて倒すと全エンティティ名がチャットに流れる、等を防ぐ）
function broadcastAnnouncement(server, rawMessage, plainMessage) {
    let msg = String(plainMessage).replace(/@/g, '＠').replace(/[\r\n]/g, ' ');
    server.runCommandSilent(`say ${msg}`);
}

// ==========================================
// 🛠️ モブカード生成（Easy Mob Farm）
// ==========================================
function getMobCard(mobId) {
    const mobName = mobId.replace(':', '.');
    return Item.of(`easy_mob_farm:mob_capture_card[easy_mob_farm:mob_capture_data={data:{ArmorDropChances:[0.085f,0.085f,0.085f,0.085f],ArmorItems:[{},{},{},{}],HandDropChances:[0.085f,0.085f],HandItems:[{},{}],IsBaby:0b,Tags:["in.eid_0","in.eid_1","in.eid_2","in.eid_5","in.checked","in.eid_6","in.eid_7","in.eid_14"],attributes:[{base:0.23000000417232513d,id:"minecraft:generic.movement_speed"},{base:35.0d,id:"minecraft:generic.follow_range"},{base:0.0d,id:"minecraft:generic.knockback_resistance"},{base:0.0d,id:"minecraft:generic.oxygen_bonus"}],"neoforge:attachments":{"accessories:inventory_holder":{accessories_containers:{belt:{base_size:1,cosmetics:[],current_size:1,items:[],render_options:[B;1B],slot_name:"belt"},hand:{base_size:2,cosmetics:[],current_size:2,items:[],render_options:[B;1B,1B],slot_name:"hand"},hat:{base_size:1,cosmetics:[],current_size:1,items:[],render_options:[B;1B],slot_name:"hat"},necklace:{base_size:1,cosmetics:[],current_size:1,items:[],render_options:[B;1B],slot_name:"necklace"},shoes:{base_size:1,cosmetics:[],current_size:1,items:[],render_options:[B;1B],slot_name:"shoes"}},column_amount:1,cosmetics_shown:0b,equip_control:"MUST_CROUCH",filtered_groups:[],is_group_filter_open:0b,main_widget_position:1b,show_cosmetics:0b,show_group_filter:0b,show_unused_slots:0b,side_widget_position:0b,widget_type:2},"curios:inventory":{Curios:[{Identifier:"head",StacksHandler:{ActiveStates:{ActiveStates:[{ActiveState:1b,Slot:0}],Size:1},Cosmetics:{Items:[],Size:1},DropRule:"DEFAULT",HasCosmetic:1b,RenderToggle:1b,Renders:{Renders:[{Render:1b,Slot:0}],Size:1},SavedBaseSize:1,Stacks:{Items:[],Size:1},Visible:1b}},{Identifier:"necklace",StacksHandler:{ActiveStates:{ActiveStates:[{ActiveState:1b,Slot:0}],Size:1},Cosmetics:{Items:[],Size:1},DropRule:"DEFAULT",HasCosmetic:1b,RenderToggle:1b,Renders:{Renders:[{Render:1b,Slot:0}],Size:1},SavedBaseSize:1,Stacks:{Items:[],Size:1},Visible:1b}},{Identifier:"hands",StacksHandler:{ActiveStates:{ActiveStates:[{ActiveState:1b,Slot:0},{ActiveState:1b,Slot:1}],Size:2},Cosmetics:{Items:[],Size:2},DropRule:"DEFAULT",HasCosmetic:1b,RenderToggle:1b,Renders:{Renders:[{Render:1b,Slot:0},{Render:1b,Slot:1}],Size:2},SavedBaseSize:2,Stacks:{Items:[],Size:2},Visible:1b}},{Identifier:"belt",StacksHandler:{ActiveStates:{ActiveStates:[{ActiveState:1b,Slot:0}],Size:1},Cosmetics:{Items:[],Size:1},DropRule:"DEFAULT",HasCosmetic:1b,RenderToggle:1b,Renders:{Renders:[{Render:1b,Slot:0}],Size:1},SavedBaseSize:1,Stacks:{Items:[],Size:1},Visible:1b}},{Identifier:"feet",StacksHandler:{ActiveStates:{ActiveStates:[{ActiveState:1b,Slot:0}],Size:1},Cosmetics:{Items:[],Size:1},DropRule:"DEFAULT",HasCosmetic:1b,RenderToggle:1b,Renders:{Renders:[{Render:1b,Slot:0}],Size:1},SavedBaseSize:1,Stacks:{Items:[],Size:1},Visible:1b}}]}},"neoforge:spawn_type":"NATURAL"},entityType:"${mobId}",name:"entity.${mobName}",type:"${mobId}"}]`);
}

// ==========================================
// 🐣 スポナー湧きの印付け
// ==========================================
// 以前は「あらゆるエンティティが出現・読み込みされるたびに周囲405ブロックを走査」
// していたため重かった。湧いた理由(SPAWNER)をゲーム側から直接受け取る方式に変更。
EntityEvents.checkSpawn(event => {
    let t = String(event.type);
    if (t === 'SPAWNER' || t === 'TRIAL_SPAWNER') {
        event.entity.addTag('from_spawner');
    } else if (t === 'NATURAL') {
        try { if (kjsInCrowdedStructure(event.level, event.entity)) event.entity.addTag('from_spawner'); }
        catch (e) { if (!KJS_CROWD_WARNED) { KJS_CROWD_WARNED = true; console.warn('[common] 建物の中の湧きを調べられない: ' + e); } }
    }
});

// 2026-12-30：ゾンビダンジョンなどは、建物の設定で決まったモブが大量に「自然湧き」する。
//   報酬が多くなりすぎるので、建物の中で湧いたそのモブには、スポナー産と同じ印を付ける。
//   対象の建物とモブは coin_drops.json の CD.spawnerLikeStructures（空の {} にすると、この扱いをやめる）
const KJS_Registries = Java.loadClass('net.minecraft.core.registries.Registries');
const KJS_ResourceLocation = Java.loadClass('net.minecraft.resources.ResourceLocation');
let KJS_CROWD = null, KJS_CROWD_WARNED = false;   // { モブID: [建物, …] }

function kjsInCrowdedStructure(level, entity) {
    if (KJS_CROWD === null) {
        let map = {}, conf = pkData('server/coin_drops', 'CD').spawnerLikeStructures || {};
        let reg = level.registryAccess().registryOrThrow(KJS_Registries.STRUCTURE);
        Object.keys(conf).forEach(id => {
            let st = reg.get(KJS_ResourceLocation.parse(id));
            if (!st) { console.warn('[common] spawnerLikeStructures の建物が見つからない: ' + id); return; }
            conf[id].forEach(mob => { if (!map[mob]) map[mob] = []; map[mob].push(st); });
        });
        KJS_CROWD = map;
    }
    let list = KJS_CROWD[String(entity.type)];
    if (!list) return false;
    let sm = level.structureManager(), pos = entity.blockPosition();
    for (let i = 0; i < list.length; i++) {
        if (sm['getStructureWithPieceAt(net.minecraft.core.BlockPos,net.minecraft.world.level.levelgen.structure.Structure)'](pos, list[i]).isValid()) return true;
    }
    return false;
}

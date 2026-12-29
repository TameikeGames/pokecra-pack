// ==========================================
// 📦 出荷箱の特別な交換（Easy Mob Farm）
// ==========================================
// 交換した物は出荷箱の「受け取り側」に入る（硬貨と同じ場所）。
//
// ・捕獲カード → 夢のカケラ（2026-12-01 作り直し：毎日0時の出荷の直前にポイント制で交換）
//     ランクC・友好モブ 1枚 = 1pt ／ ランクB 1枚 = 2pt ／ ランクA 1枚 = 4pt。4pt で夢のカケラ1個
//     （ランクは kubejs/config/mod_items.json の mobfarm_mobs_* 。載っていないモブはランクC扱い）
//     カードはすべて引き取り、端数のポイントは人ごとに持ち越す（ランクが混ざってもOK）。
//     受け取り側が満杯で入らなかった夢のカケラも、ポイントに残って次の0時に入る。
//     ポイントは server.persistentData の shipsp_pt（UUID → pt）に保存（オフラインでも消えない）
// ・モブファーム本体 → 同じ種類・同じティアを3個で、1つ上のティアの本体1個（ティア3が上限）
//     毎日マイクラ世界の0時の出荷の直前（または誰かがベッドで寝た時）に交換。端数は出荷箱に残る
//
// 出荷箱に入れられるのは「取引がある物」だけなので、カードと本体には
// 絶対に成立しない取引（99999個）を入れてある（kubejs の外：extra/pokecra_shipping.zip）。
// ==========================================

const SHIPSP_Inventories = Java.loadClass('tfar.shippingbin.level.ShippingBinInventories');
const SHIPSP_Registries = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries');
const SHIPSP_RL = Java.loadClass('net.minecraft.resources.ResourceLocation');
const SHIPSP_EntityType = Java.loadClass('net.minecraft.world.entity.EntityType');

const SHIPSP_CARD = pkData('server/shipping_special', 'SHIPSP_CARD');
const SHIPSP_SHARD = pkData('server/shipping_special', 'SHIPSP_SHARD');
// カード1枚のポイント。SHIPSP_UNIT ポイントで夢のカケラ1個
const SHIPSP_VALUE = pkData('server/shipping_special', 'SHIPSP_VALUE');
const SHIPSP_UNIT = pkData('server/shipping_special', 'SHIPSP_UNIT');

let SHIPSP_TYPES = null;
function shipspTypes() {
    if (!SHIPSP_TYPES) {
        SHIPSP_TYPES = {
            card: SHIPSP_Registries.DATA_COMPONENT_TYPE.get(SHIPSP_RL.parse('easy_mob_farm:mob_capture_data')),
            farm: SHIPSP_Registries.DATA_COMPONENT_TYPE.get(SHIPSP_RL.parse('easy_mob_farm:mob_farm_data'))
        };
    }
    return SHIPSP_TYPES;
}

function shipspCardRank(stack) {
    let mob = null;
    try {
        let d = stack.get(shipspTypes().card);
        if (d) mob = String(SHIPSP_EntityType.getKey(d.entityType()));
    } catch (e) { mob = null; }
    let m = KJS_MOD_ITEMS || {};
    if (mob && (m.mobfarm_mobs_a || []).indexOf(mob) >= 0) return 'a';
    if (mob && (m.mobfarm_mobs_b || []).indexOf(mob) >= 0) return 'b';
    return 'c';
}

function shipspFarmTier(stack) {
    try {
        let d = stack.get(shipspTypes().farm);
        if (d) return Number(d.tierLevel().getTierLevel());
    } catch (e) { }
    return 0;
}

function shipspFarmItem(id, tier) {
    if (tier <= 0) return Item.of(id);
    return Item.of(id + '[easy_mob_farm:mob_farm_data={tierLevel:"tier_' + tier + '"},minecraft:custom_model_data=' + tier + ']');
}

// 受け取り側に入れて、入った個数を返す（入りきらない分は入れない）
function shipspFit(output, makeStack, want) {
    let fit = 0;
    while (fit < want) {
        let st = makeStack();
        let n = Math.min(want - fit, st.maxStackSize);
        st.setCount(n);
        let rest = output.$slotlessInsertStack(st, n, true);
        let ok = n - rest.count;
        if (ok <= 0) break;
        // 実際に入れてから次を見る（同じスロットに重なる分を正しく数えるため）
        output.$slotlessInsertStack(st, ok, false);
        fit += ok;
        if (ok < n) break;
    }
    return fit;
}

// スロット一覧から合計 n 個取り除く
function shipspTake(input, slots, n) {
    for (let i = 0; i < slots.length && n > 0; i++) {
        let got = input.$extractStack(slots[i], n, false);
        n -= got.count;
    }
}

// ---- 捕獲カードのポイント（UUID ごと） ----
function shipspProgGet(server, uuid) {
    let tag = server.persistentData.getCompound('shipsp_pt');
    return tag.contains(uuid) ? Number(tag.getInt(uuid)) : 0;
}
function shipspProgSet(server, uuid, v) {
    let tag = server.persistentData.getCompound('shipsp_pt');
    if (v > 0) tag.putInt(uuid, v); else tag.remove(uuid);
    server.persistentData.put('shipsp_pt', tag);
}

// 捕獲カードを全部引き取って、たまったポイント分だけ夢のカケラにする（毎日0時の出荷の直前に呼ぶ）
function shipspProcessCards(server) {
    let inv = SHIPSP_Inventories.getOrCreateInstance(server);
    let it = inv.getHandlerMap().entrySet().iterator();
    while (it.hasNext()) {
        let entry = it.next();
        let uuid = String(entry.getKey());
        let input = entry.getValue().getLeft();
        let output = entry.getValue().getRight();

        // カードを全部引き取る
        let added = 0, taken = 0;
        for (let s = 0; s < input.$getSlotCount(); s++) {
            let st = input.$getStack(s);
            if (st.isEmpty() || String(st.id) != SHIPSP_CARD) continue;
            let v = SHIPSP_VALUE[shipspCardRank(st)];
            let got = input.$extractStack(s, st.count, false);
            added += v * got.count;
            taken += got.count;
        }
        let before = shipspProgGet(server, uuid);
        let prog = before + added;
        // たまった分を受け取り側へ（入りきらない分は進み具合に残す）
        let want = Math.floor(prog / SHIPSP_UNIT);
        let got = want > 0 ? shipspFit(output, () => Item.of(SHIPSP_SHARD), want) : 0;
        prog -= got * SHIPSP_UNIT;
        if (prog != before) shipspProgSet(server, uuid, prog);
        if (taken <= 0 && got <= 0) continue;

        let player = server.getPlayerList().getPlayer(entry.getKey());
        if (!player) continue;
        let rest = prog % SHIPSP_UNIT;
        let msg = '§6[出荷箱] §f捕獲カード ' + taken + '枚を引き取りました（+' + added + 'pt）';
        if (got > 0) msg += ' §e→ 夢のカケラ ' + got + '個（受け取り側に入っています）';
        player.tell(msg);
        if (prog >= SHIPSP_UNIT) {
            player.tell('§c[出荷箱] 受け取り側がいっぱいで、夢のカケラ ' + Math.floor(prog / SHIPSP_UNIT) + '個が入りませんでした。次の0時に入ります');
        }
        if (rest > 0) {
            player.tell('§7・夢のカケラまで ' + rest + '/' + SHIPSP_UNIT + 'pt（あと ' + (SHIPSP_UNIT - rest) + 'pt。持ち越します）');
        }
    }
}

// モブファーム本体の交換（1日1回）
function shipspProcess(server) {
    let inv = SHIPSP_Inventories.getOrCreateInstance(server);
    let farmIds = (KJS_MOD_ITEMS && KJS_MOD_ITEMS.mobfarm_farms) || [];
    let it = inv.getHandlerMap().entrySet().iterator();
    while (it.hasNext()) {
        let entry = it.next();
        let uuid = entry.getKey();
        let input = entry.getValue().getLeft();
        let output = entry.getValue().getRight();

        let farms = {};   // 'id|tier' → { id, tier, slots, count }
        for (let s = 0; s < input.$getSlotCount(); s++) {
            let st = input.$getStack(s);
            if (st.isEmpty()) continue;
            let id = String(st.id);
            if (farmIds.indexOf(id) >= 0) {
                let tier = shipspFarmTier(st);
                if (tier >= 3) continue;
                let key = id + '|' + tier;
                if (!farms[key]) farms[key] = { id: id, tier: tier, slots: [], count: 0 };
                farms[key].slots.push(s);
                farms[key].count += st.count;
            }
        }

        let report = [];
        // モブファーム本体 3個 → 1つ上のティア
        Object.keys(farms).forEach(key => {
            let f = farms[key];
            let want = Math.floor(f.count / 3);
            if (want <= 0) return;
            let got = shipspFit(output, () => shipspFarmItem(f.id, f.tier + 1), want);
            if (got <= 0) return;
            shipspTake(input, f.slots, got * 3);
            report.push('ファーム本体（ティア' + f.tier + '）' + (got * 3) + '個 → ティア' + (f.tier + 1) + 'の本体' + got + '個');
        });

        if (report.length > 0) {
            let player = server.getPlayerList().getPlayer(uuid);
            if (player) {
                player.tell('§6[出荷箱] §f特別な交換をしました（受け取り側に入っています）');
                report.forEach(line => player.tell('§7・' + line));
            }
        }
    }
}

// その日の分の交換を1回だけやる（resource_bed.js からも呼ぶ）
// 【2026-12-01 修正】以前は「同じ日付なら2回目はやらない」だったため、/time set で時間を戻すと
// 日付の番号が前と同じになって交換されなかった。今は「前回の交換からゲーム内で半日以上たったか」で見る
// 【2026-12-06 修正】getGameTime() は KubeJS から呼べず毎回エラーで止まっていたので、実時間で見る。
// 前回の交換から10分（ゲーム内の半日）以上たっていれば交換する
function shipspRunForDay(server, dayIdx) {
    let now = Date.now();
    if (server.persistentData.contains('shipsp_last_ms')) {
        let last = Number(server.persistentData.getLong('shipsp_last_ms'));
        if (now >= last && now - last < 10 * 60 * 1000) return;
    }
    server.persistentData.putLong('shipsp_last_ms', now);
    try {
        shipspProcess(server);
    } catch (e) {
        console.error('[shipping_special] 出荷箱の特別な交換で失敗: ' + e);
    }
    try {
        shipspProcessCards(server);
    } catch (e) {
        console.error('[shipping_special] 捕獲カードの交換で失敗: ' + e);
    }
}

// 0時の少し前、または誰かが夜にベッドで寝ている時に1日1回だけ交換する（捕獲カード・モブファーム本体）
ServerEvents.tick(event => {
    let server = event.server;
    if (server.tickCount % 10 != 0) return;
    let level = server.overworld();
    let t = Number(level.getDayTime());
    let inDay = t % 24000;
    if (inDay >= 18000) return;   // 0時を過ぎたら次の日の分（出荷は次の0時）
    let due = inDay >= 17800;
    if (!due && inDay >= 12000) {
        // KubeJS では level.players が関数ではなく一覧（プロパティ）になっているので、どちらでも動くようにする
        let players = typeof level.players === 'function' ? level.players() : level.players;
        let n = players ? (typeof players.size === 'function' ? players.size() : players.length) : 0;
        for (let i = 0; i < n; i++) {
            let p = typeof players.get === 'function' ? players.get(i) : players[i];
            if (p && p.isSleeping()) { due = true; break; }
        }
    }
    if (!due) return;
    shipspRunForDay(server, Math.floor(t / 24000));
});

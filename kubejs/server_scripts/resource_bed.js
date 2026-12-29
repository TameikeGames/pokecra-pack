// ==========================================
// 🛏️ 資源ワールド等での強制起床スクリプト
// ==========================================
// ※仕様メモ：マイクラの仕組み上、オーバーワールド以外のディメンションは
//   時刻をオーバーワールドと共有している（別々の時刻は持てない）。
//   そのため資源ワールドで朝にすると、メインワールドも朝になる。
//   → 誰が飛ばしたか分かるよう、全体にお知らせを出すようにした。
// 【修正】ベッドを連打すると「朝にする予約」が何重にも入っていたので、1回にまとめる。
// ==========================================
let kjsBedSkipPending = false;

BlockEvents.rightClicked(event => {
    const { block, level, player } = event;

    // バニラのベッド or Comforts の寝袋
    const isBed = block.hasTag('minecraft:beds');
    const isSleepingBag = block.id.startsWith('comforts:sleeping_bag');
    if (!isBed && !isSleepingBag) return;

    // メインのオーバーワールドは通常のバニラ睡眠に任せる
    if (String(level.dimension) === 'minecraft:overworld') return;

    // すでに朝、または予約済みなら何もしない
    if (level.isDay()) return;
    if (kjsBedSkipPending) return;

    // 宵闇の砂時計の効果中は朝にしない（night_hourglass.js）
    if (kjsNightLockRemaining(event.server) > 0) {
        player.tell(kjsNightLockMessage(event.server));
        return;
    }

    kjsBedSkipPending = true;
    const playerName = player.username;
    const server = event.server;

    // 100ティック（約5秒）後に朝にする
    server.scheduleInTicks(100, () => {
        kjsBedSkipPending = false;
        if (kjsNightLockRemaining(server) > 0) return;   // 5秒の間に砂時計が使われた場合
        // 【修正】以前は「time set day」で時刻を 1000 に戻していたため、
        //   日数がリセットされる＆0時を飛ばして出荷箱が出荷されなかった。
        //   次の朝（日数はそのまま）に進め、0時をまたぐ時は先に出荷箱の出荷を済ませる。
        let level = server.overworld();
        let t = Number(level.getDayTime());
        let target = t - (t % 24000) + 24000 + 1000;
        if (t % 24000 < 1000) target -= 24000;   // 念のため（すでに朝の手前なら今日の朝）
        if (t % 24000 < 18000) {
            try { shipspRunForDay(server, Math.floor(t / 24000)); } catch (e) { console.error('[resource_bed] ' + e); }
            // 今週の依頼・食堂・大きい魚の上乗せは、売れる前の中身と比べて数えるので、ここで数えておく（2026-12-23）
            try { wqShipSnapshot(server); } catch (e) { console.error('[resource_bed] 依頼の集計の準備に失敗: ' + e); }
            try { fszShipSnapshot(server); } catch (e) { console.error('[resource_bed] 魚の集計の準備に失敗: ' + e); }
            try {
                Java.loadClass('tfar.shippingbin.ShippingBin').onSleep(level, target);
            } catch (e) { console.error('[resource_bed] 出荷箱の出荷に失敗: ' + e); }
        }
        server.runCommandSilent('time set ' + target);
        server.runCommandSilent(
            `tellraw @a [{"text":"【お知らせ】 ","color":"yellow"},{"text":"${playerName}","color":"green"},{"text":" が資源ワールドで眠ったため、朝になりました。","color":"white"}]`
        );
    });
});

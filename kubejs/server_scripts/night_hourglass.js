// ==========================================
// 🌙 宵闇の砂時計（強制的に夜にするアイテム）
// ==========================================
// ・右クリックで、メインワールド・資源ワールドを含むすべてのワールドを夜にする
//   （オーバーワールド以外のディメンションは時刻を共有しているので、時刻を変えれば全部が夜になる）
// ・使ってから NIGHT_LOCK_MS の間は、ベッド・寝袋で眠れない（＝朝にできない）
//   資源ワールドの「寝ると朝になる」仕組み（resource_bed.js）も止める
// ・効果中は重ねて使えない（アイテムは消費されない）
// ・ロックの期限はサーバーに保存するので、再起動をはさんでも続く
// ==========================================
const NIGHT_ITEM = pkData('server/night_hourglass', 'NIGHT_ITEM');
const NIGHT_LOCK_MS = pkData('server/night_hourglass', 'NIGHT_LOCK_MS');   // 朝にできない時間（2分）
const NIGHT_TIME = pkData('server/night_hourglass', 'NIGHT_TIME');              // 夜の時刻（13000=日没直後 / 14000=夜 / 18000=真夜中）
const NIGHT_LOCK_KEY = 'kjs_night_lock_until';

// 夜のロック中なら残りミリ秒、そうでなければ 0
function kjsNightLockRemaining(server) {
    try {
        let until = server.persistentData.getLong(NIGHT_LOCK_KEY);
        let left = until - Date.now();
        return left > 0 ? left : 0;
    } catch (e) {
        return 0;
    }
}

function kjsNightLockMessage(server) {
    let sec = Math.ceil(kjsNightLockRemaining(server) / 1000);
    return `§5【宵闇】 §f宵闇の砂時計の力で、今は眠れない…（あと${sec}秒）`;
}

ItemEvents.rightClicked(NIGHT_ITEM, event => {
    if (String(event.hand) !== 'MAIN_HAND') return;
    const player = event.player;
    const server = event.server;

    if (kjsNightLockRemaining(server) > 0) {
        player.tell(Text.of(`【宵闇の砂時計】 まだ前の夜の効果が続いている…（あと${Math.ceil(kjsNightLockRemaining(server) / 1000)}秒）`).gray());
        return;
    }

    // 今日の夜（すでに夜が過ぎかけていれば次の夜）に合わせる。日数はそのまま
    let now = server.overworld().getDayTime();
    let day = now - (now % 24000);
    let target = day + NIGHT_TIME;
    if (now % 24000 >= 22000) target += 24000;
    server.runCommandSilent(`time set ${target}`);

    server.persistentData.putLong(NIGHT_LOCK_KEY, Date.now() + NIGHT_LOCK_MS);
    event.item.shrink(1);

    broadcastAnnouncement(server, null, `【🌙宵闇】 ${player.username} が宵闇の砂時計を使った！ 世界が夜に包まれる…（2分間は眠って朝にできません）`);
    server.runCommandSilent('execute as @a at @s run playsound minecraft:block.bell.resonate master @s ~ ~ ~ 1 0.6');
    server.runCommandSilent('execute as @a at @s run playsound minecraft:ambient.cave master @s ~ ~ ~ 1 1');
    event.cancel();
});

// ベッド・寝袋で眠ろうとしたとき（Comforts の寝袋もここを通る）
NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.CanPlayerSleepEvent', event => {
    try {
        let player = event.getEntity();
        let server = player.getServer();
        if (!server || kjsNightLockRemaining(server) <= 0) return;
        let BedSleepingProblem = Java.loadClass('net.minecraft.world.entity.player.Player$BedSleepingProblem');
        event.setProblem(BedSleepingProblem.OTHER_PROBLEM);
        player.tell(kjsNightLockMessage(server));
    } catch (e) {
        console.error('[night_hourglass] ' + e);
    }
});

// 砂時計を使う前から眠っていた人も起こす
NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.CanContinueSleepingEvent', event => {
    try {
        let player = event.getEntity();
        let server = player.getServer();
        if (!server || kjsNightLockRemaining(server) <= 0) return;
        event.setContinueSleeping(false);
    } catch (e) {
        console.error('[night_hourglass] ' + e);
    }
});

// 念のため：眠り終わって朝にする処理が走っても、ロック中は時刻を進めない
NativeEvents.onEvent('net.neoforged.neoforge.event.level.SleepFinishedTimeEvent', event => {
    try {
        let level = event.getLevel();
        let server = level.getServer();
        if (!server || kjsNightLockRemaining(server) <= 0) return;
        event.setTimeAddition(level.getDayTime());
    } catch (e) {
        console.error('[night_hourglass] ' + e);
    }
});

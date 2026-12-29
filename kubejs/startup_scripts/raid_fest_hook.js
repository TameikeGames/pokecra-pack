// ==========================================
// ⭐ レイドが終わった時の合図：Pixelmon のイベントにつなぐ所（2026-12-24）
// raid_stars_hook.js と同じ形。中身は server_scripts/raid_fest.js が global.pkRaidFest に入れる（/reload でそちらだけ入れ替わる）
// ※ここを server_scripts に書くと、/reload のたびに二重につながるので、必ず startup に置く
// ==========================================
if (!global.pkRaidFest) global.pkRaidFest = { end: null }
if (!global.pkRaidFestHooked) {
    try {
        let Pixelmon = Java.loadClass('com.pixelmonmod.pixelmon.Pixelmon')
        let End = Java.loadClass('com.pixelmonmod.pixelmon.api.events.raids.EndRaidEvent')
        let EventPriority = Java.loadClass('net.neoforged.bus.api.EventPriority')
        Pixelmon.EVENT_BUS.addListener(EventPriority.LOWEST, false, End, ev => {
            try { if (global.pkRaidFest.end) global.pkRaidFest.end(ev) } catch (e) { console.error('[raid_fest] お祝いに失敗: ' + e) }
        })
        global.pkRaidFestHooked = true
        console.info('[raid_fest] Pixelmon のレイドの終わりにつないだ')
    } catch (e) { console.error('[raid_fest] つなぐのに失敗: ' + e) }
}

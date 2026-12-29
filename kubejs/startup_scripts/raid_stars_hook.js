// ==========================================
// ⭐ レイドの☆の出やすさ：Pixelmon のイベントにつなぐ所（2026-12-23）
// catch_rate_hook.js と同じ形。中身は server_scripts/raid_stars.js が global.pkRaidStars に入れる（/reload でそちらだけ入れ替わる）
// ※ここを server_scripts に書くと、/reload のたびに二重につながるので、必ず startup に置く
// ==========================================
if (!global.pkRaidStars) global.pkRaidStars = { select: null, choose: null }
if (!global.pkRaidStarsHooked) {
    try {
        let Pixelmon = Java.loadClass('com.pixelmonmod.pixelmon.Pixelmon')
        let Select = Java.loadClass('com.pixelmonmod.pixelmon.api.events.raids.RandomizeRaidEvent$SelectSpawnsEvent')
        let Choose = Java.loadClass('com.pixelmonmod.pixelmon.api.events.raids.RandomizeRaidEvent$ChooseStarLevel')
        let EventPriority = Java.loadClass('net.neoforged.bus.api.EventPriority')
        Pixelmon.EVENT_BUS.addListener(EventPriority.NORMAL, false, Select, ev => {
            try { if (global.pkRaidStars.select) global.pkRaidStars.select(ev) } catch (e) { console.error('[raid_stars] 候補の選び直しに失敗: ' + e) }
        })
        Pixelmon.EVENT_BUS.addListener(EventPriority.NORMAL, false, Choose, ev => {
            try { if (global.pkRaidStars.choose) global.pkRaidStars.choose(ev) } catch (e) { console.error('[raid_stars] ☆の決定に失敗: ' + e) }
        })
        global.pkRaidStarsHooked = true
        console.info('[raid_stars] Pixelmon のレイドの抽選につないだ')
    } catch (e) { console.error('[raid_stars] つなぐのに失敗: ' + e) }
}

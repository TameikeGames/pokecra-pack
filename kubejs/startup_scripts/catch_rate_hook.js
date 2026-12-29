// ==========================================
// 🎯 捕獲率の調整：Pixelmon のイベントにつなぐ所（2026-12-08）
// Pixelmon のイベントは NeoForge とは別の窓口（Pixelmon.EVENT_BUS）に流れるので、ここで1回だけつなぐ。
// 中身（倍率など）は server_scripts/catch_rate.js が global.pkCatch.fn に入れる。/reload でそちらだけ入れ替わる。
// （server_scripts からは global.xxx = … と直接は書けないので、ここで入れ物 global.pkCatch を作っておく）
// ※ここを server_scripts に書くと、/reload のたびに二重・三重につながって倍率が何回も掛かるので、必ず startup に置く
// ==========================================
if (!global.pkCatch) global.pkCatch = { fn: null }
if (!global.pkCatchHooked) {
    try {
        let Pixelmon = Java.loadClass('com.pixelmonmod.pixelmon.Pixelmon')
        let StartCapture = Java.loadClass('com.pixelmonmod.pixelmon.api.events.CaptureEvent$StartCapture')
        let EventPriority = Java.loadClass('net.neoforged.bus.api.EventPriority')
        Pixelmon.EVENT_BUS.addListener(EventPriority.NORMAL, false, StartCapture, ev => {
            try { if (global.pkCatch.fn) global.pkCatch.fn(ev) } catch (e) { console.error('[catch_rate] ' + e) }
        })
        global.pkCatchHooked = true
        console.info('[catch_rate] Pixelmon の捕獲イベントにつないだ')
    } catch (e) { console.error('[catch_rate] つなぐのに失敗: ' + e) }
}
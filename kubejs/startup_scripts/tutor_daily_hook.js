// ==========================================
// 📚 わざ教えNPCの日替わり：Pixelmon のイベントにつなぐ所（2026-12-13）
// わざ教えNPCが「教えられるわざの一覧」を集めた直後のイベント（NPCTutorEvent$CollectLearnableMoves$Pre）に1回だけつなぐ。
// 中身（日替わりの6つを選ぶ処理）は server_scripts/tutor_daily.js が global.pkTutor.fn に入れる。/reload でそちらだけ入れ替わる。
// ※ここを server_scripts に書くと /reload のたびに二重につながるので、必ず startup に置く（catch_rate_hook.js と同じやり方）
// ==========================================
if (!global.pkTutor) global.pkTutor = { fn: null }
if (!global.pkTutorHooked) {
    try {
        let Pixelmon = Java.loadClass('com.pixelmonmod.pixelmon.Pixelmon')
        let TutorPre = Java.loadClass('com.pixelmonmod.pixelmon.api.events.npc.NPCTutorEvent$CollectLearnableMoves$Pre')
        let EventPriority = Java.loadClass('net.neoforged.bus.api.EventPriority')
        Pixelmon.EVENT_BUS.addListener(EventPriority.NORMAL, false, TutorPre, ev => {
            try { if (global.pkTutor.fn) global.pkTutor.fn(ev) } catch (e) { console.error('[tutor_daily] ' + e) }
        })
        global.pkTutorHooked = true
        console.info('[tutor_daily] わざ教えNPCのイベントにつないだ')
    } catch (e) { console.error('[tutor_daily] つなぐのに失敗: ' + e) }
}

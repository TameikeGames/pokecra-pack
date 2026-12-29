// ==========================================
// 🎯 ポケモンの捕獲率を下げる（2026-12-08）
// ボールを投げて捕獲の計算が始まる直前に、ボールの補正に倍率を掛ける（計算式の中で「捕まえやすさ × 倍率」になる）。
// 数字は kubejs/config/pokecra/server/catch_rate.json（書き換えて /reload）
//   ・レイドのあとの捕獲は別のイベント（StartRaidCapture）なので、raid が false なら触らない
//   ・マスターボールなど、補正がとても大きい「必ず捕まるボール」には掛けない
// イベントにつなぐ所は startup_scripts/catch_rate_hook.js
// ==========================================
const CATCH = pkData('server/catch_rate', 'CATCH')
const CATCH_RaidEvent = Java.loadClass('com.pixelmonmod.pixelmon.api.events.CaptureEvent$StartRaidCapture')

global.pkCatch.fn = ev => {
    if (!CATCH.enabled) return
    let mult = Number(CATCH.mult)
    if (!(mult > 0) || mult === 1) return
    let isRaid = ev instanceof CATCH_RaidEvent
    if (isRaid && !CATCH.raid) return
    // skipDims のディメンション（ポケクラダンジョン）の中はもとの捕獲率（2026-12-11）
    let dim = ''
    try { dim = String(ev.getPlayer().level.dimension) } catch (e) { }
    if (dim.indexOf(':') < 0) { try { dim = String(ev.getPlayer().level().dimension().location()) } catch (e) { } }
    if ((CATCH.skipDims || []).indexOf(dim) >= 0) return
    let values = ev.getCaptureValues()
    let bonus = Number(values.getBallBonus())
    // クイックボール（2026-12-12）：
    //   ・伝説・幻・ウルトラビースト・パラドックス・600族には効かない（補正を0にして絶対に捕まらない）
    //   ・戦闘の最初のターンの補正（もとは5倍）を openingBonus に弱める
    try {
        let Q = CATCH.quickBall
        if (Q && Q.enabled && String(ev.getPokeBall().getName()) === 'quick_ball') {
            let pk = ev.getPokemon()
            let sp = ''
            try { sp = String(pk.getSpecies().getName()).toLowerCase() } catch (e1) { }
            let blocked = (Q.blockLegendary && (pk.isLegendary() || pk.isMythical() || pk.isUltraBeast() || pk.isParadox())) ||
                (Q.blockPseudo && (Q.pseudo || []).indexOf(sp) >= 0)
            if (blocked) {
                values.setBallBonus(0)
                if (values.disableCritical) values.disableCritical()
                try { ev.getPlayer().tell('§c[クイックボール] この相手には、クイックボールは効かない…！') } catch (e2) { }
                if (CATCH.debug) console.info('[catch_rate] クイックボールを無効にした: ' + sp)
                return
            }
            if (bonus > Number(Q.openingBonus)) bonus = Number(Q.openingBonus)
            values.setBallBonus(bonus)
        }
    } catch (eq) { console.error('[catch_rate] クイックボールの処理に失敗: ' + eq) }
    if (bonus >= Number(CATCH.skipBonusAtLeast)) return
    values.setBallBonus(bonus * mult)
    if (CATCH.debug) console.info('[catch_rate] ' + (isRaid ? 'レイド ' : '') + '捕獲率 ' + values.getCatchRate() + '　ボールの補正 ' + bonus + ' → ' + values.getBallBonus())
}
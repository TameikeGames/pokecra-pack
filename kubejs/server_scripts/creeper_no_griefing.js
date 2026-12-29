// ==========================================
// 💥 すべての爆発による地形破壊を完全に無効化する処理
// ==========================================
NativeEvents.onEvent('net.neoforged.neoforge.event.level.ExplosionEvent$Detonate', event => {
    try {
        // 誰の爆発か（クリーパーかTNTか等）の判定を一切行わず、
        // 発生したすべての爆発に対して「破壊される予定のブロックリスト」を空にする。
        // ※これにより、プレイヤーへのダメージやノックバックはそのままに、ブロックの破壊だけを完全に防ぎます。
        event.getAffectedBlocks().clear();
    } catch (err) {
        console.error("【Anti-Grief Error】 " + err);
    }
});
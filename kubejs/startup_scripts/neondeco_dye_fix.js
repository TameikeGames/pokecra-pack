// 2026-12-28 neondeco の不具合の対策
// neondeco は、下の染料を持ってブロックを右クリックすると、相手が何であってもネオンブロックに置き換える
// （モブファームやチェストが中身ごと消える）。ネオンブロックの色替え以外は、右クリックそのものを止める。
// MOD より先に止める必要があるので、startup で優先度 highest にする（サーバーと各プレイヤーの両方で動く）。
// neondeco を更新して直っていたら、このファイルは消してよい。
const PK_NEON_DYES = [
    'minecraft:white_dye', 'minecraft:red_dye', 'minecraft:orange_dye',
    'minecraft:yellow_dye', 'minecraft:light_blue_dye', 'minecraft:magenta_dye'
];

NativeEvents.onEvent('highest', Java.loadClass('net.neoforged.neoforge.event.entity.player.PlayerInteractEvent$RightClickBlock'), event => {
    if (String(event.getHand()) !== 'MAIN_HAND') return;
    let held = String(event.getItemStack().id);
    if (PK_NEON_DYES.indexOf(held) < 0) return;
    let target = String(event.getLevel().getBlock(event.getPos()).id);
    // ネオンブロックそのものは、色を塗り替えられるようにしておく
    if (target.startsWith('neoncraft:') && target.endsWith('_neon_block')) return;
    event.setCanceled(true);
});

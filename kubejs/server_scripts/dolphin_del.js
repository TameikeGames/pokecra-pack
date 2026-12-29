// ==========================================
// 🐬 資源ワールドのイルカ湧き防止
// ==========================================
// 【修正】
// ・spawned（チャンク読み込み時にも発火）+ discard から、
//   新規湧きだけを止める checkSpawn + cancel に変更。
// ・ディメンションIDが「resouce_world」（綴り違い）になっていたため、
//   resource_world / resouce_world のどちらでも効くようにした。
// ==========================================
const KJS_DOLPHIN_BLOCK_DIMS = pkData('server/dolphin_del', 'KJS_DOLPHIN_BLOCK_DIMS');

EntityEvents.checkSpawn(event => {
    if (String(event.entity.type) !== 'minecraft:dolphin') return;
    if (!KJS_DOLPHIN_BLOCK_DIMS.includes(String(event.level.dimension))) return;
    event.cancel();
});

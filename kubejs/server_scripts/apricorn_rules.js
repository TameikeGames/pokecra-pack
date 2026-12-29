// ==========================================
// 🌰 ぼんぐり栽培制限 ＆ 強制設置
// ==========================================
// 【修正】
// ・以前は「生のぼんぐり/焼いたぼんぐりを持って、どのブロックを右クリックしても」キャンセルしていたため、
//   ぼんぐりを手に持ったままチェスト・PC・回復マシン等を開けなかった。
//   → Pixelmon が植えられるブロックの上面をクリックした時だけ止める。
// ・焼いたぼんぐり(cooked_*)は植えられないので対象外にした。
// ==========================================
BlockEvents.rightClicked(event => {
    const item = event.item;
    const block = event.block;
    const player = event.player;

    const itemId = String(item.id);
    if (!itemId.startsWith('pixelmon:') || !itemId.endsWith('_apricorn')) return;
    if (itemId.indexOf('cooked_') >= 0) return;

    // 培養土の上面 → 一瞬だけバニラの土に偽装して Pixelmon に植えさせ、1ティック後に培養土へ戻す
    if (block.id === 'kubejs:apricorn_soil') {
        if (String(event.facing) === 'up') {
            block.set('minecraft:dirt');
            event.server.scheduleInTicks(1, () => {
                block.set('kubejs:apricorn_soil');
            });
        }
        return;
    }

    // Pixelmon が植えられるブロック（jarで確認: 草ブロック・土・土の道・干し草の俵・菌糸）の
    // 上面に植えようとした場合だけブロック
    const plantable = ['minecraft:grass_block', 'minecraft:dirt', 'minecraft:dirt_path', 'minecraft:hay_block', 'minecraft:mycelium'];
    if (String(event.facing) === 'up' && plantable.includes(String(block.id))) {
        event.cancel();
        if (player.tickCount - (player.persistentData.lastApricornError || 0) > 20) {
            player.tell(Text.red('【栽培エラー】 ぼんぐりは「ぼんぐり培養土」の上でしか育ちません！'));
            player.playSound('minecraft:block.note_block.bass');
            player.persistentData.lastApricornError = player.tickCount;
        }
    }
});

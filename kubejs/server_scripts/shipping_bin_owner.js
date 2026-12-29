// ==========================================
// 📦 出荷箱を「開いた人専用」にする（2026-12-02）
// ==========================================
// 出荷箱MOD（Shipping Bin）は、中身を「箱を置いた人」の分として保存する作り。
// そのままだと、他人の置いた箱に入れた物や売り上げが、置いた人の分に混ざってしまう。
// そこで、右クリックで開く直前に、箱の持ち主を開いた人に切り替える。
// → エンダーチェストと同じように、どの出荷箱を開いても自分の中身が出てくる。
//
// 注意：ホッパーなどで自動で入れている箱は、「最後にその箱を開いた人」の中身に入る。
// ==========================================

const SHIPBIN_ID = pkData('server/shipping_bin_owner', 'SHIPBIN_ID');

BlockEvents.rightClicked(SHIPBIN_ID, event => {
    let player = event.player;
    if (!player || player.isSpectator()) return;
    // しゃがみ＋手に物を持っている時は箱が開かないので、持ち主も変えない
    if (player.isShiftKeyDown() && !player.mainHandItem.isEmpty()) return;

    let be = event.block.entity;
    if (!be || typeof be.setOwner !== 'function') return;
    if (String(be.getOwner()) == String(player.uuid)) return;
    be.setOwner(player.uuid);
});

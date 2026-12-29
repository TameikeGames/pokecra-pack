// ==========================================
// 🔫 レーザータグ特設ステージ（Beans' Arcade のレーザータグ用）
// ==========================================
// ・OP が建てたい場所の真ん中に立って /ltstage build（10秒以内にもう一度で実行）
//   → 33×33 の屋内アリーナ、障害物、赤・青の基地パッド、真ん中に操作台を自動で組み立てる
//   ※ 足元を中心に 39×39・高さ10 の範囲を一度まっさらにするので、平らな空き地で使う
// ・操作台はアリーナ半径24（壁の内側がちょうど収まる）・ライフ5・3分 に設定済み
// ・レーザー銃とベストは運営が別に用意する（このスクリプトでは配らない）
// ==========================================

const LT_RADIUS = pkData('server/laser_tag_stage', 'LT_RADIUS');   // 操作台のアリーナ半径（16〜64、8刻み）。壁の角までが入る大きさ
const LT_CONFIRM = {};  // プレイヤー名 → 確認した時刻
pkForgetOnLogout(LT_CONFIRM, false);

// ---- 組み立て ----
function ltBuild(server, player) {
    let dim = String(player.level.dimension);
    let x = Math.floor(player.x), y = Math.floor(player.y), z = Math.floor(player.z);
    let run = c => server.runCommandSilent('execute in ' + dim + ' run ' + c);
    let P = (dx, dy, dz) => (x + dx) + ' ' + (y + dy) + ' ' + (z + dz);
    let F = (x1, y1, z1, x2, y2, z2, b, mode) => run('fill ' + P(x1, y1, z1) + ' ' + P(x2, y2, z2) + ' ' + b + (mode ? ' ' + mode : ''));
    let S = (dx, dy, dz, b) => run('setblock ' + P(dx, dy, dz) + ' ' + b);
    // 壁の1段（四辺）
    let ring = (r, dy, b) => {
        F(-r, dy, -r, r, dy, -r, b); F(-r, dy, r, r, dy, r, b);
        F(-r, dy, -r, -r, dy, r, b); F(r, dy, -r, r, dy, r, b);
    };
    // x と z を反転した4か所に同じ形を置く
    let mirror4 = (x1, y1, z1, x2, y2, z2, b) => {
        [1, -1].forEach(sx => [1, -1].forEach(sz => F(x1 * sx, y1, z1 * sz, x2 * sx, y2, z2 * sz, b)));
    };
    let mirrorX = (x1, y1, z1, x2, y2, z2, b) => { F(x1, y1, z1, x2, y2, z2, b); F(-x1, y1, z1, -x2, y2, z2, b); };

    // 整地と土台
    F(-19, 0, -19, 19, 9, 19, 'minecraft:air');
    F(-19, -1, -19, 19, -1, 19, 'minecraft:smooth_stone');
    // 外壁と天井（黒いガラス。外から観戦できる）
    F(-17, -1, -17, 17, 7, 17, 'minecraft:black_stained_glass', 'hollow');
    ring(17, 0, 'minecraft:black_concrete');
    ring(17, 1, 'minigamesarcade:neon_wall_panel_stripe');
    ring(17, 6, 'minecraft:black_concrete');
    // 床：チェック柄＋ネオンの十字と縁
    F(-16, -1, -16, 16, -1, 16, 'minigamesarcade:checker_tile');
    F(-16, -1, 0, 16, -1, 0, 'minigamesarcade:glow_tile_cyan');
    F(0, -1, -16, 0, -1, 16, 'minigamesarcade:glow_tile_cyan');
    ring(16, -1, 'minigamesarcade:glow_tile_pink');
    // チームの陣地（西が赤・東が青）と基地パッド
    F(-16, -1, -4, -12, -1, 4, 'minecraft:red_concrete');
    F(12, -1, -4, 16, -1, 4, 'minecraft:blue_concrete');
    S(-14, 0, -2, 'minigamesarcade:laser_tag_base[team=red]');
    S(-14, 0, 2, 'minigamesarcade:laser_tag_base[team=red]');
    S(14, 0, -2, 'minigamesarcade:laser_tag_base[team=blue]');
    S(14, 0, 2, 'minigamesarcade:laser_tag_base[team=blue]');
    // 真ん中の操作台（ロビー）
    F(-2, -1, -2, 2, -1, 2, 'minigamesarcade:glow_tile_rainbow');
    S(0, 0, 0, 'minigamesarcade:laser_tag_console[facing=south]{ffa:0b,lives:5,seconds:180,radius:' + LT_RADIUS + '}');
    // 障害物（高さ2。左右・上下対称）
    let C = 'minigamesarcade:neon_wall_panel_grid';
    mirrorX(10, 0, -1, 10, 1, 1, C);          // 基地の前の壁
    mirror4(7, 0, 5, 7, 1, 7, C);             // 中央寄りの縦壁
    mirror4(2, 0, 10, 4, 1, 10, C);           // 入口側・奥側の横壁
    mirror4(5, 0, 13, 5, 2, 13, C);           // 高い柱
    mirror4(12, 0, 9, 13, 0, 9, 'minecraft:black_concrete');   // 低い遮蔽（しゃがんで隠れる）
    mirror4(14, 0, 14, 15, 1, 14, C);         // 四隅のL字
    mirror4(14, 0, 15, 14, 1, 15, C);
    // 天井の明かり
    [-12, -6, 0, 6, 12].forEach(a => [-12, -6, 0, 6, 12].forEach(b => S(a, 7, b, 'minecraft:sea_lantern')));
    // 入口（南側）と看板
    F(-1, 0, 17, 1, 2, 17, 'minecraft:air');
    F(-2, 3, 17, 2, 3, 17, 'minigamesarcade:marquee_block');
    let sign = (dx, l) => S(dx, 0, 18, 'minecraft:oak_sign[rotation=0]{front_text:{messages:[' +
        l.map(t => "'{\"text\":\"" + t + "\",\"color\":\"" + (t == l[0] ? 'gold' : 'black') + "\"}'").join(',') + ']}}');
    sign(-3, ['レーザータグ', '特設ステージ', 'ベストを着て', '銃を持って入場']);
    sign(3, ['遊び方', '操作台でチーム', 'を選んでSTART', '1回メダル1枚']);

    // 本人は入口の外へ
    run('tp ' + player.username + ' ' + (x + 0.5) + ' ' + y + ' ' + (z + 19.5) + ' 180 0');
}

ServerEvents.commandRegistry(event => {
    const Commands = event.commands;
    event.register(
        Commands.literal('ltstage')
            .requires(src => src.hasPermission(2))
            .then(Commands.literal('build').executes(ctx => {
                let p = ctx.source.getPlayer();
                if (!p) return 0;
                let now = Date.now();
                if (!LT_CONFIRM[p.username] || now - LT_CONFIRM[p.username] > 10000) {
                    LT_CONFIRM[p.username] = now;
                    p.tell('§e[レーザータグ] §f足元を中心に 39×39・高さ10 をまっさらにしてステージを建てます');
                    p.tell('§c建物や地形は消えます。§f10秒以内にもう一度 /ltstage build で実行');
                    return 1;
                }
                delete LT_CONFIRM[p.username];
                ltBuild(ctx.source.server, p);
                p.tell('§a[レーザータグ] §fステージを建てました（入口は南側）');
                return 1;
            }))
    );
});

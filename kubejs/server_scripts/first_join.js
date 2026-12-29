PlayerEvents.loggedIn(event => {
    const player = event.player;

    if (!player.tags.contains('first_join')) {
        player.tags.add('first_join');

        // 初期アイテム
        player.give('10x minecraft:bread');
        player.give('5x lightmanscurrency:coin_copper');

        event.server.scheduleInTicks(20, () => {
            // 修正箇所：サーバーの絶対権限を使って、対象プレイヤーにコマンドを実行させる
            event.server.runCommandSilent(`execute as ${player.username} run starter`);
        });
        
        player.tell('§eサーバーへようこそ！初期アイテムを配布しました。');
    }
});

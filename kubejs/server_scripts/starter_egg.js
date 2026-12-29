PlayerEvents.loggedIn(event => {
    const player = event.player;

    // すでにタマゴを受け取っているかチェック
    if (player.tags.contains('received_starter_egg')) {
        return;
    }

    // 御三家のリスト
    const starters = [
        "eevee", "pichu", "cleffa", "igglybuff", 
    "togepi", "tyrogue", "smoochum", "elekid", "magby", 
    "azurill", "wynaut", "budew", "chingling", "bonsly", 
    "mime_jr", "happiny", "munchlax", "riolu", "mantyke", "toxel"
    ];

    // リストからランダムに1匹選ぶ
    const randomStarter = starters[Math.floor(Math.random() * starters.length)];

    // 色違いの確率を設定（1.0 = 100%）
    const shinyChance = 1.0;
    const isShiny = Math.random() < shinyChance;

    // 実行するコマンドを組み立てる
    let command = `/pokegive ${player.username} ${randomStarter} egg`;
    if (isShiny) {
        command = `/pokegive ${player.username} ${randomStarter} shiny egg`;
    }

    // コマンドを裏で実行してタマゴを付与
    event.server.runCommandSilent(command);

    // プレイヤーへのメッセージ
    if (isShiny) {
        player.tell('不思議なポケモンのタマゴを受け取った！...なんだか特別なオーラを感じる！');
    } else {
        player.tell('不思議なポケモンのタマゴを受け取った！何が生まれるかお楽しみ！');
    }

    // 次回ログイン時に再び貰えないようにタグを付与
    player.tags.add('received_starter_egg');
});

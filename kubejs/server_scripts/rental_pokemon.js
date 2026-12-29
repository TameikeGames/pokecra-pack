// 1.21.1 NeoForge KubeJS: レンタルポケモンガチャ（完全ランダム・色違い確定・超安全版）
ServerEvents.commandRegistry(event => {
    const { commands: Commands, arguments: Arguments } = event

    // 🚫 伝説・幻・UB・パラドックスなどの「図鑑番号」ブラックリスト
    const bannedDexNums = [
        144, 145, 146, 150, 151, // 1世代
        243, 244, 245, 249, 250, 251, // 2世代
        377, 378, 379, 380, 381, 382, 383, 384, 385, 386, // 3世代
        480, 481, 482, 483, 484, 485, 486, 487, 488, 489, 490, 491, 492, 493, // 4世代
        494, 638, 639, 640, 641, 642, 643, 644, 645, 646, 647, 648, 649, // 5世代
        716, 717, 718, 719, 720, 721, // 6世代
        772, 773, 785, 786, 787, 788, 789, 790, 791, 792, 793, 794, 795, 796, 797, 798, 799, 800, 801, 802, 803, 804, 805, 806, 807, 808, 809, // 7世代
        888, 889, 890, 891, 892, 893, 894, 895, 896, 897, 898, 905, // 8世代
        984, 985, 986, 987, 988, 989, 990, 991, 992, 993, 994, 995, 1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008, 1009, 1010, 1014, 1015, 1016, 1017, 1020, 1021, 1022, 1023, 1024, 1025 // 9世代
    ];

    // 1〜1025の中で、ブラックリストに含まれない番号の配列を作成
    const validDexNums = [];
    for (let i = 1; i <= 1025; i++) {
        if (!bannedDexNums.includes(i)) {
            validDexNums.push(i);
        }
    }

    event.register(
        Commands.literal('gacha_rental')
            .requires(src => src.hasPermission(2))
            .then(
                Commands.argument('target', Arguments.PLAYER.create(event))
                    .executes(ctx => {
                        let player = Arguments.PLAYER.getResult(ctx, 'target')
                        let server = ctx.source.server
                        
                        // @pなどのコマンドブロックからの実行でもエラーが出ない確実なプレイヤー名取得
                        let playerName = player.getName().getString()

                        // ランダムな図鑑番号を1つ選ぶ
                        let randomIndex = Math.floor(Math.random() * validDexNums.length)
                        let randomDex = validDexNums[randomIndex]

                        // 図鑑番号で直接give (確実に色違い＆Lv50が適用される)
                        server.runCommandSilent(`pokegive ${playerName} ${randomDex} shiny lvl:50`)
                        
                        server.runCommandSilent(`tellraw ${playerName} [{"text":"[レンタルガチャ] ","color":"green"},{"text":"全国図鑑No.${randomDex} のポケモン (Lv50・色違い) を受け取りました！手持ちやPCを確認してください！","color":"yellow"}]`)

                        return 1
                    })
            )
    )
})
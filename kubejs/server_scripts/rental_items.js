// 1.21.1 NeoForge KubeJS: 対戦用もちものガチャ（2個配布）
ServerEvents.commandRegistry(event => {
    const { commands: Commands, arguments: Arguments } = event

    // 厳選した対戦用アイテムのIDリスト
    const battleItems = [
        'pixelmon:focus_sash',      // きあいのタスキ
        'pixelmon:assault_vest',    // とつげきチョッキ
        'pixelmon:life_orb',        // いのちのたま
        'pixelmon:choice_band',     // こだわりハチマキ
        'pixelmon:choice_specs',    // こだわりメガネ
        'pixelmon:choice_scarf',    // こだわりスカーフ
        'pixelmon:leftovers',       // たべのこし
        'pixelmon:rocky_helmet',    // ゴツゴツメット
        'pixelmon:heavy_duty_boots',// あつぞこブーツ
        'pixelmon:covert_cloak',    // おんみつマント
        'pixelmon:clear_amulet',    // クリアチャーム
        'pixelmon:air_balloon',     // ふうせん
        'pixelmon:expert_belt',     // たつじんのおび
        'pixelmon:eviolite',        // しんかのきせき
        'pixelmon:weakness_policy', // じゃくてんほけん
        'pixelmon:loaded_dice',     // いかさまダイス
        'pixelmon:sitrus_berry',    // オボンのみ
        'pixelmon:lum_berry',       // ラムのみ
        'pixelmon:booster_energy',  // ブーストエナジー
        'pixelmon:red_card'         // レッドカード
    ]

    event.register(
        Commands.literal('gacha_items')
            .requires(src => src.hasPermission(2))
            .then(
                Commands.argument('target', Arguments.PLAYER.create(event))
                    .executes(ctx => {
                        let player = Arguments.PLAYER.getResult(ctx, 'target')
                        let server = ctx.source.server

                        // 重複しないように2個選出
                        let shuffled = battleItems.slice().sort(() => 0.5 - Math.random())
                        let item1 = shuffled[0]
                        let item2 = shuffled[1]

                        // アイテムを付与
                        server.runCommandSilent(`give ${player.username} ${item1} 1`)
                        server.runCommandSilent(`give ${player.username} ${item2} 1`)

                        player.tell(`§6[もちものガチャ] §b対戦用もちものを2つ受け取りました！`)

                        return 1
                    })
            )
    )
})

// ==========================================
// 🎟️ ガチャチケット ＆ 📡 通信機 ＆ 💎 追加アイテムの登録
// ==========================================
StartupEvents.registry('item', event => {
    // 家具チケット
    event.create('furniture_ticket')
        .displayName('家具チケット')
        .glow(true)
        .maxStackSize(64)
        .tooltip('§7右クリックでTanuki Decorの家具をランダムに入手')
        .tooltip('§e★ 15%の確率で当たり！同じチケットがもう1枚もらえる');

    // 武器チケット
    event.create('weapon_ticket')
        .displayName('武器チケット')
        .glow(true)
        .maxStackSize(64)
        .tooltip('§7右クリックでSimply Swordsの武器をランダムに入手')
        .tooltip('§e★ 15%の確率で当たり！同じチケットがもう1枚もらえる');

    // 装飾品チケット
    event.create('cosmetic_ticket')
        .displayName('装飾品チケット')
        .glow(true)
        .maxStackSize(64)
        .tooltip('§7右クリックで帽子袋や装飾品をランダムに入手')
        .tooltip('§e★ 15%の確率で当たり！同じチケットがもう1枚もらえる');

    // モブファームチケット
    event.create('mobfarm_ticket')
        .displayName('モブファームチケット')
        .glow(true)
        .maxStackSize(64)
        .tooltip('§7右クリックでアップグレードまたはファーム本体を入手')
        .tooltip('§e★ 15%の確率で当たり！同じチケットがもう1枚もらえる');

    // ふしぎな通信機
    event.create('ir_port')
        .displayName('ふしぎな通信機')
        .glow(true)
        .maxStackSize(1)
        .tooltip('§7手に持ってプレイヤーを右クリックで')
        .tooltip('§7「ふしぎなおくりもの」通信！')
        .tooltip('§e※通信は1日1回まで(０時更新)！');

    // 夢のカケラ
    event.create('dream_shard')
        .displayName('夢のカケラ')
        .rarity('epic')
        .glow(true)
        .tooltip('§7世界中に散らばる幻のカケラ。')
        .tooltip('§7たくさん集めると良いことがあるらしい...');

    // ポケソウル
    event.create('poke_soul')
        .displayName('ポケソウル')
        .rarity('epic')
        .glow(true)
        .tooltip('§bポケモンバトルの果てに得られる魂。')
        .tooltip('§7集めると特別なポケモンを呼び出せるらしい...');

    // 📜 二つ名の書（ここに追加しました！）
    event.create('title_scroll')
         .displayName('二つ名の書')
         .texture('kubejs:item/title_scroll') // 専用の巻物テクスチャ（以前はクリーパーの旗模様を流用）
         .glow(true) // エンチャントのキラキラエフェクトを付与
         .maxStackSize(1)
         .tooltip('§7右クリック: 称号のメニューを開く（分類・レア度でえらべる）')
         .tooltip('§7スニーク + 右クリック: 称号を外す');
});

// ==========================================
// 🌱 ぼんぐり培養土ブロックの追加
// ==========================================
StartupEvents.registry('block', event => {
    event.create('apricorn_soil')
        .displayName('ぼんぐり培養土')
        .hardness(0.5)            // 壊しやすさ
        .resistance(0.5)          // 爆破耐性
        .soundType('gravel')      // 踏んだり壊した時の音（土・砂利系）
        .tagBlock('minecraft:mineable/shovel') // シャベルで早く掘れるようにする
        .tagBlock('minecraft:dirt')            // 💡超重要：Pixelmonに「これは土だよ」と認識させる
        .texture('kubejs:block/apricorn_soil'); // テクスチャの指定（1.21.1対応）
}); // ⬅️ ここが消えていたためエラーになっていました
// ==========================================
// 🚫 新しく入れた mod の「ドロップ・宝箱・村人」への影響を止める
// ==========================================
// ・Gambling Items：バニラの敵モブがケースの鍵を落とさないようにする
// ・Mine-Pop：ダンジョン・廃坑・難破船・村の家の宝箱にミステリーボックスを入れない
// ・Beans' Arcade：村・古代都市の宝箱にゴールデン筐体、ダンジョン等に音楽ディスクを入れない
// ・Beans' Arcade／MineVegas：村人が「ゲームセンターの店主」「ディーラー」に転職しないようにする
//
// あわせて kubejs/data で次も止めている
// ・Kirri's Casino の構造物「廃カジノ」（data/kirriscasino/tags/worldgen/biome/has_structure/abandoned_casino.json）
// ・Beans' Arcade の村のゲームセンター（data/minigamesarcade/worldgen/template_pool/village/）
// ==========================================

LootJS.modifiers(event => {
    // ケースの鍵（モブのドロップ）
    event.addTableModifier(/^minecraft:entities\/.*/)
        .removeLoot([
            'gamblingitems:key_common', 'gamblingitems:key_uncommon', 'gamblingitems:key_rare',
            'gamblingitems:key_epic', 'gamblingitems:key_legendary', 'gamblingitems:key_mythic'
        ]);

    // 宝箱に入るもの（バニラの宝箱だけを対象。ブロックを壊したときのドロップには触らない）
    event.addTableModifier(/^minecraft:chests\/.*/)
        .removeLoot([
            'minepop:minecraft_mystery_box', 'minepop:naruto_mystery_box', 'minepop:youtubers_mystery_box',
            'minepop:demon_slayer_mystery_box', 'minepop:dc_mystery_box', 'minepop:marvel_mystery_box',
            'minepop:dragon_ball_mystery_box', 'minepop:star_wars_mystery_box', 'minepop:attack_on_titan_mystery_box',
            'minepop:one_piece_mystery_box', 'minepop:sword_art_online_mystery_box',
            'minigamesarcade:golden_arcade_cabinet',
            '#minigamesarcade:arcade_music_discs'
        ]);
});

// 村人がこの作業台で転職しないようにする（作業台ブロック自体は置ける・遊べる）
ServerEvents.tags('point_of_interest_type', event => {
    event.remove('minecraft:acquirable_job_site', [
        'minigamesarcade:arcade_owner',
        'roulettecasino:dealer_station'
    ]);
});

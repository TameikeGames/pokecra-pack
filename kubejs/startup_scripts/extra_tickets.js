// ==========================================
// 🎟️ 追加チケット ＆ 🏷️ 称号引換券
// ==========================================
StartupEvents.registry('item', event => {
    // 上武器チケット（鉄の武器は出ない。伝説の武器が現実的に狙える）
    event.create('premium_weapon_ticket')
        .displayName('上武器チケット')
        .rarity('epic')
        .glow(true)
        .maxStackSize(64)
        .tooltip('§7右クリックでSimply Swordsの武器をランダムに入手')
        .tooltip('§d鉄の武器は出ない！伝説の武器の確率アップ')
        .tooltip('§e★ 15%の確率で当たり！同じチケットがもう1枚もらえる');

    // 人形チケット（MinePOP! / Plushies / POP!Plushies のぬいぐるみ・人形。10%で2個）
    event.create('doll_ticket')
        .displayName('人形チケット')
        .rarity('uncommon')
        .maxStackSize(64)
        .tooltip('§7右クリックでぬいぐるみ・人形をランダムに入手')
        .tooltip('§e★ 15%の確率で当たり！同じチケットがもう1枚もらえる');

    // パラドックス引換券（パラドックスポケモンだけが出る。～券なので2個にはならない）
    event.create('paradox_voucher')
        .displayName('パラドックス引換券')
        .rarity('epic')
        .glow(true)
        .maxStackSize(16)
        .tooltip('§7右クリックでパラドックスポケモン(Lv50)をランダムに入手')
        .tooltip('§65%の確率で伝説のコライドンかミライドン！');

    // 色違いポケモンチケット
    event.create('shiny_pokemon_ticket')
        .displayName('色違いポケモン引換券')
        .rarity('epic')
        .glow(true)
        .maxStackSize(64)
        .tooltip('§7右クリックで色違いのポケモン(Lv5)をランダムに入手')
        .tooltip('§8※伝説・幻・準伝説・パラドックス等は出ない');

    // モブファームチケットを「本体」と「アップグレード」に分割（旧 mobfarm_ticket もそのまま使える）
    event.create('mobfarm_base_ticket')
        .displayName('モブファーム本体チケット')
        .texture('kubejs:item/mobfarm_ticket')
        .rarity('rare')
        .glow(true)
        .maxStackSize(64)
        .tooltip('§7右クリックでモブファームの本体をランダムに入手')
        .tooltip('§e★ 15%の確率で当たり！同じチケットがもう1枚もらえる');

    event.create('mobfarm_upgrade_ticket')
        .displayName('モブファーム強化チケット')
        .rarity('rare')
        .glow(true)
        .maxStackSize(64)
        .tooltip('§7右クリックでモブファームのアップグレードをランダムに入手')
        .tooltip('§e★ 15%の確率で当たり！同じチケットがもう1枚もらえる');

    // ボールチケット（右クリックでボールが1個出る。server_scripts/ball_ticket.js。2026-12-12）
    event.create('ball_ticket')
        .displayName('ボールチケット')
        .rarity('common')
        .maxStackSize(64)
        .tooltip('§7右クリックでボールが1個ランダムに出る（しゃがんで右クリックで、持っている分をまとめて開ける）')
        .tooltip('§e★ 0.5%の確率でマスターボール！')
        .tooltip('§e★ 15%の確率で当たり！同じチケットがもう1枚もらえる')
        .tooltip('§8いらない分は出荷箱で鉄コイン1枚になる');
    // 捕獲カードパック（右クリックで開封の演出のあと、捕獲カードが出る。server_scripts/card_packs.js）
    // 絵は tools\gen_card_pack_textures.ps1 で作る。ランクの割合を変えたら、下のtooltipも直す（card_packs.json の pools と同じ数字）
    event.create('card_pack_uncommon')
        .displayName('ノーマル捕獲カードパック')
        .texture('kubejs:item/card_pack_uncommon')
        .rarity('uncommon')
        .maxStackSize(64)
        .tooltip('§7右クリックで開封！ 捕獲カードが出る')
        .tooltip('§7基本1枚。15%でもう1枚、さらに15%でもう1枚…最大5枚')
        .tooltip('§8中身：動物40%・ふつうの敵50%・強めの敵10%');
    event.create('card_pack_rare')
        .displayName('レア捕獲カードパック')
        .texture('kubejs:item/card_pack_rare')
        .rarity('rare')
        .glow(true)
        .maxStackSize(64)
        .tooltip('§7右クリックで開封！ 捕獲カードが出る')
        .tooltip('§7基本1枚。15%でもう1枚、さらに15%でもう1枚…最大5枚')
        .tooltip('§9中身：ふつうの敵25%・強めの敵74.5%')
        .tooltip('§6★ 0.5%で激レアのカード！（出たら全員にお知らせ）');
    event.create('card_pack_legend')
        .displayName('レジェンダリー捕獲カードパック')
        .texture('kubejs:item/card_pack_legend')
        .rarity('epic')
        .glow(true)
        .maxStackSize(64)
        .tooltip('§7右クリックで開封！ 捕獲カードが出る')
        .tooltip('§7基本1枚。15%でもう1枚、さらに15%でもう1枚…最大5枚')
        .tooltip('§d中身：強めの敵85%・激レア15%')
        .tooltip('§6★ 15%で激レアのカード！（出たら全員にお知らせ）')
        .tooltip('§8ぬしと、レジェンダリーのエリートモブからだけ手に入る');
    // モブの結晶（2026-12-20）。最高ティア（T3）のモブファームから、まれに出る（config/easy_mob_farm/mob_farm_bonus.cfg）。
    // 結晶の交換所で景品と交換する。出荷・分解ではお金にならない。絵は tools/gen_t3_trophy.py
    event.create('t3_mob_crystal')
        .displayName('モブの結晶')
        .texture('kubejs:item/t3_mob_crystal')
        .rarity('rare')
        .glow(true)
        .maxStackSize(64)
        .tooltip('§7最高ティアのモブファームから、まれに出る結晶')
        .tooltip('§7/kesshou（結晶の交換所）で、券や限定品と交換できる')
        .tooltip('§8出荷箱では売れない');
    // 絆コイン（ふしぎなおくりもので必ずもらえる。ショップで景品と交換）
    event.create('bond_coin')
        .displayName('絆コイン')
        .rarity('uncommon')
        .maxStackSize(64)
        .tooltip('§dふしぎなおくりもの で通信するたびにもらえるコイン')
        .tooltip('§7絆コインの景品交換所で、称号・トロフィー・チケットと交換できる');

    // 宵闇の砂時計（すべてのワールドを夜にして、2分間は眠って朝にできなくする）
    event.create('night_hourglass')
        .displayName('宵闇の砂時計')
        .rarity('epic')
        .glow(true)
        .maxStackSize(16)
        .tooltip('§7右クリックで すべてのワールドを夜にする')
        .tooltip('§c使うと2分間、ベッドや寝袋で朝にできなくなる')
        .tooltip('§8※効果中は重ねて使えない');

    // 称号引換券（ID末尾 → 称号）。server_scripts/casino_titles.js の TITLE_VOUCHERS と合わせること
    const vouchers = [
        ['regular', 'カジノ常連', 'common'],
        ['vip', 'VIP会員', 'uncommon'],
        ['gold', 'ゴールド会員', 'rare'],
        ['emperor', 'カジノの帝王', 'epic'],
        ['dig', '虹晶の発掘者', 'epic'],   // 採掘場のレア4から出る
        // ポケクラダンジョンの闇商人で買える（2026-12-11）
        ['dungeon_1', '闇市の常連', 'uncommon'],
        ['dungeon_2', '迷宮の影', 'rare'],
        ['dungeon_3', 'ダンジョン成金', 'epic'],
        // 絆コインの景品交換所で手に入る
        ['bond_1', 'なかよしトレーナー', 'common'],
        ['bond_2', '絆を結ぶ者', 'uncommon'],
        ['bond_3', 'みんなの友達', 'rare'],
        ['bond_4', '心の架け橋', 'epic'],
        ['bond_5', '永遠の絆', 'epic'],
        // 未鑑定の遺物の鑑定で手に入る
        ['relic_1', '土まみれのロマン', 'uncommon'],
        ['relic_2', '遺跡荒らし', 'rare'],
        ['relic_3', '考古学者', 'epic'],
        // 未鑑定の秘宝の鑑定で手に入る
        ['treasure_1', '秘宝の主', 'epic'],
        ['treasure_2', '深淵に選ばれし者', 'epic']   // 称号のレア度はレジェンド（アイテムのレア度に legendary はないので epic）
    ];
    vouchers.forEach(v => {
        let where = '§8カジノの景品交換所で手に入る';
        if (v[0].indexOf('relic_') === 0) where = '§8未鑑定の遺物の鑑定で見つかる';
        if (v[0].indexOf('treasure_') === 0) where = '§d未鑑定の秘宝の鑑定で見つかる';
        if (v[0] === 'dig') where = '§8採掘場の虹晶（レア4）から見つかる';
        if (v[0].indexOf('bond_') === 0) where = '§d絆コインの景品交換所で手に入る';
        event.create('title_voucher_' + v[0])
            .displayName('称号引換券「' + v[1] + '」')
            .texture('kubejs:item/title_voucher')
            .rarity(v[2])
            .maxStackSize(16)
            .tooltip('§7右クリックで称号 §6[' + v[1] + ']§7 を獲得')
            .tooltip(where);
    });
});

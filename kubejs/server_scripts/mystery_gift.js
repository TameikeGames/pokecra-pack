// ==========================================
// 🎁 ふしぎなおくりもの 通信システム
// Pixelmon 9.4.1 / Minecraft 1.21.1 / NeoForge / KubeJS 7.x 安全化版
// ==========================================
//
// 方針:
// - event.hand の文字列比較を廃止（1.21.xで型差が出ても止まりにくくする）
// - player.online を使わず、UUIDからServerPlayerを再取得
// - 日付は java.time で Asia/Tokyo 固定
// - 景品IDは Item.of() を try/catch し、無効IDでスクリプト全体を落とさない
// - 通信リクエストには30秒の期限を設定
// - 通信中は一時ロックし、3秒間の二重成立を防止
// - 景品付与成功後に「本日受取済み」を記録
// - /resetgift は getAllKeys().toArray() を使いRhinoで安全側に
//
// ==========================================

const LocalDate = Java.loadClass('java.time.LocalDate');
const ZoneId = Java.loadClass('java.time.ZoneId');

const IR_ITEM = pkData('server/mystery_gift', 'IR_ITEM');
const BOND_COIN = pkData('server/mystery_gift', 'BOND_COIN');
const BOND_COIN_PER_GIFT = pkData('server/mystery_gift', 'BOND_COIN_PER_GIFT');      // 通信するたびに必ずもらえる絆コイン
const BOND_COIN_NEW_PARTNER = pkData('server/mystery_gift', 'BOND_COIN_NEW_PARTNER');   // はじめて通信する相手ならさらに追加
const REQUEST_TTL_MS = pkData('server/mystery_gift', 'REQUEST_TTL_MS');
const EXCHANGE_LOCK_MS = pkData('server/mystery_gift', 'EXCHANGE_LOCK_MS');

// ------------------------------------------
// 共通関数
// ------------------------------------------

function getTokyoDate() {
    return String(LocalDate.now(ZoneId.of('Asia/Tokyo')));
}

function getPlayerName(player) {
    try {
        return String(player.getGameProfile().getName());
    } catch (e) {
        return String(player.username);
    }
}

function getOnlinePlayer(server, uuid) {
    try {
        return server.getPlayer(uuid);
    } catch (e) {
        console.error('[mystery_gift] getPlayer失敗: ' + e);
        return null;
    }
}

function isCoolingDown(player, key, millis) {
    let now = Date.now();

    if (player.persistentData.contains(key)) {
        let last = player.persistentData.getLong(key);
        if (now - last < millis) return true;
    }

    player.persistentData.putLong(key, now);
    return false;
}

function clearRequest(player) {
    player.persistentData.remove('ir_request_to');
    player.persistentData.remove('ir_request_at');
}

function clearExchangeLock(player) {
    player.persistentData.remove('ir_exchange_until');
}

function isExchangeLocked(player) {
    if (!player.persistentData.contains('ir_exchange_until')) return false;

    let until = player.persistentData.getLong('ir_exchange_until');
    if (Date.now() >= until) {
        clearExchangeLock(player);
        return false;
    }

    return true;
}

function setExchangeLock(player) {
    player.persistentData.putLong('ir_exchange_until', Date.now() + EXCHANGE_LOCK_MS);
}

function safeItemStack(id, count) {
    try {
        let amount = count || 1;
        let stack = Item.of(id, amount);
        if (!stack || stack.empty || String(stack.id) === 'minecraft:air') {
            console.error('[mystery_gift] 無効なアイテムIDを検出: ' + id);
            return null;
        }
        return stack;
    } catch (e) {
        console.error('[mystery_gift] アイテム生成失敗: ' + id + ' / ' + e);
        return null;
    }
}

function chooseExistingItem(ids) {
    let valid = [];
    for (let i = 0; i < ids.length; i++) {
        if (safeItemStack(ids[i], 1)) valid.push(ids[i]);
    }
    if (valid.length === 0) return null;
    return valid[Math.floor(Math.random() * valid.length)];
}

// 渡せたらその ItemStack（の写し）を返す。失敗したら null。
function giveSafe(player, id, count) {
    let stack = safeItemStack(id, count || 1);
    if (!stack) return null;
    let shown = stack.copy();
    player.give(stack);
    return shown;
}

function giveRandomExisting(player, ids, count) {
    let id = chooseExistingItem(ids);
    if (!id) {
        console.error('[mystery_gift] 景品候補がすべて無効です');
        return null;
    }
    return giveSafe(player, id, count || 1);
}

// 何が届いたかを本人のチャットに出す（アイテム名は各自のゲーム言語で表示される）
function kjsGiftNotify(player, partnerName, stack) {
    let msg = Text.of(`【ふしぎなおくりもの】 ${partnerName} さんから `).yellow();
    msg.append(Text.of('[').gold());
    msg.append(Text.of(stack.getHoverName()).gold());
    msg.append(Text.of(']').gold());
    if (stack.count > 1) msg.append(Text.of(` ×${stack.count}`).gold());
    msg.append(Text.of(' が 送られてきた！').yellow());
    player.tell(msg);
}

// ------------------------------------------
// 通信機を空中右クリック
// ------------------------------------------

ItemEvents.rightClicked(IR_ITEM, event => {
    const player = event.player;

    // event.hand は1.21.x環境差を避けるため判定しない。
    // 連打・両手イベントはクールダウンで吸収する。
    if (isCoolingDown(player, 'last_ir_info', 1000)) return;

    player.tell(
        Text.of(
            '【通信機】 誰かと ふしぎなおくりもの をしよう！\n' +
            'お互いに通信機を手に持ち、相手を直接右クリックで通信します。'
        ).aqua()
    );
});

// ------------------------------------------
// 通信機を持ってプレイヤーを右クリック
// ------------------------------------------

ItemEvents.entityInteracted(IR_ITEM, event => {
    const player = event.player;
    const target = event.target;
    const server = event.server;

    if (player.level.clientSide) return;

    // KubeJS公式例に合わせ type 判定を使用
    if (String(target.type) !== 'minecraft:player') return;

    if (isCoolingDown(player, 'last_ir_interact', 500)) {
        event.cancel();
        return;
    }

    let now = Date.now();
    let today = getTokyoDate();

    let pUUID = String(player.uuid);
    let tUUID = String(target.uuid);

    // スケジュール後の再取得用にJava UUIDオブジェクトも保持
    let pUUIDObj = player.uuid;
    let tUUIDObj = target.uuid;

    let pName = getPlayerName(player);
    let tName = getPlayerName(target);

    let pGiftKey = 'gift_' + tUUID;
    let tGiftKey = 'gift_' + pUUID;

    // 期限切れの通信中ロックを掃除
    isExchangeLocked(player);
    isExchangeLocked(target);

    if (isExchangeLocked(player) || isExchangeLocked(target)) {
        player.tell(Text.of('【通信機】 どちらかが現在通信中です。少し待ってから試してください。').yellow());
        event.cancel();
        return;
    }

    // 自分が今日すでに相手から受取済み
    if (player.persistentData.getString(pGiftKey) === today) {
        player.tell(
            Text.of(`【通信機】 ${tName} さんとの 今日の ふしぎなおくりもの は もう受け取っています！また明日！`).red()
        );
        event.cancel();
        return;
    }

    // 相手が通信機をメインハンドに持っているか
    let targetMainHandId = String(target.getMainHandItem().id);

    if (targetMainHandId !== IR_ITEM) {
        player.tell(Text.of(`【通信機】 ${tName} さんは通信機をメインハンドに持っていません！`).red());
        event.cancel();
        return;
    }

    // 相手も今日すでに自分から受取済み
    if (target.persistentData.getString(tGiftKey) === today) {
        player.tell(
            Text.of(`【通信機】 ${tName} さんは既にあなたとの今日のおくりものを受け取っています。`).red()
        );
        event.cancel();
        return;
    }

    // 相手側の待機リクエストを確認
    let requestedTo = target.persistentData.getString('ir_request_to');
    let requestedAt = target.persistentData.getLong('ir_request_at');
    let requestValid = requestedTo === pUUID && requestedAt > 0 && (now - requestedAt <= REQUEST_TTL_MS);

    if (requestValid) {
        // 相互確認成立
        clearRequest(target);
        clearRequest(player);

        // 二重成立防止用の一時ロック
        setExchangeLock(player);
        setExchangeLock(target);

        player.tell(Text.of('【通信機】 通信しています……').aqua());
        target.tell(Text.of('【通信機】 通信しています……').aqua());
        player.playSound('minecraft:block.note_block.bit');
        target.playSound('minecraft:block.note_block.bit');

        server.scheduleInTicks(20, () => {
            let realPlayer = getOnlinePlayer(server, pUUIDObj);
            let realTarget = getOnlinePlayer(server, tUUIDObj);

            if (!realPlayer || !realTarget) return;

            realPlayer.tell(Text.of('【通信機】 通信しています…… ■').aqua());
            realTarget.tell(Text.of('【通信機】 通信しています…… ■').aqua());
            realPlayer.playSound('minecraft:block.note_block.bit');
            realTarget.playSound('minecraft:block.note_block.bit');
        });

        server.scheduleInTicks(40, () => {
            let realPlayer = getOnlinePlayer(server, pUUIDObj);
            let realTarget = getOnlinePlayer(server, tUUIDObj);

            if (!realPlayer || !realTarget) return;

            realPlayer.tell(Text.of('【通信機】 通信しています…… ■■').aqua());
            realTarget.tell(Text.of('【通信機】 通信しています…… ■■').aqua());
            realPlayer.playSound('minecraft:block.note_block.bit');
            realTarget.playSound('minecraft:block.note_block.bit');
        });

        server.scheduleInTicks(60, () => {
            let realPlayer = getOnlinePlayer(server, pUUIDObj);
            let realTarget = getOnlinePlayer(server, tUUIDObj);

            // 両者がオンラインの時だけ成立
            if (!realPlayer || !realTarget) {
                if (realPlayer) {
                    clearExchangeLock(realPlayer);
                    realPlayer.tell(Text.of('【通信機】 相手が切断したため通信を中止しました。受取回数は消費されていません。').red());
                }

                if (realTarget) {
                    clearExchangeLock(realTarget);
                    realTarget.tell(Text.of('【通信機】 相手が切断したため通信を中止しました。受取回数は消費されていません。').red());
                }

                return;
            }

            // 3秒の間に日付が変わった場合も、完了時点の日付で記録
            let completedDate = getTokyoDate();

            realPlayer.tell(Text.of('【通信機】 ピロリロリン♪ 通信が完了しました！').green());
            realTarget.tell(Text.of('【通信機】 ピロリロリン♪ 通信が完了しました！').green());
            realPlayer.playSound('minecraft:block.note_block.chime');
            realTarget.playSound('minecraft:block.note_block.chime');

            giveMysteryGift(realPlayer, tName, server);
            giveMysteryGift(realTarget, pName, server);

            // 🏆 称号用の記録（回数・通信した相手の人数） ＋ 🤝 絆コイン
            //   毎回かならず BOND_COIN_PER_GIFT 枚。はじめて通信する相手ならさらに BOND_COIN_NEW_PARTNER 枚。
            [[realPlayer, tUUID, tName], [realTarget, pUUID, pName]].forEach(pair => {
                let who = pair[0];
                let bond = BOND_COIN_PER_GIFT;
                let firstTime = false;
                kjsTitleCount(who, 'gifts', 1);
                if (!who.persistentData.getBoolean('tp_' + pair[1])) {
                    who.persistentData.putBoolean('tp_' + pair[1], true);
                    kjsTitleCount(who, 'gift_partners', 1);
                    bond += BOND_COIN_NEW_PARTNER;
                    firstTime = true;
                }
                giveSafe(who, BOND_COIN, bond);
                who.tell(Text.of(
                    `【ふしぎなおくりもの】 絆コイン ×${bond} をもらった！` +
                    (firstTime ? `（${pair[2]} さんとの はじめての通信ボーナス！）` : '')
                ).lightPurple());
            });

            // 景品処理後に本日の受取済みを記録
            realPlayer.persistentData.putString(pGiftKey, completedDate);
            realTarget.persistentData.putString(tGiftKey, completedDate);

            clearExchangeLock(realPlayer);
            clearExchangeLock(realTarget);
        });

    } else {
        // 古いリクエストは破棄
        if (requestedTo && !requestValid) {
            clearRequest(target);
        }

        // 自分から相手への待機状態を登録
        player.persistentData.putString('ir_request_to', tUUID);
        player.persistentData.putLong('ir_request_at', now);

        player.tell(
            Text.of(`【通信機】 ${tName} さんと通信待機中……相手にも右クリックしてもらおう！`).aqua()
        );

        target.tell(
            Text.of(
                `【通信機】 ${pName} さんから通信リクエストが来ています！\n` +
                `あなたも通信機を持って ${pName} さんを右クリックしてください！`
            ).yellow()
        );

        target.playSound('minecraft:block.note_block.bell');
    }

    event.cancel();
});

// ------------------------------------------
// 景品抽選
// ------------------------------------------
// 【修正】
// ・何が届いても、本人のチャットに「〇〇さんから [アイテム名] ×N が送られてきた！」と出す。
// ・レア枠（全体通知が出るもの）は従来どおり全体チャットに流す。
// ・抽選に失敗したとき（無効なID等）は代わりに鉄コインを渡す（何ももらえない状態にしない）。
//   ※以前は家具枠(10%)の予備リストが全部存在しないIDで、KJS_MOD_ITEMS も未設定だったため毎回失敗していた。
function giveMysteryGift(player, partnerName, server) {
    let result = null;
    try {
        result = kjsGiveMysteryGiftInner(player, partnerName, server);
    } catch (e) {
        console.error('[mystery_gift] 景品処理エラー: ' + e);
    }

    if (!result) {
        let count = Math.floor(Math.random() * (MG.fallbackIron.max - MG.fallbackIron.min + 1)) + MG.fallbackIron.min;
        result = { stack: giveSafe(player, 'lightmanscurrency:coin_iron', count), rare: false };
    }

    if (result.stack) {
        kjsGiftNotify(player, partnerName, result.stack);
    }
    if (result.rare && typeof kjsTitleFlag === 'function') {
        kjsTitleFlag(player, 'gift_super');
    }
}

// 全体チャットへのお知らせ（Discordにも流れる）
function kjsGiftAnnounce(server, player, partnerName, label) {
    broadcastAnnouncement(
        server,
        null,
        `【🎁ふしぎなおくりもの】 ${getPlayerName(player)} が ${partnerName} との通信で [${label}] をゲットしました！！`
    );
    player.playSound('minecraft:ui.toast.challenge_complete');
}

// 景品の確率（%）と中身は kubejs/config/pokecra/server/mystery_gift.json の MG（2026-12-06 データ化）
const MG = pkData('server/mystery_gift', 'MG');
// 確率を上から足していった「ここまで」の値（小数の誤差を丸める）
const MG_T = (function () {
    let acc = 0, t = {};
    MG.order.forEach(k => { acc = Math.round((acc + MG.rates[k]) * 1e9) / 1e9; t[k] = acc; });
    return t;
})();

// 戻り値: { stack: 渡したアイテム, rare: 超レア枠か } / 失敗時は null
function kjsGiveMysteryGiftInner(player, partnerName, server) {
    let r = Math.random() * 100;
    let stack = null;

    // 0.2% 色違いポケモン引換券（全体通知）
    if (r < MG_T.shiny) {
        stack = giveSafe(player, 'kubejs:shiny_pokemon_ticket', 1);
        if (!stack) return null;
        kjsGiftAnnounce(server, player, partnerName, '激レア！色違いポケモン引換券');
        return { stack: stack, rare: true };
    }

    // 0.5% 超激レアアイテム（全体通知）
    if (r < MG_T.rare) {
        let rares = MG.rareItems;
        stack = giveRandomExisting(player, rares, 1);
        if (!stack) return null;
        let id = String(stack.id);
        let label = 'マスターボール';
        if (id.indexOf('exp_share') >= 0) label = 'がくしゅうそうち';
        if (id.indexOf('lucky_egg') >= 0) label = 'しあわせタマゴ';
        kjsGiftAnnounce(server, player, partnerName, label);
        return { stack: stack, rare: true };
    }

    // 3% 夢のカケラ（全体通知）
    if (r < MG_T.dream) {
        stack = giveSafe(player, 'kubejs:dream_shard', 1);
        if (!stack) return null;
        kjsGiftAnnounce(server, player, partnerName, '激レア！夢のカケラ');
        return { stack: stack, rare: true };
    }

    // 3% ポケソウル（全体通知）
    if (r < MG_T.soul) {
        stack = giveSafe(player, 'kubejs:poke_soul', 1);
        if (!stack) return null;
        kjsGiftAnnounce(server, player, partnerName, '激レア！ポケソウル');
        return { stack: stack, rare: true };
    }

    // 0.5% 上武器チケット（全体通知）
    if (r < MG_T.premiumWeapon) {
        stack = giveSafe(player, 'kubejs:premium_weapon_ticket', 1);
        if (!stack) return null;
        kjsGiftAnnounce(server, player, partnerName, 'レア！上武器チケット');
        return { stack: stack, rare: false };
    }

    // 3% クラシック音楽ディスク
    if (r < MG_T.disc) {
        stack = giveRandomExisting(player, MG.discs, 1);
        if (!stack) return null;
        player.playSound('minecraft:block.note_block.harp');
        return { stack: stack, rare: false };
    }

    // 5% 未鑑定の遺物（2026-12-12）
    if (r < MG_T.relic) {
        stack = giveSafe(player, 'kubejs:unidentified_relic', 1);
        if (!stack) return null;
        player.playSound('minecraft:entity.player.levelup');
        return { stack: stack, rare: false };
    }

    // 5% 採掘許可証
    if (r < MG_T.permit) {
        stack = giveSafe(player, 'lantern_rush:permit', 1);
        if (!stack) return null;
        player.playSound('minecraft:entity.player.levelup');
        return { stack: stack, rare: false };
    }

    // 2% ダンジョン入場券
    if (r < MG_T.dungeon) {
        stack = giveSafe(player, 'kubejs:safari_ticket', 1);
        if (!stack) return null;
        player.playSound('minecraft:entity.player.levelup');
        return { stack: stack, rare: false };
    }

    // 8% 進化の石
    if (r < MG_T.stone) {
        stack = giveRandomExisting(player, MG.stones, 1);
        if (!stack) return null;
        player.playSound('minecraft:entity.experience_orb.pickup');
        return { stack: stack, rare: false };
    }

    // 10% ガチャチケット（全体チャットにも色付きで流す。中身と重みは MG.tickets）
    if (r < MG_T.ticket) {
        // MG.tickets は [ID, 名前, 重み]。'#tm_ticket' は技マシンチケット（世代はさらに抽選）
        let tk = pkPickTicket(MG.tickets);
        stack = giveSafe(player, tk.id, 1);
        if (!stack) return null;
        server.runCommandSilent(
            `tellraw @a [{"text":"【🎁ふしぎなおくりもの】 ","color":"light_purple","bold":true},` +
            `{"text":"${getPlayerName(player)}","color":"green"},` +
            `{"text":" が ${partnerName} との通信で "},` +
            `{"text":"[${tk.name}]","color":"aqua","bold":true},` +
            `{"text":" をゲット！"}]`
        );
        player.playSound('minecraft:entity.player.levelup');
        return { stack: stack, rare: false };
    }

    // 7% 金コイン
    if (r < MG_T.gold) {
        stack = giveSafe(player, 'lightmanscurrency:coin_gold', Math.floor(Math.random() * (MG.goldCount.max - MG.goldCount.min + 1)) + MG.goldCount.min);
        if (!stack) return null;
        player.playSound('minecraft:entity.experience_orb.pickup');
        return { stack: stack, rare: false };
    }

    // 20% 鉄コイン（3〜6枚）
    if (r < MG_T.iron) {
        stack = giveSafe(player, 'lightmanscurrency:coin_iron', Math.floor(Math.random() * (MG.ironCount.max - MG.ironCount.min + 1)) + MG.ironCount.min);
        if (!stack) return null;
        player.playSound('minecraft:entity.experience_orb.pickup');
        return { stack: stack, rare: false };
    }

    // 12% ボールチケット（1〜2枚）
    if (r < MG_T.adventure) {
        stack = giveSafe(player, 'kubejs:ball_ticket', Math.floor(Math.random() * (MG.adventureCount.max - MG.adventureCount.min + 1)) + MG.adventureCount.min);
        if (!stack) return null;
        player.playSound('minecraft:entity.experience_orb.pickup');
        return { stack: stack, rare: false };
    }

    // 残り：お役立ちアイテム（経験アメ・ふしぎなアメ・げんきのかけら・ミント・きずぐすりなど。重みと個数は MG.useful）
    let total = 0;
    MG.useful.forEach(e => { total += Number(e[1]); });
    let pr = Math.random() * total, pick = MG.useful[MG.useful.length - 1];
    for (let i = 0; i < MG.useful.length; i++) {
        if (pr < Number(MG.useful[i][1])) { pick = MG.useful[i]; break; }
        pr -= Number(MG.useful[i][1]);
    }
    stack = giveSafe(player, pick[0], Math.floor(Math.random() * (Number(pick[3]) - Number(pick[2]) + 1)) + Number(pick[2]));
    if (!stack) return null;
    player.playSound('minecraft:entity.experience_orb.pickup');
    return { stack: stack, rare: false };
}// ------------------------------------------
// 管理者用リセットコマンド
// /resetgift <player>
// ------------------------------------------

ServerEvents.commandRegistry(event => {
    const { commands, arguments } = event;

    event.register(
        commands.literal('resetgift')
            .requires(source => source.hasPermission(2))
            .then(
                commands.argument('target', arguments.PLAYER.create(event))
                    .executes(ctx => {
                        let player = arguments.PLAYER.getResult(ctx, 'target');
                        let keys = player.persistentData.getAllKeys().toArray();

                        for (let i = 0; i < keys.length; i++) {
                            let key = String(keys[i]);

                            if (
                                key.indexOf('gift_') === 0 ||
                                key === 'last_ir_interact' ||
                                key === 'last_ir_info' ||
                                key === 'ir_request_to' ||
                                key === 'ir_request_at' ||
                                key === 'ir_exchange_until'
                            ) {
                                player.persistentData.remove(key);
                            }
                        }

                        let name = getPlayerName(player);

                        // sendSuccess は KubeJS が隠していて呼べない（リセットは済んでいるのに「予期せぬエラー」と出ていた）
                        ctx.source.sendSystemMessage(Text.of(`[ふしぎなおくりもの] ${name} の通信履歴・待機状態・通信ロックをリセットしました！`).green());

                        return 1;
                    })
            )
    );
});

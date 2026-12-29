// ==========================================
// 🃏 捕獲カードパック（2026-12-12）
// ==========================================
// kubejs:card_pack_uncommon / card_pack_rare / card_pack_legend を右クリックすると、開封の演出のあと捕獲カードが出る。
// レアリティが高いほど、珍しいモブのカードが出やすい。
// 中身・名前・レジェンダリーの入手元は kubejs/config/pokecra/server/card_packs.json の CP
// ・アンコモン・レア：ポケモンを倒したとき（pixelmon_level_rewards.json の cards）
// ・レジェンダリー：レジェンダリーのエリートモブ（coin_drops.js）とぬし（danger_zones.js）からだけ
// 2026-12-20：開封を作り直し。パック1個の消費と全カードの受け取りを1回の処理にまとめた（持ち替え・切断で、消費0のまま受け取れたり、消費したのに一部しか届かなかった不具合の修正）
// ==========================================
const CP = pkData('server/card_packs', 'CP');

// 重みつきで1つ選ぶ（list の idx 番目が重み）。pixelmon_level_rewards.js の plrPick と同じ
function cpPick(list, idx) {
    let total = 0;
    list.forEach(e => { total += Number(e[idx]); });
    let r = Math.random() * total;
    for (let i = 0; i < list.length; i++) {
        if (r < Number(list[i][idx])) return list[i];
        r -= Number(list[i][idx]);
    }
    return list[list.length - 1];
}

// パックの中身のカードを1枚決める。{ mobId, pool } を返す（決められなければ null）
function cpRollCard(packKey) {
    let pk = CP.packs[packKey];
    if (!pk) return null;
    let pool = String(cpPick(pk.pools, 1)[0]);
    let mobs = (KJS_MOD_ITEMS || {})[pool === 'passive' ? 'mobfarm_mobs_passive' : 'mobfarm_mobs_' + pool] || [];
    if (mobs.length === 0) return null;
    return { mobId: mobs[Math.floor(Math.random() * mobs.length)], pool: pool };
}

// レジェンダリーのパックを渡す（ぬし・エリートから）
function cpGiveLegend(player, n, from) {
    if (!(n > 0)) return;
    player.give(Item.of('kubejs:card_pack_legend', n));
    pkTellraw(player.server, '@a', [{ text: '【お知らせ】 ', color: 'yellow' }, { text: player.username + ' が ' }, { text: '[激レア！' + CP.packs.legend.name + ']', color: 'light_purple', bold: true }, { text: ' をドロップした！！（' + from + '）' }]);
    player.playSound('minecraft:ui.toast.challenge_complete');
}
// ==========================================
// 開封（2026-12-20 作り直し：消費と受け取りを1回の処理にまとめる）
// ==========================================
// 流れ：右クリック → 共通の準備演出（30tick。中身によって変えない）→ 確定（1回の処理で全部やる）→ 1枚ずつ結果を見せる
//   確定の処理：
//     1. 開始時と同じログイン・同じスロット・同じパック（個数1以上）か確かめる。違えば中止（消費0・配布0）
//     2. 持ち物の空きを確かめる（カードの枚数によらず、5枚ぶんの空きマス。最後の1個のパックなら、そのマスが空くので他に4マス）
//     3. 全部の枚数を抽選して、カードを全部作る。1枚でも作れなければ全体を中止
//     4. パックを1個減らし、カードを空きマスに1枚ずつ入れる。入ったかを確かめ、だめなら元に戻す
//   確定のあとの予約は、表示・音・お知らせ・ロック解除だけ（付与や消費はやり直さない）
//   ・状態はプレイヤーごとに1つ（cpOpening）。古い予約が新しい開封を解除しないよう、状態の同一性を毎回確かめる
//   ・切断・死亡で状態を捨てる。別のログインに引き継がない（cpSession）
const cpOpening = {};
const cpSession = {};
let cpSeq = 0;
const CP_PREP = 30;      // 準備演出の長さ（tick）
const CP_STEP = 22;      // 結果を1枚ずつ見せる間隔（tick）
const CP_ROOM = 5;       // 確定に要る空きマス（最大の枚数）

// プールごとの見せ方 [ラベル, 色, 音, 音の高さ]
function cpLook(pool) {
    if (pool === 'a') return ['★ 激レア ★', 'gold', 'minecraft:ui.toast.challenge_complete', 1.0];
    if (pool === 'b') return ['レア', 'aqua', 'minecraft:entity.player.levelup', 1.0];
    if (pool === 'c') return ['', 'green', 'minecraft:entity.experience_orb.pickup', 1.2];
    return ['', 'white', 'minecraft:entity.item.pickup', 1.0];
}

function cpCmd(server, cmd) { try { server.runCommandSilent(cmd); } catch (e) { } }

// 今オンラインのプレイヤーを探す（いなければ null）
function cpFind(server, uuid) {
    let found = null;
    server.players.forEach(p => { if (String(p.uuid) === uuid) found = p; });
    return found;
}

function cpFx(server, name, particle, count, spread) {
    cpCmd(server, `execute at ${name} run particle ${particle} ~ ~1.2 ~ ${spread} ${spread} ${spread} 0.05 ${count} force`);
}

// アイテムの「中身の違い」を比べるための文字（ID＋コンポーネント）
function cpSig(stack) {
    let s = String(stack.id);
    try { s += '|' + String(stack.getComponentsPatch()); } catch (e) { }
    return s;
}

// この開封がまだ有効か（同じ状態・同じログイン）
function cpAlive(uuid, st) { return cpOpening[uuid] === st && cpSession[uuid] === st.session; }
function cpRelease(uuid, st) { if (cpOpening[uuid] === st) delete cpOpening[uuid]; }

PlayerEvents.loggedIn(event => { let u = String(event.player.uuid); cpSession[u] = (cpSession[u] || 0) + 1; delete cpOpening[u]; });
PlayerEvents.loggedOut(event => { let u = String(event.player.uuid); cpSession[u] = (cpSession[u] || 0) + 1; delete cpOpening[u]; });
EntityEvents.death(event => {
    try { if (event.entity.isPlayer()) delete cpOpening[String(event.entity.uuid)]; } catch (e) { }
});

// 確定：1回の処理で、確認・抽選・消費・配布をする。成功したらカードの配列、だめなら null（何も変えない）
function cpCommit(p, st, pk) {
    let inv = p.inventory;
    let slot = Number(inv.selected);
    if (!p.isAlive() || slot !== st.slot) { p.tell('§7[' + pk.name + '] 持ち替えたので、開封をやめました。'); return null; }
    let held = inv.getItem(slot);
    if (held.isEmpty() || cpSig(held) !== st.sig || Number(held.count) < 1) { p.tell('§7[' + pk.name + '] 持ち替えたので、開封をやめました。'); return null; }
    // 空きマス（ホットバーと中身の36マス。最後の1個なら、パックのマスも空く）
    let last = Number(held.count) === 1;
    let free = [];
    for (let i = 0; i < 36; i++) if (i !== slot && inv.getItem(i).isEmpty()) free.push(i);
    if (free.length < (last ? CP_ROOM - 1 : CP_ROOM)) {
        p.tell('§c[' + pk.name + '] 持ち物の空きが足りません。空きを ' + (last ? CP_ROOM - 1 : CP_ROOM) + 'マス作ってから、もう一度開けてください。');
        return null;
    }
    if (last) free.unshift(slot);
    // 全部の枚数を抽選して、カードを全部作る（1枚でもだめなら全体を中止）
    let n = 1;
    while (n < Number(CP.extra.max) && Math.random() < Number(CP.extra.chance)) n++;
    let cards = [];
    try {
        for (let i = 0; i < n; i++) {
            let c = cpRollCard(st.key);
            if (!c) throw new Error('候補が空');
            let stack = getMobCard(c.mobId);
            if (!stack || stack.isEmpty()) throw new Error('カードが作れない');
            c.stack = stack;
            cards.push(c);
        }
    } catch (eRoll) {
        console.error('[card_packs] 開封の抽選に失敗（' + st.key + '）: ' + eRoll);
        p.tell('§c[' + pk.name + '] 中身を用意できませんでした。パックは減っていません。管理者に連絡してください。');
        return null;
    }
    // 消費と配布（変更前の状態を控え、失敗したら戻す）
    let plan = [];
    for (let i = 0; i < cards.length; i++) plan.push(free[i]);
    let before = held.copy();
    let backup = plan.map(s => inv.getItem(s).copy());
    try {
        held.shrink(1);   // 最後の1個なら、このマスは空になる
        for (let i = 0; i < cards.length; i++) inv.setItem(plan[i], cards[i].stack.copy());
        // 確かめる
        for (let i = 0; i < cards.length; i++) {
            let got = inv.getItem(plan[i]);
            if (got.isEmpty() || cpSig(got) !== cpSig(cards[i].stack)) throw new Error('カードが入っていない');
        }
        let now = inv.getItem(slot);
        if (last ? (plan.indexOf(slot) < 0 && !now.isEmpty()) : (Number(now.count) !== Number(before.count) - 1)) throw new Error('パックの数が合わない');
    } catch (eApply) {
        console.error('[card_packs] 開封の付与に失敗。元に戻します: ' + eApply);
        try {
            for (let i = 0; i < plan.length; i++) inv.setItem(plan[i], backup[i]);
            inv.setItem(slot, before);
            p.tell('§c[' + pk.name + '] うまく開けられませんでした。パックは元に戻しました。');
        } catch (eBack) {
            console.error('[card_packs] 元に戻すのにも失敗。管理者の確認が必要: ' + eBack);
            p.tell('§c[' + pk.name + '] うまく開けられませんでした。管理者に連絡してください（自動ではやり直しません）。');
        }
        try { p.inventoryMenu.broadcastChanges(); } catch (eSync) { }
        return null;
    }
    try { p.inventoryMenu.broadcastChanges(); } catch (eSync) { }
    return cards;
}

ItemEvents.rightClicked(event => {
    let player = event.player;
    let itemId = String(event.item.id);
    if (itemId.indexOf('kubejs:card_pack_') !== 0) return;
    if (String(event.hand) !== 'MAIN_HAND') return;          // 副手は無視
    let key = itemId.substring('kubejs:card_pack_'.length);
    let pk = CP.packs[key];
    if (!pk) return;
    let uuid = String(player.uuid);
    if (cpOpening[uuid]) return;                              // 開封中の再入力・同じtickの連打は無視
    if (cpSession[uuid] === undefined) cpSession[uuid] = 1;
    let st = { id: ++cpSeq, key: key, slot: Number(player.inventory.selected), sig: cpSig(event.item), session: cpSession[uuid] };
    cpOpening[uuid] = st;

    let server = player.getServer();
    let name = player.username;

    // ---- 準備演出（中身によらず同じ）----
    player.playSound('minecraft:item.armor.equip_chain', 1.0, 1.4);
    cpCmd(server, `title ${name} actionbar {"text":"パックの封を切る…","color":"gray"}`);
    cpFx(server, name, 'minecraft:crit', 12, 0.4);
    server.scheduleInTicks(Math.floor(CP_PREP * 0.5), () => {
        if (!cpAlive(uuid, st)) return;
        let p = cpFind(server, uuid); if (!p) { cpRelease(uuid, st); return; }
        p.playSound('minecraft:block.chain.break', 1.0, 1.2);
        cpFx(server, name, 'minecraft:enchant', 25, 0.5);
        cpCmd(server, `title ${name} actionbar {"text":"ビリビリ…","color":"yellow"}`);
    });

    // ---- 確定 ----
    server.scheduleInTicks(CP_PREP, () => {
        if (!cpAlive(uuid, st)) return;
        let p = cpFind(server, uuid);
        if (!p) { cpRelease(uuid, st); return; }
        let cards = null;
        try { cards = cpCommit(p, st, pk); } catch (eC) { console.error('[card_packs] 開封の確定で例外: ' + eC); cards = null; }
        if (!cards) { cpRelease(uuid, st); return; }
        // 🏆 称号用の記録（激レア＝プール a のカード。2026-12-23）
        if (cards.some(c => c.pool === 'a')) {
            try { kjsTitleFlag(p, 'pack_legendary'); if (key === 'rare') kjsTitleFlag(p, 'pack_mythical'); } catch (eT) { console.warn('[card_packs] 称号の記録に失敗: ' + eT); }
        }

        // ---- 確定のあと：1枚ずつ見せる（表示・音・お知らせだけ）----
        let announced = {};
        cards.forEach((c, idx) => {
            server.scheduleInTicks(idx * CP_STEP + 1, () => {
                try {
                    let q = cpFind(server, uuid);
                    if (!q) return;                               // 切断しても、渡したカードはそのまま（やり直さない）
                    let nm = String(c.mobId);
                    try { nm = c.stack.getHoverName().getString(); } catch (e) { }
                    let look = cpLook(c.pool);
                    let color = look[1];
                    q.playSound(look[2], 1.0, look[3]);
                    if (c.pool === 'a') {
                        cpFx(server, name, 'minecraft:totem_of_undying', 60, 0.7);
                        cpCmd(server, `execute at ${name} run particle minecraft:firework ~ ~2 ~ 0.5 0.5 0.5 0.1 30 force`);
                    } else if (c.pool === 'b') {
                        cpFx(server, name, 'minecraft:happy_villager', 20, 0.5);
                    }
                    let sub = (cards.length > 1 ? (idx + 1) + '/' + cards.length + '枚目　' : '') + look[0];
                    cpCmd(server, `title ${name} times 2 30 8`);
                    cpCmd(server, `title ${name} subtitle {"text":"${kjsJsonEsc(sub)}","color":"${color}"}`);
                    cpCmd(server, `title ${name} title {"text":"${kjsJsonEsc(nm)}","color":"${color}","bold":${c.pool === 'a' || c.pool === 'b' ? 'true' : 'false'}}`);
                    q.tell('§b[' + pk.name + '] §f' + nm + ' §fを手に入れた！');
                    if (pk.announcePools.indexOf(c.pool) >= 0 && !announced[idx]) {
                        announced[idx] = true;
                        broadcastAnnouncement(
                            server,
                            `[{"text":"【お知らせ】 ","color":"yellow"},{"text":"${name} が "},{"text":"[激レア！${kjsJsonEsc(nm)}]","color":"gold","bold":true},{"text":" を捕獲カードパックから引き当てた！！"}]`,
                            `【お知らせ】 ${name} が [激レア！${nm}] を捕獲カードパックから引き当てた！！`
                        );
                    }
                    if (idx === cards.length - 1 && cards.length > 1) {
                        q.tell('§e§l[ラッキー！] §r§f' + cards.length + '枚入っていた！');
                        q.playSound('minecraft:ui.toast.challenge_complete', 1.0, 1.0);
                    }
                } catch (eShow) { console.warn('[card_packs] 開封の表示に失敗: ' + eShow); }
            });
        });
        // 最後の表示の20tick後に、この開封だけを解除する
        server.scheduleInTicks((cards.length - 1) * CP_STEP + 21, () => cpRelease(uuid, st));
    });
    // 念のため：何があっても、しばらくしたらこの開封のロックを外す（永久ロックを残さない）
    server.scheduleInTicks(CP_PREP + CP_ROOM * CP_STEP + 60, () => cpRelease(uuid, st));
});
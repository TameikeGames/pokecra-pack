// ==========================================
// 🏆 二つ名システム本体 (専用アイテム実装・チャット反映版)
// ==========================================

// MOD 0.18.0 以上は、解放の判定・二つ名の書・頭上の名前・パーティクルを MOD が受け持つ。
// このファイルの画面と毎tickの処理は、古い MOD の時だけ動く。称号の定義は server/titles.json の1か所
const TITLE_MOD = (() => { try { return Java.loadClass('com.tameikegames.pokecracore.title.Titles') } catch (e) { return null } })()

const TITLE_DATA = pkData('server/titles', 'TITLES');
const TITLE_CATEGORIES = TITLE_DATA.categories.map(c => ({ id: c.id, name: c.name, titles: TITLE_DATA.list.filter(t => t.category === c.id).map(t => t.name) }));
const TITLE_RARITIES = {};
TITLE_DATA.list.forEach(t => { if (t.rarity) TITLE_RARITIES[t.name] = t.rarity; });

function getTitleRarity(titleName) {
    return TITLE_RARITIES[titleName] || 'common';
}

function cleanString(str) {
    if (str == null) return '';
    return String(str).replace(/["\\[\]]/g, '').trim();
}

function getPlayerTitles(player) {
    let raw = player.persistentData.titles_v5;
    if (!raw) return [];
    let str = cleanString(raw);
    if (str === '') return [];
    return str.split(',');
}

function savePlayerTitles(player, titlesArray) {
    let uniqueTitles = Array.from(new Set(titlesArray)).filter(t => t !== '');
    player.persistentData.titles_v5 = uniqueTitles.join(',');
}

function unlockTitle(player, title) {
    let cleanTitle = cleanString(title);
    let titles = getPlayerTitles(player);
    if (!titles.includes(cleanTitle)) {
        titles.push(cleanTitle);
        savePlayerTitles(player, titles);
        player.tell(Text.of('§6【称号獲得】 新しい二つ名 [' + cleanTitle + '] を獲得した！'));
        player.playSound('minecraft:ui.toast.challenge_complete');
    }
}

// ==========================================
// 🏷️ 専用アイテム「二つ名の書」による装備UI
// ==========================================
ItemEvents.rightClicked('kubejs:title_scroll', event => {
    if (TITLE_MOD) return;
    if (String(event.hand).toUpperCase() !== 'MAIN_HAND') return;

    const player = event.player;
    
    let now = new Date().getTime();
    if (player.persistentData.last_click && now - player.persistentData.last_click < 200) return;
    player.persistentData.last_click = now;

    let titles = getPlayerTitles(player);
    let rawCurrent = player.persistentData.current_title_v5;
    let currentTitle = rawCurrent ? cleanString(rawCurrent) : '';
    
    // 💡 しゃがみ右クリック：称号を「外す」
    if (player.isCrouching()) {
        player.persistentData.current_title_v5 = '';
        player.displayClientMessage(Text.of('✔ 二つ名を【非表示】にしました').green(), true);
        player.playSound('minecraft:block.note_block.hat');
    } 
    // 💡 右クリック：メニューを開く（2026-12-08。前は1つずつ順番に切り替えていた）
    else {
        if (titles.length === 0) {
            player.displayClientMessage(Text.of('まだ称号を持っていません！実績を解除して獲得しましょう。').red(), true);
            return;
        }
        kjsTitleBookTop(player);
        player.playSound('minecraft:item.book.page_turn');
    }
});

// ==========================================
// 📖 二つ名の書のメニュー（2026-12-08）
// チャットに「分類」と「レア度」のボタンを出し、押すとその中の称号が並ぶ。称号を押すとつけられる。
// ボタンは /titlebook … を打つだけ（権限なしで使える。つけられるのは持っている称号だけ）
// ==========================================
const TITLE_BOOK_RARITIES = [['common', 'ふつう', 'gold'], ['rare', 'レア', 'aqua'], ['epic', 'エピック', 'light_purple'], ['legendary', 'レジェンド', 'red']];

function kjsTitleBookColor(rarity) {
    for (let i = 0; i < TITLE_BOOK_RARITIES.length; i++) if (TITLE_BOOK_RARITIES[i][0] === rarity) return TITLE_BOOK_RARITIES[i][2];
    return 'gold';
}

// 全部の称号の名前（分類にあるもの → レア度の表にだけあるもの → その人が持っているだけのもの）
function kjsTitleBookAll(owned) {
    let seen = {}, list = [];
    let add = t => { t = String(t); if (!seen[t]) { seen[t] = true; list.push(t); } };
    TITLE_CATEGORIES.forEach(c => c.titles.forEach(add));
    Object.keys(TITLE_RARITIES).forEach(add);
    owned.forEach(add);
    return list;
}

function kjsTitleBookInCategory(title) {
    let found = false;
    TITLE_CATEGORIES.forEach(c => { if (c.titles.indexOf(title) >= 0) found = true; });
    return found;
}

function kjsTitleBookSend(player, parts) {
    player.server.runCommandSilent('tellraw ' + player.username + ' ' + JSON.stringify(parts));
}

function kjsTitleBookButton(label, color, command, hover) {
    return { text: label, color: color, clickEvent: { action: 'run_command', value: command }, hoverEvent: { action: 'show_text', contents: hover } };
}

// 最初の画面：分類とレア度のボタン
function kjsTitleBookTop(player) {
    let owned = getPlayerTitles(player);
    let all = kjsTitleBookAll(owned);
    let rawCurrent = player.persistentData.current_title_v5;
    let current = rawCurrent ? cleanString(rawCurrent) : '';
    kjsTitleBookSend(player, ['', { text: '━━━ 📖 二つ名の書 ━━━', color: 'gold', bold: true }, { text: '　持っている称号 ' + owned.length + '個', color: 'gray' }]);
    kjsTitleBookSend(player, ['', { text: ' 今の称号：', color: 'gray' }, current === '' ? { text: 'なし', color: 'dark_gray' } : { text: '[' + current + ']', color: kjsTitleBookColor(getTitleRarity(current)) }]);

    let row = ['', { text: ' 分類　：', color: 'gray' }];
    TITLE_CATEGORIES.forEach(c => {
        let n = 0;
        c.titles.forEach(t => { if (owned.indexOf(String(t)) >= 0) n++; });
        row.push(kjsTitleBookButton('[' + c.name + ' ' + n + '/' + c.titles.length + ']', n > 0 ? 'yellow' : 'dark_gray', '/titlebook cat ' + c.id, c.name + ' の称号を見る'));
        row.push({ text: ' ' });
        if (row.length >= 10) { kjsTitleBookSend(player, row); row = ['', { text: ' 　　　　', color: 'gray' }]; }   // 4つずつ1行
    });
    let other = owned.filter(t => !kjsTitleBookInCategory(t)).length;
    if (other > 0) row.push(kjsTitleBookButton('[その他 ' + other + ']', 'yellow', '/titlebook cat other', '分類にない称号を見る'));
    if (row.length > 2) kjsTitleBookSend(player, row);

    let row2 = ['', { text: ' レア度：', color: 'gray' }];
    TITLE_BOOK_RARITIES.forEach(r => {
        let n = 0, total = 0;
        all.forEach(t => { if (getTitleRarity(t) === r[0]) { total++; if (owned.indexOf(t) >= 0) n++; } });
        row2.push(kjsTitleBookButton('[' + r[1] + ' ' + n + '/' + total + ']', n > 0 ? r[2] : 'dark_gray', '/titlebook rar ' + r[0], r[1] + ' の称号を見る'));
        row2.push({ text: ' ' });
    });
    kjsTitleBookSend(player, row2);

    kjsTitleBookSend(player, ['', { text: ' ', color: 'gray' },
        kjsTitleBookButton('[持っている称号ぜんぶ]', 'green', '/titlebook all', '持っている称号だけを並べる'), { text: ' ' },
        kjsTitleBookButton('[称号を外す]', 'red', '/titlebook off', '称号を非表示にする（しゃがんで右クリックでも外せる）')]);
}

// 称号の一覧。mode = 'cat'（分類）/ 'rar'（レア度）/ 'all'（持っているものぜんぶ）
function kjsTitleBookList(player, mode, key) {
    let owned = getPlayerTitles(player);
    let rawCurrent = player.persistentData.current_title_v5;
    let current = rawCurrent ? cleanString(rawCurrent) : '';
    let label = '', list = [];
    if (mode === 'cat') {
        if (key === 'other') { label = 'その他'; list = owned.filter(t => !kjsTitleBookInCategory(t)); }
        else TITLE_CATEGORIES.forEach(c => { if (String(c.id) === key) { label = String(c.name); list = c.titles.map(t => String(t)); } });
    } else if (mode === 'rar') {
        TITLE_BOOK_RARITIES.forEach(r => { if (r[0] === key) label = 'レア度：' + r[1]; });
        if (label !== '') list = kjsTitleBookAll(owned).filter(t => getTitleRarity(t) === key);
    } else {
        label = '持っている称号ぜんぶ'; list = owned.slice();
    }
    if (label === '') { kjsTitleBookTop(player); return; }

    let have = list.filter(t => owned.indexOf(t) >= 0), not = list.filter(t => owned.indexOf(t) < 0);
    kjsTitleBookSend(player, ['', { text: '━━━ ' + label + ' ━━━', color: 'gold', bold: true }, { text: '　' + have.length + '/' + list.length + '　押すとつけられる', color: 'gray' }]);
    // 持っている称号（押すとつける）→ まだ持っていない称号（灰色。カーソルで入手方法）。6個ずつ1行
    let sorted = have.concat(not), row = [''];
    for (let i = 0; i < sorted.length; i++) {
        let t = sorted[i], rarity = getTitleRarity(t), has = owned.indexOf(t) >= 0;
        let part = { text: (t === current ? '▶' : '') + '[' + t + ']', color: has ? kjsTitleBookColor(rarity) : 'dark_gray', bold: t === current };
        try { part.hoverEvent = kjsTitleHoverEvent(t, rarity); } catch (e) { }
        if (has) part.clickEvent = { action: 'run_command', value: '/titlebook set ' + owned.indexOf(t) };
        row.push({ text: ' ' }); row.push(part);
        if (row.length >= 13 || i === sorted.length - 1) { kjsTitleBookSend(player, row); row = ['']; }
    }
    if (sorted.length === 0) kjsTitleBookSend(player, ['', { text: ' （まだありません）', color: 'dark_gray' }]);
    kjsTitleBookSend(player, ['', { text: ' ' }, kjsTitleBookButton('[← もどる]', 'green', '/titlebook top', '分類とレア度の画面にもどる'), { text: ' ' },
        kjsTitleBookButton('[称号を外す]', 'red', '/titlebook off', '称号を非表示にする')]);
}

// 称号をつける（index = その人が持っている称号の番号）
function kjsTitleBookSet(player, index) {
    let owned = getPlayerTitles(player);
    if (!(index >= 0) || index >= owned.length) return 0;
    let title = owned[index];
    player.persistentData.current_title_v5 = title;
    player.server.runCommandSilent('title ' + player.username + ' actionbar ' + JSON.stringify({ text: '▶ 現在の称号：[' + title + '] ◀', color: kjsTitleBookColor(getTitleRarity(title)) }));
    player.playSound('minecraft:entity.experience_orb.pickup');
    return 1;
}

ServerEvents.commandRegistry(event => {
    if (TITLE_MOD) return;
    const Commands = event.commands;
    const Arguments = event.arguments;
    let who = ctx => ctx.source.getPlayer();
    event.register(
        Commands.literal('titlebook')
            .executes(ctx => { let p = who(ctx); if (!p) return 0; kjsTitleBookTop(p); return 1; })
            .then(Commands.literal('top').executes(ctx => { let p = who(ctx); if (!p) return 0; kjsTitleBookTop(p); return 1; }))
            .then(Commands.literal('all').executes(ctx => { let p = who(ctx); if (!p) return 0; kjsTitleBookList(p, 'all', ''); return 1; }))
            .then(Commands.literal('off').executes(ctx => {
                let p = who(ctx); if (!p) return 0;
                p.persistentData.current_title_v5 = '';
                p.displayClientMessage(Text.of('✔ 二つ名を【非表示】にしました').green(), true);
                p.playSound('minecraft:block.note_block.hat');
                return 1;
            }))
            .then(Commands.literal('cat').then(Commands.argument('id', Arguments.STRING.create(event)).executes(ctx => {
                let p = who(ctx); if (!p) return 0;
                kjsTitleBookList(p, 'cat', String(Arguments.STRING.getResult(ctx, 'id'))); return 1;
            })))
            .then(Commands.literal('rar').then(Commands.argument('id', Arguments.STRING.create(event)).executes(ctx => {
                let p = who(ctx); if (!p) return 0;
                kjsTitleBookList(p, 'rar', String(Arguments.STRING.getResult(ctx, 'id'))); return 1;
            })))
            .then(Commands.literal('set').then(Commands.argument('n', Arguments.INTEGER.create(event)).executes(ctx => {
                let p = who(ctx); if (!p) return 0;
                return kjsTitleBookSet(p, Number(Arguments.INTEGER.getResult(ctx, 'n')));
            })))
    );
});
// ==========================================
// ✨ 称号の表示（頭上の名前・TABリスト・チャット）＆エフェクト
// ==========================================
// 【修正】
// ・以前はディメンションごと・毎秒 team add / join / modify を全員分実行し、
//   さらにパーティ用チーム(pty_N)から毎秒引き剥がしていた。
//   → 1秒ごと1回だけ回し、称号が変わったときだけ prefix を更新する。
// ・チャットの「キャンセルして送り直す」処理は廃止。
//   チームの prefix は通常チャットの名前にも自動で付くため、送り直しは不要。
//   （送り直しが原因で、称号を付けた人の発言が DiscordIntegration に流れていなかった）
// ==========================================
let kjsTitleTickCounter = 0;
const kjsTitlePrefixCache = {}; // プレイヤー名 -> 最後に設定した prefix

// 2026-12-05 チャットで称号にカーソルを合わせると入手方法が出るように（hoverEvent。説明文は title_howto.js）
function kjsBuildTitlePrefix(currentTitle) {
    if (currentTitle === '') return '""';
    let rarity = getTitleRarity(currentTitle);
    let c;
    if (rarity === 'legendary') c = { text: '★[' + currentTitle + ']★ ', color: 'red', bold: true };
    else if (rarity === 'epic') c = { text: '✧[' + currentTitle + ']✧ ', color: 'light_purple' };
    else if (rarity === 'rare') c = { text: '[' + currentTitle + '] ', color: 'aqua' };
    else c = { text: '[' + currentTitle + '] ', color: 'gold' };
    try { c.hoverEvent = kjsTitleHoverEvent(currentTitle, rarity); } catch (e) { }
    return JSON.stringify(c);
}

ServerEvents.tick(event => {
    if (TITLE_MOD) return;
    kjsTitleTickCounter++;
    if (kjsTitleTickCounter % 20 !== 0) return;
    const server = event.server;

    server.getPlayers().forEach(player => {
        let name = player.username;
        let teamName = 't_' + name;
        let rawCurrent = player.persistentData.current_title_v5;
        let currentTitle = rawCurrent ? cleanString(rawCurrent) : '';
        let prefix = kjsBuildTitlePrefix(currentTitle);

        // ※1.21.1 のチームprefixはJSON。以前は '…' で囲っていたため、JSONがそのまま文字として表示され得た。
        // チーム未所属 or 称号が変わった時だけコマンドを打つ
        let team = player.team;
        if (!team || String(team.name) !== teamName) {
            server.runCommandSilent(`team add ${teamName}`);
            server.runCommandSilent(`team join ${teamName} ${name}`);
            delete kjsTitlePrefixCache[name];
        }
        if (kjsTitlePrefixCache[name] !== prefix) {
            server.runCommandSilent(`team modify ${teamName} prefix ${prefix}`);
            kjsTitlePrefixCache[name] = prefix;
        }

        // レア度に応じたパーティクル
        if (currentTitle === '') return;
        let rarity = getTitleRarity(currentTitle);
        if (rarity === 'legendary') {
            server.runCommandSilent(`execute as ${player.uuid} at @s run particle minecraft:totem_of_undying ~ ~1 ~ 0.5 0.5 0.5 0.1 3`);
        } else if (rarity === 'epic') {
            server.runCommandSilent(`execute as ${player.uuid} at @s run particle minecraft:end_rod ~ ~1 ~ 0.5 0.5 0.5 0.02 2`);
        }
    });
});

// ログアウトしたらキャッシュを捨てる（再ログイン時に確実に再設定するため）
PlayerEvents.loggedOut(event => {
    delete kjsTitlePrefixCache[event.player.username];
});

// ==========================================
// 🎯 実績の完全統合
// ==========================================
PlayerEvents.advancement(event => {
    const advId = event.advancement.id; 
    const player = event.player;

    const advTitles = {
        'pixelmon:balls/master_ball_capture': '絶対捕獲圏',
        'pixelmon:legendaries/legendary_capture_trigger': '伝説の的',
        'pixelmon:pokedex/pokedex_percent_25': '駆け出しトレーナー',
        'pixelmon:pokedex/pokedex_percent_50': 'ベテラントレーナー',
        'pixelmon:pokedex/pokedex_percent_100': '歩くポケモン図鑑'
    };

    if (advTitles[advId]) {
        unlockTitle(player, advTitles[advId]);
    }
});
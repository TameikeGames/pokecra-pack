// ==========================================
// 🏆 二つ名（称号）の解放条件
// ==========================================
// 以前は Pixelmon の実績5つにしか紐づいておらず、67個中62個の称号が手に入らなかった。
// ここで全称号の解放条件をまとめて管理する。条件や数値は下の TITLE_RULES を書き換えれば調整できる。
//
// ■ 判定のしくみ
// ・10秒ごとに、オンラインの全プレイヤーについて未獲得の称号の条件をチェックし、満たしていれば解放する。
// ・記録のもと
//    - ゲーム/Pixelmon の統計（死亡回数・孵化数・野生バトル勝利数など）… 導入前のプレイ分も反映される
//    - Pixelmon の実績（図鑑・色違い捕獲など）… 導入前のプレイ分も反映される
//    - このスクリプト群が独自に数える記録（討伐数・チケット使用数など）… 導入後から数え始める
// ・解放処理そのものは title_system.js の unlockTitle() を使う。
// ==========================================

// ------------------------------------------
// 記録用の関数（他のスクリプトから呼ばれる）
// ------------------------------------------
function kjsTitleCount(player, key, n) {
    try {
        let pd = player.persistentData;
        pd.putLong('ts_' + key, pd.getLong('ts_' + key) + Math.floor(n));
    } catch (e) {
        console.error('[title_unlocks] 記録エラー(' + key + '): ' + e);
    }
}

function kjsTitleGet(player, key) {
    try {
        return Number(player.persistentData.getLong('ts_' + key));
    } catch (e) {
        return 0;
    }
}

function kjsTitleSet(player, key, value) {
    try {
        player.persistentData.putLong('ts_' + key, Math.floor(value));
    } catch (e) {}
}

function kjsTitleFlag(player, key) {
    try {
        player.persistentData.putBoolean('tf_' + key, true);
    } catch (e) {}
}

function kjsTitleHasFlag(player, key) {
    try {
        return player.persistentData.getBoolean('tf_' + key) === true;
    } catch (e) {
        return false;
    }
}

// ゲームの統計
// ※ Minecraft の統計は「登録時に作られた実体」でしか引けない作りになっていて、
//   KubeJS に 'minecraft:deaths' のような文字列を渡すとゲーム側で例外になる（try/catch でも止まらない）。
//   そのため、統計の登録簿から実体を取り出してから渡す。
//   Pixelmon の統計は "pixelmon:名前"、バニラの統計は "minecraft:名前" で登録されている。
const kjsStatCache = {};
let kjsStatClasses = null;

function kjsFindCustomStat(name) {
    if (kjsStatCache[name] !== undefined) return kjsStatCache[name];
    // クラスの読み込みに失敗しても、スクリプト全体は止めない（統計系の称号だけ判定されなくなる）
    if (kjsStatClasses === null) {
        try {
            kjsStatClasses = {
                registries: Java.loadClass('net.minecraft.core.registries.BuiltInRegistries'),
                stats: Java.loadClass('net.minecraft.stats.Stats'),
                rl: Java.loadClass('net.minecraft.resources.ResourceLocation')
            };
        } catch (e) {
            console.error('[title_unlocks] 統計用クラスの読み込みに失敗: ' + e);
            kjsStatClasses = false;
        }
    }
    if (!kjsStatClasses) return null;
    const KJS_BuiltInRegistries = kjsStatClasses.registries;
    const KJS_Stats = kjsStatClasses.stats;
    const KJS_ResourceLocation = kjsStatClasses.rl;
    let found = null;
    ['pixelmon:' + name, 'minecraft:' + name].forEach(id => {
        if (found) return;
        try {
            let key = KJS_ResourceLocation.parse(id);
            if (KJS_BuiltInRegistries.CUSTOM_STAT.containsKey(key)) {
                found = KJS_Stats.CUSTOM.get(KJS_BuiltInRegistries.CUSTOM_STAT.get(key));
            }
        } catch (e) {
            console.error('[title_unlocks] 統計の取得に失敗: ' + id + ' / ' + e);
        }
    });
    if (!found) console.warn('[title_unlocks] 統計が見つかりません: ' + name);
    kjsStatCache[name] = found;
    return found;
}

function kjsStat(player, name) {
    let stat = kjsFindCustomStat(name);
    if (!stat) return 0;
    try {
        return Number(player.stats.get(stat));
    } catch (e) {
        return 0;
    }
}

function kjsAdv(player, id) {
    try {
        return player.isAdvancementDone(id) === true;
    } catch (e) {
        return false;
    }
}

// ------------------------------------------
// 解放条件（称号名 → 条件）
// ------------------------------------------
// 条件の中身は kubejs/config/pokecra/server/titles.json の各称号の unlock
//   count=カウンター / flag=フラグ / stat=統計 / advancement=実績 / titles=持っている称号の数 / any=どれか / always=最初から
const TITLE_CONDITIONS = {};
pkData('server/titles', 'TITLES').list.forEach(t => { if (t.unlock) TITLE_CONDITIONS[t.name] = t.unlock; });

// 条件1つを調べる（元の関数と同じ値を返す：数の比較は true/false、フラグ・実績はそのままの値）
function kjsTitleCond(p, c) {
    if (c.always) return true;
    if (c.any) {
        let r = false;
        for (let i = 0; i < c.any.length; i++) { r = kjsTitleCond(p, c.any[i]); if (r) return r; }
        return r;
    }
    if (c.count !== undefined) {
        let v = kjsTitleGet(p, c.count);
        if (c.minus !== undefined) v = v - kjsTitleGet(p, c.minus);
        return v >= c.min;
    }
    if (c.flag !== undefined) return kjsTitleHasFlag(p, c.flag);
    if (c.stat !== undefined) return kjsStat(p, c.stat) >= c.min;
    if (c.advancement !== undefined) return kjsAdv(p, c.advancement);
    if (c.titles !== undefined) return getPlayerTitles(p).length >= c.titles;
    console.warn('[title_unlocks] 読めない条件: ' + JSON.stringify(c));
    return false;
}

// 称号名 → 判定関数（ここから下の処理は前と同じ形で使う）
const TITLE_RULES = {};
Object.keys(TITLE_CONDITIONS).forEach(t => { TITLE_RULES[t] = p => kjsTitleCond(p, TITLE_CONDITIONS[t]); });

// 条件ではなく、称号引換券（casino_titles.js）でのみ手に入る称号
const TITLE_VOUCHER_ONLY = pkData('server/titles', 'TITLES').list.filter(t => t.voucher).map(t => t.name);

// 起動時に、title_system.js の称号一覧と条件表の食い違いをログに出す
(function () {
    let names = [];
    TITLE_CATEGORIES.forEach(c => c.titles.forEach(t => names.push(t)));
    names.forEach(t => {
        if (!TITLE_RULES[t] && TITLE_VOUCHER_ONLY.indexOf(t) < 0) console.warn('[title_unlocks] 解放条件が未設定の称号: ' + t);
    });
    Object.keys(TITLE_RULES).forEach(t => {
        if (names.indexOf(t) < 0) console.warn('[title_unlocks] 称号一覧にない条件: ' + t);
    });
})();

const KJS_ZONE_TOKYO = Java.loadClass('java.time.ZoneId').of('Asia/Tokyo');
const KJS_ZONED_DATETIME = Java.loadClass('java.time.ZonedDateTime');

function kjsCheckTitles(player) {
    if (TITLE_MOD) { TITLE_MOD.check(player); return; }
    // ログイン時間系のフラグ
    try {
        let loginAt = player.persistentData.getLong('ts_login_at');
        if (loginAt > 0 && Date.now() - loginAt >= 6 * 60 * 60 * 1000) kjsTitleFlag(player, 'long_session');
        let hour = Number(KJS_ZONED_DATETIME.now(KJS_ZONE_TOKYO).getHour());
        if (hour >= 2 && hour < 5) kjsTitleFlag(player, 'night_owl');
    } catch (e) {}

    let owned = getPlayerTitles(player);
    Object.keys(TITLE_RULES).forEach(title => {
        if (owned.indexOf(title) >= 0) return;
        let ok = false;
        try {
            ok = TITLE_RULES[title](player) === true;
        } catch (e) {
            ok = false;
        }
        if (ok) {
            unlockTitle(player, title);
            owned.push(title);
        }
    });
}

// ------------------------------------------
// イベント
// ------------------------------------------
PlayerEvents.loggedIn(event => {
    event.player.persistentData.putLong('ts_login_at', Date.now());
});

// メインワールド以外での死亡（迷子）
EntityEvents.death(event => {
    let entity = event.entity;
    if (!entity || !entity.isPlayer()) return;
    if (String(entity.level.dimension) !== 'minecraft:overworld') {
        kjsTitleCount(entity, 'deaths_away', 1);
    }
});

// 10秒ごとにチェック
let kjsTitleCheckCounter = 0;
ServerEvents.tick(event => {
    if (TITLE_MOD) return;
    kjsTitleCheckCounter++;
    if (kjsTitleCheckCounter % 200 !== 0) return;
    event.server.getPlayers().forEach(player => {
        try {
            kjsCheckTitles(player);
        } catch (e) {
            console.error('[title_unlocks] チェックエラー: ' + e);
        }
    });
});

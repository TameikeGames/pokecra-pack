// ==========================================
// 🏷️ 称号の入手方法（チャットで称号にカーソルを合わせると出る説明）2026-12-05
// ==========================================
// title_system.js の kjsBuildTitlePrefix が、チームの prefix に hoverEvent として付ける。
// 説明は server/titles.json の各称号の how（無い称号は「入手方法：ひみつ」と出る）
// 条件の数字は title_unlocks.js の TITLE_RULES と合わせること
// ==========================================

const TITLE_HOWTO = {};
pkData('server/titles', 'TITLES').list.forEach(t => { TITLE_HOWTO[t.name] = t.how; });

const TITLE_RARITY_JP = {};
Object.keys(pkData('server/titles', 'TITLES').rarities).forEach(k => { TITLE_RARITY_JP[k] = pkData('server/titles', 'TITLES').rarities[k].name; });

// チャットの称号にカーソルを合わせた時の説明（JSON の hoverEvent）
function kjsTitleHoverEvent(title, rarity) {
    let how = TITLE_HOWTO[title] || 'ひみつ';
    return {
        action: 'show_text',
        contents: [
            { text: '称号「' + title + '」\n', color: 'gold', bold: true },
            { text: 'レア度：' + (TITLE_RARITY_JP[rarity] || 'ふつう') + '\n', color: 'gray', bold: false },
            { text: '入手方法：' + how, color: 'white', bold: false }
        ]
    };
}

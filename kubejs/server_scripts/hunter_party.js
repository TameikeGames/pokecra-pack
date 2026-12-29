// ==========================================
// 🤝 完全バニラタグ方式・パーティシステム
// 6人上限 / FF無効 / ノックバック無効
// ==========================================
// 【修正】
// ・EntityEvents.hurt はこのKubeJS(2101)には存在せず、FF無効が空振りしていた
//   → NeoForge の LivingIncomingDamageEvent を直接キャンセルする方式に変更
//     （ダメージ前に止めるので、ノックバックも発生しない）
// ・パーティ用のスコアボードチーム(pty_N)は、二つ名システムの t_名前 チームと
//   取り合いになり毎秒外されていたため廃止。FF無効はスクリプトだけで行う。
//   （副作用：パーティ内の「押し合い無効」はなくなる）
// ※ getPartyNumFromTags は 00_common.js に移動
// ==========================================

// MOD 0.18.0 以上はパーティを MOD が受け持つ（右クリックで招待・/pt・輪郭）。古い MOD の時だけ、このファイルが動く
const PARTY_IN_MOD = (() => { try { Java.loadClass('com.tameikegames.pokecracore.party.Party'); return true } catch (e) { return false } })()

const MAX_PARTY_MEMBERS = pkData('server/hunter_party', 'MAX_PARTY_MEMBERS');
const GLOW_DISTANCE = pkData('server/hunter_party', 'GLOW_DISTANCE');

// ==========================================
// 🧹 旧パーティ用チームの掃除
// ==========================================
ServerEvents.loaded(event => {
    for (let i = 1; i <= 5; i++) {
        event.server.runCommandSilent(`team remove pty_${i}`);
    }
});

// ==========================================
// 🔄 ログイン時リセット
// ==========================================
PlayerEvents.loggedIn(event => {
    if (PARTY_IN_MOD) return;
    let pName = event.player.username;
    for (let i = 1; i <= 5; i++) {
        event.server.runCommandSilent(`tag ${pName} remove kero_pt_${i}`);
    }
});

// ==========================================
// 🛡️ 同パーティへのダメージ無効（ノックバックも無効）
// ==========================================
NativeEvents.onEvent('net.neoforged.neoforge.event.entity.living.LivingIncomingDamageEvent', event => {
    if (PARTY_IN_MOD) return;
    try {
        let victim = event.getEntity();
        if (!victim || !victim.isPlayer()) return;

        let attacker = event.getSource().actual; // 矢・トライデント等は撃った本人が返る（getEntity はこの環境では呼べない）
        if (!attacker) return;

        // 飼い犬など「プレイヤーの持ち物」からの攻撃も対象にする
        if (!attacker.isPlayer() && attacker.owner && attacker.owner.isPlayer()) {
            attacker = attacker.owner;
        }
        if (!attacker.isPlayer()) return;
        if (attacker.username === victim.username) return;

        let attackerParty = getPartyNumFromTags(attacker);
        if (attackerParty !== '' && attackerParty === getPartyNumFromTags(victim)) {
            event.setCanceled(true);
        }
    } catch (e) {
        console.error('[hunter_party] FF判定エラー: ' + e);
    }
});

// ==========================================
// 💬 パーティコマンド
// ==========================================
function kjsPartyMembers(server, num) {
    let members = [];
    server.getPlayers().forEach(p => {
        if (getPartyNumFromTags(p) === num) members.push(p);
    });
    return members;
}

ServerEvents.commandRegistry(event => {
    if (PARTY_IN_MOD) return;
    const { commands: Commands, arguments: Arguments } = event;

    event.register(
        Commands.literal('pt')
            .executes(ctx => {
                const player = ctx.source.player;
                if (!player) return 0;
                player.tell(Text.of("=== 🤝 パーティコマンド ===").aqua());
                player.tell(Text.of("/pt create <1~5>").yellow().append(Text.of(" : パーティを作成する").white()));
                player.tell(Text.of("/pt join <1~5>").yellow().append(Text.of(" : パーティに参加する").white()));
                player.tell(Text.of("/pt leave").yellow().append(Text.of(" : パーティから抜ける").white()));
                player.tell(Text.of("/pt disband").yellow().append(Text.of(" : パーティを解散する").white()));
                return 1;
            })
            .then(
                Commands.argument('args', Arguments.GREEDY_STRING.create(event))
                    .executes(ctx => {
                        const player = ctx.source.player;
                        if (!player) return 0;

                        const args = String(Arguments.GREEDY_STRING.getResult(ctx, 'args')).trim().split(/\s+/);
                        let action = args[0] || '';
                        let num = args[1] || '';
                        let server = ctx.source.server;
                        let pName = player.username;
                        let currentParty = getPartyNumFromTags(player);

                        // RESET
                        if (action === 'reset') {
                            for (let i = 1; i <= 5; i++) {
                                server.runCommandSilent(`tag ${pName} remove kero_pt_${i}`);
                            }
                            player.tell(Text.of("パーティ状態を強制リセットしました！").green());
                            return 1;
                        }

                        // CREATE
                        if (action === 'create') {
                            if (!['1', '2', '3', '4', '5'].includes(num)) {
                                player.tell(Text.of("番号は 1～5 を指定してください。").red());
                                return 1;
                            }
                            if (currentParty !== '') {
                                player.tell(Text.of("すでにパーティに参加しています。先に /pt leave してください。").red());
                                return 1;
                            }
                            if (kjsPartyMembers(server, num).length > 0) {
                                player.tell(Text.of(`パーティ [${num}] はすでに存在しています。`).red());
                                return 1;
                            }

                            server.runCommandSilent(`tag ${pName} add kero_pt_${num}`);
                            player.tell(Text.of(`パーティ [${num}] を作成しました！`).yellow());

                            server.getPlayers().forEach(p => {
                                if (p.username !== pName) {
                                    server.runCommandSilent(
                                        `tellraw ${p.username} [{"text":"【パーティ】 ${pName} がパーティ [${num}] を作成しました！ ","color":"yellow"},{"text":"[ここをクリックして参加]","color":"green","clickEvent":{"action":"run_command","value":"/pt join ${num}"},"hoverEvent":{"action":"show_text","contents":"クリックして参加！"}}]`
                                    );
                                }
                            });
                            player.playSound('minecraft:entity.player.levelup');
                        }

                        // JOIN
                        else if (action === 'join') {
                            if (!['1', '2', '3', '4', '5'].includes(num)) {
                                player.tell(Text.of("番号は 1～5 を指定してください。").red());
                                return 1;
                            }
                            if (currentParty !== '') {
                                player.tell(Text.of("すでにパーティに参加しています。").red());
                                return 1;
                            }
                            let members = kjsPartyMembers(server, num);
                            if (members.length === 0) {
                                player.tell(Text.of(`パーティ [${num}] は現在誰もいません（存在しません）。`).red());
                                return 1;
                            }
                            if (members.length >= MAX_PARTY_MEMBERS) {
                                player.tell(Text.of(`パーティ [${num}] は満員です！ 最大${MAX_PARTY_MEMBERS}人です。`).red());
                                return 1;
                            }

                            server.runCommandSilent(`tag ${pName} add kero_pt_${num}`);
                            player.playSound('minecraft:entity.experience_orb.pickup');
                            player.tell(Text.of(`パーティ [${num}] に参加しました！`).green());
                            members.forEach(p => {
                                p.tell(Text.of(`【パーティ】 ${pName} が参加しました！`).green());
                            });
                        }

                        // LEAVE
                        else if (action === 'leave') {
                            if (currentParty === '') {
                                player.tell(Text.of("パーティに参加していません。").red());
                                return 1;
                            }
                            server.runCommandSilent(`tag ${pName} remove kero_pt_${currentParty}`);
                            player.tell(Text.of("パーティから脱退しました。").yellow());
                            kjsPartyMembers(server, currentParty).forEach(p => {
                                p.tell(Text.of(`【パーティ】 ${pName} が脱退しました。`).yellow());
                            });
                        }

                        // DISBAND
                        else if (action === 'disband') {
                            if (currentParty === '') {
                                player.tell(Text.of("パーティに参加していません。").red());
                                return 1;
                            }
                            kjsPartyMembers(server, currentParty).forEach(p => {
                                p.tell(Text.of(`【パーティ】 パーティ [${currentParty}] が解散されました。`).yellow());
                                server.runCommandSilent(`tag ${p.username} remove kero_pt_${currentParty}`);
                            });
                        }

                        else {
                            player.tell(Text.of("不明なコマンドです。").red());
                        }

                        return 1;
                    })
            )
    );
});

// ==========================================
// 🚪 ログアウト
// ==========================================
PlayerEvents.loggedOut(event => {
    if (PARTY_IN_MOD) return;
    let player = event.player;
    let myParty = getPartyNumFromTags(player);
    if (myParty === '') return;

    event.server.getPlayers().forEach(p => {
        if (p.username !== player.username && getPartyNumFromTags(p) === myParty) {
            p.tell(Text.of(`【パーティ】 ${player.username} がログアウトしたため脱退しました。`).yellow());
        }
    });
    for (let i = 1; i <= 5; i++) {
        event.server.runCommandSilent(`tag ${player.username} remove kero_pt_${i}`);
    }
});

// ==========================================
// 👁️ パーティメンバー表示（1秒ごと）
// ==========================================
let kjsPartyTickCounter = 0;

ServerEvents.tick(event => {
    if (PARTY_IN_MOD) return;
    kjsPartyTickCounter++;
    if (kjsPartyTickCounter % 20 !== 0) return;

    let server = event.server;
    let allPlayers = server.getPlayers();

    allPlayers.forEach(player => {
        let myParty = getPartyNumFromTags(player);
        if (myParty === '') return;

        let partners = [];
        allPlayers.forEach(p => {
            if (p.username !== player.username && getPartyNumFromTags(p) === myParty) {
                partners.push(p);
            }
        });
        if (partners.length === 0) return;

        let distMsgs = [];
        partners.forEach(partner => {
            let isSameDim = String(player.level.dimension) === String(partner.level.dimension);
            let pDist = isSameDim ? Math.round(player.distanceToEntity(partner)) : -1;

            if (isSameDim && pDist <= GLOW_DISTANCE) {
                server.runCommandSilent(`effect give ${partner.username} minecraft:glowing 3 0 true`);
            }
            distMsgs.push(isSameDim ? `${partner.username}(${pDist}m)` : `${partner.username}(別世界)`);
        });

        server.runCommandSilent(
            `title ${player.username} actionbar {"text":"【Party${myParty}】${distMsgs.join(' | ')}","color":"green"}`
        );
    });
});

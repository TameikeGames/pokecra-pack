// 🔎 スポナー産モブの判定の確認用（運営）。
//   /spawnerdebug  … 自分が倒したモブについて、「スポナー産の印」と「湧き方」をチャットに表示する／やめる（切り替え）
//   スポナー産の印（from_spawner）が付いていれば、コインやレアドロップが少なくなる（coin_drops.js）。
const SD_ON = {};
ServerEvents.commandRegistry(event => {
  const { commands: Commands } = event;
  event.register(Commands.literal('spawnerdebug').requires(s => s.hasPermission(2)).executes(ctx => {
    let p = ctx.source.player;
    if (!p) return 0;
    let k = String(p.username);
    SD_ON[k] = !SD_ON[k];
    p.tell(SD_ON[k] ? '§a[スポナー確認] オン：倒したモブの印と湧き方を表示します' : '§7[スポナー確認] オフ');
    return 1;
  }));
});
EntityEvents.death(event => {
  let src = event.source.player;
  if (!src || !SD_ON[String(src.username)]) return;
  let e = event.entity, st = '不明';
  try { st = String(e.getSpawnType()); } catch (x) { }
  let mark = e.tags.contains('from_spawner');
  src.tell('§e[スポナー確認] ' + String(e.type) + ' 印=' + (mark ? '§aあり（スポナー産として少なくなる）' : '§cなし（通常扱い）') + '§e 湧き方=' + st);
});
// Hole Filler Mod のクラフトを無効化する。運営が配布した道具は使用できる。
ServerEvents.recipes(event => {
    event.remove({ mod: "hole_filler_mod" });
});

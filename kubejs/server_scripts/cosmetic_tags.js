// ==========================================
// 👕 Weaver's Cosmetics をアクセサリースロットに対応させる
// ==========================================
ServerEvents.tags('item', event => {
    
    // 🎩 頭（ヘルメット） -> Head / Hat スロットへ
    // weavers_cosmetics と weavers_cosmetics_cosplay 両方の _helmet に一致
    event.add('curios:head', /^weavers_cosmetics.*:.*_helmet$/);
    event.add('accessories:hat', /^weavers_cosmetics.*:.*_helmet$/);

    // 👕 胴（チェストプレート） -> Body / Cape スロットへ
    event.add('curios:body', /^weavers_cosmetics.*:.*_chestplate$/);
    // ※Accessories単体だとBodyがない場合があるため、Cape等にも念のため対応
    event.add('accessories:cape', /^weavers_cosmetics.*:.*_chestplate$/); 

    // 👖 脚（レギンス） -> Legs / Belt スロットへ
    event.add('curios:legs', /^weavers_cosmetics.*:.*_leggings$/);
    event.add('curios:belt', /^weavers_cosmetics.*:.*_leggings$/);
    event.add('accessories:belt', /^weavers_cosmetics.*:.*_leggings$/);

    // 👟 足（ブーツ） -> Feet / Shoes スロットへ
    event.add('curios:feet', /^weavers_cosmetics.*:.*_boots$/);
    event.add('accessories:shoes', /^weavers_cosmetics.*:.*_boots$/);
    
});
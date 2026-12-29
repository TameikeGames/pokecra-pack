// ==========================================
// 🌟 色違いポケモン引換券の抽選対象
// ==========================================
// Pixelmon 9.3.16 の図鑑データから自動生成（2026-11-12）。
// ・進化前（たねポケモン・ベビィ）のみ。進化しないポケモンは SHINY_POOL_SINGLE に分けてある
// ・rental_pokemon.js と同じ禁止リスト（伝説・幻・UB・パラドックス等）＋図鑑データの伝説/幻/UB/パラドックスタグを除外
// 書式: [全国図鑑No, 表示名]
// ==========================================

// 進化しないポケモン（ケンタロス、ラプラス等）も出したい場合は true にする
const SHINY_INCLUDE_SINGLE_STAGE = pkData('server/shiny_ticket_pool', 'SHINY_INCLUDE_SINGLE_STAGE');

const SHINY_POOL_BASE = pkData('server/shiny_ticket_pool', 'SHINY_POOL_BASE');

const SHINY_POOL_SINGLE = pkData('server/shiny_ticket_pool', 'SHINY_POOL_SINGLE');

const SHINY_POOL = SHINY_INCLUDE_SINGLE_STAGE ? SHINY_POOL_BASE.concat(SHINY_POOL_SINGLE) : SHINY_POOL_BASE;

# Skills used — FLOATWORKS (Stealth R3, game mới)

- makefun-game-studio: simulation tách renderer, input action map tường minh, playtest bằng input thật trước screenshot, adversarial self-review trên đúng commit trước gói review. Vanilla JS/canvas (không engine nặng: kèo offline, dossier gọn).
- makefun-design-system: DESIGN.md mini, design tokens một nguồn (config.js + CSS :root), palette vai trò + contrast đo, icon SVG không emoji-icon, thumbnail test 384x240 + grayscale.
- makefun-game-playtest: criterion-1-first (level top-down, lamp-eyes + vision cone, cover, exit trong mọi ảnh), cover là gameplay, HUD chữ lớn đọc được khi thu nhỏ, source chia file một việc.
- makefun-testing-verification: property/invariant checks (cả hai trạng thái nước đều thắng được, công tắc đổi collision+sight ở cả hai khu, thua->retry, chạy thẳng bị phát hiện), determinism của patrol theo sim-time.
- Luật kit best-stealth-game-20261216-1200 (RULES.txt): game tĩnh offline dưới game/, main.ts + vendor/makefun-game.ts nguyên kit, 3-4 screenshot thật 1280px, transcript bundle lúc nộp (không trong phiên dựng này).

## Vòng vá 2 (18/12, review Alan+Dot CHƯA ĐẠT trên 02647be)
Đọc lại cả 4 skill trước khi sửa. game-studio: adversarial repro đúng
số đo Alan/Dot (ray-sweep LOS 4px, W+D 3 delay, đường tắt đáy) làm
test trước/sau; playtest input thật qua CDP. design-system: cover
zoom tương phản stealth, 4 ảnh khác bố cục, HUD responsive px thật
ở 384x240, thumbnail/contact-sheet test. testing-verification:
property cone-boundary giữ nguyên, LOS changed đếm trên lưới 49.226
tia, cả HIGH/LOW vẫn thắng độc lập sau khi thêm hearing/search/creep.

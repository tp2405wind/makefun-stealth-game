# Skills used — FLOATWORKS (Stealth R3, game mới)

- makefun-game-studio: simulation tách renderer, input action map tường minh, playtest bằng input thật trước screenshot, adversarial self-review trên đúng commit trước gói review. Vanilla JS/canvas (không engine nặng: kèo offline, dossier gọn).
- makefun-design-system: DESIGN.md mini, design tokens một nguồn (config.js + CSS :root), palette vai trò + contrast đo, icon SVG không emoji-icon, thumbnail test 384x240 + grayscale.
- makefun-game-playtest: criterion-1-first (level top-down, lamp-eyes + vision cone, cover, exit trong mọi ảnh), cover là gameplay, HUD chữ lớn đọc được khi thu nhỏ, source chia file một việc.
- makefun-testing-verification: property/invariant checks (cả hai trạng thái nước đều thắng được, công tắc đổi collision+sight ở cả hai khu, thua->retry, chạy thẳng bị phát hiện), determinism của patrol theo sim-time.
- Luật kit best-stealth-game-20261216-1200 (RULES.txt): game tĩnh offline dưới game/, main.ts + vendor/makefun-game.ts nguyên kit, 3-4 screenshot thật 1280px, transcript bundle lúc nộp (không trong phiên dựng này).

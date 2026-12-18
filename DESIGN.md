# FLOATWORKS — design mini
1. Mood: trạm bơm đồ chơi lúc chạng vạng, phao tí hon chở hạt giống dưới cone đèn; khác biệt: một công tắc nước đổi đường đi + tầm nhìn cả hai khu, quyết định khóa khi qua sluice. Mắt đèn nghe tiếng lao nhanh và tìm kiếm khi báo động; SHIFT creep lặng.
2. Palette vai trò: nền kem #f6ecd7, mực navy #173a4d, nước teal #1b8a9e / sâu #0f5e75, phao coral #ff6b4a, mắt đèn amber #ffb020, cone vàng trong suốt, vườn xanh #3d9b4f, cảnh báo đỏ #d63a2f. Contrast: navy trên kem ~10:1, trắng trên teal sâu ~6.5:1, navy trên amber ~7:1 (đo bằng script verify).
3. Type: system-ui, thang 13/16/20/28/40, tabular-nums cho timer.
4. Component: HUD pill nước, meter mắt, sơ đồ preview 2 khu, banner, thẻ thắng/thua; states hover/focus cho nút.
5. Layout: HUD trên 76px không che playfield, thanh điều khiển dưới 44px, hai khu nhãn lớn. Viewport nhỏ (<0.62 scale): camera bám phao + HUD chữ px thật (384x240: controls/subtitle 11px, banner 12px, thẻ thắng 12.5px), banner treo dưới HUD không che phao.
6. Depth: bóng mềm dưới vật nổi, viền navy 3px cho vật chặn.
7. Do: hình lớn đọc ở 384x240, cone + cover rõ. Don't: emoji-icon, chữ nội bộ, gradient tím-xanh, chi tiết nhỏ.
8. Responsive: canvas 1280x800 co theo cửa sổ, phím + click công tắc.
9. Screenshot khác bố cục: 01 cover zoom camera cầu phao dưới cone đỏ + badge ! (768x600), 02 LOW reed screens đứng, 03 HIGH S-detour baffle nổi, 04 giao hạt ở vườn. Thumbnail 240px + contact-sheet kiểm trước gói review.

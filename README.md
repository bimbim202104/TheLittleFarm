# The Little Farm 🌻

Game giáo dục cho trẻ 5–10 tuổi: rèn tư duy logic qua các trò chơi trong một nông trại nhỏ.
Chạy **trực tiếp trên trình duyệt**, không cần cài đặt, trên iPad cầm ngang hay cầm dọc đều được (bố cục tự đổi khi xoay máy). Công nghệ: **three.js + TypeScript + Vite**.

Hiện có 2 mini-game: **Picture Sudoku** (Sudoku bằng hình) và **Cân thăng bằng**.

| Cấp độ | Bảng | Kiểu đề |
|---|---|---|
| 4 ô | 2×2, 2 hình | 3 ô có sẵn, tìm 1 ô còn thiếu |
| 9 ô – Dễ | 3×3, 3 hình | Một dấu **?** (giống sách), đọc ngay từ hàng/cột |
| 9 ô – Suy luận | 3×3, 3 hình | Một dấu **?**, phải suy ra ô khác trước (2 bước) |
| 9 ô – Điền hết | 3×3, 3 hình | Điền 3–5 ô trống rồi mới kiểm tra |
| Cân – Dễ | 1–2 cân gợi ý | "1 🐄 = 2 🐖" → 1 🐄 bằng mấy 🐖 / 🐑? (đáp án 2–4) |
| Cân – Suy luận | 2–3 cân gợi ý, xáo trộn | Phải nối 2–3 cân với nhau (đáp án 2–8) |

## Chạy thử

```bash
npm install
npm run dev        # mở http://localhost:5173 (hoặc IP máy tính trên iPad cùng mạng wifi)
npm test           # test bộ sinh đề, chấm điểm, 3 lần thử, phần thưởng
npm run build      # bản tĩnh trong dist/ – đưa lên bất kỳ web host nào
```

Khi nhánh `main` được push, GitHub Actions tự build và đăng lên **GitHub Pages**
(cần bật một lần: *Settings → Pages → Source: GitHub Actions*).

Trên iPad: mở link bằng Safari → *Chia sẻ → Thêm vào MH chính*: game có icon riêng (giỏ trái cây) và mở toàn màn hình như một app.
Icon nằm trong `public/` (khai báo ở `index.html` và `public/manifest.webmanifest`); muốn đổi thì sửa `scripts/icons/icon.html`
rồi chạy `node scripts/icons/make-icons.cjs`.

## Luật chơi đã cài đặt

- Kéo hình vào ô (hoặc **chạm hình rồi chạm ô** – dễ hơn cho bé nhỏ). Chạm/kéo hình đã đặt để lấy ra hoặc đổi.
- **Không chấm khi thả hình.** Nút ✓ chỉ sáng khi đã điền đủ ô; bấm ✓ khi chưa đủ thì các ô trống nhún nhảy để nhắc.
- Mỗi đề có 3 lượt (3 chấm xanh):
  1. Sai lần 1: bảng rung, hình sai lắc. Đáp án được giữ nguyên để bé sửa.
  2. Sai lần 2: như trên + **tô sáng hàng/cột** có hình bị trùng (nếu không thấy trùng thì tô hàng + cột của ô sai).
  3. Sai lần 3: bảng rung, giỏ mất 1 trái (nếu có), chuyển sang **đề mới**. Không khoá, không hiện đáp án.
- Đúng: viền bảng sáng vàng, sao bay, hình đáp án bay vào giỏ, giỏ +1, sang đề mới.

### Cân thăng bằng

- Bên trái cân hỏi có 1 con vật/trái cây; bé **chạm** (hoặc kéo) hình ở khay để bỏ lên đĩa phải, nút **−** hoặc chạm vào đĩa để bớt.
  Số lượng hiện bên cạnh đĩa để bé tập đếm.
- **Cân không nghiêng khi đang bỏ hình** – chỉ khi bấm ✓ cân mới nghiêng (bé phải suy luận, không thử mò).
- Sai: cân nghiêng về phía nặng hơn và rung (bé biết là thiếu hay thừa). Sai lần 2: **viền vàng các cân gợi ý cần dùng**.
  Sai lần 3: trừ 1 trái trong giỏ, sang câu mới – giống hệt Sudoku (dùng chung `games/shared/attempts.ts`).
- Đề sinh tự động: chuỗi vật từ nặng → nhẹ (ngựa > bò > heo …, dưa hấu > dứa > lê …), tỉ lệ 2 hoặc 3 giữa hai vật kề nhau,
  nên không bao giờ có cân vô lý kiểu "1 con bò = 1 con vịt". Test kiểm tra đáp án luôn suy ra được **chỉ từ các cân gợi ý**.

## Kiến trúc

```
src/
  core/            events.ts (event bus), rng.ts (random có seed), storage.ts (localStorage an toàn)
  games/sudoku/    ── logic thuần, không phụ thuộc giao diện ──
    types.ts         SudokuConfig, Puzzle, Grid (hình = chỉ số 0..n-1)
    generator.ts     sinh bảng Latin ngẫu nhiên → ẩn ô → đảm bảo giải được bằng suy luận
    solver.ts        đếm nghiệm, suy luận theo "đợt" (= độ khó)
    validator.ts     tìm ô sai + hàng/cột cần gợi ý
    session.ts       trạng thái 1 lượt chơi: 3 lần thử, đúng/sai/thua
    view/SudokuScreen.ts   ── phần hiển thị three.js, kéo thả, hiệu ứng ──
  games/balance/   types.ts, generator.ts, session.ts (logic) + view/ScaleView.ts (vẽ cân), view/BalanceScreen.ts
  games/shared/    attempts.ts (luật 3 lần thử), GameHud.ts (nút về nhà, giỏ, nút ✓, chấm lượt, hiệu ứng thưởng)
  systems/         rewardManager.ts (giỏ / kho đồ), levelManager.ts (chọn đề, chống lặp, tiến trình), sfx.ts
  render/          engine.ts (camera 1024×768 / 768×1024 co giãn theo chiều máy, pointer events), shapes.ts, tween.ts, ui.ts
  data/            levels.ts (cấu hình cấp độ), symbolSets.ts (bộ hình: trái cây, rau củ, con vật)
  scenes/          MenuScreen.ts
src/assets/        hình SVG, được nhúng vào bản build (thay bằng artwork riêng bất cứ lúc nào)
tests/             vitest
```

Nguyên tắc:

1. **Không có đề cố định.** `generatePuzzle(config)` sinh đề mới mỗi lần; test kiểm tra hàng trăm đề cho mỗi cấp độ:
   đúng luật, ô cần điền được suy ra **duy nhất**, độ khó nằm trong khoảng cấu hình.
2. **4 ô và 9 ô dùng chung một engine.** Khác nhau chỉ ở `data/levels.ts` (`size`, `mode`, `blanks`, `steps`, `givens`).
   Bảng 4×4 cũng chạy được chỉ bằng cách thêm cấu hình.
3. **Phần thưởng tách khỏi trò chơi.** Sudoku chỉ phát sự kiện `puzzle:solved` / `puzzle:failed`;
   `RewardManager` quyết định cộng/trừ và lưu giỏ. Sau này coin, hạt giống, kho đồ nông trại nối vào đây.
4. **Ưu tiên iPad.** Pointer Events (chuột, cảm ứng, bút), hình được nhấc lên trên ngón tay khi kéo,
   vùng chạm rộng, chặn zoom/cuộn trang. Có 2 bố cục: ngang 1024×768 và dọc 768×1024, tự đổi khi xoay máy.

### Thêm mini-game mới (Cân thăng bằng đã làm theo đúng các bước này)

1. Logic thuần trong `src/games/<tên>/` (sinh đề, chấm điểm, dùng `Attempts`) + test.
2. Một `Screen` trong `src/games/<tên>/view/`, dùng `GameHud` cho phần giao diện chung.
3. Thêm cấp độ vào `data/levels.ts` với `gameId` mới, và rẽ nhánh theo `gameId` trong `main.ts`.
4. Khi thắng/thua, phát `puzzle:solved` / `puzzle:failed` – giỏ và tiến trình tự hoạt động.

## Bản quyền hình ảnh

Hình tạm thời: [Twemoji](https://github.com/jdecked/twemoji) – © Twitter/X và cộng đồng, giấy phép
[CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/) (đã ghi nguồn ở màn hình chính).
Không dùng hình scan từ sách bài tập thương mại; thay bằng artwork riêng bằng cách sửa đường dẫn trong `src/data/symbolSets.ts`.

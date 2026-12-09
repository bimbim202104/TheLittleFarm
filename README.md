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
| Cân – Dễ | 2 cân, 3 câu | 2 câu đọc thẳng từ cân + 1 câu nối 2 cân (đáp án 1–4) |
| Cân thăng bằng | 3 cân, 5 câu (như sách) | 3 câu đọc từ cân + 2 câu nối cân (đáp án 1–9) |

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

### Cân thăng bằng (theo trang sách "Cán cân thăng bằng")

- Trên cùng là các **cân gợi ý nối thành chuỗi**: cân 1 nối vật A với B, cân 2 nối B với C, cân 3 nối C với D
  (ví dụ: 1 🐅 = 1 🐃, 1 🐃 = 2 🐘, 2 🐊 = 1 🐘). Tỉ lệ 1:1, 1:2, 1:3; có khi hai bên đều có 2 con, có khi vật nhẹ nằm bên trái.
- Bên dưới là các câu **"A nặng bằng … B"**: mỗi cân có 1 câu đọc thẳng, cộng thêm 1–2 câu phải **nối nhiều cân**
  (ví dụ: 1 🐅 nặng bằng … 🐊 → 4).
- Bé chạm vào ô trống rồi chạm số (hoặc kéo thẻ số 1–9 vào ô). Chạm lại ô đã điền để xoá. Điền đủ mới bấm ✓.
- Sai lần 1: câu sai rung. Sai lần 2: **các cân cần dùng cho câu sai sáng viền vàng**, câu sai tô cam.
  Sai lần 3: trừ 1 trái trong giỏ, sang trang mới – giống hệt Sudoku (dùng chung `games/shared/attempts.ts`).
  Không bao giờ hiện đáp án.
- Đề sinh tự động: chuỗi vật xếp từ nặng → nhẹ (ngựa ≥ bò ≥ heo …, dưa hấu ≥ dứa ≥ lê …) nên không có cân vô lý.
  Test kiểm tra mọi đáp án suy ra được **chỉ từ các cân gợi ý**, và đúng ví dụ trong sách (Câu 5 → 1, 2, 2, 4, 4).

### Âm thanh

- **Nhạc nền**: 4 bản nhạc **CC0** (public domain, dùng tự do) lấy từ OpenGameArt.org, phát ngẫu nhiên nối tiếp nhau
  và vẫn phát tiếp khi chuyển màn. Nhạc được nén mono 64 kbps và chuẩn hoá âm lượng (`src/assets/music/`, danh sách ở `data/music.ts`).
  Nhạc được phát trực tuyến (streaming) nên game vẫn mở nhanh.
  - *Apple Cider* – Zane Little Music
  - *Gone Fishin'* – Memoraphile
  - *Children's Game Music 1 – Picnic* – heartade
  - *Fields of Cabbage* – ARoachIFoundOnMyPillow
- **Tiếng hiệu ứng** được tạo trong trình duyệt bằng Web Audio (`systems/sfx.ts`):
  - Tiếng nhấc và thả hình, tiếng "pop" khi điền số. Mỗi số 1–9 có một nốt riêng, số càng lớn nốt càng cao.
  - Kèn chiến thắng khi đúng, tiếng "boing" khi sai, chuông lấp lánh khi có gợi ý, tiếng "vèo" khi hình bay vào giỏ và tiếng "keng" khi rơi vào giỏ.
  - Nhạc tự nhỏ lại khi có tiếng hiệu ứng lớn hoặc giọng nói.
- **Giọng đọc tiếng Việt**: tạo sẵn bằng **FPT.AI Text-to-Speech** (model FPT.TTS-pro, giọng `std_banmai`, tốc độ 0.9),
  lưu thành file MP3 nhỏ trong `src/assets/voice/` (khoảng 0,5 MB cho 56 câu). Game chỉ phát file nên **API key không bao giờ nằm trong game**.
  - Lời chào ở menu, lời giới thiệu luật chơi khi vào mỗi game.
  - Khen khi đúng, động viên khi sai, nhắc nhìn gợi ý, nhắc điền hết ô.
  - Sudoku: chọn hình ở khay thì nghe tên hình ("quả táo", "con bò"…).
  - Cân: chạm vào một câu hỏi thì nghe đọc câu đó ("Một con ngựa nặng bằng mấy con bò?"), điền số thì nghe đọc số.
  - Nếu thiếu file thì dùng giọng tiếng Việt có sẵn của máy.

  Đổi hoặc thêm câu nói: sửa `src/data/voice-lines.json` rồi chạy (cần Node 18+ và ffmpeg):

  ```bash
  FPT_API_KEY=... npm run voice
  ```

  Chỉ những câu mới hoặc đã sửa mới được tạo lại. Đổi giọng: `FPT_VOICE=fci_phuongan npm run voice -- --force`
  (các giọng: `std_banmai`, `fci_phuongan` (nữ); `fci_vietkhoa`, `fci_xuantoan`, `std_quanganh` (nam)).
  Key lấy ở neo.fpt.ai → API Keys và được gửi qua header `api-key`.
- Nút loa ở góc trên bên trái (ở menu và trong game). Mỗi lần chạm chuyển sang chế độ tiếp theo: nhạc và tiếng → chỉ tiếng → tắt hết. Lựa chọn được lưu lại cho lần sau.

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

# Cấu trúc Next.js (App Router) — chuẩn copy file sau convert

Tài liệu này mô tả **cây thư mục gợi ý** để dán các file `.tsx` sinh ra từ tool **HTML → Next.js** (Gemini). Khớp với phân loại **layout / page / component** trong ứng dụng.

Dự án dùng **Next.js 16+**, **App Router**, alias `@/*` trỏ về root (theo `tsconfig.json`).

---

## Cây thư mục gợi ý

```text
project-root/
├── app/
│   ├── layout.tsx          # Root layout: <html>, <body>, font, providers
│   ├── page.tsx            # Route "/" — ghép các section
│   ├── globals.css
│   ├── favicon.ico
│   └── (marketing)/        # Tuỳ chọn: route group, không đổi URL
│       ├── layout.tsx      # Layout nhánh (header/footer riêng nhánh)
│       └── page.tsx
├── components/
│   ├── ui/                 # Nhỏ, tái sử dụng: Button, Card, Badge…
│   │   └── Button.tsx
│   └── sections/        # Khối lớn theo trang: Hero, Menu, Footer…
│       ├── HeroSection.tsx
│       └── SiteHeader.tsx
├── lib/                    # Hàm tiện ích, không phải UI
├── public/                 # Ảnh tĩnh, favicon, v.v.
├── next.config.ts
├── package.json
└── tsconfig.json
```

---

## Quy tắc đặt file (mapping sau convert)

| Phân loại (tool) | File đặc trưng        | Vị trí chuẩn |
|------------------|-----------------------|--------------|
| **layout**       | `layout.tsx` / `.jsx` | `app/layout.tsx` hoặc `app/(group)/layout.tsx` |
| **page**         | `page.tsx` / `.jsx`   | `app/page.tsx` hoặc `app/[segment]/page.tsx` |
| **component**    | mọi tên khác          | `components/ui/…` hoặc `components/sections/…` |

- **Layout**: khung `html`/`body`, font, metadata layout-level, shell dùng chung nhiều route.
- **Page**: một URL cụ thể; nên **mỏng**: import và xếp các section từ `components/sections/`.
- **Component**: không tạo route; export component để page/layout import.

---

## Cách copy sau khi convert

1. **Backup** `app/layout.tsx` và `app/page.tsx` nếu đã có nội dung — tránh ghi đè nhầm.
2. Với từng file trong kết quả convert:
   - Đường dẫn trong output (vd. `components/sections/Hero.tsx`) → tạo đúng thư mục trong repo và **dán nội dung file**.
   - `app/layout.tsx` / `app/page.tsx` → **merge** tay nếu bạn đã có root layout/page (gộp `children`, metadata, import).
3. Sửa import: tool thường dùng `@/components/...` — đảm bảo `tsconfig.json` có `"paths": { "@/*": ["./*"] }` (hoặc `["./src/*"]` nếu dùng thư mục `src/` — xem mục dưới).

---

## Biến thể `src/`

Nếu project dùng `src/app` thay vì `app/`:

```text
src/
├── app/
│   ├── layout.tsx
│   └── page.tsx
└── components/
    ├── ui/
    └── sections/
```

Khi đó cần chỉnh `paths` trong `tsconfig.json` cho khớp (vd. `@/*` → `./src/*`) và copy file vào đúng chỗ dưới `src/`.

---

## Gợi ý nhanh

- **Ảnh**: đặt file trong `public/` (vd. `public/images/hero.jpg`) và tham chiếu `/images/hero.jpg` trong props hoặc `<img src="…" />`.
- **`"use client"`**: chỉ thêm ở đầu file khi dùng hook, state, hoặc listener trình duyệt; layout/page có thể là Server Component.
- **Trùng tên**: nếu convert sinh `app/layout.tsx` mà repo đã có, đừng xóa bản cũ — hợp nhất `children`, `metadata`, và stylesheet.

---

## Liên hệ với pipeline JSON

Khi bấm **Copy pipeline JSON** trên UI, mỗi phần tử `files` có `path` và `category` — dùng để kiểm tra đã copy đủ **layout / page / component** trước khi chạy `npm run dev`.

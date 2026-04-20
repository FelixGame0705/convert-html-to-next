# API: Sản phẩm, Tin tức, Đơn hàng (cho Frontend)

Tài liệu này mô tả REST API trong NestJS (`src/modules`) cho **catalog (product / product_categories)**, **news (news, news_categories, tags, news_tags)** và **orders (orders, order_items)**. Mọi route đều có tiền tố **`/api`**.

## Chuẩn chung

### Base URL

- API: `{ORIGIN}/api/...`
- Swagger (khi bật, xem `main.ts`): `{ORIGIN}/api/docs`

### Xác thực

- Header: `Authorization: Bearer <access_token_jwt>`
- Token lấy từ `POST /api/auth/login` hoặc `POST /api/auth/register`.
- User thuộc **một tenant**; dữ liệu luôn được lọc theo `tenant_id` của user (không cần gửi tenant trên URL).

### Định dạng response thành công

Toàn bộ handler (trừ vài endpoint đặc biệt có `@SkipResponseWrap`) trả về:

```json
{
  "success": true,
  "data": <payload>
}
```

### Lỗi

HTTP status 4xx/5xx; body dạng `{ "success": false, "error": { ... } }` (chi tiết theo `HttpExceptionFilter`).

### Phân trang (danh sách)

Query:

| Tham số    | Mặc định | Giới hạn                          |
|------------|----------|-----------------------------------|
| `page`     | `1`      | số nguyên dương                 |
| `pageSize` | `12`     | tối đa **100**                  |

Payload `data` khi phân trang:

```json
{
  "items": [ ... ],
  "meta": {
    "page": 1,
    "pageSize": 12,
    "total": 42,
    "totalPages": 4
  }
}
```

### Vai trò Admin

- **Admin** = user có role code admin (theo `UserPrivilegeService` / `ROLE_CODE_ADMIN`).
- Endpoint có `AdminGuard`: chỉ admin mới gọi được.

---

## Mô hình dữ liệu (bảng & quan hệ)

### Catalog

| Bảng PostgreSQL      | Entity        | Quan hệ chính |
|----------------------|---------------|---------------|
| `product_categories` | `ProductCategory` | `tenant` → N danh mục |
| `products`           | `Product`     | thuộc `product_categories`; SKU **unique** theo `(tenant_id, sku)` |

**Cột chính `products`:** `id`, `tenant_id`, `product_category_id`, `name`, `sku`, `price` (numeric, API dùng chuỗi), `quantity`, `context`, `attributes` (jsonb), `status`, `created_at`.

**`products.status`:** `active` | `nonactive` | `out_of_stock`.

**Lưu ý:** User **không phải admin** khi không filter `status` thường chỉ thấy sản phẩm **`active`**. Filter `status=out_of_stock` **chỉ admin**. Chi tiết trong `ProductsService`.

### News

| Bảng             | Entity          | Quan hệ |
|------------------|-----------------|---------|
| `news_categories`| `NewsCategory`  | tin thuộc một danh mục |
| `news`           | `News`          | `category_id` → `news_categories`; slug **unique** `(tenant_id, slug)` |
| `tags`           | `Tag`           | thẻ độc lập |
| `news_tags`      | `NewsTag`       | khóa chính ghép `(tenant_id, news_id, tag_id)` — liên kết tin ↔ tag |

**`news` / categories / tags (EntityWithStatus):** `status`: `active` | `nonactive` (mặc định `active`).

**`news`:** thêm `title`, `slug`, `published_at` (nullable, ISO 8601).

### Orders

| Bảng          | Entity      | Quan hệ |
|---------------|-------------|---------|
| `orders`      | `Order`     | thuộc `users` (`user_id` = chủ đơn) |
| `order_items` | `OrderItem` | thuộc `orders`, tham chiếu `products` |

**`orders.status`:** `pending` | `confirmed` | `processing` | `shipped` | `delivered` | `completed` | `cancelled`.

**`order_items`:** `quantity`, `unit_price`, `selected_attributes` (jsonb), `status` (`active` | `nonactive`). Sau khi thêm/sửa/xóa line, service **tự cập nhật** `orders.total_amount` từ các dòng `active`.

**Quyền xem/sửa đơn:** User thường chỉ thấy đơn của chính mình; **admin** xem mọi đơn trong tenant và có thể filter `userId` (UUID). `GET /orders` với `search` chỉ hỗ trợ tìm theo **UUID đơn**.

**Không sửa line khi đơn** `cancelled` hoặc `completed` (`OrderItemsService.assertOrderMutable`).

### Bảng liên quan khác (ngoài phạm vi chi tiết)

- **`shipments`:** gắn với `order_id` — API riêng `src/modules/shipments` nếu FE cần theo dõi giao hàng.

Script SQL tham khảo: `init-sql/db-web-spark-gon-star.sql.example` (có thể khác nhẹ so với TypeORM `onDelete` trong entity; khi tích hợp DB nên ưu tiên migration/entity thực tế).

---

## Product categories — `/api/product-categories`

Tất cả: `JwtAuthGuard`.

| Method | Path | Guard thêm | Mô tả |
|--------|------|------------|--------|
| POST   | `/api/product-categories` | **Admin** | Tạo danh mục |
| GET    | `/api/product-categories` | — | Danh sách (phân trang) |
| GET    | `/api/product-categories/:id` | — | Chi tiết (UUID) |
| PATCH  | `/api/product-categories/:id` | **Admin** | Cập nhật |
| DELETE | `/api/product-categories/:id` | **Admin** | Xóa |

**Query `GET`:** `status`, `search`, `createdAtFrom`, `createdAtTo`, `page`, `pageSize`.

**Body `POST` (`CreateProductCategoryDto`):**

- `code` (string, 1–128)
- `name` (string, 1–255)
- `status` (optional): `active` | `nonactive`

**Body `PATCH` (`UpdateProductCategoryDto`):** các field trên, tất cả optional.

---

## Products — `/api/products`

Tất cả: `JwtAuthGuard`.

| Method | Path | Guard thêm | Mô tả |
|--------|------|------------|--------|
| POST   | `/api/products` | **Admin** | Tạo SP |
| GET    | `/api/products` | — | Danh sách |
| GET    | `/api/products/:id` | — | Chi tiết + join `productCategory` |
| PATCH  | `/api/products/:id` | **Admin** | Cập nhật |
| DELETE | `/api/products/:id` | **Admin** | Xóa |

**Query `GET`:**

- `categoryId` (UUID)
- `status` — admin có thể dùng đủ; user thường bị giới hạn (xem trên); `out_of_stock` **chỉ admin**
- `search` — ILIKE trên name, sku, context, code/name danh mục
- `priceMin`, `priceMax`, `quantityMin`, `quantityMax` (số / decimal theo parser backend)
- `createdAtFrom`, `createdAtTo`
- `page`, `pageSize`

**Body `POST` (`CreateProductDto`):**

| Field | Bắt buộc | Ghi chú |
|-------|----------|---------|
| `productCategoryId` | Có | UUID |
| `name` | Có | max 255 |
| `sku` | Có | max 128, unique trong tenant |
| `price` | Có | chuỗi decimal, max 20 ký tự |
| `quantity` | Không | int ≥ 0, mặc định 0 |
| `context` | Không | max 5000 |
| `attributes` | Không | object JSON |
| `status` | Không | `active` \| `nonactive` \| `out_of_stock` |

**Body `PATCH` (`UpdateProductDto`):** như trên, tất cả optional.

---

## News categories — `/api/news-categories`

Tất cả: `JwtAuthGuard`.

| Method | Path | Guard thêm | Ghi chú |
|--------|------|------------|---------|
| POST   | `/api/news-categories` | **Không** (mọi user đăng nhập) | Tạo danh mục tin |
| GET    | `/api/news-categories` | — | Danh sách |
| GET    | `/api/news-categories/:id` | — | Chi tiết |
| PATCH  | `/api/news-categories/:id` | **Admin** | Cập nhật |
| DELETE | `/api/news-categories/:id` | **Admin** | Xóa |

**Query `GET`:** `status`, `search`, `createdAtFrom`, `createdAtTo`, `page`, `pageSize`.

**Body `POST` / `PATCH`:** giống pattern product category (`code`, `name`, optional `status`).

---

## Tags — `/api/tags`

| Method | Path | Guard thêm |
|--------|------|------------|
| POST   | `/api/tags` | **Admin** |
| GET    | `/api/tags` | — |
| GET    | `/api/tags/:id` | — |
| PATCH  | `/api/tags/:id` | **Không** (user đăng nhập bất kỳ) |
| DELETE | `/api/tags/:id` | **Admin** |

**Query `GET`:** `status`, `search`, `createdAtFrom`, `createdAtTo`, `page`, `pageSize`.

**Body `CreateTagDto` / `UpdateTagDto`:** `code`, `name`, optional `status` (`active` | `nonactive`).

---

## News — `/api/news`

| Method | Path | Guard thêm |
|--------|------|------------|
| POST   | `/api/news` | **Admin** |
| GET    | `/api/news` | — |
| GET    | `/api/news/:id` | — |
| PATCH  | `/api/news/:id` | **Admin** |
| DELETE | `/api/news/:id` | **Admin** |

**Query `GET`:** `categoryId`, `status`, `search`, `createdAtFrom`, `createdAtTo`, `publishedAtFrom`, `publishedAtTo`, `page`, `pageSize`.

**Body `POST` (`CreateNewsDto`):**

- `categoryId` (UUID)
- `title` (1–500)
- `slug` (1–255)
- `status` (optional): `active` | `nonactive`
- `publishedAt` (optional): ISO 8601 string

**Body `PATCH` (`UpdateNewsDto`):** các field trên, optional.

---

## News tags (liên kết tin–tag) — `/api/news-tags`

| Method | Path | Query / Body | Guard |
|--------|------|--------------|--------|
| POST   | `/api/news-tags` | Body: `newsId`, `tagId`, optional `status` | **Admin** |
| GET    | `/api/news-tags` | `newsId` và/hoặc `tagId`; cả hai → một bản ghi; + filter ngày, phân trang | — |
| PATCH  | `/api/news-tags` | **Bắt buộc** query: `newsId`, `tagId` (UUID). Body: `UpdateNewsTagDto` (`status` optional) | **Admin** |
| DELETE | `/api/news-tags` | Query: `newsId`, `tagId` | **Admin** |

---

## Orders — `/api/orders`

| Method | Path | Mô tả |
|--------|------|--------|
| POST   | `/api/orders` | Tạo đơn cho **chính user** (`user_id` = current user) |
| GET    | `/api/orders` | Admin: toàn tenant + optional `userId`. User: chỉ đơn của mình |
| GET    | `/api/orders/:id` | Chi tiết (có join `user` trong service) |
| PATCH  | `/api/orders/:id` | Cập nhật (kiểm tra quyền như trên) |
| DELETE | `/api/orders/:id` | Xóa (cùng quyền) |

**Query `GET`:** `status`, `userId` (UUID, **admin**), `search` (UUID đơn), `amountMin`, `amountMax`, `createdAtFrom`, `createdAtTo`, `page`, `pageSize`.

**Body `POST` (`CreateOrderDto`):**

- `totalAmount` (optional): chuỗi decimal, max 20 — mặc định `"0"` (sẽ đồng bộ khi có `order_items`)
- `status` (optional): một trong các giá trị `ORDER_STATUSES` ở trên, mặc định `pending`

**Body `PATCH` (`UpdateOrderDto`):** `status`, `totalAmount` (optional).

---

## Order items — `/api/order-items`

| Method | Path | Ghi chú |
|--------|------|---------|
| POST   | `/api/order-items` | Chỉ khi đơn chưa `cancelled`/`completed` và user có quyền trên đơn |
| GET    | `/api/order-items` | **Bắt buộc** `orderId` (UUID). Trả về items + relation `product`, phân trang |
| GET    | `/api/order-items/:id` | Chi tiết + `product`, `order` |
| PATCH  | `/api/order-items/:id` | Cập nhật line; sau đó recalc `total_amount` |
| DELETE | `/api/order-items/:id` | Xóa line; recalc tổng |

**Body `POST` (`CreateOrderItemDto`):**

- `orderId`, `productId` (UUID)
- `quantity` (int 1…999999)
- `unitPrice` (chuỗi decimal, max 20)
- `selectedAttributes` (optional object)

**Body `PATCH` (`UpdateOrderItemDto`):** `quantity`, `unitPrice`, `selectedAttributes`, `status` — tất cả optional.

---

## Gợi ý tích hợp Frontend

1. Lưu JWT (memory / httpOnly cookie tùy kiến trúc FE), gửi kèm mọi request `GET/POST/PATCH/DELETE` tới `/api/...`.
2. Luôn đọc payload từ `response.data.data` sau khi axios/fetch unwrap (tuỳ client; server trả `{ success, data }`).
3. Danh sách: dùng `meta.total`, `meta.totalPages` để pagination UI.
4. Luồng đặt hàng: `POST /orders` → một hoặc nhiều `POST /order-items` với `orderId` → `GET /orders/:id` và/hoặc `GET /order-items?orderId=...` để hiển thị giỏ/tổng tiền đã sync.

Nếu cần bản OpenAPI đầy đủ toàn hệ thống, dùng Swagger tại `/api/docs` khi môi trường cho phép.

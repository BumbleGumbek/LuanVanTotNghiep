# AI MEMORY

> Đây là tài liệu bộ nhớ của dự án.
>
> Mục tiêu:
>
> - Không phải audit lại project khi mở ChatGPT mới.
> - Không phụ thuộc vào trí nhớ của AI.
> - Mọi thay đổi phải cập nhật vào file này.
> - Đây là tài liệu duy nhất ChatGPT phải đọc trước khi sửa code.

---

# CHATGPT WORKFLOW

## Quy tắc bắt buộc

- Không được đoán.
- Không được refactor nếu chưa được yêu cầu.
- Không được đổi workflow.
- Không được đổi business.
- Không được tự thêm Model.
- Không được tự thêm Collection.
- Không được tự đổi Schema.
- Không được tự đổi Enum.

Nếu thiếu file:

=> Báo thiếu file.

Nếu chưa đọc file:

=> Báo chưa đủ dữ liệu.

Không được tưởng tượng code.

Luôn sửa theo thứ tự:

1. Đọc file
2. Phân tích
3. Chỉ đúng vị trí
4. Đưa code thay thế
5. Giải thích ngắn gọn

Không được viết:

- Có thể...
- Nên...
- Tôi nghĩ...
- Có lẽ...

Nếu biết:

=> Chỉ đúng file.

=> Chỉ đúng đoạn.

=> Viết code.

Nếu không biết:

=> Yêu cầu file.

---

# PROJECT OVERVIEW

- **Tên dự án:** Luna Jewelry
- **Mục tiêu dự án:** Xây dựng hệ thống Thương mại điện tử Bán lẻ (B2C) tích hợp Quản trị Chuỗi cung ứng nhập hàng (B2B). Cung cấp nền tảng từ mua sắm, thanh toán trực tuyến cho khách lẻ đến quản lý toàn diện quy trình Báo giá (Quotation), Đặt hàng (Purchase Order), và Nhập kho cho Nhà cung cấp/Admin.
- **Công nghệ sử dụng:** NodeJS, ExpressJS, Handlebars (HBS) Template Engine, jQuery, HTML5/CSS3, Bootstrap.
- **Kiến trúc:** Monolithic MVC (Model-View-Controller) render trực tiếp trên Server-side. Logic điều khiển (Controller) được tích hợp trực tiếp trong thư mục `routes/`.
- **Database:** MongoDB, tương tác qua thư viện Mongoose ODM.
- **Authentication:** Session-based Authentication (sử dụng `express-session` & `passport`), tích hợp Flash message. Cơ chế phân quyền (RBAC) kiểm soát URL thông qua Middleware `authorization.js` (gồm 4 Role: `admin`, `customer`, `warehouse`, `supplier`).
- **Storage:** Lưu trữ tĩnh trên Local Server. Sử dụng thư viện `multer` xử lý Upload ảnh đa phần (multipart/form-data) vào thư mục `public/uploads/`.
- **Payment:** Tích hợp cổng thanh toán nội địa PayOS (Chuyển khoản / Quét mã QR) thông qua Webhook và Callback return URL.
- **Các module lớn:**
  1. **B2C Customer (Bán lẻ):** Auth, Hiển thị danh mục/sản phẩm, Giỏ hàng Session/DB, Checkout, Quản lý Đơn hàng, Lịch sử mua, Đánh giá (Review), Theo dõi đơn hàng (Tracking), Wishlist.
  2. **B2B Supply Chain (Cung ứng):** Khởi tạo Yêu cầu báo giá (RFQ) -> Giao diện Supplier báo giá (Quotation, upload file Excel `SheetJS`) -> Chốt Đơn đặt hàng (Purchase Order) -> Giao/Kiểm hàng (Warehouse Check) -> Khởi tạo Phiếu nhập kho (Stock Import).
  3. **Quản trị (Admin):** Master Data CRUD (Product, Brand, Category, Coupon); Quản lý User; Theo dõi tiến trình Đơn hàng; Thống kê và Doanh thu cơ bản.
  4. **Kho bãi (Inventory):** Quản lý tồn kho theo chiều sâu (Biến thể `variants: { size, quantity }`). Trừ hàng khi đóng gói (`Shipping`) và Cộng hàng khi nhập kho thành công (`ImportCode`).

---

# ARCHITECTURE

- **Folder Structure:**
  - `models/`: Chứa các Mongoose schemas (định nghĩa cấu trúc database).
  - `views/`: Chứa các Handlebars templates (`.hbs`), chia làm `home/` (khách) và `admin/` (quản trị, kho, nhà cung cấp).
  - `routes/`: Đóng vai trò vừa là Router vừa là Controller chứa toàn bộ business logic.
  - `helpers/`: Các file xử lý logic chuyên sâu độc lập (tính tổng tiền giỏ hàng, trừ kho, gửi mail).
  - `middlewares/`: Chứa các interceptor xử lý phân quyền (`authorization.js`) và xử lý file upload (`upload.js`).
  - `public/`: Chứa assets tĩnh (CSS, JS DOM manipulation client-side, thư viện frontend, và ảnh uploads).

- **app.js:**
  File khởi chạy gốc của toàn hệ thống (Entry point). Khởi tạo kết nối MongoDB, cấu hình `express-session`, `passport`, định nghĩa các `Handlebars Custom Helpers` toàn cục (`eq`, `formatCurrency`, `formatDate`...), và mount tất cả các Router vào ứng dụng.

- **Routes:**
  Tập trung xử lý logic nghiệp vụ. Các routes quan trọng:
  - `home.js`, `cart.js`: Luồng B2C cho khách hàng, xử lý giỏ hàng, thanh toán (PayOS webhook).
  - `admin.js`, `product.js`, `category.js`, `coupon.js`: Quản trị master data.
  - `admin-order.js`: Quản lý đơn hàng khách, đổi trạng thái (chứa lệnh gọi trừ kho).
  - `request-for-quotation.js`, `supplier-request-for-quotation.js`: B2B Yêu cầu báo giá và nhận báo giá.
  - `purchase-order.js`: Chốt Đơn đặt hàng và Kiểm kho thực tế (chứa lệnh cộng tồn kho tự động).

- **Models:**
  Sử dụng thư viện Mongoose ODM. Các entity cốt lõi bao gồm: `User`, `Product`, `Order`, `Cart`, `Coupon`, `RequestForQuotation`, `Quotation`, `PurchaseOrder`, `StockImport`. Quan hệ giữa các bảng được tạo liên kết thông qua `ObjectId` (`ref`).

- **Views:**
  Template engine Handlebars. Gồm 2 file layout master chính:
  - `layouts/home.hbs`: Dành cho toàn bộ giao diện khách hàng.
  - `layouts/admin.hbs`: Dùng chung cho Admin, Thủ kho, và Nhà cung cấp (giao diện phân theo Role).

- **Helpers:**
  Đóng gói logic xử lý ngầm và dùng chung:
  - `inventory-helper.js`: Hàm `deductInventory` và `rollbackInventory` sử dụng lệnh atomic `$elemMatch` và `$inc` để thao tác kho DB an toàn.
  - `cart-merge-helper.js`: Hợp nhất giỏ hàng Local Session vào giỏ hàng DB khi người dùng tiến hành đăng nhập.
  - `order-helper.js`: Xử lý tạo mới Order Document.
  - `mail-helper.js`: Gửi email thông báo tự động (Nodemailer).

- **Middlewares:**
  - `authorization.js`: Bảo vệ các URL trái phép. Gồm kiểm tra `ensureAuthenticated` (kiểm tra login) và phân quyền chặt chẽ `hasRole(...)` (RBAC - Role-Based Access Control).
  - `upload.js`: Cấu hình Multer để lưu file ảnh cục bộ trong thư mục `public/uploads/`.

- **Public:**
  Chứa giao diện tĩnh, CSS (Bootstrap, Custom styles) và các file JS phục vụ Client-side:
  - Thư viện như jQuery, Chart.js, SheetJS, SweetAlert.
  - Custom script gọi AJAX, thao tác DOM form submit, ví dụ: `quotation-create.js` (parse mảng Excel báo giá bằng Client-side), `rfq-create.js` (tạo nháp sản phẩm).

- **Config:**
  Mọi cấu hình liên quan đến môi trường (DB URL, Port, Session Secret, Email configs, PayOS API Keys) thường được tham chiếu từ process environment hoặc gắn trực tiếp ở `app.js`.

- **Luồng request:**
  `Client Request` -> `app.js` -> `Middlewares (Auth/Role/Upload)` -> `Routes (Controllers)` -> Gọi `Helpers` (Nếu cần) -> `Models (Mongoose)` truy vấn Database -> Xử lý dữ liệu -> Trả về `res.render(Views)` hoặc `res.redirect()`.

---

# BUSINESS RULES

- **Customer (Khách hàng):** 
  - Đăng ký/Đăng nhập tự do. Không được phép truy cập bất kỳ route `/admin/*` nào.
  - Phải đăng nhập mới được Checkout, xem My Orders, Profile.
  - Được phép đánh giá (Review) sản phẩm.
- **Admin (Quản trị viên):** 
  - Toàn quyền truy cập mọi menu trong `/admin`.
  - Quản lý Master Data (CRUD Sản phẩm, Danh mục, User, Mã giảm giá, Doanh thu).
  - Khởi tạo RFQ và duyệt Purchase Order. Chuyển trạng thái Đơn hàng B2C.
- **Store Manager (Quản lý cửa hàng):** 
  - Được định nghĩa trong Schema `User.role` (`store_manager`). Tuy nhiên, trong source code hiện tại, role này chưa được phân luồng route chuyên biệt mà thường chia sẻ quyền chung với Admin hoặc chưa bọc Middleware cụ thể.
- **Warehouse (Thủ kho):** 
  - Giới hạn quyền truy cập. Chỉ được vào `/admin/inventory`, `/admin/orders` (để giao hàng), `/admin/purchase-order` và `/admin/stock-import` (để nhận hàng).
  - Không được cấu hình Sản phẩm hay sửa Doanh thu.
- **Supplier (Nhà cung cấp):** 
  - Bị khóa trong vùng `/admin/supplier/*`. 
  - Chỉ nhìn thấy các Yêu cầu báo giá (RFQ) được Admin gửi đích danh.
  - Chức năng duy nhất là điền và nộp Báo giá (Quotation).
- **Order (Đơn hàng B2C):** 
  - Luồng trạng thái: `PendingPayment` -> `Paid` -> `Shipping` -> `Completed` (hoặc `Cancelled`).
  - Khách hàng không được có 2 đơn hàng ở trạng thái chờ thanh toán cùng lúc.
- **Checkout:** 
  - Đọc giá `salePrice` trực tiếp từ Database Mongoose, không tin tưởng giá trị truyền từ Client (ngoại trừ session `buyNowItem` lấy từ DB trước đó).
- **Coupon (Mã giảm giá):** 
  - Chỉ được áp dụng nếu tổng tiền giỏ hàng (`totalPrice`) >= `coupon.minOrderValue`.
  - Hết hiệu lực khi: Ngày hiện tại vượt quá `coupon.expiryDate` HOẶC số lần sử dụng (`usedCount`) đạt ngưỡng (`usageLimit`).
- **Inventory (Tồn kho):** 
  - **Trừ kho:** KHÔNG bị trừ lúc khách thanh toán. CHỈ bị trừ khi Admin/Warehouse chuyển trạng thái Order sang `Shipping` (Dùng lệnh an toàn `$elemMatch` và `$inc`).
  - **Cộng kho:** Bị cộng lên tự động khi Warehouse thao tác Nhập kho (Check) từ Supplier. Hoặc cộng trả lại (Rollback) nếu Order B2C bị Cancel.
- **RFQ (Yêu cầu báo giá):** 
  - Tạo bởi Admin. Chứa tên hàng hóa (có thể là hàng nháp chưa có trong DB). Phát sóng đến nhiều Supplier cùng lúc.
- **Quotation (Báo giá):** 
  - Do Supplier điền dựa trên RFQ. Được phép đề xuất sản phẩm mới, upload ảnh mới, đưa ra giá nhập `proposedPurchasePrice`. Có thể lưu nháp (Draft) hoặc Nộp (Submitted).
- **Purchase Order (Đơn đặt hàng PO):** 
  - Do Admin chốt từ 1 Quotation của Supplier. 
  - Status: `PendingConfirmation` -> `Confirmed` -> `Delivered` -> `Imported`.
- **Stock Import (Phiếu nhập kho):** 
  - Tự động sinh ra khi Warehouse đếm hàng thực tế.
  - Lưu lại ID người đếm, số lượng thực tế, tự động sinh mã phiếu (dùng `StockImport.countDocuments() + 1`).
  - Nếu Product chưa tồn tại: -> tạo Product mới.
  - Nếu Product đã tồn tại:
    - quantity cộng dồn.
    - purchasePrice cập nhật theo lần nhập gần nhất.
    - description giữ nguyên.
    - shortDescription giữ nguyên.
    - category giữ nguyên.
    - brand giữ nguyên.
    - material giữ nguyên.
    - filters giữ nguyên.
    - nếu chưa có ảnh chính thì lấy ảnh từ PO.
    - nếu đã có ảnh chính thì giữ nguyên.
    - ảnh mới chỉ append vào images[] nếu chưa tồn tại.
- **Review (Đánh giá):** 
  - Khách hàng chỉ được Review nếu trạng thái Order chứa sản phẩm đó là `Completed`. 
  - Đánh giá phải được Admin kiểm duyệt (status `true/false`) mới hiện lên web.
- **Brand / Category (Thương hiệu / Danh mục):** 
  - Hoạt động độc lập làm Master Data, map với Product qua `ObjectId`.
- **SKU / Product:** 
  - Mỗi Product chứa một mảng `variants: [{ size, quantity }]`.
  - Khi Supplier báo giá 1 món hàng chưa có trong DB, lúc Nhập kho hệ thống sẽ **Tự động sinh ra Product mới** và tự động tính `salePrice = purchasePrice * DEFAULT_MARKUP`.
- **Ảnh (Images) & Cloudinary:** 
  - Đã tích hợp và sử dụng thành công Cloudinary. 
  - Toàn bộ file ảnh được upload trực tiếp lên đám mây thông qua `multer-storage-cloudinary` (cấu hình tại `middlewares/upload.js` và `config/cloudinary.js`).
- **PayOS (Thanh toán):** 
  - Cổng thanh toán quét mã QR. 
  - Webhook/Callback url trả về sẽ tìm ID đơn hàng và tự động cập nhật trạng thái `paymentStatus = 'Paid'`, `order.status = 'Paid'`.

---

# WORKFLOWS

## 1. Luồng Mua hàng B2C (Customer -> Order)

```mermaid
graph TD
    Customer([Customer]) -->|1. Thêm vào giỏ| Cart(Cart)
    Cart -->|2. Xác nhận| Checkout(Checkout)
    Checkout -->|3. Chọn chuyển khoản| PayOS(PayOS)
    PayOS -->|4. Webhook / Return| Order{Order}
    
    Order -->|Trạng thái Paid| PendingShipping[Chờ giao hàng]
    PendingShipping -->|5. Admin duyệt| Shipping(Shipping)
    
    Shipping -->|6. Giao thành công| Completed([Completed])
    
    style Order fill:#f9f,stroke:#333,stroke-width:2px
    style Shipping fill:#bbf,stroke:#333,stroke-width:2px
```

## 2. Luồng Chuỗi cung ứng B2B (Nhập hàng)

```mermaid
graph TD
    RFQ([RFQ]) -->|1. Phát sóng yêu cầu| Quotation(Quotation)
    Quotation -->|2. Supplier nộp & Admin duyệt| PO(Purchase Order)
    PO -->|3. Hàng về kho| Warehouse(Warehouse Check)
    Warehouse -->|4. Thủ kho đếm thực tế| StockImport([Stock Import])
    
    style PO fill:#f96,stroke:#333,stroke-width:2px
    style StockImport fill:#bfb,stroke:#333,stroke-width:2px
```

## 3. Luồng Purchase Order Chi Tiết

Store Manager
→ Tạo Purchase Order

Supplier
→ Xác nhận
→ Từ chối
→ Giao hàng

Warehouse
→ Kiểm hàng
→ Xác nhận nhập kho

Store Manager
→ Hoàn thành Purchase Order

## 4. Luồng Tồn kho (Inventory Lifecycle)

```mermaid
graph TD
    Product([Product]) -->|Chứa mảng Variants| Inventory(Inventory)
    
    %% Cộng kho
    StockImport((Nhập kho)) -.->|Tăng Quantity| Inventory
    
    %% Bán hàng
    Inventory -->|Sẵn sàng bán| Order(Order)
    Order -->|Admin chuyển sang Shipping| Sold([Sold / Deducted])
    
    %% Rollback
    Sold -.->|Khách hủy đơn| Rollback(Rollback / Refund)
    Rollback -.->|Cộng lại Quantity| Inventory
    
    style Inventory fill:#ffd700,stroke:#333,stroke-width:2px
    style Sold fill:#ff9999,stroke:#333,stroke-width:2px
```

---

# PROJECT INDEX

| Tên file | Chức năng | Route | View | Model | Helper | Middleware | Các file liên quan |
|---|---|---|---|---|---|---|---|
| **`app.js`** | Khởi chạy Server, kết nối DB, setup toàn cục | `/` (Gốc) | `layouts/home`, `layouts/admin` | `User` (Session) | Đăng ký toàn cục (`formatCurrency`, `eq`...) | `session`, `flash`, `passport` | Mọi `routes/*` |
| **`routes/home.js`** | Luồng B2C: Trang chủ, Sản phẩm, Checkout, Thanh toán, Đơn hàng cá nhân | `/` | `home/index`, `product-detail`, `checkout`, `payment`, `my-orders` | `Product`, `Order`, `Category`, `Coupon`, `User` | `sendOrderPaidEmail`, `getCartItems` | `ensureAuthenticated` | `cart.js` |
| **`routes/cart.js`** | Quản lý Giỏ hàng (Session/DB) và Checkout | `/shopping-cart`, `/checkout` | `home/shopping-cart` | `Cart`, `Product`, `Order`, `Coupon` | `createOrder`, `getCartItems` | `ensureAuthenticated` | `cart-merge-helper.js` |
| **`routes/login.js`**<br>**`routes/register.js`** | Xác thực, Auth, Quên mật khẩu | `/login`, `/register`, `/forgot-password` | `login/login`, `register`, `forgot-password` | `User` | `sendResetPasswordEmail` | `ensureGuest` | `authorization.js` |
| **`routes/admin.js`** | Bảng Dashboard thống kê Admin | `/admin` | `admin/dashboard` | `Order`, `Product`, `User`, `Revenue` | (Không) | `hasRole('admin')` | `apps.js` (ChartJS) |
| **`routes/product.js`** | CRUD Sản phẩm, Hình ảnh | `/admin/product` | `admin/product/index`, `create`, `edit`, `detail` | `Product`, `Category`, `Brand`, `Supplier` | (Không) | `hasRole('admin')`, `upload.array` | `upload.js` |
| **`routes/admin-order.js`** | Quản lý đơn B2C, đổi trạng thái | `/admin/orders` | `admin/orders/index`, `detail`, `invoice` | `Order`, `Product` | `deductInventory`, `rollbackInventory` | `hasRole('admin', 'warehouse')` | `inventory-helper.js` |
| **`routes/request-for-quotation.js`** | Admin sinh Yêu cầu báo giá (B2B) | `/admin/request-for-quotation` | `admin/request-for-quotation/index`, `create`, `detail` | `RequestForQuotation`, `Supplier` | (Không) | `hasRole('admin')` | `supplier-request-for-quotation.js` |
| **`routes/supplier-request-for-quotation.js`** | Supplier nộp Báo giá (Upload Excel) | `/admin/supplier/request-for-quotation` | `admin/supplier/request-for-quotation/index`, `quotation` | `Quotation`, `RequestForQuotation`, `Category`, `Brand` | (Không) | `hasRole('supplier')`, `upload.array` | `quotation-create.js` (Frontend) |
| **`routes/purchase-order.js`** | Chốt Đơn đặt hàng & Kiểm kho thực tế | `/admin/purchase-order` | `admin/purchase-order/index`, `create`, `detail`, `check` | `PurchaseOrder`, `Quotation`, `Product`, `StockImport` | (Không) | `hasRole('admin', 'warehouse')` | `stock-import.js` |
| **`routes/stock-import.js`** | Xem các Phiếu nhập kho đã sinh ra | `/admin/stock-import` | `admin/stock-import/index`, `detail` | `StockImport` | (Không) | `hasRole('admin', 'warehouse')` | `purchase-order.js` |
| **`routes/inventory.js`** | Xem danh sách Tồn kho hiện tại | `/admin/inventory` | `admin/inventory/index` | `Product`, `Category` | (Không) | `hasRole('admin', 'warehouse')` | (Không) |
| **`routes/category.js`**<br>**`routes/brand.js`** | CRUD Master Data phân loại | `/admin/category`, `/admin/brand` | `admin/category/*`, `admin/brand/*` | `Category`, `Brand` | (Không) | `hasRole('admin')` | `product.js` |
| **`routes/coupon.js`** | CRUD Mã giảm giá | `/admin/coupon` | `admin/coupon/index`, `create`, `edit` | `Coupon` | (Không) | `hasRole('admin')` | `home.js` |
| **`routes/review.js`** | Quản lý Đánh giá | `/admin/review` | `admin/review/index` | `Review` | (Không) | `hasRole('admin')` | `home.js` |
| **`routes/supplier.js`** | Quản lý hồ sơ Nhà cung cấp | `/admin/supplier` | `admin/supplier/index`, `create` | `Supplier` | (Không) | `hasRole('admin')` | `User.js` |
| **`routes/users.js`** | Quản lý User và Role | `/admin/users` | `admin/users/index` | `User` | (Không) | `hasRole('admin')` | `User.js` |
| **`helpers/inventory-helper.js`** | Trừ/Cộng an toàn bằng CSDL atomic | (Dùng chung) | (Không) | `Product` | (Helper) | (Không) | `admin-order.js` |
| **`helpers/order-helper.js`** | Gói dữ liệu khởi tạo Order | (Dùng chung) | (Không) | `Order` | (Helper) | (Không) | `cart.js` |
| **`helpers/cart-merge-helper.js`** | Nhập Giỏ hàng Session vào DB | (Dùng chung) | (Không) | `Cart` | (Helper) | (Không) | `login.js`, `cart.js` |
| **`helpers/mail-helper.js`** | Gửi email thông báo (Nodemailer) | (Dùng chung) | (Không) | (Không) | (Helper) | (Không) | `home.js`, `login.js` |
| **`middlewares/authorization.js`** | Interceptor phân quyền Role | (Dùng chung) | (Không) | (Không) | (Không) | (Middleware core) | Toàn bộ Route Admin / Khách |
| **`middlewares/upload.js`** | Xử lý file Upload ảnh (Multer) | (Dùng chung) | (Không) | (Không) | (Không) | (Middleware upload) | `product.js`, `supplier-request-for-quotation.js` |
| **`public/js/quotation-create.js`** | Xử lý file Excel Báo giá (SheetJS) | (Frontend) | Gắn vào `quotation.hbs` | (Không) | (Không) | (Không) | `supplier-request-for-quotation.js` |
| **`public/js/rfq-create.js`** | JS thêm/xóa dòng Sản phẩm nháp | (Frontend) | Gắn vào `create.hbs` | (Không) | (Không) | (Không) | `request-for-quotation.js` |

---

# CURRENT STATUS

## 1. Đã hoàn thành (Completed)
- **Tích hợp thanh toán:** Tích hợp thành công cổng PayOS qua hình thức chuyển khoản quét mã QR (Webhook & Callback).
- **Quy chuẩn hiển thị:** Đã quy hoạch toàn bộ định dạng tiền tệ từ `" VND"` sang ký hiệu `"₫"` trên 24 files HTML/JS.
- **In ấn Purchase Order:** Giao diện in `detail.hbs` của Phiếu đặt hàng đã được tối ưu CSS, căn chỉnh flexbox, sửa logic script để in chuẩn form khổ A4 thực tế.
- **Fix lỗi HTML5 Validation RFQ:** Chuyển các trường input ẩn (`display: none`) sang `disabled` để sửa lỗi form Yêu cầu báo giá không submit được.
- **UI Hồ sơ cá nhân (Profile):** Hợp nhất giao diện bị lặp, chuẩn hóa CSS nút bấm Đen/Vàng/Trắng.
- **Hoàn thiện toàn bộ luồng Purchase Order:** RFQ → Quotation → Purchase Order → Supplier xác nhận → Supplier giao hàng → Warehouse kiểm hàng → Nhập kho → Store Manager hoàn thành PO.
- **Hoàn thiện phân quyền Purchase Order giữa:** Admin, Store Manager, Warehouse, Supplier.
- **Tách hoàn toàn giao diện:** detail.hbs chỉ dùng để xem, check.hbs chỉ dùng để kiểm hàng, print.hbs chỉ dùng để in.
- **Tách riêng trang in Purchase Order.**
- **Hoàn thiện phân quyền UI:** Chỉ hiển thị nút đúng với Role và Status. Không còn trường hợp nhìn thấy nút nhưng bấm bị Access Denied.
- **Hoàn thiện cập nhật Product khi nhập kho:**
  + cộng dồn số lượng.
  + cập nhật purchasePrice theo lần nhập mới.
  + giữ nguyên description, category, brand, material, filters.
  + giữ nguyên ảnh chính nếu đã có.
  + chỉ thêm ảnh mới vào images[] nếu chưa tồn tại.
- **Supplier không còn xem được:** warehouseNote, warehouse item note, description nội bộ trong history.
- **RFQ tự động chuyển sang Closed khi Purchase Order hoàn thành.**
- **Sửa lỗi cấu hình Cloudinary:** Đã cài đặt lại các package `cloudinary` và `multer-storage-cloudinary`, khôi phục thành công tính năng tự động upload ảnh lên Cloudinary thay vì ổ cứng server.
- **Hoàn thiện module Review Management:** Thêm trường `status` duyệt đánh giá. Trang chủ và About đã lọc review an toàn. Trang chi tiết sản phẩm (product-detail) đã hiển thị danh sách đánh giá và số sao trung bình.
- **Admin Review:** Bổ sung API bật/tắt (Duyệt/Ẩn) review, hạn chế việc lộ thông tin mật khẩu user khi populate dữ liệu.

## 2. Đang hoàn thành (WIP)
- Bọc thẻ `<div class="table-responsive">` cho tất cả các bảng danh sách trên view để không bị vỡ giao diện trên Mobile.

## 3. Chưa làm (Not started)
- **Thẻ kho (Inventory Ledger):** Thiếu tính năng xuất báo cáo Xuất - Nhập - Tồn chi tiết theo dòng thời gian (hiện tại mới chỉ có Lịch sử Nhập hàng).
- **Hoàn tiền PayOS (Refund):** Chưa gọi API PayOS để hoàn tiền tự động khi Admin/Khách hủy đơn hàng (`Cancelled`).
- Cleanup (Xóa các tệp dư thừa như `public/Source` và mã code `deductInventory` không gọi đến trong `routes/cart.js`).

## 4. BUG còn tồn tại (Existing Bugs)
- **Bug Lỗ hổng Coupon (Business Bug):** Khách hàng vẫn được hưởng giá giảm dù coupon đã hết lượt sử dụng do hàm kiểm tra đặt sai vị trí ở callback thanh toán.
- **Bug Trừ Tồn Kho Trễ (Inventory Bug):** Kho không bị khóa/trừ lúc khách đặt hàng/thanh toán, mà chỉ trừ khi Admin bấm "Shipping", dẫn đến rủi ro "Over-selling".
- **Bug Race Condition Phiếu Nhập:** Sinh mã nhập kho bằng `StockImport.countDocuments() + 1`. Nếu xóa phiếu cũ hoặc 2 Admin nhập kho cùng lúc sẽ bị trùng mã ID.
- **Bug UI/UX:** Lỗi HTML thẻ `<span>` chưa đóng ở giỏ hàng; ô nhập số lượng giỏ hàng thiếu validation `min="1"`. Thiếu Spinner Loading lúc báo giá Excel.

## 5. BUG đã sửa (Fixed Bugs)
- Lỗi form Yêu cầu báo giá bị kẹt không Submit được do thẻ ẩn bị dính `required`.
- Lỗi hiển thị ngày tháng bị lặp 3 lần ở màn hình in Phiếu nhập kho.
- Lỗi nút "In phiếu" không hoạt động.
- Lỗi vỡ giao diện Profile do render lặp 2 layout giống nhau.
- Tách giao diện Detail / Check / Print của Purchase Order.
- Fix lỗi render nguyên phiếu in trên trang Detail.
- Fix phân quyền hiển thị nút theo Role.
- Fix Supplier xem được ghi chú nội bộ.
- Fix Supplier xem được history nội bộ.
- Fix Product bị ghi đè description khi nhập kho.
- Fix Product bị ghi đè brand/category/material khi nhập kho.
- Fix Product bị ghi đè ảnh chính.
- Fix thêm ảnh trùng lặp khi nhập nhiều lần.
- Fix HTML dư trong detail.hbs của Purchase Order.
- Hoàn thiện workflow Purchase Order.
- Ánh xạ lại chính xác luồng dữ liệu của ObjectId sản phẩm từ Quotation chuyển sang Purchase Order.
- Khóa lỗ hổng hiển thị review rác (chưa được duyệt) tràn ra Home và About.

## 6. TODO (Công việc cần làm)

**[CRITICAL]**
- Dời logic gọi hàm `deductInventory()` từ lúc "Shipping" sang ngay lúc "Thanh toán/Đặt hàng thành công" để đảm bảo nguyên tắc giữ Tồn kho.
- Fix logic Coupon: Cập nhật biến `order.save()` nằm SAU khi đã check xong biến `usedCount < usageLimit` trong route callback PayOS (`routes/home.js`).

**[HIGH]**
- Đổi thuật toán sinh mã phiếu nhập kho (Stock Import ID) ở `routes/purchase-order.js` sang định dạng Timestamp hoặc Auto-Increment Table để triệt tiêu lỗi trùng lặp mã.
- [Đã hoàn thành] Fix triệt để luồng Product Mapping từ Quotation sang Purchase Order.

**[MEDIUM]**
- Cập nhật toàn bộ các thẻ `<table class="table">` bằng `<div class="table-responsive">` bao bọc bên ngoài.
- Thêm HTML5 validation (`min="1"`, `required`) cho form nhập số lượng mua hàng ở Giỏ.
- Thêm Loading Spinner ở giao diện Upload file Excel của Nhà cung cấp để khóa UI.

**[LOW]**
- Sửa thẻ `<span>` chưa đóng chính xác ở giao diện Giỏ hàng (`shopping-cart.hbs`).
- Xóa code rác (`public/Source`, `deductInventory` require thừa) để source sạch đẹp trước khi nộp bảo vệ.
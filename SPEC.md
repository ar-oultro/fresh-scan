# SPEC.md — FreshScan (Quản lý HSD Hàng Đông – Mát Siêu Thị)

Tài liệu kỹ thuật ngắn gọn giúp giữ ngữ cảnh gọn nhẹ và tiết kiệm token giữa các phiên làm việc.

## 1. Mục tiêu & Phạm vi (v1)
- **Đối tượng:** Nội bộ siêu thị (Quản lý, Nhân viên) — hàng FMCG đông/mát cố định vị trí.
- **Không làm ở v1:** Giám sát cảm biến nhiệt độ / thiết bị, bảo mật nâng cao.
- **Lõi trải nghiệm:** PWA trên iPhone/Android quét mã vạch (kiểu Orca Scan) → mở thẳng chi tiết SP + lô có **HSD gần nhất trên cùng (FEFO)** → thao tác 1 chạm (`Nhập thêm lô`, `Báo bán hết`, `Thu hàng`).
- **Tự thêm trường:** Hỗ trợ tạo cột động (`CustomField`) lưu trong `customData` JSON giống Orca Scan.
- **Nhập/Xuất:** Import/Export Excel (`.xlsx`/`.csv`).

## 2. Tech Stack & Deploy
- **Framework:** Next.js (App Router) + TypeScript + Tailwind CSS
- **ORM / DB:** Prisma 6 + PostgreSQL (Supabase / Neon)
- **Deploy:** Vercel (có sẵn HTTPS cho iOS Safari Camera & Web Push)
- **Thư viện chính:** `lucide-react`, `zod`, `html5-qrcode`, `web-push`, `xlsx`, `clsx`, `tailwind-merge`

## 3. Cấu trúc thư mục chuẩn
```
prisma/schema.prisma        # 9 models cốt lõi
public/manifest.json        # Cấu hình PWA
public/sw.js                # Service Worker cho PWA + Web Push
src/
  lib/
    prisma.ts               # Singleton PrismaClient
    permissions.ts          # Danh sách quyền & helper kiểm tra quyền
    utils.ts                # cn(), formatDate(), daysUntilExpiry()
  components/
    layout/AppShell.tsx     # Sidebar Desktop + Bottom Nav Mobile (Cold-Room friendly)
  app/
    page.tsx                # Dashboard (HSD gần nhất, Top hết hạn, Thống kê phương án, Thông báo)
    scan/page.tsx           # Quét mã PWA (1 lần + Quét liên tục)
    products/page.tsx       # CRUD Sản phẩm + Cột động + Import/Export Excel
    handling-rules/page.tsx # CRUD Phương án xử lý cận date
    pending/page.tsx        # CRUD Hàng chờ xử lý (nhận từ nút Thu hàng)
    map/page.tsx            # Sơ đồ 2D tự vẽ (ô, chữ, màu sắc)
    users/page.tsx          # CRUD Tài khoản & Phân quyền (toggle từng quyền)
    api/                    # Route Handlers REST (JSON + Zod validation)
```

## 4. Các trường ưu tiên trên màn hình Sản phẩm / Quét mã
1. `Mã vạch` (cột đầu tiên)
2. `Tên SP`
3. `Mã nội bộ`
4. `NSX`, `HSD`, `Số lượng` (theo từng Lô — sắp xếp HSD gần nhất lên đầu)
5. `Thời hạn báo date` (số ngày trước HSD)
6. `Phương án xử lý` (liên kết `HandlingRule`)
7. `Thời gian nhập`, `Thời gian sửa`
8. Các trường tự thêm (`CustomField`)

## 5. Danh sách Quyền (RBAC Toggle)
`scan`, `addBatch`, `markSoldOut`, `pullItem`, `manageProducts`, `manageCustomFields`, `manageRules`, `managePending`, `manageMap`, `manageUsers`, `viewDashboard`, `importExport`.

## 6. Quy ước code (Tiết kiệm token & An toàn)
- Giữ mỗi file component/API gọn dưới ~250 dòng.
- Dùng `zod` validate toàn bộ request body ở `src/app/api/**`.
- Nhân bản mẫu CRUD từ `handling-rules` cho `pending`, `products`, `users`.
- Sau mỗi giai đoạn luôn chạy `npx tsc --noEmit`.

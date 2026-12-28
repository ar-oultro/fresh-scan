export const PERMISSION_DEFINITIONS = [
  { key: "viewDashboard", label: "Xem Dashboard & Báo cáo", group: "Tổng quan" },
  { key: "scan", label: "Quét mã vạch (PWA)", group: "Vận hành" },
  { key: "addBatch", label: "Nhập thêm lô hàng", group: "Vận hành" },
  { key: "markSoldOut", label: "Báo bán hết lô", group: "Vận hành" },
  { key: "pullItem", label: "Thu hàng (đưa sang chờ xử lý)", group: "Vận hành" },
  { key: "manageProducts", label: "Quản lý danh mục sản phẩm", group: "Danh mục" },
  { key: "manageCustomFields", label: "Tự thêm/sửa cột thông tin", group: "Danh mục" },
  { key: "importExport", label: "Import / Export Excel", group: "Danh mục" },
  { key: "manageRules", label: "Quản lý phương án xử lý cận date", group: "Xử lý Date" },
  { key: "managePending", label: "Quản lý hàng chờ xử lý", group: "Xử lý Date" },
  { key: "manageMap", label: "Vẽ & chỉnh sửa sơ đồ 2D", group: "Mặt bằng" },
  { key: "manageUsers", label: "Quản lý tài khoản & phân quyền", group: "Hệ thống" },
] as const;

export type PermissionKey = (typeof PERMISSION_DEFINITIONS)[number]["key"];
export type PermissionMap = Partial<Record<PermissionKey, boolean>>;

export const DEFAULT_STAFF_PERMISSIONS: PermissionMap = {
  viewDashboard: true,
  scan: true,
  addBatch: true,
  markSoldOut: true,
  pullItem: true,
  manageProducts: false,
  manageCustomFields: false,
  importExport: false,
  manageRules: false,
  managePending: true,
  manageMap: false,
  manageUsers: false,
};

export const DEFAULT_MANAGER_PERMISSIONS: PermissionMap = Object.fromEntries(
  PERMISSION_DEFINITIONS.map((p) => [p.key, true])
) as PermissionMap;

export function hasPermission(
  user: { isAdmin?: boolean; permissions?: unknown } | null | undefined,
  key: PermissionKey
): boolean {
  if (!user) return false;
  if (user.isAdmin) return true;
  const perms = (user.permissions ?? {}) as PermissionMap;
  return Boolean(perms[key]);
}

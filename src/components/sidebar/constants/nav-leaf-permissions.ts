/**
 * Quyền cần có của các mục sidebar; URL không có trong map thì ai cũng thấy.
 * Một mục có thể nhận một cặp, hoặc danh sách cặp mà có một trong số đó là đủ.
 */
import { allows } from "./role-permissions";

type PermissionPair = readonly [string, string];

const LEAF_NAV_PERMISSION: Record<string, PermissionPair | readonly PermissionPair[]> = {
  // Cần `reports:read`.
  "/dashboard": ["reports", "read"],
  "/reports": ["reports", "read"],
  // Các mục báo cáo và thống kê cần `reports:read`.
  "/reports/staff": ["reports", "read"],
  "/reports/sales-journal": ["reports", "read"],
  "/reports/unreconciled": ["reports", "read"],
  "/reports/inventory-movement": ["reports", "read"],
  "/reports/debts": ["reports", "read"],
  "/statistics": ["reports", "read"],
  "/cashflow": ["reports", "read"],
  // `/workshop/*` cần `production:deliver`, BE tự cấp cho tài khoản gắn xưởng.
  "/workshop": ["production", "deliver"],
  // `/shipper` chỉ dành cho người giao: STAFF có vai trò tích "Là shipper" (`shipments:deliver`).
  // Chủ shop vẫn thấy vì `allows` cho qua mọi quyền (chủ shop có thể tự giao, chốt 2026-10-06).
  "/shipper": ["shipments", "deliver"],
  // Khách hàng: chỉ người bán hàng (`orders:create`). Không dùng `customers:read`: mọi STAFF đều có nó trong
  // STAFF_BASE_PERMISSIONS, vì ô tìm khách ở form tạo đơn và quầy bán gọi cùng API; BE vì thế không chặn thêm.
  "/customers": ["orders", "create"],
  // Hoá đơn: BE gate `GET /invoices` bằng `orders:read`, không có quyền thì màn chỉ toàn lỗi 403.
  "/sales/invoices": ["orders", "read"],
  // Sơ đồ kho cần `warehouse_layout:read`; cất hàng / đổi ô là chế độ trong màn này (cần thêm `stock_units:move`).
  "/exchange/warehouse-layout": ["warehouse_layout", "read"],
  // Khuyến mãi: cần "Xem danh sách khuyến mãi" (`promotions:read`).
  "/promotions": ["promotions", "read"],
  // Két tiền: chỉ người có một trong hai quyền nhóm "Ca thu ngân" (mở/chốt két, hoặc nhận/bàn giao ca).
  // Không dùng `cash_drawers:read_own`: mọi STAFF đều có nó trong STAFF_BASE_PERMISSIONS.
  // Mục cha bị lọc thì "Hôm nay" / "Lịch sử" cũng ẩn theo.
  "/cash-drawers": [
    ["cash_drawers", "open"],
    ["cash_drawers", "finalize"],
    ["cash_drawers", "report"],
  ],
};

function isPairList(
  rule: PermissionPair | readonly PermissionPair[],
): rule is readonly PermissionPair[] {
  return Array.isArray(rule[0]);
}

export function canAccessLeafNavItem(
  url: string,
  userRole?: string | null,
): boolean {
  const rule = LEAF_NAV_PERMISSION[url];
  if (!rule) return true;
  const pairs = isPairList(rule) ? rule : [rule];
  return pairs.some(([resource, action]) => allows(userRole, resource, action));
}

export function filterLeafNavItems<T extends { title: string; url: string }>(
  items: T[],
  userRole?: string | null,
): T[] {
  return items.filter((item) => canAccessLeafNavItem(item.url, userRole));
}

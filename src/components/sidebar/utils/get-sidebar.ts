import { sidebarRoleConfig } from "../constants/sidebar-role";
import { CircleUser, CreditCard, Settings, ShoppingCart } from "lucide-react";
import { type UserRole, type NavGroup, type NavItem } from "../constants/types";
import { allows, canViewBilling, isPureShipper } from "../constants/role-permissions";
import { getCachedUser } from "@/lib/auth";
import { filterLeafNavItems } from "../constants/nav-leaf-permissions";
import { filterOrderFlowNavItems } from "../constants/nav-order-flow-permissions";
import { filterHrNavItems } from "@/app/(protected)/staffs/shared/nav-hr-permissions";
import { filterExchangeNavItems } from "@/app/(protected)/exchange/shared/nav-exchange-permissions";

/** Màn tài khoản gắn xưởng không dùng: đơn nhập là của shop, xưởng làm việc ở "Xưởng của tôi"; lịch làm tính theo kho/chi nhánh. */
const WORKSHOP_HIDDEN_URLS = new Set(["/exchange/imports", "/staffs/schedule"]);

/** Mục cha "Hàng hóa" (Danh sách, Combo, Danh mục, Thương hiệu). */
const CATALOGUE_URL = "/products";

export function getSidebar(role?: string): NavGroup[] {
  if (!role) return [];
  return sidebarRoleConfig[role as UserRole] ?? [];
}

/** Lọc sidebar theo loại tài khoản và quyền; dùng chung cho sidebar và RoutePermissionGuard. */
export function getFilteredSidebar(role?: string | null): NavGroup[] {
  // Shipper thuần không làm gì với hàng hoá; BE vẫn cấp `products:read` vì ô tìm hàng ở form đơn cần nó.
  const hideCatalogue = isPureShipper(role);
  const isWorkshopAccount = role === "STAFF" && Boolean(getCachedUser()?.workshopId);
  const hiddenForWorkshop = (url: string) => isWorkshopAccount && WORKSHOP_HIDDEN_URLS.has(url);
  return getSidebar(role ?? undefined)
    .map((group) => ({
      ...group,
      items: filterLeafNavItems(group.items, role)
        .filter((item) => !(hideCatalogue && item.url === CATALOGUE_URL))
        .filter((item) => !hiddenForWorkshop(item.url))
        .map((item) =>
          item.items
            ? {
                ...item,
                items: filterLeafNavItems(
                  filterOrderFlowNavItems(
                    filterExchangeNavItems(filterHrNavItems(item.items, role), role),
                    role,
                  ),
                  role,
                ),
              }
            : item,
        )
        .map((item) =>
          item.items ? { ...item, items: item.items.filter((sub) => !hiddenForWorkshop(sub.url)) } : item,
        )
        .filter((item) => !item.items || item.items.length > 0),
    }))
    .filter((group) => group.items.length > 0);
}

export function getHomeRoute(role?: string | null): string {
  if (role === "ADMIN") return "/admin/dashboard";
  if (role === "STAFF") return isPureShipper(role) ? "/shipper" : "/products";
  return "/dashboard";
}

export function canOpenCheckout(role?: string | null): boolean {
  if (!role || role === "ADMIN") return false;
  return allows(role, "orders", "create");
}

/** Mọi URL thật mà sidebar đã lọc trỏ tới (bỏ các mục placeholder `#`). */
export function getAllowedSidebarUrls(role?: string | null): string[] {
  const urls: string[] = [];
  const isReal = (url?: string) => !!url && url !== "#" && !url.startsWith("/#");
  for (const group of getFilteredSidebar(role)) {
    for (const item of group.items) {
      if (isReal(item.url)) urls.push(item.url);
      for (const sub of item.items ?? []) {
        if (isReal(sub.url)) urls.push(sub.url);
      }
    }
  }
  return urls;
}

/** Một màn trong ô tìm kiếm (Ctrl/⌘ K). */
export interface SearchableScreen {
  /** Tên hiện trong ô tìm, kèm mục cha khi tên con không đủ rõ ("Nhân viên › Danh sách"). */
  title: string;
  url: string;
  group: string;
  icon?: NavItem["icon"];
}

/**
 * Mọi màn tài khoản này mở được: đúng các mục sidebar đã lọc theo quyền (cùng nguồn với RoutePermissionGuard),
 * cộng các màn không nằm trên sidebar nhưng có lối vào khác (quầy bán hàng ở header, cài đặt ở menu tài khoản).
 */
export function getSearchableScreens(role?: string | null): SearchableScreen[] {
  const isReal = (url?: string) => !!url && url !== "#" && !url.startsWith("/#");
  const screens: SearchableScreen[] = [];

  for (const group of getFilteredSidebar(role)) {
    for (const item of group.items) {
      if (!item.items?.length) {
        if (isReal(item.url)) {
          screens.push({ title: item.title, url: item.url, group: group.label, icon: item.icon });
        }
        continue;
      }
      for (const sub of item.items) {
        if (!isReal(sub.url)) continue;
        screens.push({ title: `${item.title} › ${sub.title}`, url: sub.url, group: group.label, icon: item.icon });
      }
    }
  }

  const other = "Khác";
  if (canOpenCheckout(role)) {
    screens.push({ title: "Bán hàng tại quầy", url: "/check-out", group: other, icon: ShoppingCart });
  }
  // Như menu tài khoản (NavUser): ADMIN không có các mục này.
  if (role && role !== "ADMIN") {
    screens.push({ title: "Tài khoản", url: "/settings/account", group: other, icon: CircleUser });
    if (canViewBilling(role)) {
      screens.push({ title: "Thanh toán gói dịch vụ", url: "/settings/billing", group: other, icon: CreditCard });
    }
    screens.push({ title: "Cấu hình cửa hàng", url: "/settings", group: other, icon: Settings });
  }

  // Một URL có thể nằm ở hai mục (vd. `/staffs` ở cả menu chủ shop lẫn nhân viên): giữ lần đầu.
  const seen = new Set<string>();
  return screens.filter((screen) => !seen.has(screen.url) && seen.add(screen.url));
}

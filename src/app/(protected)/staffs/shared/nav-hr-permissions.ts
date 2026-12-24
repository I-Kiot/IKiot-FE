/** Menu HR hiện theo quyền. */
import { allows } from "@/components/sidebar/constants/role-permissions";
import { canViewSchedule } from "./schedule-permissions";

const HR_NAV_PERMISSION = {
  staffList: ["users", "read"],
  schedule: ["schedules", "read"],
  holidays: ["holidays", "read"],
} as const;

/** Ô "Quản lý ngày lễ" ở màn phân quyền role. */
const HOLIDAY_MANAGE_ACTIONS = ["create", "update", "delete"] as const;

export type HrNavItemKey = keyof typeof HR_NAV_PERMISSION;

export function canAccessHrNavItem(
  item: HrNavItemKey,
  userRole?: string | null,
): boolean {
  if (!userRole) return false;
  // Lịch làm: ai cũng có lịch của mình (`read_own` mặc định), cùng quy tắc với màn lịch.
  if (item === "schedule") return canViewSchedule(userRole);
  // Ngày lễ: cần ô "Quản lý ngày lễ". `holidays:read` không đủ vì màn phân quyền tự thêm nó cho mọi role (lịch làm,
  // chấm công cần biết ngày lễ), nên ai cũng có.
  if (item === "holidays") {
    return HOLIDAY_MANAGE_ACTIONS.some((action) => allows(userRole, "holidays", action));
  }
  const pair = HR_NAV_PERMISSION[item];
  if (!pair) return true;
  return allows(userRole, pair[0], pair[1]);
}

export function filterHrNavItems<
  T extends { title: string; url: string },
>(items: T[], userRole?: string | null): T[] {
  const urlToKey: Record<string, HrNavItemKey> = {
    "/staffs": "staffList",
    "/staffs/schedule": "schedule",
    "/staffs/holidays": "holidays",
  };

  return items.filter((item) => {
    const key = urlToKey[item.url];
    if (!key) return true;
    return canAccessHrNavItem(key, userRole);
  });
}

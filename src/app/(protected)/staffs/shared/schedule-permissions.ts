/** Quyền thao tác lịch làm. */
import { allows } from "@/components/sidebar/constants/role-permissions";
import { getSessionBranchId, getSessionWarehouseId } from "@/lib/auth";

export type ScheduleListScope = "all" | "branch" | "warehouse" | "own";

/**
 * Ai cũng xem được lịch của chính mình: BE cấp `schedules:read_own` cho mọi STAFF
 * (STAFF_BASE_PERMISSIONS), không cần tick trong vai trò.
 */
export function canViewSchedule(userRole?: string | null): boolean {
  return allows(userRole, 'schedules', 'read') || allows(userRole, 'schedules', 'read_own');
}

export function canCreateSchedule(userRole?: string | null): boolean {
  return allows(userRole, 'schedules', 'create');
}

export function canDeleteSchedule(userRole?: string | null): boolean {
  return allows(userRole, 'schedules', 'delete');
}

export function canUpdateSchedule(userRole?: string | null): boolean {
  return allows(userRole, 'schedules', 'update');
}

/** Không được sửa/xóa ca mà chính mình được gán. */
export function isBranchManagerOwnScheduleAssignee(
  _userRole?: string | null,
  sessionUserId?: string | null,
  assigneeUserId?: string | null,
): boolean {
  if (!sessionUserId || !assigneeUserId) return false;
  // Không tự sửa ca của chính mình, bất kể role: đây là việc hai bên là cùng một người.
  return String(sessionUserId) === String(assigneeUserId);
}

export function resolveScheduleAssigneeUserId(
  assigneeUserId?: string | null,
  assignees?: { userId: string }[],
): string | null {
  if (assigneeUserId) return assigneeUserId;
  if (assignees?.length === 1) return assignees[0].userId;
  return null;
}

export function canDeleteScheduleAssignee(
  userRole?: string | null,
  sessionUserId?: string | null,
  assigneeUserId?: string | null,
): boolean {
  if (!canDeleteSchedule(userRole)) return false;
  if (
    isBranchManagerOwnScheduleAssignee(userRole, sessionUserId, assigneeUserId)
  ) {
    return false;
  }
  return true;
}

export function canUpdateScheduleAssignee(
  userRole?: string | null,
  sessionUserId?: string | null,
  assigneeUserId?: string | null,
): boolean {
  if (!canUpdateSchedule(userRole)) return false;
  if (
    isBranchManagerOwnScheduleAssignee(userRole, sessionUserId, assigneeUserId)
  ) {
    return false;
  }
  return true;
}

export function canManageShiftTemplates(userRole?: string | null): boolean {
  return allows(userRole, 'schedules', 'update');
}

export function canFilterScheduleByStaff(userRole?: string | null): boolean {
  // Ai xem được nhiều hơn ca của mình thì được lọc theo nhân viên.
  const scope = getScheduleListScope(userRole);
  return scope !== null && scope !== "own";
}

export function getScheduleListScope(
  userRole?: string | null,
): ScheduleListScope | null {
  if (!userRole) return null;
  // Chủ shop không gắn với nơi nào nên thấy tất cả.
  if (userRole === "TENANT_OWNER" || userRole === "ADMIN") return "all";
  // Mặc định chỉ ca của mình (`/working-schedules/me`). Xem cả người khác ở nơi mình làm cần
  // `readBR` / `readWH`: trước 2026-12-02 cứ gắn chi nhánh là gọi `/branches`, thiếu `readBR` thì 403.
  if (getSessionBranchId()) {
    return allows(userRole, 'schedules', 'readBR') ? "branch" : "own";
  }
  if (getSessionWarehouseId()) {
    return allows(userRole, 'schedules', 'readWH') ? "warehouse" : "own";
  }
  // Không gắn nơi nào: `read_all` mới xem được toàn cửa hàng.
  return allows(userRole, 'schedules', 'read_all') ? "all" : "own";
}

export function getScheduleScopeLabel(userRole?: string | null): string | null {
  switch (getScheduleListScope(userRole)) {
    case "all":
      return "Toàn bộ tenant";
    case "branch":
      return "Nhân viên trong chi nhánh";
    case "warehouse":
      return "Nhân viên trong kho";
    case "own":
      return "Ca của tôi";
    default:
      return null;
  }
}

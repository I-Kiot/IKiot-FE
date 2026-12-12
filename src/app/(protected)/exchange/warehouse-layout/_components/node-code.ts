import { getApiErrorBody } from "@/lib/api/error-codes";
import type { StorageNodeDto } from "@/types/warehouse-layout";

/** So hai mã vị trí, bỏ qua chữ hoa/thường và khoảng trắng hai đầu (A-01 và a-01 là một mã), như BE. */
export function isSameCode(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/**
 * Mã đã có vị trí khác dùng trong sơ đồ chưa (bỏ qua hoa/thường).
 * `exceptId`: vị trí đang sửa, để đổi A-01 thành a-01 của chính nó không bị tính là trùng.
 */
export function isCodeTaken(code: string, nodes: StorageNodeDto[], exceptId?: string): boolean {
  return nodes.some((node) => node.id !== exceptId && isSameCode(node.code, code));
}

/** Lỗi BE báo mã đã có người dùng (thường do sơ đồ trên máy đã cũ, người khác vừa tạo mã này). */
export function isCodeTakenError(error: unknown): boolean {
  return getApiErrorBody(error)?.code === "STORAGE_NODE_CODE_TAKEN";
}

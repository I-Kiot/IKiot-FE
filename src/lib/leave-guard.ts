"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";

/**
 * Chặn rời một thao tác đang dở (ví dụ đã quét serial mà chưa xuất / nhận / cất).
 *
 * Màn hình đang có việc dở gọi `useLeaveGuard(true, message)`. Khi còn ít nhất một chỗ đăng ký:
 * - `LeaveGuardHost` (gắn một lần ở layout) chặn bấm link trong app, nút Back của trình duyệt và
 *   đóng / tải lại tab, rồi hỏi bằng dialog xác nhận (đóng tab thì trình duyệt tự hỏi bằng hộp của nó);
 * - thao tác trong trang làm mất việc dở (đổi nơi ở thanh bên, thu gọn dòng phiếu, chọn ô khác...) gọi
 *   `await confirmLeave()` trước khi làm.
 * Next App Router không có API chặn chuyển trang, nên phần chặn link và Back nằm ở `LeaveGuardHost`.
 */

const DEFAULT_MESSAGE = "Thao tác đang làm dở sẽ mất nếu thoát. Bạn có muốn thoát không?";

export type LeaveRequest = { message: string; resolve: (leave: boolean) => void };
type Snapshot = { active: boolean; pending: LeaveRequest | null };

const guards = new Map<number, string>();
let nextId = 0;
let pending: LeaveRequest | null = null;
let snapshot: Snapshot = { active: false, pending: null };
const listeners = new Set<() => void>();

function emit() {
  snapshot = { active: guards.size > 0, pending };
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getSnapshot = () => snapshot;
const SERVER_SNAPSHOT: Snapshot = { active: false, pending: null };

/** Đăng ký việc dở khi `active`; tự gỡ khi `active` tắt hoặc component bị gỡ. */
export function useLeaveGuard(active: boolean, message: string = DEFAULT_MESSAGE) {
  const idRef = useRef<number | null>(null);
  const messageRef = useRef(message);

  useEffect(() => {
    if (!active) return;
    const id = ++nextId;
    idRef.current = id;
    guards.set(id, messageRef.current);
    emit();
    return () => {
      idRef.current = null;
      guards.delete(id);
      emit();
    };
  }, [active]);

  // Đổi câu hỏi (ví dụ số serial đã quét) không gỡ rồi đăng ký lại, chỉ thay câu.
  useEffect(() => {
    messageRef.current = message;
    if (idRef.current !== null) guards.set(idRef.current, message);
  }, [message]);
}

/** Có việc dở nào đang đăng ký không. */
export function isLeaveGuarded() {
  return guards.size > 0;
}

/**
 * Hỏi người dùng trước một thao tác làm mất việc dở; không có việc dở thì đồng ý ngay.
 * Trả `true` nếu được phép tiếp tục (người dùng chọn thoát).
 */
export function confirmLeave(): Promise<boolean> {
  if (guards.size === 0) return Promise.resolve(true);
  const message = guards.values().next().value ?? DEFAULT_MESSAGE;
  return new Promise((resolve) => {
    // Hai lần hỏi chồng nhau: lần trước coi như "ở lại".
    pending?.resolve(false);
    pending = { message, resolve };
    emit();
  });
}

/** Dialog trả lời. */
export function answerLeave(leave: boolean) {
  const request = pending;
  pending = null;
  emit();
  request?.resolve(leave);
}

export function useLeaveGuardState(): Snapshot {
  return useSyncExternalStore(subscribe, getSnapshot, () => SERVER_SNAPSHOT);
}

"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ExpandedState, Table } from "@tanstack/react-table";
import { toast } from "sonner";

/** Tham số URL chỉ định phiếu cần mở (link từ thông báo đi qua `/stock-movements/:id`). */
export const FOCUS_MOVEMENT_PARAM = "movementId";

/**
 * Mở rộng dòng phiếu theo `?movementId=`: chuyển tới trang chứa dòng, mở chi tiết, cuộn tới,
 * rồi xoá tham số để tải lại trang không mở lại. Chạy một lần mỗi id, sau khi danh sách đã tải.
 */
export function useFocusMovementRow<T extends { id: string }>(
  table: Table<T>,
  setExpanded: (state: ExpandedState) => void,
  rows: T[],
  isLoading: boolean,
) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const targetId = params.get(FOCUS_MOVEMENT_PARAM);
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!targetId || handled.current === targetId) return;
    // Chờ lần tải đầu: trước đó danh sách rỗng, chưa kết luận được là không có phiếu.
    if (isLoading || rows.length === 0) return;
    handled.current = targetId;

    const ordered = table.getPrePaginationRowModel().rows;
    const index = ordered.findIndex((row) => row.id === targetId);
    if (index >= 0) {
      const { pageSize } = table.getState().pagination;
      table.setPageIndex(Math.floor(index / pageSize));
      setExpanded({ [targetId]: true });
      requestAnimationFrame(() => {
        document
          .querySelector(`[data-row-id="${CSS.escape(targetId)}"]`)
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    } else {
      toast.info("Không tìm thấy phiếu trong danh sách đang hiển thị");
    }

    const next = new URLSearchParams(params.toString());
    next.delete(FOCUS_MOVEMENT_PARAM);
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [targetId, isLoading, rows, table, setExpanded, params, pathname, router]);
}

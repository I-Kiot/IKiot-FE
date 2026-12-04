"use client";

// Hai thẻ tiền trên đầu màn "Đơn giao của tôi", dùng chung cho cả hai tab.

import { useEffect, useState } from "react";
import { useLiveTick } from "@/hooks/use-live-refresh";
import { shipmentApi } from "@/lib/api/shipment";
import { CHANGE_RESOURCES } from "@/types/change-feed";
import type { ShipmentHistorySummary } from "@/types/order-flow";
import { formatVND } from "../../shipments/components/shipment-ui";

const LIVE_RESOURCES = [CHANGE_RESOURCES.SHIPMENTS, CHANGE_RESOURCES.ORDERS] as const;

/**
 * Tính trên mọi lần giao, không theo khoảng ngày của tab lịch sử: tiền chưa nộp từ tháng trước vẫn đang nợ shop.
 * Đọc `summary` của `/shipments/mine/history` (không gửi from/to), lấy 1 dòng vì chỉ cần số tổng.
 */
export function CollectionCards({ reloadKey }: { reloadKey: number }) {
  const [summary, setSummary] = useState<ShipmentHistorySummary | null>(null);
  const liveTick = useLiveTick({ resources: LIVE_RESOURCES });

  useEffect(() => {
    let cancelled = false;
    shipmentApi.getMyHistory({ page: 1, limit: 1 }).then(
      (page) => {
        if (!cancelled) setSummary(page.summary);
      },
      // Lỗi khi tải nền thì giữ số đang hiện.
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [reloadKey, liveTick]);

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="rounded-xl border-2 border-emerald-600 bg-emerald-50 p-4 text-emerald-600 shadow-xs dark:border-emerald-500 dark:bg-emerald-950/40 dark:text-emerald-400">
        <div className="text-sm font-medium">Đã thu hộ</div>
        <div className="text-3xl font-bold tabular-nums">
          {summary ? formatVND(summary.collectedTotal) : "–"}
        </div>
        <div className="text-xs opacity-80">Tổng tiền bạn đã thu của khách</div>
      </div>
      <div className="rounded-xl border-2 border-red-600 bg-red-50 p-4 text-red-600 shadow-xs dark:border-red-500 dark:bg-red-950/40 dark:text-red-400">
        <div className="text-sm font-medium">Chưa nộp</div>
        <div className="text-3xl font-bold tabular-nums">
          {summary ? formatVND(summary.unremittedTotal ?? 0) : "–"}
        </div>
        <div className="text-xs opacity-80">Tiền mặt chủ shop chưa xác nhận nhận</div>
      </div>
    </div>
  );
}

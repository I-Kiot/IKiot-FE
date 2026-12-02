"use client";

import { useCallback, useEffect } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
} from "@/components/ui/table";
import { useHistoryPage } from "@/components/history/use-history-page";
import { orderJourneyApi } from "@/lib/api/order-journey";
import { branchIdOf } from "@/lib/location-key";
import { useAuthStore } from "@/store/auth-store";
import { useLiveTick } from "@/hooks/use-live-refresh";
import { CHANGE_RESOURCES } from "@/types/change-feed";
import type { OrderListItem } from "@/types/order-flow";
import {
  formatDateTime,
  formatVND,
  orderStatusDisplay,
} from "@/app/(protected)/sales/orders/shared/order-display";
import type { ReportPeriod } from "@/app/(protected)/reports/hooks/use-dashboard-stats";
import {
  DETAIL_ROW,
  DetailTableFrame,
  StickyTableHeader,
  TableMessageRow,
} from "./detail-table-section";

const PAGE_SIZE = 5;
const LIVE_RESOURCES = [CHANGE_RESOURCES.ORDERS] as const;

/** Số lượng phiên bản này trong đơn (cộng mọi dòng, kể cả món nằm trong combo). */
function quantityOf(order: OrderListItem, itemId: string): number {
  return order.items
    .filter((line) => line.productItemId === itemId)
    .reduce((sum, line) => sum + line.quantity, 0);
}

/** Các đơn có phiên bản này, mới nhất ở trên; bấm mã đơn để mở đơn. */
export function ProductItemOrders({
  itemId,
  period,
}: {
  itemId: string;
  /** Khoảng ngày tạo đơn, dùng chung với tab lịch sử giá. */
  period: ReportPeriod;
}) {
  const locationKey = useAuthStore((s) => s.locationKey);
  // Đang xem một chi nhánh thì chỉ đơn của chi nhánh đó, như biểu đồ bán ra.
  const branchId = branchIdOf(locationKey);
  const liveTick = useLiveTick({ resources: LIVE_RESOURCES });

  const fetchPage = useCallback(
    (page: number) =>
      orderJourneyApi.getList({
        productItemId: itemId,
        branchId,
        // `from`/`to` của danh sách đơn là thời điểm: gửi kèm múi giờ để lấy trọn hai ngày đầu cuối.
        from: `${period.fromDate}T00:00:00.000+07:00`,
        to: `${period.toDate}T23:59:59.999+07:00`,
        page,
        limit: PAGE_SIZE,
      }),
    [itemId, branchId, period],
  );
  const { rows, pagination, loading, error, setPage, reload } =
    useHistoryPage<OrderListItem>(
      fetchPage,
      true,
      `${itemId}:${branchId ?? ""}:${period.fromDate}:${period.toDate}`,
    );

  // Đơn đổi ở tab / máy khác: đọc lại trang đang xem, không về trang 1.
  useEffect(() => {
    if (liveTick > 0) reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveTick]);

  return (
    <DetailTableFrame
      pagination={pagination}
      loading={loading}
      onPageChange={setPage}
    >
      <Table className="text-xs">
        <StickyTableHeader>
          <TableRow>
            <TableHead>Mã đơn</TableHead>
            <TableHead>Ngày tạo</TableHead>
            <TableHead>Khách hàng</TableHead>
            <TableHead className="text-right">SL</TableHead>
            <TableHead className="text-right">Tổng đơn</TableHead>
            <TableHead>Trạng thái</TableHead>
          </TableRow>
        </StickyTableHeader>
        <TableBody>
          {loading && rows.length === 0 ? (
            <TableMessageRow colSpan={6}>
              <Loader2 className="mx-auto size-4 animate-spin" />
            </TableMessageRow>
          ) : error ? (
            <TableMessageRow colSpan={6} tone="error">
              Không tải được danh sách đơn.
            </TableMessageRow>
          ) : rows.length === 0 ? (
            <TableMessageRow colSpan={6}>
              Không có đơn nào có mặt hàng này trong khoảng ngày này.
            </TableMessageRow>
          ) : (
            rows.map((order) => {
              const status = orderStatusDisplay(
                order.status,
                order.latestShipmentStatus,
                order.fulfillmentType,
              );
              return (
                <TableRow key={order.id} className={DETAIL_ROW}>
                  <TableCell className="py-1 font-mono">
                    <Link
                      href={`/sales/orders/${order.id}`}
                      className="text-primary hover:underline"
                    >
                      {order.code}
                    </Link>
                  </TableCell>
                  <TableCell className="whitespace-nowrap py-1.5">
                    {formatDateTime(order.createdAt)}
                  </TableCell>
                  <TableCell className="max-w-40 truncate py-1.5">
                    {order.customer.name}
                  </TableCell>
                  <TableCell className="py-1 text-right font-medium tabular-nums">
                    {quantityOf(order, itemId)}
                  </TableCell>
                  <TableCell className="py-1 text-right tabular-nums">
                    {formatVND(order.grandTotal)}
                  </TableCell>
                  <TableCell className="py-1">
                    <Badge variant={status.variant} className="text-[11px]">
                      {status.label}
                    </Badge>
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </DetailTableFrame>
  );
}

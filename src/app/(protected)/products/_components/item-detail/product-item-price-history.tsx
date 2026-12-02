"use client";

import { useCallback } from "react";
import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
} from "@/components/ui/table";
import { historyPersonLabel } from "@/components/history/history-person";
import { useHistoryPage } from "@/components/history/use-history-page";
import { productApi } from "@/lib/api/product";
import { formatVND } from "@/lib/stats-format";
import { formatVietnamDateTime } from "@/app/(protected)/staffs/shared/vietnam-datetime";
import type { PriceHistoryField, ProductPriceChange } from "@/types/product";
import type { ReportPeriod } from "@/app/(protected)/reports/hooks/use-dashboard-stats";
import {
  DETAIL_ROW,
  DetailTableFrame,
  StickyTableHeader,
  TableMessageRow,
} from "./detail-table-section";

const PAGE_SIZE = 5;

const FIELD_LABELS: Record<PriceHistoryField, string> = {
  RETAIL_PRICE: "Giá bán",
  COST_PRICE: "Giá vốn",
};

/** Lịch sử đổi giá bán / giá vốn của một phiên bản, mới nhất ở trên (cùng nguồn với hộp thoại "Lịch sử giá"). */
export function ProductItemPriceHistory({
  itemId,
  version,
  period,
}: {
  itemId: string;
  /** Đổi khi phiên bản vừa được sửa, để bảng đọc lại. */
  version: string;
  /** Khoảng ngày đổi giá, dùng chung với tab đơn hàng. */
  period: ReportPeriod;
}) {
  const fetchPage = useCallback(
    (page: number) =>
      productApi.getPriceHistory(itemId, {
        page,
        limit: PAGE_SIZE,
        fromDate: period.fromDate,
        toDate: period.toDate,
      }),
    [itemId, period],
  );
  const { rows, pagination, loading, error, setPage } =
    useHistoryPage<ProductPriceChange>(
      fetchPage,
      true,
      `${itemId}:${version}:${period.fromDate}:${period.toDate}`,
    );

  return (
    <DetailTableFrame
      pagination={pagination}
      loading={loading}
      onPageChange={setPage}
    >
      <Table className="text-xs">
        <StickyTableHeader>
          <TableRow>
            <TableHead>Thời gian</TableHead>
            <TableHead>Loại giá</TableHead>
            <TableHead className="text-right">Từ</TableHead>
            <TableHead className="text-right">Thành</TableHead>
            <TableHead>Người đổi</TableHead>
          </TableRow>
        </StickyTableHeader>
        <TableBody>
          {loading && rows.length === 0 ? (
            <TableMessageRow colSpan={5}>
              <Loader2 className="mx-auto size-4 animate-spin" />
            </TableMessageRow>
          ) : error ? (
            <TableMessageRow colSpan={5} tone="error">
              Không tải được lịch sử giá.
            </TableMessageRow>
          ) : rows.length === 0 ? (
            <TableMessageRow colSpan={5}>
              Không có thay đổi giá trong khoảng ngày này.
            </TableMessageRow>
          ) : (
            rows.map((row) => (
              <TableRow key={row.id} className={DETAIL_ROW}>
                <TableCell className="whitespace-nowrap py-1.5">
                  {formatVietnamDateTime(row.createdAt)}
                </TableCell>
                <TableCell className="py-1">
                  <Badge variant="outline" className="text-[11px]">
                    {FIELD_LABELS[row.field] ?? row.field}
                  </Badge>
                </TableCell>
                <TableCell className="py-1 text-right tabular-nums">
                  {row.fromValue == null ? (
                    <span className="text-muted-foreground">Lúc tạo</span>
                  ) : (
                    formatVND(row.fromValue)
                  )}
                </TableCell>
                <TableCell className="py-1 text-right font-medium tabular-nums">
                  {formatVND(row.toValue)}
                </TableCell>
                <TableCell className="py-1">
                  {historyPersonLabel(
                    row.changedBy,
                    "Hệ thống – tính lại giá vốn combo",
                  )}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </DetailTableFrame>
  );
}

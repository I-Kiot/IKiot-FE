"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
} from "@/components/ui/table";
import { useHistoryPage } from "@/components/history/use-history-page";
import { stockUnitApi } from "@/lib/api/stock-unit";
import { useLiveTick } from "@/hooks/use-live-refresh";
import { CHANGE_RESOURCES } from "@/types/change-feed";
import {
  UNIT_STATUSES,
  UNIT_STATUS_LABELS,
  type StockUnit,
  type UnitStatus,
} from "@/types/stock-unit";
import { formatDateTime } from "@/app/(protected)/sales/orders/shared/order-display";
import {
  DETAIL_ROW,
  DetailBlock,
  DetailTableFrame,
  StickyTableHeader,
  TableMessageRow,
} from "./detail-table-section";
import {
  AutoAssignedMark,
  StockUnitTimelineSheet,
  unitStatusVariant,
} from "./stock-unit-timeline-sheet";

const PAGE_SIZE = 5;
const LIVE_RESOURCES = [CHANGE_RESOURCES.STOCK_UNITS] as const;
const ALL = "all";

/** Bảng từng chiếc (serial) của một phiên bản; bấm dòng để xem đường đi và dòng thời gian. */
export function ProductItemUnits({
  itemId,
  trackingMode,
  locations,
}: {
  itemId: string;
  trackingMode: "NONE" | "SERIAL";
  /** Các nơi đang có tồn của phiên bản, làm lựa chọn lọc nơi. */
  locations: { id: string; name: string }[];
}) {
  const tracked = trackingMode === "SERIAL";
  const liveTick = useLiveTick({
    resources: LIVE_RESOURCES,
    enabled: tracked,
  });
  const [status, setStatus] = useState<string>(ALL);
  const [locationId, setLocationId] = useState<string>(ALL);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [counts, setCounts] = useState<Partial<Record<UnitStatus, number>>>({});

  // Gõ xong 300ms mới tìm.
  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const fetchPage = useCallback(
    async (page: number) => {
      const res = await stockUnitApi.getList({
        productItemId: itemId,
        status: status === ALL ? undefined : status,
        locationId: locationId === ALL ? undefined : locationId,
        q: q || undefined,
        page,
        limit: PAGE_SIZE,
      });
      setCounts(res.summary.byStatus);
      return res;
    },
    [itemId, status, locationId, q],
  );
  const { rows, pagination, loading, error, setPage, reload } =
    useHistoryPage<StockUnit>(
      fetchPage,
      tracked,
      `${itemId}:${status}:${locationId}:${q}`,
    );

  // Chiếc đổi ở tab / máy khác: đọc lại trang đang xem.
  useEffect(() => {
    if (liveTick > 0) reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveTick]);

  const total = Object.values(counts).reduce((s, n) => s + (n ?? 0), 0);

  if (!tracked) {
    return (
      <DetailBlock title="Từng chiếc (serial)">
        <div className="rounded-lg border px-4 py-6 text-center text-sm text-muted-foreground">
          Phiên bản này chưa theo dõi từng chiếc. Bật theo dõi để mỗi chiếc có
          mã riêng, biết đang ở kho nào, ô nào và đã đi qua những đâu.
          {/* Nút bật theo dõi (unit-tracking-toggle) do FE-3 gắn vào đây. */}
        </div>
      </DetailBlock>
    );
  }

  return (
    <DetailBlock
      title={`Từng chiếc (serial) · ${total}`}
      aside={
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 size-3 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm serial"
              className="h-7 w-32 pl-6 text-xs"
            />
          </div>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger size="sm" className="h-7 w-40 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Mọi trạng thái ({total})</SelectItem>
              {UNIT_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {UNIT_STATUS_LABELS[s]} ({counts[s] ?? 0})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {locations.length > 1 && (
            <Select value={locationId} onValueChange={setLocationId}>
              <SelectTrigger size="sm" className="h-7 w-36 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Mọi nơi</SelectItem>
                {locations.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      }
    >
      <DetailTableFrame
        pagination={pagination}
        loading={loading}
        onPageChange={setPage}
      >
        <Table className="text-xs">
          <StickyTableHeader>
            <TableRow>
              <TableHead>Serial</TableHead>
              <TableHead>Trạng thái</TableHead>
              <TableHead>Nơi / ô</TableHead>
              <TableHead>Lô / ngày nhập</TableHead>
              <TableHead className="text-right">Lần chuyển</TableHead>
              <TableHead>Cập nhật cuối</TableHead>
            </TableRow>
          </StickyTableHeader>
          <TableBody>
            {loading && rows.length === 0 ? (
              <TableMessageRow colSpan={6}>
                <Loader2 className="mx-auto size-4 animate-spin" />
              </TableMessageRow>
            ) : error ? (
              <TableMessageRow colSpan={6} tone="error">
                Không tải được danh sách chiếc.
              </TableMessageRow>
            ) : rows.length === 0 ? (
              <TableMessageRow colSpan={6}>
                Không có chiếc nào khớp bộ lọc.
              </TableMessageRow>
            ) : (
              rows.map((unit) => (
                <TableRow
                  key={unit.id}
                  className={`${DETAIL_ROW} cursor-pointer`}
                  onClick={() => setOpenId(unit.id)}
                >
                  <TableCell className="whitespace-nowrap py-1 font-mono">
                    <span className="inline-flex items-center gap-1">
                      {unit.serialCode}
                      {unit.lastEvent?.autoAssigned && <AutoAssignedMark />}
                    </span>
                  </TableCell>
                  <TableCell className="py-1">
                    <Badge
                      variant={unitStatusVariant(unit.status)}
                      className="text-[11px]"
                    >
                      {UNIT_STATUS_LABELS[unit.status]}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap py-1">
                    {[unit.location?.name, unit.storageNode?.code]
                      .filter(Boolean)
                      .join(" / ") || "-"}
                  </TableCell>
                  <TableCell className="whitespace-nowrap py-1">
                    {formatDateTime(unit.lot.receivedAt)}
                    {unit.order && (
                      <span className="ml-1 text-muted-foreground">
                        · may cho đơn {unit.order.code}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="py-1 text-right tabular-nums">
                    {unit.transferCount}
                  </TableCell>
                  <TableCell className="whitespace-nowrap py-1">
                    {formatDateTime(unit.lastMovedAt ?? unit.receivedAt)}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </DetailTableFrame>
      <StockUnitTimelineSheet unitId={openId} onClose={() => setOpenId(null)} />
    </DetailBlock>
  );
}

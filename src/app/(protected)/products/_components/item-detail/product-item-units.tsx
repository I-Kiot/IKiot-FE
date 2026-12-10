"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, MoreHorizontal, Printer, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import type { QrLabelLayout } from "@/lib/labels/print-qr-labels";
import { useHistoryPage } from "@/components/history/use-history-page";
import { stockUnitApi } from "@/lib/api/stock-unit";
import { getCachedUser } from "@/lib/auth";
import { parseLocationKey } from "@/lib/location-key";
import { useAuthStore } from "@/store/auth-store";
import type { DamagedAction } from "@/lib/api/inventory";
import type { StockDetail } from "@/types/product";
import {
  canManageDamaged,
  canManageStockUnits,
  canMoveStockUnits,
} from "@/components/sidebar/constants/role-permissions";
import { DamagedStockDialog } from "../dialogs/damaged-stock-dialog";
import { MoveUnitDialog } from "./move-unit-dialog";
import {
  UnitTrackingToggle,
  printFilteredUnits,
  printUnitLabels,
} from "./unit-tracking-toggle";
import { toast } from "sonner";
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
  stockDetails,
  sku,
  onItemChanged,
}: {
  itemId: string;
  trackingMode: "NONE" | "SERIAL";
  /** Tồn theo nơi: làm lựa chọn lọc nơi, số chiếc sẽ sinh và dòng tồn cho thao tác hàng hỏng. */
  stockDetails: StockDetail[];
  sku?: string | null;
  /** Gọi sau khi đổi chiếc / chế độ theo dõi để tải lại tồn của phiên bản. */
  onItemChanged?: () => void;
}) {
  const role = getCachedUser()?.role;
  const canManage = canManageStockUnits(role);
  const canMove = canMoveStockUnits(role);
  const canDamaged = canManageDamaged(role);
  const locations = stockDetails.map((d) => ({ id: d.location.id, name: d.location.name }));
  const tracked = trackingMode === "SERIAL";
  const liveTick = useLiveTick({
    resources: LIVE_RESOURCES,
    enabled: tracked,
  });
  const [status, setStatus] = useState<string>(ALL);
  const [locationId, setLocationId] = useState<string>(ALL);
  // Thanh bên đang ở một kho / chi nhánh thì bảng chỉ có chiếc ở đó; ô chọn nơi chỉ dùng khi ở «Tổng».
  const locationKey = useAuthStore((s) => s.locationKey);
  const pinnedLocationId = parseLocationKey(locationKey)?.locationId ?? null;
  const effectiveLocationId = pinnedLocationId ?? (locationId === ALL ? undefined : locationId);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  // Các chiếc đang chọn để in nhãn (giữ qua các trang).
  const [selected, setSelected] = useState<Map<string, StockUnit>>(new Map());
  const [moveUnit, setMoveUnit] = useState<StockUnit | null>(null);
  const [damagedTask, setDamagedTask] = useState<{
    action: DamagedAction;
    unit: StockUnit;
    detail: StockDetail;
  } | null>(null);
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
        locationId: effectiveLocationId,
        q: q || undefined,
        page,
        limit: PAGE_SIZE,
      });
      setCounts(res.summary.byStatus);
      return res;
    },
    [itemId, status, effectiveLocationId, q],
  );
  const { rows, pagination, loading, error, setPage, reload } =
    useHistoryPage<StockUnit>(
      fetchPage,
      tracked,
      `${itemId}:${status}:${effectiveLocationId ?? ALL}:${q}`,
    );

  // Chiếc đổi ở tab / máy khác: đọc lại trang đang xem.
  useEffect(() => {
    if (liveTick > 0) reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveTick]);

  // Sau thao tác: tải lại bảng và tồn của phiên bản.
  const afterChange = () => {
    reload();
    onItemChanged?.();
  };

  const toggleOne = (unit: StockUnit, on: boolean) =>
    setSelected((prev) => {
      const next = new Map(prev);
      if (on) next.set(unit.id, unit);
      else next.delete(unit.id);
      return next;
    });
  const pageAllSelected = rows.length > 0 && rows.every((u) => selected.has(u.id));
  const togglePage = (on: boolean) =>
    setSelected((prev) => {
      const next = new Map(prev);
      for (const u of rows) {
        if (on) next.set(u.id, u);
        else next.delete(u.id);
      }
      return next;
    });

  // In các chiếc đã chọn, không chọn thì in hết chiếc đang lọc.
  const print = (layout: QrLabelLayout) => {
    if (selected.size > 0) return void printUnitLabels([...selected.values()], layout);
    return void printFilteredUnits(
      {
        productItemId: itemId,
        status: status === ALL ? undefined : status,
        locationId: effectiveLocationId,
        q: q || undefined,
      },
      layout,
    );
  };

  // Mở dialog hàng hỏng cho đúng chiếc; dòng tồn lấy theo nơi chiếc đang ở.
  const startDamaged = (action: DamagedAction, unit: StockUnit) => {
    const detail = stockDetails.find((d) => d.location.id === unit.location?.id);
    if (!detail) {
      toast.error("Không tìm thấy dòng tồn của chiếc này");
      return;
    }
    setDamagedTask({ action, unit, detail });
  };

  const total = Object.values(counts).reduce((s, n) => s + (n ?? 0), 0);

  if (!tracked) {
    return (
      <DetailBlock title="Từng chiếc (serial)">
        <div className="flex flex-col items-center gap-3 rounded-lg border px-4 py-6 text-center text-sm text-muted-foreground">
          <p>
            Phiên bản này chưa theo dõi từng chiếc. Bật theo dõi để mỗi chiếc có
            mã riêng, biết đang ở kho nào, ô nào và đã đi qua những đâu.
          </p>
          {canManage && (
            <UnitTrackingToggle
              itemId={itemId}
              mode="NONE"
              stockDetails={stockDetails}
              sku={sku}
              onChanged={afterChange}
            />
          )}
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
          {!pinnedLocationId && locations.length > 1 && (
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
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="outline" className="h-7 gap-1 text-xs">
                <Printer className="size-3.5" />
                In nhãn QR{selected.size > 0 ? ` (${selected.size})` : ""}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                {selected.size > 0
                  ? `In ${selected.size} chiếc đã chọn`
                  : "In các chiếc đang lọc (tối đa 500)"}
              </DropdownMenuLabel>
              <DropdownMenuItem onSelect={() => print("label-50x30")}>
                Nhãn 50 x 30 mm
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => print("a4-3x8")}>
                Giấy A4 (3 x 8 nhãn)
              </DropdownMenuItem>
              {selected.size > 0 && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => setSelected(new Map())}>
                    Bỏ chọn
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          {canManage && (
            <UnitTrackingToggle
              itemId={itemId}
              mode="SERIAL"
              stockDetails={stockDetails}
              sku={sku}
              onChanged={afterChange}
            />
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
              <TableHead className="w-8">
                <Checkbox
                  aria-label="Chọn cả trang"
                  checked={pageAllSelected}
                  onCheckedChange={(v) => togglePage(v === true)}
                />
              </TableHead>
              <TableHead>Serial</TableHead>
              <TableHead>Trạng thái</TableHead>
              <TableHead>Nơi / ô</TableHead>
              <TableHead>Lô / ngày nhập</TableHead>
              <TableHead className="text-right">Lần chuyển</TableHead>
              <TableHead>Cập nhật cuối</TableHead>
              <TableHead className="w-8" />
            </TableRow>
          </StickyTableHeader>
          <TableBody>
            {loading && rows.length === 0 ? (
              <TableMessageRow colSpan={8}>
                <Loader2 className="mx-auto size-4 animate-spin" />
              </TableMessageRow>
            ) : error ? (
              <TableMessageRow colSpan={8} tone="error">
                Không tải được danh sách chiếc.
              </TableMessageRow>
            ) : rows.length === 0 ? (
              <TableMessageRow colSpan={8}>
                Không có chiếc nào khớp bộ lọc.
              </TableMessageRow>
            ) : (
              rows.map((unit) => (
                <TableRow
                  key={unit.id}
                  className={`${DETAIL_ROW} cursor-pointer`}
                  onClick={() => setOpenId(unit.id)}
                >
                  <TableCell
                    className="py-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Checkbox
                      aria-label={`Chọn ${unit.serialCode}`}
                      checked={selected.has(unit.id)}
                      onCheckedChange={(v) => toggleOne(unit, v === true)}
                    />
                  </TableCell>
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
                    {unit.status === "IN_STOCK" && !unit.isSellable && (
                      <Badge variant="destructive" className="ml-1 text-[11px]">
                        Hỏng
                      </Badge>
                    )}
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
                  <TableCell
                    className="py-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-6"
                          aria-label="Thao tác"
                        >
                          <MoreHorizontal className="size-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => setOpenId(unit.id)}>
                          Xem lịch sử
                        </DropdownMenuItem>
                        {unit.status === "IN_STOCK" && unit.isSellable && canDamaged && (
                          <DropdownMenuItem onSelect={() => startDamaged("mark", unit)}>
                            Đánh dấu hỏng
                          </DropdownMenuItem>
                        )}
                        {unit.status === "IN_STOCK" && !unit.isSellable && canDamaged && (
                          <>
                            <DropdownMenuItem onSelect={() => startDamaged("repair", unit)}>
                              Sửa xong
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => startDamaged("writeOff", unit)}>
                              Huỷ hàng hỏng
                            </DropdownMenuItem>
                          </>
                        )}
                        {unit.status === "IN_STOCK" && canMove && unit.location && (
                          <DropdownMenuItem onSelect={() => setMoveUnit(unit)}>
                            Chuyển ô
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </DetailTableFrame>
      <StockUnitTimelineSheet unitId={openId} onClose={() => setOpenId(null)} />
      <MoveUnitDialog
        unit={moveUnit}
        onClose={() => setMoveUnit(null)}
        onDone={afterChange}
      />
      {damagedTask && (
        <DamagedStockDialog
          open
          onOpenChange={(v) => !v && setDamagedTask(null)}
          action={damagedTask.action}
          detail={damagedTask.detail}
          itemLabel={
            damagedTask.unit.productItem.sku ||
            damagedTask.unit.productItem.productName
          }
          serials={[damagedTask.unit.serialCode]}
          serialOrderItemId={damagedTask.unit.lot.orderItemId}
          onDone={afterChange}
        />
      )}
    </DetailBlock>
  );
}

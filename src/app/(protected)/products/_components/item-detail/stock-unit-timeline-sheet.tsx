"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Loader2, Wand2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { stockUnitApi } from "@/lib/api/stock-unit";
import { allows } from "@/components/sidebar/constants/role-permissions";
import { getCachedUser } from "@/lib/auth";
import { formatDateTime } from "@/app/(protected)/sales/orders/shared/order-display";
import {
  UNIT_EVENT_LABELS,
  UNIT_STATUS_LABELS,
  type StockUnitDetail,
  type StockUnitEvent,
  type UnitStatus,
} from "@/types/stock-unit";

/** Màu badge theo trạng thái chiếc. */
export function unitStatusVariant(
  status: UnitStatus,
): "default" | "secondary" | "outline" | "destructive" {
  switch (status) {
    case "IN_STOCK":
      return "default";
    case "PACKED":
    case "IN_TRANSIT":
      return "secondary";
    case "WRITTEN_OFF":
    case "LOST":
      return "destructive";
    default:
      return "outline";
  }
}

/** Chứng từ của một sự kiện: nhãn + link tới màn tương ứng (link chỉ có khi người xem đủ quyền). */
function eventRef(
  event: StockUnitEvent,
  role: string | undefined,
): { label: string; href: string | null } | null {
  if (!event.referenceType || !event.referenceId) return null;
  const code = event.referenceCode ?? "";
  switch (event.referenceType) {
    case "ORDER":
      return {
        label: code ? `Đơn ${code}` : "Đơn hàng",
        href: allows(role, "orders", "read")
          ? `/sales/orders/${event.referenceId}`
          : null,
      };
    case "STOCK_MOVEMENT":
      return {
        label: code ? `Phiếu kho ${code}` : "Phiếu kho",
        href: allows(role, "stock_movement", "read")
          ? `/stock-movements/${event.referenceId}`
          : null,
      };
    case "ORDER_RETURN":
      return {
        label: code ? `Đơn hoàn ${code}` : "Đơn hoàn",
        href: allows(role, "order_returns", "read") ? "/order-returns" : null,
      };
    case "PRODUCTION_REQUEST":
      return {
        label: code ? `YCSX ${code}` : "Yêu cầu sản xuất",
        href: allows(role, "production_requests", "read")
          ? `/exchange/imports?source=WORKSHOP${code ? `&search=${encodeURIComponent(code)}` : ""}`
          : null,
      };
    default:
      return null;
  }
}

/** Nơi / ô đích của một sự kiện, dạng "Kho A / A-L1-B01". */
function placeOf(event: StockUnitEvent): string | null {
  const parts = [event.toLocation?.name, event.toStorageNode?.code].filter(
    Boolean,
  );
  return parts.length > 0 ? parts.join(" / ") : null;
}

/** Biểu tượng "tự gán": BE tự chọn chiếc này theo FIFO vì bước đó không quét serial. */
export function AutoAssignedMark({ className }: { className?: string }) {
  return (
    <span title="Hệ thống tự gán chiếc này (bước không quét serial)">
      <Wand2 className={className ?? "size-3 text-amber-600"} />
    </span>
  );
}

/** Ngăn bên phải: tóm tắt một chiếc, đường đi qua các nơi và dòng thời gian sự kiện. */
export function StockUnitTimelineSheet({
  unitId,
  onClose,
}: {
  unitId: string | null;
  onClose: () => void;
}) {
  const [loaded, setLoaded] = useState<{
    id: string;
    detail: StockUnitDetail | null;
  } | null>(null);
  const role = getCachedUser()?.role;

  useEffect(() => {
    if (!unitId) return;
    let cancelled = false;
    stockUnitApi
      .getById(unitId)
      .then((detail) => !cancelled && setLoaded({ id: unitId, detail }))
      .catch(() => !cancelled && setLoaded({ id: unitId, detail: null }));
    return () => {
      cancelled = true;
    };
  }, [unitId]);

  const loading = !!unitId && loaded?.id !== unitId;
  const detail = loaded?.id === unitId ? loaded.detail : null;
  // Mới nhất ở trên.
  const events = detail ? [...detail.events].reverse() : [];

  return (
    <Sheet open={!!unitId} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="font-mono">
            {detail?.serialCode ?? "Chi tiết chiếc"}
          </SheetTitle>
          <SheetDescription>
            {detail
              ? `${detail.productItem.productName}${detail.productItem.sku ? ` · ${detail.productItem.sku}` : ""}`
              : "Đường đi và lịch sử của một chiếc"}
          </SheetDescription>
        </SheetHeader>

        {loading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="size-4 animate-spin" />
          </div>
        ) : !detail ? (
          <p className="px-4 py-10 text-center text-sm text-destructive">
            Không tải được chiếc này.
          </p>
        ) : (
          <div className="space-y-5 px-4 pb-6 text-sm">
            <div className="space-y-1.5 rounded-lg border p-3">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Trạng thái</span>
                <Badge variant={unitStatusVariant(detail.status)}>
                  {UNIT_STATUS_LABELS[detail.status]}
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Nơi / ô</span>
                <span className="text-right">
                  {[detail.location?.name, detail.storageNode?.code]
                    .filter(Boolean)
                    .join(" / ") || "-"}
                </span>
              </div>
              {detail.manufacturerSerial && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Serial hãng</span>
                  <span className="font-mono">{detail.manufacturerSerial}</span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Ngày nhập</span>
                <span>{formatDateTime(detail.receivedAt)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Số lần chuyển kho</span>
                <span className="tabular-nums">{detail.transferCount}</span>
              </div>
              {detail.order && (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">May cho đơn</span>
                  {allows(role, "orders", "read") ? (
                    <Link
                      href={`/sales/orders/${detail.order.id}`}
                      className="font-mono text-primary hover:underline"
                    >
                      {detail.order.code}
                    </Link>
                  ) : (
                    <span className="font-mono">{detail.order.code}</span>
                  )}
                </div>
              )}
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground/70">
                Đường đi
              </p>
              {detail.path.length === 0 ? (
                <p className="text-muted-foreground">Chưa có chặng nào.</p>
              ) : (
                <ol className="flex flex-wrap items-center gap-1.5">
                  {detail.path.map((step, index) => (
                    <li
                      key={`${step.location.id}-${step.arrivedAt}`}
                      className="flex items-center gap-1.5"
                    >
                      {index > 0 && (
                        <ArrowRight className="size-3.5 text-muted-foreground" />
                      )}
                      <div
                        className="rounded-md border px-2 py-1"
                        title={`${formatDateTime(step.arrivedAt)}${step.leftAt ? ` → ${formatDateTime(step.leftAt)}` : " → nay"}`}
                      >
                        <p className="text-xs font-medium">
                          {step.location.name}
                        </p>
                        {step.bins.length > 0 && (
                          <p className="font-mono text-[11px] text-muted-foreground">
                            {step.bins.join(" → ")}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground/70">
                Dòng thời gian
              </p>
              <ol className="relative space-y-3 border-l pl-4">
                {events.map((event) => {
                  const ref = eventRef(event, role);
                  const place = placeOf(event);
                  return (
                    <li key={event.id} className="relative">
                      <span className="absolute -left-[1.3rem] top-1.5 size-2 rounded-full bg-primary" />
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium">
                          {UNIT_EVENT_LABELS[event.type] ?? event.type}
                        </span>
                        {event.autoAssigned && <AutoAssignedMark />}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {formatDateTime(event.createdAt)}
                        {" · "}
                        {event.actor?.name ?? "Hệ thống"}
                      </p>
                      {place && <p className="text-xs">{place}</p>}
                      {event.toStatus && event.toStatus !== event.fromStatus && (
                        <p className="text-xs text-muted-foreground">
                          {event.fromStatus
                            ? `${UNIT_STATUS_LABELS[event.fromStatus]} → `
                            : ""}
                          {UNIT_STATUS_LABELS[event.toStatus]}
                        </p>
                      )}
                      {ref &&
                        (ref.href ? (
                          <Link
                            href={ref.href}
                            className="text-xs text-primary hover:underline"
                          >
                            {ref.label}
                          </Link>
                        ) : (
                          <span className="text-xs">{ref.label}</span>
                        ))}
                      {event.note && (
                        <p className="text-xs italic text-muted-foreground">
                          {event.note}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

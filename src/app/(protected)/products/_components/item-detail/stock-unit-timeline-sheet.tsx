"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Loader2, Pencil, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { stockUnitApi } from "@/lib/api/stock-unit";
import { getApiErrorBody, messageForCode } from "@/lib/api/error-codes";
import { printFilteredUnits } from "./unit-tracking-toggle";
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
        href: allows(role, "returns", "read") ? "/order-returns" : null,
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
  const [reloadKey, setReloadKey] = useState(0);
  const [editing, setEditing] = useState(false);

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
  }, [unitId, reloadKey]);

  const loading = !!unitId && loaded?.id !== unitId;
  const detail = loaded?.id === unitId ? loaded.detail : null;
  // Mới nhất ở trên.
  const events = detail ? [...detail.events].reverse() : [];
  // Chỉ mã của hãng, và chỉ khi chiếc còn trong kho: sau đó mã đã đi vào đơn hay phiếu (BE kiểm lại).
  const canEditSerial =
    !!detail &&
    detail.serialSource === "MANUFACTURER" &&
    (detail.status === "IN_STOCK" || detail.status === "RETURNED") &&
    allows(role, "inventory", "update");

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
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Nguồn mã</span>
                <span className="flex items-center gap-1.5">
                  {detail.serialSource === "MANUFACTURER"
                    ? "Serial của hãng"
                    : "Hệ thống tự sinh"}
                  {canEditSerial && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-6 cursor-pointer"
                      aria-label="Sửa serial"
                      title="Sửa serial nhập sai"
                      onClick={() => setEditing(true)}
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                  )}
                </span>
              </div>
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
                  <span className="text-muted-foreground">Đóng gói cho đơn</span>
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
      {detail && (
        <CorrectSerialDialog
          open={editing}
          unitId={detail.id}
          productItemId={detail.productItem.id}
          current={detail.serialCode}
          onClose={() => setEditing(false)}
          onDone={() => {
            setEditing(false);
            setReloadKey((n) => n + 1);
          }}
        />
      )}
    </Sheet>
  );
}

/** Hỏi serial đúng và lý do; sau khi sửa nhắc in lại nhãn QR vì nhãn cũ mang mã sai. */
function CorrectSerialDialog({
  open,
  unitId,
  productItemId,
  current,
  onClose,
  onDone,
}: {
  open: boolean;
  unitId: string;
  productItemId: string;
  current: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [serial, setSerial] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const next = serial.replace(/\s+/g, "");
  const valid = next !== "" && next !== current && reason.trim() !== "";

  async function submit() {
    if (!valid) return;
    setSaving(true);
    try {
      const res = await stockUnitApi.correctSerial(unitId, { serialCode: next, reason: reason.trim() });
      toast.success(`Đã sửa serial thành ${res.serialCode}`, {
        description: "Nhãn QR cũ mang mã sai, hãy in lại nhãn.",
        action: {
          label: "In nhãn mới",
          onClick: () => void printFilteredUnits({ productItemId, q: res.serialCode }, "label-50x30"),
        },
      });
      setSerial("");
      setReason("");
      onDone();
    } catch (error) {
      const body = getApiErrorBody(error);
      toast.error(messageForCode(body?.code) ?? body?.message ?? "Không sửa được serial");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Sửa serial nhập sai</DialogTitle>
          <DialogDescription>
            Serial hiện tại <span className="font-mono">{current}</span>. Chỉ sửa được khi chiếc còn trong
            kho. Lịch sử giữ lại mã cũ và lý do.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="correct-serial">Serial đúng</Label>
            <Input
              id="correct-serial"
              className="font-mono"
              value={serial}
              disabled={saving}
              onChange={(e) => setSerial(e.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="correct-serial-reason">Lý do</Label>
            <Input
              id="correct-serial-reason"
              value={reason}
              maxLength={200}
              disabled={saving}
              placeholder="Ví dụ: gõ nhầm khi nhập hàng"
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Huỷ
          </Button>
          <Button onClick={submit} disabled={!valid || saving}>
            {saving ? "Đang sửa..." : "Sửa serial"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

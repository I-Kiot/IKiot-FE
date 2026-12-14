"use client";

import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import { ChevronDown, ChevronRight, ScanLine } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { orderJourneyApi } from "@/lib/api/order-journey";
import {
  getApiErrorBody,
  messageForCode,
  shortStockLinesOf,
  type ShortStockLine,
} from "@/lib/api/error-codes";
import type { PackableOrder } from "@/types/order-flow";
import {
  makeInStockSuggest,
  makePackSerialCheck,
  SerialScanField,
  type SerialCheckResult,
} from "../../exchange/shared/serial-scan-field";
import { useLiveHold } from "@/hooks/use-live-refresh";
import { LiveChangeBanner } from "@/components/live-change-banner";

type PackLine = PackableOrder["items"][number];

/** Dòng có hàng trên kệ (dòng lẻ và thành phần combo); dòng COMBO chỉ mang giá, SERVICE không có hàng. */
const isStockedLine = (line: PackLine) => line.lineType === "PRODUCT" || line.lineType === "COMBO_COMPONENT";
const isSerialLine = (line: PackLine) => isStockedLine(line) && line.trackingMode === "SERIAL";

/** Mã lỗi nghĩa là "đơn đã bị người khác đóng / đổi trạng thái" - danh sách đang cũ, phải tải lại. */
const STALE_ORDER_CODES = new Set(["ORDER_STATUS_CONFLICT", "ORDER_STATUS_TRANSITION_INVALID"]);

interface PackOrderDialogProps {
  /** Đơn đang mở; `null` = dialog đóng. */
  order: PackableOrder | null;
  onClose: () => void;
  /** Danh sách đã cũ: đóng gói xong, hoặc đơn vừa đổi trạng thái ở nơi khác. */
  onNeedsReload: () => void;
}

/**
 * Xác nhận đóng gói đơn. Dòng theo dõi từng chiếc (SERIAL) có ô quét serial **không bắt buộc**: chiếc nào chưa
 * quét thì BE tự gán theo lô nhận trước, nên đơn không có hàng serial hay không quét gì vẫn đóng gói như cũ.
 */
export function PackOrderDialog({ order, onClose, onNeedsReload }: PackOrderDialogProps) {
  const { pending: livePending } = useLiveHold(order !== null, [order?.id]);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [shortLines, setShortLines] = useState<ShortStockLine[]>([]);
  /** Serial đã quét theo id dòng đơn. */
  const [scans, setScans] = useState<Record<string, string[]>>({});
  /** Dòng đang mở ô quét. */
  const [openLines, setOpenLines] = useState<Set<string>>(new Set());
  /** Dòng còn serial đang kiểm ở BE: khoá nút gửi tới khi xong. */
  const [busyLines, setBusyLines] = useState<Set<string>>(new Set());

  const items = useMemo(() => order?.items ?? [], [order]);
  const serialLines = useMemo(() => items.filter(isSerialLine), [items]);
  // Mọi dòng của một lần đóng gói xuất từ cùng một kho (BE từ chối nếu khác).
  const packLocationId = useMemo(
    () => items.find((l) => isStockedLine(l) && l.sourceLocationId)?.sourceLocationId ?? undefined,
    [items],
  );
  const parentName = useMemo(() => {
    const names = new Map(items.map((l) => [l.id, l.productName ?? l.sku ?? "Combo"]));
    return (line: PackLine) => (line.parentItemId ? names.get(line.parentItemId) : undefined);
  }, [items]);
  const scannedCount = serialLines.reduce((sum, l) => sum + (scans[l.id]?.length ?? 0), 0);
  const serialTotal = serialLines.reduce((sum, l) => sum + l.quantity, 0);

  const toggleLine = (id: string) =>
    setOpenLines((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const setLineBusy = useCallback((id: string, busy: boolean) => {
    setBusyLines((prev) => {
      if (prev.has(id) === busy) return prev;
      const next = new Set(prev);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  /** Kiểm serial của một dòng, thêm luật "một serial chỉ thuộc một dòng" (hai dòng có thể cùng SKU). */
  const checkFor = useCallback(
    (line: PackLine) => {
      const base = makePackSerialCheck({
        productItemId: line.productItemId,
        locationId: packLocationId,
        orderItemId: line.id,
      });
      return async (serial: string): Promise<SerialCheckResult> => {
        const result = await base(serial);
        if (!result.ok) return result;
        const other = serialLines.find((l) => l.id !== line.id && scans[l.id]?.includes(result.serial));
        if (other) {
          return { ok: false, message: `Serial ${result.serial} đã quét cho dòng ${other.productName ?? other.sku ?? ""}` };
        }
        return result;
      };
    },
    [packLocationId, serialLines, scans],
  );

  const submit = () => {
    // Khoá nút trong lúc gọi: bấm đúp không gửi hai request.
    if (!order || submitting || busyLines.size > 0) return;
    setSubmitting(true);
    setShortLines([]);
    const units = serialLines.map((l) => ({ orderItemId: l.id, serials: scans[l.id] ?? [] }));
    orderJourneyApi
      .pack(order.id, { note: note.trim() || undefined, units })
      .then((result) => {
        const auto = result.units?.filter((u) => u.autoAssigned).length ?? 0;
        toast.success(
          `Đã đóng gói đơn ${order.code} - ${result.packages.length} kiện` +
            (auto > 0 ? ` · hệ thống tự gán ${auto} serial` : ""),
        );
        onNeedsReload();
      })
      .catch((error: unknown) => {
        // Thiếu hàng: giữ dialog mở, liệt kê từng mặt hàng thiếu để người đóng gói đọc.
        const lines = shortStockLinesOf(error);
        if (lines.length > 0) {
          setShortLines(lines);
          return;
        }
        const code = getApiErrorBody(error)?.code;
        toast.error(messageForCode(code) ?? "Đóng gói thất bại, vui lòng thử lại");
        // Người khác vừa đóng (hoặc đơn đã đổi trạng thái): đóng dialog và tải lại danh sách.
        if (code && STALE_ORDER_CODES.has(code)) onNeedsReload();
      })
      .finally(() => setSubmitting(false));
  };

  return (
    <Dialog open={order !== null} onOpenChange={(open) => !open && !submitting && onClose()}>
      <DialogContent className={serialLines.length > 0 ? "sm:max-w-2xl" : "sm:max-w-lg"}>
        <LiveChangeBanner event={livePending} onReload={onClose} />
        <DialogHeader>
          <DialogTitle>Đóng gói đơn {order?.code}</DialogTitle>
          <DialogDescription>
            {order?.customer.name} · {order?.branch.name}. Xác nhận sẽ khoá hàng trên kệ cho đơn này.
          </DialogDescription>
        </DialogHeader>

        {serialLines.length > 0 && (
          <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
            Có {serialLines.length} mặt hàng theo dõi serial. Quét serial là không bắt buộc - chiếc nào chưa quét,
            hệ thống tự gán theo lô nhập trước.
          </p>
        )}

        <div className="max-h-[50vh] overflow-y-auto rounded-md border">
          <ul className="divide-y text-sm">
            {items.map((item) => {
              const serial = isSerialLine(item);
              const scanned = scans[item.id]?.length ?? 0;
              const open = openLines.has(item.id);
              const label = `${item.productName ?? "(không tên)"}${item.sku ? ` · ${item.sku}` : ""}`;
              return (
                <li key={item.id} className={item.parentItemId ? "pl-6" : undefined}>
                  <div className="flex items-center justify-between gap-4 px-3 py-2">
                    <span className="min-w-0">
                      {item.parentItemId && <span className="text-muted-foreground">↳ </span>}
                      {item.productName ?? "(không tên)"}
                      {item.sku && <span className="text-muted-foreground"> · {item.sku}</span>}
                      {item.lineType === "COMBO" && (
                        <Badge variant="outline" className="ml-2">
                          Combo
                        </Badge>
                      )}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      {serial && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 gap-1 px-2 text-xs"
                          onClick={() => toggleLine(item.id)}
                          disabled={submitting}
                          aria-expanded={open}
                        >
                          {open ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
                          <ScanLine className="size-3.5" />
                          Serial {scanned}/{item.quantity}
                        </Button>
                      )}
                      <span className="font-medium">× {item.quantity}</span>
                    </span>
                  </div>
                  {serial && open && (
                    <div className="px-3 pb-3">
                      <SerialScanField
                        label={parentName(item) ? `${label} (trong ${parentName(item)})` : label}
                        hideLabel
                        max={item.quantity}
                        value={scans[item.id] ?? []}
                        onChange={(next) => setScans((prev) => ({ ...prev, [item.id]: next }))}
                        check={checkFor(item)}
                        suggest={makeInStockSuggest({
                          productItemId: item.productItemId,
                          locationId: packLocationId,
                          sellableOnly: true,
                        })}
                        placeholder="Quét hoặc gõ serial (không bắt buộc)"
                        hint={
                          scanned < item.quantity
                            ? `Còn ${item.quantity - scanned} chiếc chưa quét sẽ được hệ thống tự gán`
                            : undefined
                        }
                        disabled={submitting}
                        onBusyChange={(busy) => setLineBusy(item.id, busy)}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        {shortLines.length > 0 && (
          <div className="rounded-md border border-destructive/50 bg-destructive/5 p-3 text-sm text-destructive">
            <p className="font-medium">Hàng trên kệ không đủ để đóng gói:</p>
            <ul className="mt-1 list-disc pl-5">
              {shortLines.map((line) => (
                <li key={line.label}>
                  {line.label}: cần {line.needed}, trên kệ còn {line.onShelf}
                </li>
              ))}
            </ul>
          </div>
        )}

        <Textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={500}
          placeholder="Ghi chú khi đóng gói (vd. thùng 2 móp góc, đã chèn thêm xốp)"
        />

        <DialogFooter className="items-center">
          {serialLines.length > 0 && (
            <span className="mr-auto text-xs text-muted-foreground">
              Đã quét {scannedCount}/{serialTotal} serial
            </span>
          )}
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Huỷ
          </Button>
          <Button onClick={submit} disabled={submitting || busyLines.size > 0}>
            {submitting ? "Đang xử lý..." : busyLines.size > 0 ? "Đang kiểm serial..." : "Xác nhận đã đóng gói"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

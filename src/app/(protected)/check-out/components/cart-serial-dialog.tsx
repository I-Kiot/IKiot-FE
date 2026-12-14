"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { MadeToOrderComponent } from "@/types/product";
import type { PosSerialLookup } from "@/types/order";
import { orderApi } from "@/lib/api/order";
import { getApiErrorBody, messageForCode } from "@/lib/api/error-codes";
import {
  SerialScanField,
  type SerialCheckResult,
  type SerialSuggestion,
} from "../../exchange/shared/serial-scan-field";

/** Phần serial của một dòng giỏ quầy. Không quét gì là hợp lệ: BE tự gán chiếc còn thiếu. */
export interface CartSerialLine {
  productItemId: string;
  name: string;
  quantity: number;
  trackingMode?: "NONE" | "SERIAL";
  /** Combo: thành phần theo dõi serial, `quantity` là số chiếc trong một bộ. */
  serialComponents?: MadeToOrderComponent[];
  serials?: string[];
  /** Combo: serial quét theo SKU thành phần. */
  componentSerials?: Record<string, string[]>;
}

/** Dòng có chỗ quét serial: SKU theo dõi từng chiếc, hoặc combo có thành phần theo dõi từng chiếc. */
export function hasSerialSlots(line: CartSerialLine): boolean {
  return line.trackingMode === "SERIAL" || (line.serialComponents?.length ?? 0) > 0;
}

/** Số serial đã quét / số chiếc có thể quét của một dòng. */
export function serialProgress(line: CartSerialLine): { scanned: number; total: number } {
  let scanned = 0;
  let total = 0;
  if (line.trackingMode === "SERIAL") {
    scanned += line.serials?.length ?? 0;
    total += line.quantity;
  }
  for (const part of line.serialComponents ?? []) {
    scanned += line.componentSerials?.[part.productItemId]?.length ?? 0;
    total += line.quantity * part.quantity;
  }
  return { scanned, total };
}

/** Cắt serial thừa khi số lượng giảm (giữ những chiếc quét trước). */
export function trimSerials<T extends CartSerialLine>(line: T): T {
  const serials = line.serials?.slice(0, line.quantity);
  const componentSerials = line.componentSerials
    ? Object.fromEntries(
        Object.entries(line.componentSerials).map(([id, codes]) => {
          const perSet = line.serialComponents?.find((p) => p.productItemId === id)?.quantity ?? 1;
          return [id, codes.slice(0, line.quantity * perSet)];
        }),
      )
    : undefined;
  return { ...line, serials, componentSerials };
}

/** Phần serial của payload `POST /orders/pos` cho một dòng; dòng không quét gì không gửi gì. */
export function serialPayloadOf(line: CartSerialLine) {
  const serials = line.trackingMode === "SERIAL" ? (line.serials ?? []) : [];
  const componentSerials = (line.serialComponents ?? [])
    .map((part) => ({
      productItemId: part.productItemId,
      serials: line.componentSerials?.[part.productItemId] ?? [],
    }))
    .filter((part) => part.serials.length > 0);
  return {
    ...(serials.length > 0 ? { serials } : {}),
    ...(componentSerials.length > 0 ? { componentSerials } : {}),
  };
}

const PROBLEM_TEXT: Record<NonNullable<PosSerialLookup["problem"]>, string> = {
  NOT_IN_STOCK: "không còn trong kho (đã bán, đã đóng gói hoặc đang chuyển)",
  OTHER_BRANCH: "không nằm ở chi nhánh đang bán",
  DAMAGED: "là hàng hỏng, không bán được",
  MADE_FOR_ORDER: "được làm riêng cho một đơn khác",
};

export type TillSerialResult =
  | { ok: true; unit: PosSerialLookup }
  | { ok: false; message: string; notFound: boolean };

/**
 * Tra serial ở quầy qua `GET /orders/pos/serials/:serial` (quyền `orders:create`): thu ngân không có
 * `stock_units:read` vẫn quét được. Bán được hay không là quy tắc của BE (`posUnitProblem`).
 */
export async function lookupTillSerial(serial: string, branchId: string): Promise<TillSerialResult> {
  try {
    const unit = await orderApi.lookupPosSerial(serial, branchId);
    if (unit.problem) {
      return { ok: false, message: `Serial ${unit.serialCode} ${PROBLEM_TEXT[unit.problem]}`, notFound: false };
    }
    return { ok: true, unit };
  } catch (error) {
    const code = getApiErrorBody(error)?.code;
    if (code === "STOCK_UNIT_NOT_FOUND") {
      return { ok: false, message: `Không tìm thấy serial ${serial}`, notFound: true };
    }
    return { ok: false, message: messageForCode(code) ?? `Không kiểm tra được serial ${serial}`, notFound: false };
  }
}

/** Gợi ý serial bán được ở chi nhánh, theo SKU của ô đang quét. */
function makeTillSuggest(productItemId: string, branchId?: string) {
  return async (query: string): Promise<SerialSuggestion[]> => {
    if (!branchId) return [];
    const units = await orderApi.suggestPosSerials({ branchId, productItemId, q: query, limit: 8 });
    return units.map((u) => ({ serial: u.serialCode, hint: u.storageNodeCode ?? "Chưa cất" }));
  };
}

interface CartSerialDialogProps {
  line: CartSerialLine | null;
  /** Chi nhánh đang bán: chiếc quét phải đang ở đây. */
  branchId?: string;
  /** Serial đã quét ở các dòng khác của giỏ → tên dòng, để một chiếc không nằm trên hai dòng. */
  scannedElsewhere: ReadonlyMap<string, string>;
  onChange: (productItemId: string, patch: Pick<CartSerialLine, "serials" | "componentSerials">) => void;
  onClose: () => void;
}

/** Quét serial (không bắt buộc) cho một dòng giỏ quầy: dòng thường một ô, combo mỗi thành phần một ô. */
export function CartSerialDialog({ line, branchId, scannedElsewhere, onChange, onClose }: CartSerialDialogProps) {
  const [busy, setBusy] = useState<Set<string>>(new Set());

  const setSlotBusy = useCallback((slot: string, value: boolean) => {
    setBusy((prev) => {
      if (prev.has(slot) === value) return prev;
      const next = new Set(prev);
      if (value) next.add(slot);
      else next.delete(slot);
      return next;
    });
  }, []);

  if (!line) return null;

  // Serial đã quét ở ô khác trong cùng dòng (combo nhiều thành phần cùng dòng).
  const ownSlots = new Map<string, string>();
  for (const code of line.serials ?? []) ownSlots.set(code, "serial");
  for (const [id, codes] of Object.entries(line.componentSerials ?? {})) {
    for (const code of codes) ownSlots.set(code, id);
  }

  const checkFor = (productItemId: string, slot: string) => {
    return async (serial: string): Promise<SerialCheckResult> => {
      if (!branchId) return { ok: false, message: "Chọn chi nhánh bán trước khi quét serial" };
      const found = await lookupTillSerial(serial, branchId);
      if (!found.ok) return { ok: false, message: found.message };
      if (found.unit.productItemId !== productItemId) {
        return { ok: false, message: `Serial ${found.unit.serialCode} thuộc mặt hàng khác, không đúng ô này` };
      }
      const result = { ok: true as const, serial: found.unit.serialCode };
      const other = scannedElsewhere.get(result.serial);
      if (other) return { ok: false, message: `Serial ${result.serial} đã quét cho ${other}` };
      const ownSlot = ownSlots.get(result.serial);
      if (ownSlot && ownSlot !== slot) {
        return { ok: false, message: `Serial ${result.serial} đã quét cho thành phần khác của combo này` };
      }
      return result;
    };
  };

  const hintOf = (scanned: number, max: number) =>
    scanned < max ? `Còn ${max - scanned} chiếc chưa quét sẽ được hệ thống tự gán` : undefined;

  return (
    <Dialog open onOpenChange={(open) => !open && busy.size === 0 && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Serial cho {line.name}</DialogTitle>
        </DialogHeader>

        {/* Đệm p-1 bù -m-1: khung cuộn cắt viền focus (ring) của ô nhập sát mép. */}
        <div className="-m-1 max-h-[60vh] space-y-4 overflow-y-auto p-1">
          {line.trackingMode === "SERIAL" && (
            <SerialScanField
              label={line.name}
              hideLabel
              max={line.quantity}
              value={line.serials ?? []}
              onChange={(next) => onChange(line.productItemId, { serials: next })}
              check={checkFor(line.productItemId, "serial")}
              suggest={makeTillSuggest(line.productItemId, branchId)}
              placeholder="Quét hoặc gõ serial (không bắt buộc)"
              hint={hintOf(line.serials?.length ?? 0, line.quantity)}
              onBusyChange={(value) => setSlotBusy("serial", value)}
            />
          )}
          {(line.serialComponents ?? []).map((part) => {
            const max = line.quantity * part.quantity;
            const value = line.componentSerials?.[part.productItemId] ?? [];
            return (
              <div key={part.productItemId} className="space-y-1">
                <p className="text-sm font-medium">
                  {part.productName}
                  {part.sku && <span className="text-muted-foreground"> · {part.sku}</span>}
                  <span className="text-muted-foreground"> · {max} chiếc</span>
                </p>
                <SerialScanField
                  label={`${part.productName} (trong ${line.name})`}
                  hideLabel
                  max={max}
                  value={value}
                  onChange={(next) =>
                    onChange(line.productItemId, {
                      componentSerials: { ...line.componentSerials, [part.productItemId]: next },
                    })
                  }
                  check={checkFor(part.productItemId, part.productItemId)}
                  suggest={makeTillSuggest(part.productItemId, branchId)}
                  placeholder="Quét hoặc gõ serial (không bắt buộc)"
                  hint={hintOf(value.length, max)}
                  onBusyChange={(v) => setSlotBusy(part.productItemId, v)}
                />
              </div>
            );
          })}
        </div>

        <DialogFooter>
          <Button onClick={onClose} disabled={busy.size > 0}>
            {busy.size > 0 ? "Đang kiểm serial..." : "Xong"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import { useState } from "react";
import { Loader2, Printer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import {
  SerialScanField,
  makeInStockSuggest,
  makeShipSerialCheck,
  type SerialCheckResult,
  type SerialSuggestion,
} from "@/app/(protected)/exchange/shared/serial-scan-field";
import { ManufacturerSerialField } from "@/app/(protected)/exchange/shared/manufacturer-serial-field";
import { printFilteredUnits } from "@/app/(protected)/products/_components/item-detail/unit-tracking-toggle";
import type {
  StockMovement,
  StockMovementDetail,
  StockMovementUnit,
} from "@/types/stock-movement";

export type SerialScans = Record<string, string[]>;

const lineLabel = (d: StockMovementDetail) =>
  `${d.productName || "Mặt hàng"}${d.sku ? ` (${d.sku})` : ""}`;

/** Chiếc đã xuất của phiếu này mà nơi nhận chưa nhận, chưa báo thất lạc, chưa huỷ. */
const isPendingUnit = (u: StockMovementUnit) =>
  !!u.shippedAt && !u.receivedAt && !u.lostAt && !u.cancelledAt;

/** Các dòng theo dõi từng chiếc của phiếu. */
export const serialLines = (detail: StockMovement) =>
  detail.details.filter((d) => d.trackingMode === "SERIAL");

/** Kiểm serial khi nhận: phải là chiếc đã xuất của đúng dòng này và chưa nhận. */
function makeReceiveSerialCheck(
  detail: StockMovement,
  line: StockMovementDetail,
) {
  return async (serial: string): Promise<SerialCheckResult> => {
    const key = serial.toUpperCase();
    const mine = (line.units ?? []).find(
      (u) => u.serialCode.toUpperCase() === key,
    );
    if (mine) {
      if (!isPendingUnit(mine))
        return {
          ok: false,
          message: `Serial ${mine.serialCode} đã nhận hoặc không còn chờ nhận`,
        };
      return { ok: true, serial: mine.serialCode };
    }
    const other = detail.details.find(
      (d) =>
        d !== line &&
        (d.units ?? []).some((u) => u.serialCode.toUpperCase() === key),
    );
    if (other)
      return {
        ok: false,
        message: `Serial ${serial} thuộc mặt hàng khác (${other.sku || other.productName}), không đúng dòng này`,
      };
    return {
      ok: false,
      message: `Serial ${serial} không thuộc phiếu chuyển này`,
    };
  };
}

/** Gợi ý khi nhận: chiếc đã xuất của dòng này mà chưa nhận, lọc tại chỗ (đã có trong phiếu, không gọi API). */
function makeReceiveSuggest(line: StockMovementDetail) {
  return async (query: string): Promise<SerialSuggestion[]> => {
    const key = query.toUpperCase();
    return (line.units ?? [])
      .filter(
        (u) => isPendingUnit(u) && u.serialCode.toUpperCase().includes(key),
      )
      .slice(0, 8)
      .map((u) => ({ serial: u.serialCode }));
  };
}

function UnitStatusBadge({
  unit,
  scannedNow,
}: {
  unit: StockMovementUnit;
  scannedNow: boolean;
}) {
  if (unit.lostAt) return <Badge variant="error">Thất lạc</Badge>;
  if (unit.cancelledAt) return <Badge variant="muted">Đã huỷ</Badge>;
  if (unit.receivedAt) return <Badge variant="success">Đã nhận</Badge>;
  if (scannedNow) return <Badge variant="info">Vừa quét nhận</Badge>;
  if (unit.shippedAt) return <Badge variant="warning">Chưa nhận</Badge>;
  return <Badge variant="muted">Chưa xuất</Badge>;
}

/** Danh sách chiếc của một dòng: đã nhận / chưa nhận / thất lạc, kèm nhãn "tự gán". */
function UnitList({
  line,
  scannedNow,
}: {
  line: StockMovementDetail;
  scannedNow: string[];
}) {
  const units = line.units ?? [];
  if (units.length === 0) return null;
  const scanned = new Set(scannedNow.map((s) => s.toUpperCase()));
  return (
    <div className="flex flex-wrap gap-1.5">
      {units.map((u) => (
        <span
          key={u.unitId}
          className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs"
        >
          <span className="font-mono">{u.serialCode}</span>
          <UnitStatusBadge
            unit={u}
            scannedNow={scanned.has(u.serialCode.toUpperCase())}
          />
          {!u.scanned && <Badge variant="outline">Tự gán</Badge>}
        </span>
      ))}
    </div>
  );
}

/**
 * Khối serial của phiếu chuyển kho: ô quét khi xuất / nhận, danh sách chiếc theo dòng,
 * nút in nhãn chiếc mới sau khi nhập.
 */
export function MovementSerialSection({
  detail,
  phase,
  shipScans,
  onShipScansChange,
  receiveScans,
  onReceiveScansChange,
  receivedQtys,
  disabled,
}: {
  detail: StockMovement;
  /** `ship` đang chờ xuất, `receive` đang nhập số nhận, `view` chỉ xem. */
  phase: "ship" | "receive" | "view";
  shipScans: SerialScans;
  onShipScansChange: (productItemId: string, serials: string[]) => void;
  receiveScans: SerialScans;
  onReceiveScansChange: (productItemId: string, serials: string[]) => void;
  /** Số nhận đang nhập theo dòng; phiếu nhập NCC dùng làm trần số serial hãng. */
  receivedQtys?: Record<string, number>;
  disabled?: boolean;
}) {
  const [printing, setPrinting] = useState(false);
  const lines = serialLines(detail);
  if (lines.length === 0) return null;

  // Phiếu nhập có serial sinh khi nhận: cho in nhãn các chiếc mới.
  const canPrint =
    detail.movementType === "IMPORT" && detail.status === "RECEIVED";
  // Phiếu chuyển kho chỉ quét khi xuất hoặc nhận.
  const canScan = detail.movementType !== "IMPORT" && phase !== "view";
  // Phiếu nhập NCC: lúc nhận, nhập serial thật của hãng (tuỳ chọn, thiếu thì tự sinh mã).
  const canEnterMfr = detail.movementType === "IMPORT" && phase === "receive";

  const printNew = async () => {
    setPrinting(true);
    try {
      await printFilteredUnits({ movementId: detail.id }, "label-50x30");
    } finally {
      setPrinting(false);
    }
  };

  // Không còn ô nhập nào: phần này chỉ để xem lại serial.
  const viewOnly = !canScan && !canEnterMfr;
  const hasUnits = lines.some((l) => (l.units?.length ?? 0) > 0);
  if (!canScan && !canEnterMfr && !hasUnits && !canPrint) return null;

  return (
    <div
      className="mb-4 space-y-3 rounded-lg border p-3"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">
          {canScan || canEnterMfr ? "Nhập Serial" : "Serial của từng mặt hàng"}
        </h4>
        {canPrint && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="cursor-pointer"
            disabled={printing}
            onClick={printNew}
          >
            {printing ? (
              <Loader2 className="mr-1 size-4 animate-spin" />
            ) : (
              <Printer className="mr-1 size-4" />
            )}
            In nhãn chiếc mới
          </Button>
        )}
      </div>
      {viewOnly && (
        // Chỉ xem: mỗi mặt hàng một mục thu gọn được, danh sách serial dài không làm phiếu dài theo.
        <Accordion type="multiple" className="rounded-md border px-3">
          {lines.map((line) => {
            const count = line.units?.length ?? 0;
            return (
              <AccordionItem
                key={line.productItemId}
                value={line.productItemId}
              >
                <AccordionTrigger className="cursor-pointer py-3">
                  <span className="min-w-0 truncate">{lineLabel(line)}</span>
                  <span className="ml-auto shrink-0 text-xs font-normal text-muted-foreground">
                    {count} serial
                  </span>
                </AccordionTrigger>
                <AccordionContent>
                  {count > 0 ? (
                    <UnitList line={line} scannedNow={[]} />
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Chưa có serial
                    </p>
                  )}
                </AccordionContent>
              </AccordionItem>
            );
          })}
        </Accordion>
      )}
      {!viewOnly &&
        lines.map((line) => {
          const scans =
            phase === "receive"
              ? (receiveScans[line.productItemId] ?? [])
              : (shipScans[line.productItemId] ?? []);
          return (
            <div key={line.productItemId} className="space-y-2 [&:nth-child(n+3)]:border-t [&:nth-child(n+3)]:pt-3">
              {canScan && phase === "ship" && (
                <SerialScanField
                  label={lineLabel(line)}
                  max={line.quantity}
                  value={scans}
                  onChange={(next) =>
                    onShipScansChange(line.productItemId, next)
                  }
                  check={makeShipSerialCheck({
                    productItemId: line.productItemId,
                    fromLocationId: detail.fromLocationId,
                  })}
                  suggest={makeInStockSuggest({
                    productItemId: line.productItemId,
                    locationId: detail.fromLocationId,
                    sellableOnly: true,
                  })}
                  hint="Không quét thì hệ thống tự gán"
                  disabled={disabled}
                />
              )}
              {canScan && phase === "receive" && (
                <SerialScanField
                  label={lineLabel(line)}
                  max={
                    line.units?.filter(isPendingUnit).length || line.quantity
                  }
                  value={scans}
                  onChange={(next) =>
                    onReceiveScansChange(line.productItemId, next)
                  }
                  check={makeReceiveSerialCheck(detail, line)}
                  suggest={makeReceiveSuggest(line)}
                  hint="Quét serial nào thì số nhận của mặt hàng khớp theo số đã quét"
                  disabled={disabled}
                />
              )}
              {canEnterMfr && (
                <ManufacturerSerialField
                  label={lineLabel(line)}
                  max={receivedQtys?.[line.productItemId] ?? line.quantity}
                  value={scans}
                  onChange={(next) =>
                    onReceiveScansChange(line.productItemId, next)
                  }
                  disabled={disabled}
                />
              )}
              {!canEnterMfr && (!canScan || phase !== "ship") && (
                <>
                  {!canScan && (
                    <p className="text-sm font-medium">{lineLabel(line)}</p>
                  )}
                  <UnitList
                    line={line}
                    scannedNow={phase === "receive" ? scans : []}
                  />
                </>
              )}
            </div>
          );
        })}
    </div>
  );
}

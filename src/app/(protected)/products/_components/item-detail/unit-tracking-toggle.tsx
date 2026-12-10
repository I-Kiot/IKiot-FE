"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getApiErrorBody, messageForCode } from "@/lib/api/error-codes";
import { stockUnitApi } from "@/lib/api/stock-unit";
import { printQrLabels, type QrLabelLayout } from "@/lib/labels/print-qr-labels";
import type { StockDetail } from "@/types/product";
import type { StockUnit, StockUnitQueryParams } from "@/types/stock-unit";

/** Số chiếc tối đa mỗi lần in (BE giới hạn limit 500). */
export const PRINT_LIMIT = 500;

/** Đổi chiếc sang nhãn: QR serial, serial, tên phiên bản, SKU. */
export function unitLabels(units: StockUnit[]) {
  return units.map((u) => ({
    code: u.serialCode,
    title: u.productItem.productName,
    subtitle: u.productItem.sku || u.productItem.productCode,
  }));
}

/** In nhãn cho danh sách chiếc; báo toast khi trình duyệt chặn cửa sổ. */
export async function printUnitLabels(units: StockUnit[], layout: QrLabelLayout) {
  const ok = await printQrLabels(unitLabels(units), { layout, title: "Nhãn QR chiếc hàng" });
  if (!ok) toast.error("Không mở được cửa sổ in, hãy cho phép cửa sổ bật lên");
}

/** Lấy các chiếc khớp bộ lọc (tối đa 500) rồi in. */
export async function printFilteredUnits(params: StockUnitQueryParams, layout: QrLabelLayout) {
  try {
    const res = await stockUnitApi.getList({ ...params, page: 1, limit: PRINT_LIMIT });
    if (res.data.length === 0) {
      toast.error("Không có chiếc nào để in");
      return;
    }
    if (res.pagination.total > PRINT_LIMIT) {
      toast.info(`Chỉ in ${PRINT_LIMIT} chiếc đầu trong ${res.pagination.total} chiếc`);
    }
    await printUnitLabels(res.data, layout);
  } catch (error) {
    const body = getApiErrorBody(error);
    toast.error(messageForCode(body?.code) ?? body?.message ?? "Không tải được danh sách chiếc để in");
  }
}

type Props = {
  itemId: string;
  mode: "NONE" | "SERIAL";
  stockDetails: StockDetail[];
  sku?: string | null;
  onChanged: () => void;
};

/** Nút bật / tắt theo dõi từng chiếc của một phiên bản, kèm dialog xác nhận. */
export function UnitTrackingToggle({ itemId, mode, stockDetails, sku, onChanged }: Props) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const enabling = mode === "NONE";
  // Mỗi chiếc tồn (kể cả đã đóng gói và hàng hỏng) ở mọi nơi sẽ thành một chiếc.
  const count = stockDetails.reduce((s, d) => s + (d.stock ?? 0) + (d.damagedQuantity ?? 0), 0);
  const prefix = sku ? `${sku}-U` : "<SKU>-U";

  async function submit() {
    setSaving(true);
    try {
      const res = await stockUnitApi.setTracking(itemId, enabling ? "SERIAL" : "NONE");
      setOpen(false);
      onChanged();
      if (enabling) {
        toast.success(`Đã tạo ${res.createdUnits} chiếc`, {
          description: "In nhãn QR dán lên từng chiếc?",
          duration: 10000,
          action: {
            label: "In nhãn",
            onClick: () => void printFilteredUnits({ productItemId: itemId }, "label-50x30"),
          },
        });
      } else {
        toast.success("Đã tắt theo dõi từng chiếc");
      }
    } catch (error) {
      const body = getApiErrorBody(error);
      toast.error(messageForCode(body?.code) ?? body?.message ?? "Không đổi được chế độ theo dõi");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Button
        size="sm"
        variant={enabling ? "default" : "outline"}
        className="h-7 text-xs"
        onClick={() => setOpen(true)}
      >
        {enabling ? "Bật theo dõi từng chiếc" : "Tắt theo dõi"}
      </Button>
      <Dialog open={open} onOpenChange={(v) => !saving && setOpen(v)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {enabling ? "Bật theo dõi từng chiếc" : "Tắt theo dõi từng chiếc"}
            </DialogTitle>
            <DialogDescription>
              {enabling
                ? `Hệ thống sẽ tạo ${count} chiếc từ tồn hiện có (kể cả hàng hỏng và hàng đã đóng gói ở mọi nơi), mã dạng ${prefix}1, ${prefix}2... Từ đó mỗi lần nhập kho cũng tự sinh mã cho từng chiếc.`
                : "Các chiếc hiện có vẫn được giữ lại để tra cứu, nhưng hàng mới nhập không còn sinh mã riêng. Chỉ tắt được khi không còn chiếc nào đang tồn, đang đóng gói hoặc đang vận chuyển."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Hủy
            </Button>
            <Button onClick={submit} disabled={saving}>
              {saving && <Loader2 className="size-4 animate-spin" />}
              {enabling ? "Bật theo dõi" : "Tắt theo dõi"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

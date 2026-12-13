"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getApiErrorBody } from "@/lib/api/error-codes";

/** Chi tiết lỗi `PRODUCTION_EXCEEDS_ORDER_SHORTAGE`: đặt xưởng nhiều hơn phần đơn còn thiếu. */
export type OverOrder = {
  orderCode: string;
  orderable: number;
  requested: number;
};

/** Đọc lỗi đặt vượt phần còn thiếu; `null` nếu là lỗi khác. */
export function overOrderOf(error: unknown): OverOrder | null {
  const body = getApiErrorBody(error) as
    | (ReturnType<typeof getApiErrorBody> & Record<string, unknown>)
    | undefined;
  if (body?.code !== "PRODUCTION_EXCEEDS_ORDER_SHORTAGE") return null;
  return {
    orderCode: String(body.orderCode ?? ""),
    orderable: Number(body.orderable ?? 0),
    requested: Number(body.requested ?? 0),
  };
}

/**
 * Hỏi trước khi đặt xưởng nhiều hơn phần đơn còn thiếu. Đặt dư là chủ ý được phép (làm theo lô đỡ công làm và
 * vận chuyển), nhưng phần dư thành tồn kho nên phải được xác nhận.
 */
export function OverOrderConfirmDialog({
  info,
  isLoading,
  onCancel,
  onConfirm,
}: {
  info: OverOrder | null;
  isLoading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const extra = info ? Math.max(0, info.requested - info.orderable) : 0;
  return (
    <Dialog open={!!info} onOpenChange={(open) => !open && !isLoading && onCancel()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Đặt nhiều hơn phần còn thiếu?</DialogTitle>
          <DialogDescription>
            Đơn {info?.orderCode} còn đặt được {info?.orderable} nhưng bạn đang đặt {info?.requested}, dư {extra}. Phần dư
            sẽ nhập vào kho thành hàng tồn khi xưởng giao. Vẫn tạo yêu cầu?
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" className="cursor-pointer" disabled={isLoading} onClick={onCancel}>
            Quay lại sửa
          </Button>
          <Button className="cursor-pointer" disabled={isLoading} onClick={onConfirm}>
            {isLoading ? "Đang tạo..." : "Vẫn đặt"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import * as React from "react";
import { toast } from "sonner";
import { MoneyInput } from "@/app/(protected)/exchange/shared/form-fields";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { getApiErrorBody } from "@/lib/api/error-codes";
import { useDrawerShortage } from "@/components/cash-drawer/use-drawer-shortage";
import { orderJourneyApi } from "@/lib/api/order-journey";
import type { OrderDetail, RefundMethod } from "@/types/order-flow";
import { formatVND } from "../../shared/order-display";
import { useLiveHold } from "@/hooks/use-live-refresh";
import { LiveChangeBanner } from "@/components/live-change-banner";

type Props = {
  order: OrderDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCancelled: (order: OrderDetail) => void;
};

/** Huỷ đơn trước khi hàng rời kho, người huỷ nhập số hoàn. */
export function CancelOrderDialog({ order, open, onOpenChange, onCancelled }: Props) {
  const { handleShortage, shortageDialog } = useDrawerShortage();
  const { pending: livePending } = useLiveHold(open, [order.id]);
  const held = order.paymentSummary.net;
  const [refund, setRefund] = React.useState(0);
  const [method, setMethod] = React.useState<RefundMethod>("CASH");
  const [reason, setReason] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const tooMuch = refund > held;

  async function submit() {
    if (tooMuch) return;
    setSaving(true);
    try {
      const result = await orderJourneyApi.cancel(order.id, {
        reason: reason.trim() || undefined,
        ...(held > 0 ? { refundAmount: refund } : {}),
        ...(refund > 0 ? { refundMethod: method } : {}),
      });
      toast.success(`Đã huỷ đơn ${order.code}`);
      if (result.openProductionRequests.length > 0) {
        toast.warning("Đơn còn yêu cầu sản xuất đang mở, cần xử lý riêng ở màn Yêu cầu sản xuất");
      }
      onCancelled(await orderJourneyApi.getById(order.id));
    } catch (error) {
      if (handleShortage(error, { retry: () => void submit(), action: "huỷ đơn", reason: `Hoàn tiền đơn ${order.code}`, hint: "Hoặc đổi sang hoàn bằng chuyển khoản." })) return;
      toast.error(getApiErrorBody(error)?.message ?? "Không huỷ được đơn, vui lòng thử lại");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <LiveChangeBanner event={livePending} onReload={() => onOpenChange(false)} />
        <DialogHeader>
          <DialogTitle>Huỷ đơn {order.code}</DialogTitle>
          <DialogDescription>
            Hàng đã khoá cho đơn sẽ trả về kệ. Thao tác này không quay lại được.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          {held > 0 && (
            <>
              <div className="grid gap-2">
                <Label htmlFor="cancel-refund">Số tiền hoàn cho khách</Label>
                <MoneyInput id="cancel-refund" value={refund} onChange={setRefund} />
                <p className={tooMuch ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
                  {tooMuch
                    ? `Không được hoàn quá ${formatVND(held)} shop đang giữ.`
                    : `Shop đang giữ ${formatVND(held)}. Shop giữ lại ${formatVND(held - refund)}, để 0 nếu không hoàn.`}
                </p>
              </div>
              {refund > 0 && (
                <div className="grid gap-2">
                  <Label>Hoàn bằng</Label>
                  <RadioGroup
                    value={method}
                    onValueChange={(value) => setMethod(value as RefundMethod)}
                    className="flex gap-4"
                  >
                    <Label className="flex cursor-pointer items-center gap-2 font-normal">
                      <RadioGroupItem value="CASH" />
                      Tiền mặt
                    </Label>
                    <Label className="flex cursor-pointer items-center gap-2 font-normal">
                      <RadioGroupItem value="BANK_TRANSFER" />
                      Chuyển khoản
                    </Label>
                  </RadioGroup>
                </div>
              )}
            </>
          )}
          <div className="grid gap-2">
            <Label htmlFor="cancel-reason">Lý do huỷ</Label>
            <Textarea id="cancel-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
            className="cursor-pointer"
          >
            Đóng
          </Button>
          <Button
            variant="destructive"
            onClick={() => void submit()}
            disabled={saving || tooMuch}
            className="cursor-pointer"
          >
            {saving ? "Đang huỷ..." : "Huỷ đơn"}
          </Button>
        </DialogFooter>
      </DialogContent>
      {shortageDialog}
    </Dialog>
  );
}

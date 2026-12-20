"use client";

// Chủ đưa thêm tiền vào két đang mở. Dùng ở màn két (nạp chủ động) và ở các màn chi tiền mặt khi két không đủ
// (xem `use-drawer-shortage`). Sổ quỹ ghi là chuyển quỹ Chủ → Két, không tính vào doanh thu.

import { useState } from "react";
import { Loader2 } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cashDrawerApi } from "@/lib/api/cash-drawer";
import { getApiErrorBody } from "@/lib/api/error-codes";
import { formatVND } from "@/lib/stats-format";

const QUICK_AMOUNTS = [200_000, 500_000, 1_000_000];

export interface TopUpShortage {
  required: number;
  shortfall: number;
}

/** Gắn `key` theo lần mở để các ô nhập bắt đầu lại từ giá trị mặc định. */
export function TopUpDrawerDialog({
  open,
  onOpenChange,
  sessionId,
  balance,
  shortage,
  defaultReason = "",
  continueLabel,
  hint,
  onToppedUp,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sessionId: string;
  /** Tiền đang có trong két; null khi chưa biết. */
  balance: number | null;
  /** Khoản chi vừa bị chặn; có thì điền sẵn số thiếu. */
  shortage?: TopUpShortage;
  defaultReason?: string;
  /** Việc làm tiếp ngay sau khi nạp, vd. "thanh toán". */
  continueLabel?: string;
  /** Cách khác không cần nạp tiền. */
  hint?: string;
  onToppedUp: () => void;
}) {
  const [amount, setAmount] = useState(shortage?.shortfall ?? 0);
  const [reason, setReason] = useState(defaultReason);
  const [saving, setSaving] = useState(false);
  const tooLittle = shortage !== undefined && amount < shortage.shortfall;
  const valid = amount > 0 && !tooLittle && reason.trim().length >= 3;
  const suggestions = shortage
    ? [shortage.shortfall, ...QUICK_AMOUNTS.filter((quick) => quick > shortage.shortfall)]
    : QUICK_AMOUNTS;

  const submit = async () => {
    if (!valid || saving) return;
    setSaving(true);
    try {
      await cashDrawerApi.topUpSession(sessionId, { amount, reason: reason.trim() });
      toast.success(`Đã nạp ${formatVND(amount)} vào két`);
      onOpenChange(false);
      onToppedUp();
    } catch (error) {
      toast.error(getApiErrorBody(error)?.message ?? "Không nạp được tiền vào két, vui lòng thử lại");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{shortage ? "Két không đủ tiền mặt" : "Nạp thêm tiền vào két"}</DialogTitle>
          <DialogDescription>
            Tiền nạp lấy từ quỹ chủ shop, ghi vào sổ quỹ là chuyển quỹ Chủ → Két và không tính vào doanh thu.
            {hint ? ` ${hint}` : ""}
          </DialogDescription>
        </DialogHeader>
        {shortage ? (
          <DrawerShortageSummary balance={balance ?? 0} {...shortage} />
        ) : (
          balance !== null && (
            <p className="text-sm text-muted-foreground">
              Trong két đang có <span className="font-medium text-foreground tabular-nums">{formatVND(balance)}</span>.
            </p>
          )
        )}
        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="top-up-amount">Số tiền nạp</Label>
            <MoneyInput id="top-up-amount" value={amount} onChange={setAmount} disabled={saving} autoFocus />
            <div className="flex flex-wrap gap-2">
              {suggestions.map((quick, index) => (
                <Button
                  key={quick}
                  type="button"
                  size="sm"
                  variant={amount === quick ? "default" : "outline"}
                  disabled={saving}
                  onClick={() => setAmount(quick)}
                  className="cursor-pointer"
                >
                  {shortage && index === 0 ? `Vừa đủ ${formatVND(quick)}` : formatVND(quick)}
                </Button>
              ))}
            </div>
            {tooLittle && (
              <p className="text-sm text-destructive">Cần nạp ít nhất {formatVND(shortage.shortfall)}.</p>
            )}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="top-up-reason">Nguồn tiền / lý do</Label>
            <Input
              id="top-up-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={300}
              disabled={saving}
              placeholder="Ví dụ: Chủ đưa thêm tiền lẻ"
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={() => onOpenChange(false)}
            className="cursor-pointer"
          >
            Đóng
          </Button>
          <Button type="button" disabled={!valid || saving} onClick={() => void submit()} className="cursor-pointer">
            {saving && <Loader2 className="size-4 animate-spin" />}
            {continueLabel ? `Nạp và ${continueLabel}` : "Nạp tiền"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Két còn bao nhiêu, cần bao nhiêu, thiếu bao nhiêu. */
export function DrawerShortageSummary({ balance, required, shortfall }: TopUpShortage & { balance: number }) {
  return (
    <dl className="grid grid-cols-[1fr_auto] gap-y-1 rounded-md border p-3 text-sm tabular-nums">
      <dt className="text-muted-foreground">Trong két còn</dt>
      <dd className="text-right">{formatVND(balance)}</dd>
      <dt className="text-muted-foreground">Cần chi</dt>
      <dd className="text-right">{formatVND(required)}</dd>
      <dt className="font-medium">Còn thiếu</dt>
      <dd className="text-right font-semibold text-destructive">{formatVND(shortfall)}</dd>
    </dl>
  );
}

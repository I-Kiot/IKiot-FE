// [Dialog dùng chung – Thu nợ khách hàng]
"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Banknote, CheckCircle2, Landmark, Loader2 } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MoneyInput } from "@/app/(protected)/exchange/shared/form-fields";
import { branchApi } from "@/lib/api/branch";
import { warehouseApi } from "@/lib/api/warehouse";
import { customerApi } from "@/lib/api/customer";
import { getCachedUser, getSessionRole } from "@/lib/auth";
import { formatVND } from "@/lib/stats-format";
import type {
  CollectDebtAllocation,
  CustomerDebtOrder,
  CustomerDebtPaymentMethod,
} from "@/types/customer";

const OWNER_FUND = "OWNER";
const AUTO_ORDER = "AUTO";

type DrawerOption = { id: string; label: string };

/** Két có thể chọn: chủ shop chọn được mọi địa điểm, nhân viên chỉ nơi mình được phân công. */
function useDrawerOptions(open: boolean): DrawerOption[] {
  const [options, setOptions] = useState<DrawerOption[]>([]);
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const role = getSessionRole();
    const isOwner = role === "TENANT_OWNER" || role === "ADMIN";
    const ownLocationId = getCachedUser()?.locationId ?? null;
    if (!isOwner && !ownLocationId) return;
    Promise.all([
      branchApi
        .getList({ limit: 100 })
        .then((r) =>
          r.data.map((b) => ({ id: b.id, label: "Chi nhánh " + b.name })),
        )
        .catch(() => []),
      warehouseApi
        .getList({ limit: 100 })
        .then((r) => r.data.map((w) => ({ id: w.id, label: "Kho " + w.name })))
        .catch(() => []),
    ]).then(([branches, warehouses]) => {
      if (cancelled) return;
      const all = [...branches, ...warehouses];
      if (isOwner) setOptions(all);
      else setOptions(all.filter((o) => o.id === ownLocationId));
    });
    return () => {
      cancelled = true;
    };
  }, [open]);
  return options;
}

type ApiError = {
  response?: { data?: { code?: string; message?: string; max?: number } };
};

export type CollectDebtDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customerId: string;
  customerName: string;
  /** Số nợ còn lại để thu (của khách, hoặc của đơn khi có `orderId`). */
  outstanding: number;
  /** Khoá thu vào một đơn; bỏ trống thì cho chọn đơn hoặc tự phân bổ đơn cũ trước. */
  orderId?: string;
  /** Gọi sau khi thu thành công (vd tải lại danh sách). */
  onDone?: () => void;
};

/** Mỗi lần mở dialog là một lần mount mới nên form luôn bắt đầu từ mặc định (thu toàn bộ nợ). */
export function CollectDebtDialog(props: CollectDebtDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      {props.open && <CollectDebtBody {...props} />}
    </Dialog>
  );
}

function CollectDebtBody({
  open,
  onOpenChange,
  customerId,
  customerName,
  outstanding,
  orderId,
  onDone,
}: CollectDebtDialogProps) {
  const drawerOptions = useDrawerOptions(open);
  const [debtOrders, setDebtOrders] = useState<CustomerDebtOrder[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<string>(
    orderId ?? AUTO_ORDER,
  );
  const [maxDebt, setMaxDebt] = useState(outstanding);
  const [amount, setAmount] = useState<number | undefined>(outstanding);
  const [method, setMethod] = useState<CustomerDebtPaymentMethod>("CASH");
  const [fund, setFund] = useState<string>(OWNER_FUND);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{
    remaining: number;
    allocations: CollectDebtAllocation[];
  } | null>(null);

  // Danh sách đơn còn nợ để chọn đơn cụ thể (không cần khi đã khoá vào một đơn).
  useEffect(() => {
    if (!open || orderId) return;
    let cancelled = false;
    customerApi
      .getDebtOrders(customerId)
      .then((rows) => {
        if (!cancelled) setDebtOrders(rows);
      })
      .catch(() => {
        if (!cancelled) setDebtOrders([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open, orderId, customerId]);

  function changeOrder(value: string) {
    setSelectedOrder(value);
    const picked = debtOrders.find((o) => o.orderId === value);
    const nextMax = picked
      ? Math.min(outstanding, picked.debtOutstanding)
      : outstanding;
    setMaxDebt(nextMax);
    setAmount(nextMax);
  }

  const exceeds = amount !== undefined && amount > maxDebt;
  const invalid = !amount || amount < 1 || exceeds;

  async function submit() {
    if (invalid || !amount) return;
    setSubmitting(true);
    try {
      const res = await customerApi.collectDebt(customerId, {
        amount,
        method,
        orderId: selectedOrder === AUTO_ORDER ? undefined : selectedOrder,
        locationId: method === "CASH" && fund !== OWNER_FUND ? fund : undefined,
        note: note.trim() || undefined,
      });
      toast.success(`Đã thu ${formatVND(amount)} của ${customerName}`);
      setResult({
        remaining: res.customer.outstandingDebt,
        allocations: res.allocations,
      });
      onDone?.();
    } catch (err) {
      const data = (err as ApiError)?.response?.data;
      if (data?.code === "CUSTOMER_DEBT_PAYMENT_EXCEEDS_DEBT") {
        // BE trả `max` = số nợ tối đa thu được lúc này.
        if (typeof data.max === "number") {
          setMaxDebt(data.max);
          setAmount(data.max);
          toast.error(
            `Số tiền vượt công nợ. Tối đa có thể thu lúc này là ${formatVND(data.max)}.`,
          );
        } else {
          toast.error("Số tiền vượt quá công nợ còn lại.");
        }
      } else if (data?.code === "CUSTOMER_DEBT_ORDER_NOT_OWED") {
        toast.error(
          "Đơn này không còn nợ hoặc không thuộc khách hàng này. Chọn đơn khác hoặc tự phân bổ.",
        );
      } else if (data?.code === "LOCATION_NOT_FOUND") {
        toast.error(
          "Không tìm thấy két hoặc bạn không được thu vào két này. Chọn két khác hoặc quỹ chủ shop.",
        );
      } else {
        toast.error(data?.message || "Thu nợ thất bại");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Banknote className="size-5 text-primary" />
          Thu nợ khách hàng
        </DialogTitle>
        <DialogDescription>{customerName}</DialogDescription>
      </DialogHeader>

      {result ? (
        <div className="space-y-3 text-sm">
          <div className="flex items-center gap-2 font-medium text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="size-4" />
            Đã ghi nhận thu nợ
          </div>
          <div className="rounded-md border">
            {result.allocations.map((a) => (
              <div
                key={a.paymentId}
                className="flex items-center justify-between border-b px-3 py-2 last:border-b-0"
              >
                <span className="font-mono">{a.code}</span>
                <span className="tabular-nums font-medium">
                  {formatVND(a.amount)}
                </span>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Công nợ còn lại</span>
            <span className="tabular-nums font-bold">
              {formatVND(result.remaining)}
            </span>
          </div>
          <DialogFooter>
            <Button
              onClick={() => onOpenChange(false)}
              className="cursor-pointer"
            >
              Đóng
            </Button>
          </DialogFooter>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-lg border bg-muted/40 px-4 py-3 text-sm">
            <span className="text-muted-foreground">
              {orderId ? "Nợ còn lại của đơn" : "Công nợ hiện tại"}
            </span>
            <span className="tabular-nums font-bold text-destructive">
              {formatVND(outstanding)}
            </span>
          </div>

          {!orderId && (
            <div className="space-y-1.5">
              <Label>Thu cho đơn</Label>
              <Select value={selectedOrder} onValueChange={changeOrder}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={AUTO_ORDER}>
                    Tự phân bổ đơn cũ trước
                  </SelectItem>
                  {debtOrders.map((o) => (
                    <SelectItem key={o.orderId} value={o.orderId}>
                      {o.code} - còn nợ {formatVND(o.debtOutstanding)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label>
              Số tiền thu <span className="text-destructive">*</span>
            </Label>
            <MoneyInput
              placeholder="VD: 5.000.000"
              value={amount}
              onChange={setAmount}
            />
            {exceeds && (
              <p className="text-xs text-destructive">
                Số tiền vượt quá công nợ còn lại ({formatVND(maxDebt)}).
              </p>
            )}
            <div className="flex gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 cursor-pointer text-xs"
                onClick={() => setAmount(Math.floor(maxDebt / 2))}
              >
                50%
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 cursor-pointer text-xs"
                onClick={() => setAmount(maxDebt)}
              >
                Toàn bộ
              </Button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Hình thức thu</Label>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={method === "CASH" ? "default" : "outline"}
                className="cursor-pointer"
                onClick={() => setMethod("CASH")}
              >
                <Banknote className="mr-2 size-4" />
                Tiền mặt
              </Button>
              <Button
                type="button"
                variant={method === "BANK_TRANSFER" ? "default" : "outline"}
                className="cursor-pointer"
                onClick={() => setMethod("BANK_TRANSFER")}
              >
                <Landmark className="mr-2 size-4" />
                Chuyển khoản
              </Button>
            </div>
          </div>

          {method === "CASH" && drawerOptions.length > 0 && (
            <div className="space-y-1.5">
              <Label>Thu vào két</Label>
              <Select value={fund} onValueChange={setFund}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={OWNER_FUND}>
                    Quỹ chủ shop (mặc định)
                  </SelectItem>
                  {drawerOptions.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      Két {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Chọn két thì khoản thu vào đối soát két của địa điểm đó.
              </p>
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Ghi chú</Label>
            <Textarea
              placeholder="Ghi chú kèm theo (tuỳ chọn)"
              className="resize-none"
              rows={2}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="cursor-pointer"
              onClick={() => onOpenChange(false)}
            >
              Hủy
            </Button>
            <Button
              type="button"
              className="cursor-pointer"
              disabled={invalid || submitting}
              onClick={submit}
            >
              {submitting ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  Đang xử lý...
                </>
              ) : (
                <>
                  <Banknote className="mr-2 size-4" />
                  Xác nhận thu nợ
                </>
              )}
            </Button>
          </DialogFooter>
        </div>
      )}
    </DialogContent>
  );
}

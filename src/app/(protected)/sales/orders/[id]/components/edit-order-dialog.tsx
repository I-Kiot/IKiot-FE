"use client";

import * as React from "react";
import { PAST_DATE_MESSAGE, isPastDate, todayIso } from "@/lib/date-input";
import { MoneyInput } from "@/app/(protected)/exchange/shared/form-fields";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { branchApi } from "@/lib/api/branch";
import { depositChangeOf, getApiErrorBody, messageForCode, totalBelowPaidOf, type MoneyGap } from "@/lib/api/error-codes";
import { orderJourneyApi } from "@/lib/api/order-journey";
import { getCachedUser } from "@/lib/auth";
import { allows } from "@/components/sidebar/constants/role-permissions";
import { useLineStockAt } from "../../shared/use-line-stock-at";
import type { LocationType } from "@/types/location";
import {
  FULFILLMENT_TYPE_LABELS,
  type OrderDetail,
  type PaymentTerms,
  type SourceLocation,
  type UpdateOrderPayload,
} from "@/types/order-flow";
import {
  OrderLinesEditor,
  type OrderLineDraft,
} from "../../new/components/order-lines-editor";
import { formatVND } from "../../shared/order-display";
import { useLiveHold } from "@/hooks/use-live-refresh";
import { LiveChangeBanner } from "@/components/live-change-banner";

type Props = {
  order: OrderDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (order: OrderDetail) => void;
};

const JOURNEY_FULFILLMENT_TYPES = ["HOME_DELIVERY", "STORE_PICKUP"] as const;

/** Dòng của đơn dưới dạng nháp, chỉ dòng cấp trên; thành phần combo do server tính theo số lượng combo. */
function draftsOf(order: OrderDetail): OrderLineDraft[] {
  return order.items
    .filter((line) => !line.parentItemId)
    .map((line) => ({
      key: line.id,
      id: line.id,
      productItemId: line.productItemId,
      name: line.productName ?? line.sku ?? "",
      sku: line.sku ?? "",
      retailPrice: line.listUnitPrice,
      stock: line.stockCheck?.stock ?? 0,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      discountAmount: line.discountAmount,
    }));
}

const linesKey = (lines: OrderLineDraft[]) =>
  JSON.stringify(
    lines.map((l) => [l.id ?? null, l.productItemId, l.quantity, l.unitPrice, l.discountAmount]),
  );

/** Sửa đơn tay trước khi giao; dòng hàng chỉ sửa khi CONFIRMED. */
export function EditOrderDialog({ order, open, onOpenChange, onSaved }: Props) {
  const { pending: livePending } = useLiveHold(open, [order.id]);
  const linesEditable = order.status === "CONFIRMED";
  const initialLines = React.useMemo(() => draftsOf(order), [order]);
  const [lines, setLines] = React.useState(initialLines);
  const [fulfillmentType, setFulfillmentType] = React.useState<string>(order.fulfillmentType);
  const [recipientName, setRecipientName] = React.useState(order.recipientName ?? "");
  const [recipientPhone, setRecipientPhone] = React.useState(order.recipientPhone ?? "");
  const [deliveryAddress, setDeliveryAddress] = React.useState(order.deliveryAddress ?? "");
  const [requestedDeliveryDate, setRequestedDeliveryDate] = React.useState(
    order.requestedDeliveryDate ?? "",
  );
  const [shippingFee, setShippingFee] = React.useState(String(order.shippingFee));
  const [note, setNote] = React.useState(order.note ?? "");
  const [branchSource, setBranchSource] = React.useState<{
    id: string;
    type: LocationType;
  } | null>(null);
  const [paymentTerms, setPaymentTerms] = React.useState<PaymentTerms>(order.paymentTerms ?? "NORMAL");
  const [debtDueDate, setDebtDueDate] = React.useState(order.debtDueDate ?? "");
  const [depositGap, setDepositGap] = React.useState<MoneyGap | null>(null);
  /** Lỗi chặn sửa do đã thanh toán: hiện ngay trong hộp thoại để người dùng đọc, không chỉ toast. */
  const [blocked, setBlocked] = React.useState<{ title: string; text: string } | null>(null);
  const [saving, setSaving] = React.useState(false);

  // Đơn chỉ đóng gói được khi xuất từ một nơi, nên dòng thêm mới theo nguồn hàng của các dòng đang có.
  const existingSource = order.items.find((line) => line.sourceLocation)?.sourceLocation ?? null;
  const hasSource = existingSource !== null;
  // Đọc tồn của dòng thêm mới tại nguồn hàng của đơn.
  const [sourceOptions, setSourceOptions] = React.useState<SourceLocation[]>([]);
  const [pickedSourceId, setPickedSourceId] = React.useState<string | null>(null);
  const picked = sourceOptions.find((location) => location.id === pickedSourceId);
  const current = picked ?? existingSource;
  const stockLocation = current ? { id: current.id, type: current.type } : branchSource;
  // Đóng gói xong hàng đã khoá tại nơi cũ nên chỉ đổi được khi còn CONFIRMED.
  const sourceChanged = picked !== undefined && picked.id !== existingSource?.id;

  useLineStockAt(stockLocation, lines, setLines);

  React.useEffect(() => {
    if (!linesEditable) return;
    let stale = false;
    orderJourneyApi
      .sourceLocations()
      .then((locations) => {
        if (!stale) setSourceOptions(locations);
      })
      .catch(() => {
        // Không tải được thì giữ nguồn hàng hiện tại.
      });
    return () => {
      stale = true;
    };
  }, [linesEditable]);

  React.useEffect(() => {
    if (!linesEditable || hasSource) return;
    let stale = false;
    branchApi
      .getById(order.branch.id)
      .then((branch) => {
        if (stale) return;
        setBranchSource(
          branch.defaultFulfillmentLocationId
            ? { id: branch.defaultFulfillmentLocationId, type: "WAREHOUSE" }
            : { id: branch.id, type: "BRANCH" },
        );
      })
      .catch(() => {
        if (!stale) setBranchSource({ id: order.branch.id, type: "BRANCH" });
      });
    return () => {
      stale = true;
    };
  }, [linesEditable, hasSource, order.branch.id]);

  const linesChanged = linesEditable && linesKey(lines) !== linesKey(initialLines);
  const pickup = fulfillmentType === "STORE_PICKUP";
  // Chỉ đổi hình thức nhận hàng khi chưa ai mang hàng đi.
  const hasOpenShipment = order.shipments.some(
    (shipment) => !["DELIVERED", "FAILED", "RETURNED", "CANCELLED"].includes(shipment.status),
  );
  // Đã thu tại quầy thì không đổi sang giao tận nơi.
  const collectedAtCounter =
    order.fulfillmentType === "STORE_PICKUP" && order.paymentStatus === "PAID" && order.amountDue > 0;
  const shippedOff = !(order.status === "CONFIRMED" || (order.status === "PACKED" && !hasOpenShipment));
  // Chỉ đổi được hình thức thanh toán khi hàng chưa giao tới khách; cần quyền bán chịu.
  const termsEditable =
    ["CONFIRMED", "PACKED", "PICKED_UP"].includes(order.status) &&
    allows(getCachedUser()?.role, "orders", "sell_on_credit");
  const currentTerms: PaymentTerms = order.paymentTerms ?? "NORMAL";
  const walkIn = order.customer.name === "Khách vãng lai";
  const termsChanged = termsEditable && paymentTerms !== currentTerms;
  const dueChanged = termsEditable && paymentTerms === "CREDIT" && debtDueDate !== (order.debtDueDate ?? "");
  const typeLocked = shippedOff || collectedAtCounter;
  const fee = pickup ? 0 : Number(shippingFee);
  // Chỉ kiểm tra ngày khi người dùng đổi ngày: đơn đã quá ngày hẹn vẫn phải sửa được các trường khác.
  const dateError =
    requestedDeliveryDate !== (order.requestedDeliveryDate ?? "") && isPastDate(requestedDeliveryDate)
      ? PAST_DATE_MESSAGE
      : undefined;
  // Giao tận nơi phải đủ người nhận, SĐT, địa chỉ.
  const deliveryError =
    fulfillmentType === "HOME_DELIVERY" &&
    (!recipientName.trim() || !recipientPhone.trim() || !deliveryAddress.trim())
      ? "Đơn giao tận nơi cần đủ người nhận, số điện thoại và địa chỉ giao."
      : undefined;
  const valid =
    !dateError &&
    !deliveryError &&
    Number.isFinite(fee) &&
    fee >= 0 &&
    (!linesChanged || (lines.length > 0 && lines.every((l) => l.quantity >= 1)));

  function payload(keepDeposit?: number): UpdateOrderPayload {
    return {
      fulfillmentType: fulfillmentType as UpdateOrderPayload["fulfillmentType"],
      recipientName: recipientName.trim() || undefined,
      recipientPhone: recipientPhone.trim() || undefined,
      deliveryAddress: pickup ? undefined : deliveryAddress.trim() || undefined,
      requestedDeliveryDate: requestedDeliveryDate || undefined,
      shippingFee: Math.round(fee),
      note: note.trim() || undefined,
      ...(sourceChanged ? { sourceLocationId: picked.id } : {}),
      // Chỉ gửi khi người dùng thật sự đổi: gửi lúc đơn đã giao thì BE trả 409.
      ...(termsChanged ? { paymentTerms } : {}),
      ...(dueChanged || (termsChanged && paymentTerms === "CREDIT" && debtDueDate)
        ? { debtDueDate: debtDueDate || null }
        : {}),
      // Chỉ gửi dòng khi có thay đổi: gửi dòng là server tính lại giá đơn.
      ...(linesChanged
        ? {
            items: lines.map((line) => ({
              id: line.id,
              productItemId: line.productItemId,
              quantity: line.quantity,
              unitPrice: line.unitPrice,
              discountAmount: line.discountAmount,
              ...(!line.id && current ? { sourceLocationId: current.id } : {}),
            })),
          }
        : {}),
      ...(keepDeposit !== undefined
        ? { deposit: { type: "AMOUNT" as const, value: keepDeposit, method: "CASH" as const } }
        : {}),
    };
  }

  async function save(keepDeposit?: number) {
    if (!valid) return;
    setSaving(true);
    setBlocked(null);
    try {
      const saved = await orderJourneyApi.update(order.id, payload(keepDeposit));
      toast.success("Đã lưu đơn hàng");
      onSaved(saved);
    } catch (error) {
      const gap = depositChangeOf(error);
      const code = getApiErrorBody(error)?.code;
      const below = totalBelowPaidOf(error);
      if (gap) {
        setDepositGap(gap);
      } else if (code === "ORDER_EDIT_LOCKED_BY_PAYMENT") {
        setBlocked({
          title: "Đơn đã thanh toán đủ",
          text: messageForCode(code) ?? "Đơn đã thanh toán đủ nên không sửa hàng hay giá được nữa.",
        });
      } else if (code === "ORDER_TOTAL_BELOW_PAID") {
        setBlocked({
          title: "Tổng tiền thấp hơn số đã trả",
          text: below
            ? `Sau khi sửa, tổng đơn là ${formatVND(below.grandTotal)} nhưng khách đã trả ${formatVND(below.paid)}. Hãy giữ tổng đơn từ ${formatVND(below.paid)} trở lên, hoặc hoàn tiền / tạo đơn hoàn cho phần dư.`
            : (messageForCode(code) ?? "Tổng tiền sau khi sửa thấp hơn số khách đã trả."),
        });
      } else {
        // Mã lỗi trước (câu tiếng Việt), rồi mới tới message của BE.
        const body = getApiErrorBody(error);
        toast.error(messageForCode(body?.code) ?? body?.message ?? "Không lưu được đơn hàng");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl">
        <LiveChangeBanner event={livePending} onReload={() => onOpenChange(false)} />
        <DialogHeader>
          <DialogTitle>Sửa đơn {order.code}</DialogTitle>
          <DialogDescription>
            {linesEditable
              ? "Sửa được hàng, giao hàng và phí giao. Đổi hàng sẽ tính lại tổng tiền."
              : "Đơn đã đóng gói: hàng đã khoá theo các dòng nên không đổi được (muốn đổi hàng thì huỷ rồi tạo lại). Vẫn sửa được thông tin giao, phí giao và ghi chú."}
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[65vh] space-y-5 overflow-y-auto pr-1">
          {(linesEditable || existingSource) && (
            <div className="grid gap-2">
              <Label>Nguồn hàng</Label>
              <Select
                value={stockLocation?.id ?? ""}
                onValueChange={setPickedSourceId}
                disabled={!linesEditable || sourceOptions.length === 0}
              >
                <SelectTrigger className="w-full" aria-label="Nguồn hàng">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(sourceOptions.length > 0 ? sourceOptions : existingSource ? [existingSource] : []).map(
                    (location) => (
                      <SelectItem key={location.id} value={location.id}>
                        {location.name}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {linesEditable
                  ? "Cả đơn xuất từ một nơi, đổi được tới trước khi đóng gói. Yêu cầu sản xuất đang mở vẫn giao về nơi cũ."
                  : "Đơn đã đóng gói nên không đổi được nguồn hàng."}
              </p>
            </div>
          )}

          {linesEditable && (
            <div className="space-y-2">
              <Label>Hàng</Label>
              <OrderLinesEditor lines={lines} onChange={setLines} stockLocation={stockLocation} />
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label>Hình thức nhận</Label>
              <Select value={fulfillmentType} onValueChange={setFulfillmentType} disabled={typeLocked}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {JOURNEY_FULFILLMENT_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>
                      {FULFILLMENT_TYPE_LABELS[type]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {typeLocked && (
                <p className="text-xs text-muted-foreground">
                  {collectedAtCounter
                    ? "Đơn đã thu tiền tại quầy nên không đổi được hình thức nhận."
                    : "Đơn đã giao cho vận chuyển nên không đổi được hình thức nhận."}
                </p>
              )}
            </div>
            <div className="grid gap-2">
              <Label>{pickup ? "Ngày khách hẹn lấy hàng" : "Ngày khách hẹn giao"}</Label>
              <Input
                type="date"
                min={todayIso()}
                value={requestedDeliveryDate}
                onChange={(e) => setRequestedDeliveryDate(e.target.value)}
              />
              {dateError && <p className="text-xs text-destructive">{dateError}</p>}
            </div>
            <div className="grid gap-2">
              <Label>{pickup ? "Người đến lấy hàng" : "Người nhận *"}</Label>
              <Input value={recipientName} onChange={(e) => setRecipientName(e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label>{pickup ? "SĐT người đến lấy" : "Số điện thoại người nhận *"}</Label>
              <Input value={recipientPhone} onChange={(e) => setRecipientPhone(e.target.value)} />
            </div>
            {!pickup && (
              <>
                <div className="grid gap-2 sm:col-span-2">
                  <Label>Địa chỉ giao *</Label>
                  <Input value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} />
                  {deliveryError && <p className="text-xs text-destructive">{deliveryError}</p>}
                </div>
                <div className="grid gap-2">
                  <Label>Phí giao hàng</Label>
                  <MoneyInput
                    value={Number(shippingFee) || 0}
                    onChange={(next) => setShippingFee(String(next))}
                  />
                </div>
              </>
            )}
            {(termsEditable || currentTerms === "CREDIT") && (
              <div className="grid gap-2 sm:col-span-2">
                <Label>Hình thức thanh toán</Label>
                <Select
                  value={paymentTerms}
                  onValueChange={(value) => setPaymentTerms(value as PaymentTerms)}
                  disabled={!termsEditable}
                >
                  <SelectTrigger className="w-full" aria-label="Hình thức thanh toán">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NORMAL">Bình thường</SelectItem>
                    <SelectItem value="CREDIT" disabled={walkIn}>
                      Tính công nợ
                    </SelectItem>
                  </SelectContent>
                </Select>
                {!termsEditable && (
                  <p className="text-xs text-muted-foreground">
                    Đơn đã giao nên không đổi được hình thức thanh toán.
                  </p>
                )}
                {termsEditable && paymentTerms === "CREDIT" && (
                  <>
                    <p className="text-xs text-muted-foreground">
                      Hoá đơn và doanh thu ghi lúc giao hàng; phần khách chưa trả thành công nợ, shipper không thu tiền.
                    </p>
                    <Label htmlFor="edit-debt-due-date">Hạn trả nợ (không bắt buộc)</Label>
                    <Input
                      id="edit-debt-due-date"
                      type="date"
                      value={debtDueDate}
                      onChange={(e) => setDebtDueDate(e.target.value)}
                    />
                  </>
                )}
              </div>
            )}
            <div className="grid gap-2">
              <Label>Ghi chú</Label>
              <Textarea rows={1} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
          </div>

          {blocked && (
            <div
              role="alert"
              className="space-y-1 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm"
            >
              <p className="font-medium text-destructive">{blocked.title}</p>
              <p>{blocked.text}</p>
            </div>
          )}

          {depositGap && (
            <div className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950/40">
              <p className="font-medium">Tiền cọc sẽ lệch với số đã thu</p>
              <p>
                Sau khi sửa, tiền cọc thành {formatVND(depositGap.amount)} nhưng khách đã đặt cọc{" "}
                {formatVND(depositGap.held)}. Hệ thống chưa ghi được khoản thu thêm hay trả bớt khi sửa
                đơn, nên chỉ lưu được nếu giữ nguyên tiền cọc đã thu.
              </p>
              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={() => setDepositGap(null)}>
                  Thôi, sửa lại
                </Button>
                <Button size="sm" disabled={saving} onClick={() => save(depositGap.held)}>
                  Giữ cọc {formatVND(depositGap.held)} và lưu
                </Button>
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Huỷ
          </Button>
          <Button onClick={() => save()} disabled={!valid || saving}>
            {saving ? "Đang lưu..." : "Lưu"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

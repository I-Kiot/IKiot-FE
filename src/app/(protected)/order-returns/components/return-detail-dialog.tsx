"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { PermissionButton } from "@/components/permission-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  RefundFields,
  emptyRefundDraft,
  refundDraftError,
  refundInputOf,
  type RefundDraft,
} from "@/components/order-refund-fields";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { allows } from "@/components/sidebar/constants/role-permissions";
import { getSessionRole } from "@/lib/auth";
import { orderReturnApi } from "@/lib/api/order-return";
import { getApiErrorBody } from "@/lib/api/error-codes";
import { useDrawerShortage } from "@/components/cash-drawer/use-drawer-shortage";
import { formatVND } from "@/lib/stats-format";
import {
  RETURN_CONDITION_LABELS,
  type OrderReturn,
  type OrderReturnLine,
  type RefundSuggestion,
  type ReturnCondition,
} from "@/types/order-flow";
import {
  formatDateTime,
  isOpenReturn,
  returnConditionDisplay,
  returnReasonLabel,
  returnStatusDisplay,
} from "../shared/return-display";
import { useLiveHold } from "@/hooks/use-live-refresh";
import { LiveChangeBanner } from "@/components/live-change-banner";
import {
  SerialScanField,
  type SerialCheckResult,
  type SerialSuggestion,
} from "../../exchange/shared/serial-scan-field";

interface ReturnDetailDialogProps {
  orderReturn: OrderReturn | null;
  onOpenChange: (open: boolean) => void;
  /** Bản đơn trả mới nhất từ server sau một thao tác; danh sách thay dòng cũ bằng bản này. */
  onChanged: (updated: OrderReturn) => void;
  canInspect: boolean;
  canCancel: boolean;
}

type SerialUnit = NonNullable<OrderReturnLine["soldSerials"]>[number];

/** Chọn chiếc nhận lại trong các chiếc đã bán của dòng: kiểm tại chỗ, không cần gọi BE. */
function soldSerialCheck(sold: SerialUnit[]) {
  return async (serial: string): Promise<SerialCheckResult> => {
    const match = sold.find((unit) => unit.serialCode.toLowerCase() === serial.toLowerCase());
    return match
      ? { ok: true, serial: match.serialCode }
      : { ok: false, message: `Serial ${serial} không thuộc các chiếc đã bán của dòng này` };
  };
}

function soldSerialSuggest(sold: SerialUnit[], picked: string[]) {
  return async (query: string): Promise<SerialSuggestion[]> => {
    const term = query.trim().toLowerCase();
    return sold
      .filter((unit) => !picked.includes(unit.serialCode))
      .filter((unit) => !term || unit.serialCode.toLowerCase().includes(term))
      .slice(0, 20)
      .map((unit) => ({
        serial: unit.serialCode,
        hint: unit.serialSource === "MANUFACTURER" ? "Serial hãng" : undefined,
      }));
  };
}

/** Chi tiết đơn trả: nhận hàng rồi kiểm từng dòng. */
export function ReturnDetailDialog({
  orderReturn,
  onOpenChange,
  onChanged,
  canInspect,
  canCancel,
}: ReturnDetailDialogProps) {
  const { handleShortage, shortageDialog } = useDrawerShortage();
  const { pending: livePending } = useLiveHold(orderReturn !== null, [orderReturn?.id]);
  const [verdicts, setVerdicts] = React.useState<Record<string, ReturnCondition>>({});
  const [busy, setBusy] = React.useState(false);
  // Gợi ý hoàn tiền chỉ có ở chi tiết.
  const [fetchedSuggestion, setFetchedSuggestion] = React.useState<RefundSuggestion | null | undefined>(undefined);
  const [refundEdit, setRefundEdit] = React.useState<RefundDraft | null>(null);
  // Serial nhận lại theo dòng (orderItemId); bỏ trống thì BE tự chọn trong các chiếc đã bán.
  const [pickedSerials, setPickedSerials] = React.useState<Record<string, string[]>>({});
  const [serialsBusy, setSerialsBusy] = React.useState(false);
  // Danh sách đơn không mang serial; chúng chỉ có ở chi tiết nên nạp cùng lúc với gợi ý hoàn tiền.
  const [fetchedSold, setFetchedSold] = React.useState<Record<string, SerialUnit[]>>({});
  const [fetchedReturned, setFetchedReturned] = React.useState<Record<string, SerialUnit[]>>({});
  const needsSuggestion =
    orderReturn !== null &&
    orderReturn.status !== "CANCELLED" &&
    ((orderReturn.status === "INSPECTING" && orderReturn.refundSuggestion === undefined) ||
      orderReturn.items.some(
        (item) => item.soldSerials === undefined && item.returnedSerials === undefined,
      ));
  const returnId = orderReturn?.id;
  React.useEffect(() => {
    if (!needsSuggestion || !returnId) return;
    let stale = false;
    orderReturnApi.getById(returnId).then(
      (fresh) => {
        if (stale) return;
        setFetchedSuggestion(fresh.refundSuggestion ?? null);
        setFetchedSold(
          Object.fromEntries(fresh.items.map((item) => [item.orderItemId, item.soldSerials ?? []])),
        );
        setFetchedReturned(
          Object.fromEntries(fresh.items.map((item) => [item.orderItemId, item.returnedSerials ?? []])),
        );
      },
      (error) => {
        if (stale) return;
        toast.error(getApiErrorBody(error)?.message ?? "Không tải được gợi ý hoàn tiền");
      },
    );
    return () => {
      stale = true;
    };
  }, [needsSuggestion, returnId]);

  if (!orderReturn) return null;
  const suggestion =
    orderReturn.refundSuggestion !== undefined ? orderReturn.refundSuggestion : fetchedSuggestion;
  // Chưa biết đơn có đang giữ tiền không thì chưa cho xác nhận (thiếu số hoàn BE sẽ từ chối).
  const suggestionPending = orderReturn.status === "INSPECTING" && suggestion === undefined;
  const refundMax = suggestion?.max ?? 0;
  const refundDraft = refundEdit ?? emptyRefundDraft(suggestion?.suggested ?? 0);
  const refundInvalid = refundMax > 0 && refundDraftError(refundDraft, refundMax) !== null;
  const status = returnStatusDisplay(orderReturn.status);
  const allJudged = orderReturn.items.every((item) => verdicts[item.orderItemId]);

  async function run(action: () => Promise<OrderReturn>, success: string) {
    setBusy(true);
    try {
      const updated = await action();
      toast.success(success);
      onChanged(updated);
    } catch (error) {
      if (handleShortage(error, { retry: () => void run(action, success), action: "hoàn tiền", reason: "Hoàn tiền hàng trả", hint: "Hoặc đổi sang hoàn bằng chuyển khoản." })) return;
      const body = getApiErrorBody(error) as
        | { code?: string; max?: number; held?: number; message?: string }
        | undefined;
      // Hoàn vượt mức / thiếu số hoàn: nói rõ số BE cho phép.
      if (body?.code === "ORDER_REFUND_EXCEEDS_PAID" && typeof body.max === "number") {
        toast.error(`Số hoàn vượt mức cho phép, tối đa ${formatVND(body.max)}`);
      } else if (body?.code === "ORDER_RETURN_REFUND_REQUIRED" && typeof body.held === "number") {
        toast.error(`Khách đã trả dư ${formatVND(body.held)} - hãy nhập số tiền hoàn (nhập 0 nếu shop giữ lại)`);
      } else {
        toast.error(body?.message ?? "Không thực hiện được thao tác");
      }
    } finally {
      setBusy(false);
    }
  }

  const current = orderReturn;
  // GĐ2 – 3B: damaged goods the customer wants to buy again become a new manual order (D-11).
  const hasDamaged = current.items.some((item) => item.condition === "DAMAGED");
  const role = getSessionRole();
  const canReorder =
    current.status === "COMPLETED" &&
    hasDamaged &&
    !current.replacementOrder;
  const mayReorder = allows(role, "orders", "create") && allows(role, "returns", "create");
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <LiveChangeBanner event={livePending} onReload={() => onOpenChange(false)} />
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {current.code}
            <Badge variant={status.variant}>{status.label}</Badge>
          </DialogTitle>
          <DialogDescription>
            Đơn{" "}
            <Link href={`/sales/orders/${current.order.id}`} className="font-medium underline">
              {current.order.code ?? current.order.id.slice(0, 8)}
            </Link>{" "}
            · {current.order.customerName} · {returnReasonLabel(current.reason)}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm text-muted-foreground">
          <span>Tạo lúc: {formatDateTime(current.createdAt)}</span>
          <span>Người tạo: {current.createdBy?.name ?? "—"}</span>
          <span>Nhận hàng: {formatDateTime(current.receivedAt)}</span>
          <span>Người nhận: {current.receivedBy?.name ?? "—"}</span>
          {current.inspectedAt && (
            <>
              <span>Kiểm lúc: {formatDateTime(current.inspectedAt)}</span>
              <span>Người kiểm: {current.inspectedBy?.name ?? "—"}</span>
            </>
          )}
          {current.note && <span className="col-span-2">Ghi chú: {current.note}</span>}
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Sản phẩm</TableHead>
              <TableHead className="w-16 text-right">SL</TableHead>
              <TableHead className="w-56">Tình trạng</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {current.items.map((item) => {
              const sold = item.soldSerials ?? fetchedSold[item.orderItemId] ?? [];
              const returned = item.returnedSerials ?? fetchedReturned[item.orderItemId] ?? [];
              const picked = pickedSerials[item.orderItemId] ?? [];
              const canPick = current.status === "INSPECTING" && canInspect;
              const pickSerials = canPick && sold.length > 0;
              // Kiểm xong thì ghi các chiếc đã nhận lại; còn lại ghi các chiếc đã bán (trừ khi ô chọn đang hiện).
              const listed = current.status === "COMPLETED" ? returned : canPick ? [] : sold;
              const listedLabel = current.status === "COMPLETED" ? "Serial nhận lại" : "Serial đã bán";
              return (
              <React.Fragment key={item.id}>
              <TableRow>
                <TableCell>
                  <div className="font-medium">{item.productName ?? "—"}</div>
                  {item.sku && <div className="text-xs text-muted-foreground">{item.sku}</div>}
                  {listed.length > 0 && (
                    <div className="mt-0.5 break-all font-mono text-xs text-muted-foreground">
                      {listedLabel}: {listed.map((unit) => unit.serialCode).join(", ")}
                    </div>
                  )}
                  {item.note && <div className="text-xs text-muted-foreground">{item.note}</div>}
                </TableCell>
                <TableCell className="text-right">{item.quantity}</TableCell>
                <TableCell>
                  {current.status === "INSPECTING" && canInspect ? (
                    <RadioGroup
                      className="flex gap-4"
                      value={verdicts[item.orderItemId] ?? ""}
                      onValueChange={(value) =>
                        setVerdicts((prev) => ({
                          ...prev,
                          [item.orderItemId]: value as ReturnCondition,
                        }))
                      }
                    >
                      {(["GOOD", "DAMAGED"] as const).map((condition) => (
                        <div key={condition} className="flex items-center gap-2">
                          <RadioGroupItem
                            id={`${item.id}-${condition}`}
                            value={condition}
                          />
                          <Label htmlFor={`${item.id}-${condition}`}>
                            {RETURN_CONDITION_LABELS[condition]}
                          </Label>
                        </div>
                      ))}
                    </RadioGroup>
                  ) : item.condition ? (
                    <div className="flex flex-col gap-1">
                      <Badge variant={returnConditionDisplay(item.condition).variant}>
                        {returnConditionDisplay(item.condition).label}
                      </Badge>
                      {item.location && (
                        <span className="text-xs text-muted-foreground">
                          → {item.location.name}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="text-muted-foreground">Chưa kiểm</span>
                  )}
                </TableCell>
              </TableRow>
              {pickSerials && (
                <TableRow>
                  <TableCell colSpan={3} className="pt-0">
                    <SerialScanField
                      label={`${item.productName ?? item.sku ?? "Dòng hàng"}${item.sku ? ` (${item.sku})` : ""}`}
                      hideLabel
                      max={item.quantity}
                      value={picked}
                      onChange={(next) =>
                        setPickedSerials((prev) => ({ ...prev, [item.orderItemId]: next }))
                      }
                      check={soldSerialCheck(sold)}
                      suggest={soldSerialSuggest(sold, picked)}
                      placeholder="Quét hoặc chọn serial các chiếc nhận lại"
                      hint={`Chọn chiếc khách trả (tối đa ${item.quantity}). Bỏ trống thì hệ thống tự chọn trong các chiếc đã bán.`}
                      onBusyChange={setSerialsBusy}
                    />
                  </TableCell>
                </TableRow>
              )}
              </React.Fragment>
              );
            })}
          </TableBody>
        </Table>

        {current.status === "INSPECTING" && canInspect && (
          <p className="text-xs text-muted-foreground">
            Hàng nguyên vẹn được cộng lại tồn kho ở kho đã xuất. Hàng hỏng được chuyển vào kho hàng
            hỏng của kho đó và không tính vào tồn bán được.
          </p>
        )}

        {current.status === "INSPECTING" && canInspect && suggestion && (suggestion.debtOffset ?? 0) > 0 && (
          <div className="grid gap-1 rounded-md bg-muted/50 px-3 py-2 text-sm">
            <p>
              Trừ vào công nợ: <strong>{formatVND(suggestion.debtOffset ?? 0)}</strong>
            </p>
            {refundMax === 0 && (
              <p className="text-xs text-muted-foreground">Hàng trả được trừ vào công nợ, không hoàn tiền.</p>
            )}
          </div>
        )}

        {current.status === "INSPECTING" && canInspect && suggestion && refundMax > 0 && (
          <div className="grid gap-2">
            <p className="text-sm font-medium">Hoàn tiền cho khách</p>
            <p className="text-xs text-muted-foreground">
              Đã thu {formatVND(suggestion.received)}
              {suggestion.refunded > 0 ? `, đã hoàn ${formatVND(suggestion.refunded)}` : ""}. Giá trị hàng hoàn{" "}
              {formatVND(suggestion.goodsValue)}
              {suggestion.shippingFee > 0 ? `, phí giao ${formatVND(suggestion.shippingFee)} (không nằm trong gợi ý)` : ""}.
              Số cuối do bạn quyết định.
            </p>
            <RefundFields
              idPrefix="inspect-refund"
              draft={refundDraft}
              onChange={setRefundEdit}
              max={refundMax}
              suggested={suggestion.suggested}
              disabled={busy}
            />
          </div>
        )}

        {current.replacementOrder && (
          <p className="text-sm">
            Đơn mua lại:{" "}
            <Link
              href={`/sales/orders/${current.replacementOrder.id}`}
              className="font-medium underline"
            >
              {current.replacementOrder.code ?? current.replacementOrder.id.slice(0, 8)}
            </Link>
          </p>
        )}

        <DialogFooter className="gap-2">
          {canReorder && (
            <PermissionButton allowed={mayReorder} permission="returns:create" variant="outline" asChild>
              <Link href={`/sales/orders/new?replacementFor=${current.id}`}>Tạo đơn mua lại</Link>
            </PermissionButton>
          )}
          {isOpenReturn(current.status) && (
            <PermissionButton
              allowed={canCancel}
              permission="returns:cancel"
              variant="outline"
              disabled={busy}
              onClick={() =>
                run(() => orderReturnApi.cancel(current.id), "Đã huỷ đơn hoàn")
              }
            >
              Huỷ đơn hoàn
            </PermissionButton>
          )}
          {current.status === "REQUESTED" && (
            <PermissionButton
              allowed={canInspect}
              permission="returns:inspect"
              disabled={busy}
              onClick={() =>
                run(() => orderReturnApi.receive(current.id), "Đã ghi nhận hàng hoàn về shop")
              }
            >
              Đã nhận hàng
            </PermissionButton>
          )}
          {current.status === "INSPECTING" && (
            <PermissionButton
              allowed={canInspect}
              permission="returns:inspect"
              disabled={busy || !allJudged || suggestionPending || refundInvalid || serialsBusy}
              onClick={() =>
                run(
                  () =>
                    orderReturnApi.inspect(current.id, {
                      items: current.items.map((item) => ({
                        orderItemId: item.orderItemId,
                        condition: verdicts[item.orderItemId],
                        ...(pickedSerials[item.orderItemId]?.length
                          ? { serials: pickedSerials[item.orderItemId] }
                          : {}),
                      })),
                      ...(refundMax > 0 ? { refund: refundInputOf(refundDraft) } : {}),
                    }),
                  "Đã kiểm hàng và cập nhật tồn kho",
                )
              }
            >
              Xác nhận kiểm hàng
            </PermissionButton>
          )}
        </DialogFooter>
      </DialogContent>
      {shortageDialog}
    </Dialog>
  );
}

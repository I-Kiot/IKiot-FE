"use client";

// Chi tiết lần giao của shipper và các nút theo trạng thái.

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useLiveTick } from "@/hooks/use-live-refresh";
import { CHANGE_RESOURCES } from "@/types/change-feed";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { shipmentApi } from "@/lib/api/shipment";
import { useCountdown } from "@/hooks/use-countdown";
import { QrCountdown } from "@/components/qr-countdown";
import {
  type Shipment,
  type ShipmentItem,
  type ShipmentQrPayment,
} from "@/types/order-flow";
import { ShipmentNoteDialog } from "../../shipments/components/shipment-detail-sheet";
import {
  amountDueText,
  formatVND,
  isOnTheRoad,
  reportShipmentError,
  ShipmentStatusBadge,
  ShipmentTimeline,
} from "../../shipments/components/shipment-ui";
import { DeliverDialog } from "./deliver-dialog";

const LIVE_RESOURCES = [CHANGE_RESOURCES.SHIPMENTS, CHANGE_RESOURCES.ORDERS] as const;

type DetailState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; shipment: Shipment };

/** Thao tác đang mở dialog. */
type OpenAction = "pickUp" | "outForDelivery" | "deliver" | "fail" | "payCash" | null;

interface DeliverySheetProps {
  /** Lần giao đang mở; `null` = đóng. Trang đặt `key` theo id nên mỗi lần mở là state mới. */
  shipmentId: string | null;
  onClose: () => void;
  /** Có thao tác thành công, hoặc dữ liệu vừa đổi ở nơi khác – trang tải lại danh sách. */
  onChanged: () => void;
}

/** Chữ ở đầu sheet khi chưa có dữ liệu. */
function loadingText(state: DetailState): string {
  return state.status === "error" ? "Không tải được lần giao" : "Đang tải...";
}

/** Một dòng thông tin "nhãn: giá trị". */
function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[7rem_1fr] gap-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span>{children || "—"}</span>
    </div>
  );
}

/** Hàng trong kiện: tên, phân loại, SKU, số lượng, thông số làm riêng. */
function ShipmentItems({ items }: { items: ShipmentItem[] }) {
  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">Không có dòng hàng nào.</p>;
  }
  return (
    <ul className="divide-y rounded-md border">
      {items.map((item) => (
        <li key={item.orderItemId} className="flex gap-3 p-3 text-sm">
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="font-medium">{item.productName ?? item.sku ?? "—"}</p>
            {item.comboName && (
              <p className="text-xs text-muted-foreground">Thuộc combo: {item.comboName}</p>
            )}
            <p className="text-xs text-muted-foreground">
              {[item.variantLabel, item.sku].filter(Boolean).join(" · ")}
            </p>
            {item.isCustom && item.customization && (
              <div className="mt-1 rounded bg-muted px-2 py-1 text-xs">
                <span className="font-medium">Làm riêng: </span>
                {item.customization.specs
                  .map((spec) => `${spec.name}: ${spec.value}${spec.unit ? ` ${spec.unit}` : ""}`)
                  .join("; ")}
                {item.customization.note && (
                  <p className="text-muted-foreground">{item.customization.note}</p>
                )}
              </div>
            )}
          </div>
          <span className="shrink-0 font-semibold">×{item.quantity}</span>
        </li>
      ))}
    </ul>
  );
}

/** Khung thu tiền QR: mã, đồng hồ, hết hạn, đã nhận. */
function QrPaymentPanel({
  payment,
  due,
  checking,
  reissuing,
  onCheck,
  onPayCash,
  onReissue,
}: {
  payment: ShipmentQrPayment;
  /** Còn phải thu của đơn (server tính, trừ mọi khoản đã nhận). */
  due: number;
  checking: boolean;
  reissuing: boolean;
  onCheck: () => void;
  onPayCash: () => void;
  onReissue: () => void;
}) {
  const countdown = useCountdown(payment.expiresAt);
  if (payment.status === "PAID" && due > 0) {
    // Khách chuyển thiếu: khoản QR đã nhận (số thực nhận), đơn vẫn còn phải thu.
    return (
      <div className="space-y-3 rounded-md border border-amber-300 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-950/30">
        <p className="text-sm font-medium text-amber-800 dark:text-amber-300">
          Khách chuyển thiếu: đã nhận {formatVND(payment.amount)}
        </p>
        <p className="text-sm">
          Còn phải thu: <span className="font-semibold">{formatVND(due)}</span>
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={onReissue} disabled={reissuing}>
            {reissuing ? "Đang tạo..." : "Tạo QR số còn lại"}
          </Button>
          <Button variant="outline" onClick={onPayCash}>
            Thu tiền mặt số còn lại
          </Button>
        </div>
      </div>
    );
  }
  if (payment.status === "PAID") {
    return (
      <div className="rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-700">
        Đã nhận chuyển khoản {formatVND(payment.amount)} - đơn hoàn thành.
      </div>
    );
  }
  if (payment.status !== "PENDING" && payment.status !== "EXPIRED") {
    return null;
  }
  const expired =
    payment.status === "EXPIRED" || payment.expired || countdown.expired || !payment.qrUrl;
  if (expired) {
    return (
      <div className="space-y-3 rounded-md border border-destructive/40 bg-destructive/5 p-3">
        <p className="text-sm font-medium text-destructive">Mã QR đã hết hạn</p>
        <p className="text-xs text-muted-foreground">
          Tạo mã mới cho khách quét {formatVND(due > 0 ? due : payment.amount)}, hoặc thu tiền mặt.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={onReissue} disabled={reissuing}>
            {reissuing ? "Đang tạo..." : "Tạo lại mã QR"}
          </Button>
          <Button variant="outline" onClick={onPayCash}>
            Thu tiền mặt
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-3 rounded-md border p-3">
      <p className="text-sm font-medium">
        Khách quét mã để chuyển {formatVND(payment.amount)}
      </p>
      {due > 0 && due !== payment.amount && (
        <p className="text-xs text-muted-foreground">Còn phải thu của đơn: {formatVND(due)}</p>
      )}
      {payment.qrUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- ảnh VietQR từ dịch vụ ngoài
        <img
          src={payment.qrUrl}
          alt="Mã QR chuyển khoản"
          className="mx-auto w-60 max-w-full"
        />
      )}
      <p className="text-center text-xs text-muted-foreground">
        Nội dung chuyển khoản: {payment.reference}
      </p>
      <QrCountdown label={countdown.label} remainingMs={countdown.remainingMs} />
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={onCheck} disabled={checking}>
          {checking ? "Đang kiểm tra..." : "Kiểm tra tiền về"}
        </Button>
        <Button variant="outline" onClick={onPayCash}>
          Khách không chuyển - thu tiền mặt
        </Button>
      </div>
    </div>
  );
}

export function DeliverySheet({
  shipmentId,
  onClose,
  onChanged,
}: DeliverySheetProps) {
  const [state, setState] = useState<DetailState>({ status: "loading" });
  const [action, setAction] = useState<OpenAction>(null);
  // Tải lại sheet sau một thao tác ghi; thao tác ghi còn báo trang tải lại danh sách.
  const [reloadKey, setReloadKey] = useState(0);
  const [checking, setChecking] = useState(false);
  const [reissuing, setReissuing] = useState(false);
  // Tải lại nền khi tiền QR về.
  const liveTick = useLiveTick({
    resources: LIVE_RESOURCES,
    ids: [shipmentId, state.status === "ready" ? state.shipment.order.id : null],
    enabled: !!shipmentId,
  });

  useEffect(() => {
    if (!shipmentId) return;
    let cancelled = false;
    shipmentApi.getById(shipmentId).then(
      (shipment) => {
        if (!cancelled) setState({ status: "ready", shipment });
      },
      () => {
        if (!cancelled) setState((previous) => (previous.status === "ready" ? previous : { status: "error" }));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [shipmentId, reloadKey, liveTick]);

  const reloadSheet = () => setReloadKey((key) => key + 1);

  /** "Kiểm tra tiền về". */
  const checkPayment = () => {
    if (!shipmentId || checking) return;
    setChecking(true);
    shipmentApi
      .getById(shipmentId)
      .then((fresh) => {
        setState({ status: "ready", shipment: fresh });
        if (fresh.payment?.status === "PENDING" || fresh.payment?.status === "EXPIRED") {
          toast.info("Chưa thấy tiền về - đợi thêm hoặc thu tiền mặt");
        } else {
          onChanged();
        }
      })
      .catch(() => toast.error("Không tải được lần giao, vui lòng thử lại"))
      .finally(() => setChecking(false));
  };

  /** "Tạo lại mã QR". */
  const reissueQr = () => {
    if (!shipmentId || reissuing) return;
    setReissuing(true);
    shipmentApi
      .reissueQr(shipmentId)
      .then((fresh) => {
        setState({ status: "ready", shipment: fresh });
        toast.success("Đã tạo mã QR mới");
        onChanged();
      })
      .catch((error: unknown) => {
        if (reportShipmentError(error, "Không tạo lại được mã QR, vui lòng thử lại")) afterWrite();
      })
      .finally(() => setReissuing(false));
  };

  /** Thao tác ghi xong (hoặc dữ liệu đã cũ): đóng dialog, tải lại sheet và danh sách. */
  const afterWrite = () => {
    setAction(null);
    reloadSheet();
    onChanged();
  };

  /** Chạy thao tác ghi. */
  const run = (
    call: () => Promise<unknown>,
    success: string,
    fallback: string,
  ) =>
    call().then(
      () => {
        toast.success(success);
        afterWrite();
      },
      (error: unknown) => {
        if (reportShipmentError(error, fallback)) afterWrite();
      },
    );

  const shipment = state.status === "ready" ? state.shipment : null;

  return (
    <Sheet
      open={shipmentId !== null}
      onOpenChange={(open) => !open && onClose()}
    >
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Đơn {shipment?.order.code ?? ""}</SheetTitle>
          <SheetDescription>
            {shipment ? (
              <ShipmentStatusBadge status={shipment.status} />
            ) : (
              loadingText(state)
            )}
          </SheetDescription>
        </SheetHeader>

        {shipment && (
          <div className="space-y-5 px-4 pb-6">
            <div className="space-y-2">
              <Field label="Người nhận">{shipment.recipientName}</Field>
              <Field label="Điện thoại">
                {shipment.recipientPhone && (
                  <a
                    href={`tel:${shipment.recipientPhone}`}
                    className="text-primary underline"
                  >
                    {shipment.recipientPhone}
                  </a>
                )}
              </Field>
              <Field label="Địa chỉ">{shipment.deliveryAddress}</Field>
              <Field label="Hẹn giao">
                {[shipment.scheduledDate?.slice(0, 10), shipment.scheduledSlot]
                  .filter(Boolean)
                  .join(" · ")}
              </Field>
              <Field label="Lắp đặt">
                {shipment.requiresInstallation ? "Có" : "Không"}
              </Field>
              <Field label="Ghi chú giao">{shipment.note}</Field>
              <Field label="Ghi chú đơn">{shipment.order.note}</Field>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium">Hàng trong kiện</p>
              <ShipmentItems items={shipment.items} />
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium">Tiền</p>
              <Field label="Tổng đơn">{formatVND(shipment.order.grandTotal)}</Field>
              {shipment.order.shippingFee > 0 && (
                <Field label="Gồm phí ship">{formatVND(shipment.order.shippingFee)}</Field>
              )}
              <Field label="Khách đã trả">{formatVND(shipment.order.paidAmount)}</Field>
              <Field label="Còn phải thu">
                <span className="font-semibold">
                  {amountDueText(shipment)}
                </span>
              </Field>
            </div>

            {/* Mới được gán: tới kho lấy hàng rồi xác nhận thì đơn mới sang ĐVVC đã lấy hàng (chốt 2026-10-15). */}
            {shipment.status === "CREATED" && (
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => setAction("pickUp")}>Xác nhận đã lấy hàng</Button>
              </div>
            )}

            {isOnTheRoad(shipment.status) && (
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => setAction("deliver")}>Giao hàng thành công</Button>
                <Button
                  variant="outline"
                  onClick={() => setAction("outForDelivery")}
                >
                  Cập nhật trạng thái đơn hàng
                </Button>
                {shipment.status !== "FAILED" && (
                  <Button variant="destructive" onClick={() => setAction("fail")}>
                    Giao hàng thất bại
                  </Button>
                )}
              </div>
            )}

            {shipment.payment && (
              <QrPaymentPanel
                payment={shipment.payment}
                due={shipment.order.amountDue}
                checking={checking}
                reissuing={reissuing}
                onCheck={checkPayment}
                onPayCash={() => setAction("payCash")}
                onReissue={reissueQr}
              />
            )}

            <Separator />

            <div className="space-y-3">
              <p className="text-sm font-medium">Trạng thái đơn hàng</p>
              <ShipmentTimeline shipment={shipment} />
            </div>

            <DeliverDialog
              key={`deliver-${action === "deliver"}`}
              shipment={shipment}
              open={action === "deliver"}
              onClose={() => setAction(null)}
              onDelivered={(delivered) => {
                setAction(null);
                // Hiện ngay kết quả (có mã QR nếu thu QR), không chờ tải lại.
                setState({ status: "ready", shipment: delivered });
                onChanged();
              }}
              onNeedsReload={afterWrite}
            />
            <ShipmentNoteDialog
              holdIds={[shipment.id, shipment.order.id]}
              key={`pickup-${action === "pickUp"}`}
              open={action === "pickUp"}
              title="Xác nhận đã lấy hàng"
              description="Xác nhận đã nhận đủ hàng của đơn tại kho. Đơn chuyển sang ĐVVC đã lấy hàng; tồn kho chưa bị trừ."
              confirmLabel="Đã lấy hàng"
              placeholder="Ghi chú (vd. thùng 2 móp góc)"
              onClose={() => setAction(null)}
              onConfirm={(note) =>
                run(
                  () => shipmentApi.pickUp(shipment.id, note),
                  `Đã lấy hàng đơn ${shipment.order.code}`,
                  "Xác nhận lấy hàng thất bại, vui lòng thử lại",
                )
              }
            />
            <ShipmentNoteDialog
              holdIds={[shipment.id, shipment.order.id]}
              key={`out-${action === "outForDelivery"}`}
              open={action === "outForDelivery"}
              title="Đang đi giao"
              description="Ghi nhật trình: bạn đang trên đường tới khách."
              confirmLabel="Ghi nhật trình"
              placeholder="vd. Còn 15 phút tới nơi"
              onClose={() => setAction(null)}
              onConfirm={(note) =>
                run(
                  () =>
                    shipmentApi.addEvent(shipment.id, {
                      status: "OUT_FOR_DELIVERY",
                      note,
                    }),
                  "Đã ghi nhật trình",
                  "Ghi nhật trình thất bại, vui lòng thử lại",
                )
              }
            />
            <ShipmentNoteDialog
              holdIds={[shipment.id, shipment.order.id]}
              key={`fail-${action === "fail"}`}
              open={action === "fail"}
              title="Giao không thành"
              description="Đơn giữ trạng thái Đang vận chuyển, bạn vẫn giao lại được trong lần thử tiếp. Người phụ trách đơn và chủ shop sẽ được báo; đơn chỉ chuyển Hoàn trả khi shop xác nhận hàng đã về."
              confirmLabel="Xác nhận giao không thành"
              placeholder="Lý do (bắt buộc), vd. khách không nghe máy"
              requireNote
              destructive
              onClose={() => setAction(null)}
              onConfirm={(note) =>
                run(
                  () => shipmentApi.fail(shipment.id, note ?? ""),
                  "Đã ghi nhận giao không thành",
                  "Báo giao không thành thất bại, vui lòng thử lại",
                )
              }
            />
            <ShipmentNoteDialog
              holdIds={[shipment.id, shipment.order.id]}
              key={`cash-${action === "payCash"}`}
              open={action === "payCash"}
              title="Thu tiền mặt thay chuyển khoản"
              description={`Khách không chuyển khoản (hoặc chuyển thiếu): huỷ mã QR còn mở và ghi bạn đã thu ${formatVND(
                shipment.order.amountDue > 0 ? shipment.order.amountDue : (shipment.payment?.amount ?? 0),
              )} tiền mặt - đúng số còn phải thu. Bạn giữ tiền cho tới khi nộp lại cho chủ.`}
              confirmLabel="Đã thu tiền mặt"
              onClose={() => setAction(null)}
              onConfirm={(note) =>
                run(
                  () => shipmentApi.payCash(shipment.id, note),
                  "Đã ghi nhận thu tiền mặt",
                  "Ghi nhận tiền mặt thất bại, vui lòng thử lại",
                )
              }
            />
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

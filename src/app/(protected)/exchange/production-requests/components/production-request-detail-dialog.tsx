"use client";

import { ImageAttachments } from "@/components/image-attachments";
import { CustomizationChips } from "@/app/(protected)/sales/orders/shared/customization-chips";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { allows } from "@/components/sidebar/constants/role-permissions";
import { getSessionRole } from "@/lib/auth";
import { productionRequestApi } from "@/lib/api/production-request";
import { getApiErrorBody, messageForCode } from "@/lib/api/error-codes";
import {
  personName,
  type ProductionReceipt,
  type ProductionRequest,
} from "@/types/order-flow";
import {
  formatDate,
  formatDateTime,
  requestProgress,
  requestStatusDisplay,
  workshopAcceptanceDisplay,
} from "../shared/production-display";
import { ImportReceiptDialog } from "./import-receipt-dialog";
import { ProductionRequestFormDialog } from "./production-request-form-dialog";
import { ReceiveProductionDialog } from "./receive-production-dialog";
import { useLiveHold } from "@/hooks/use-live-refresh";
import { LiveChangeBanner } from "@/components/live-change-banner";

/** Hành động cần xác nhận trước. `close` (đóng yêu cầu đã giao một phần) cần lý do. */
type Pending = "send" | "cancel" | "close" | "delete" | null;

const CONFIRM_COPY: Record<Exclude<Pending, null>, { title: string; body: string; cta: string }> = {
  send: {
    title: "Đánh dấu đã gửi xưởng?",
    body: "Sau khi gửi, yêu cầu không sửa được nữa và thông số các dòng hàng làm riêng bị khoá.",
    cta: "Đã gửi xưởng",
  },
  cancel: {
    title: "Huỷ yêu cầu sản xuất?",
    body: "Chỉ huỷ được khi chưa nhận hàng nào. Số đang đặt sẽ không còn tính vào danh sách cần sản xuất.",
    cta: "Huỷ yêu cầu",
  },
  close: {
    title: "Đóng yêu cầu khi chưa nhận đủ?",
    body: "Phần chưa giao sẽ không còn tính là đang đặt xưởng. Ghi lý do (vd. xưởng không làm tiếp).",
    cta: "Đóng yêu cầu",
  },
  delete: {
    title: "Xoá yêu cầu nháp?",
    body: "Yêu cầu nháp sẽ bị xoá hẳn.",
    cta: "Xoá",
  },
};

type Props = {
  request: ProductionRequest | null;
  onOpenChange: (open: boolean) => void;
  onChanged: (request: ProductionRequest) => void;
  onDeleted: (id: string) => void;
};

/** B-6 · B-7: một yêu cầu sản xuất - các dòng, phiếu nhận và bước tiếp theo được phép theo trạng thái. */
export function ProductionRequestDetailDialog({
  request,
  onOpenChange,
  onChanged,
  onDeleted,
}: Props) {
  const { pending: livePending } = useLiveHold(request !== null, [request?.id]);
  const role = getSessionRole();
  const canUpdate = allows(role, "production_requests", "update");
  const canDelete = allows(role, "production_requests", "delete");
  const canReceive = allows(role, "production", "receive");
  // `GET /stock-movements/:id` cần quyền này; không có thì chỉ hiện thời gian và người nhận.
  const canViewImport = allows(role, "stock_movement", "read");

  const [pending, setPending] = React.useState<Pending>(null);
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [editing, setEditing] = React.useState(false);
  const [receiving, setReceiving] = React.useState(false);
  const [viewingReceipt, setViewingReceipt] = React.useState<ProductionReceipt | null>(null);

  if (!request) return null;

  const status = requestStatusDisplay(request.status, request.closedShort);
  const progress = requestProgress(request);
  const hasReceipts = request.receipts.length > 0;
  const pendingDeliveries = (request.deliveries ?? []).filter((d) => d.status === "PENDING");
  const isDraft = request.status === "DRAFT";
  const isOpen = request.status === "SENT" || request.status === "PARTIALLY_RECEIVED";
  const acceptedByWorkshop = request.acceptedAt !== null;
  const acceptance = workshopAcceptanceDisplay(request);

  async function run(action: Exclude<Pending, null>) {
    if (!request) return;
    setBusy(true);
    try {
      if (action === "delete") {
        await productionRequestApi.remove(request.id);
        toast.success(`Đã xoá ${request.code}`);
        onDeleted(request.id);
      } else {
        const next = { send: "SENT", cancel: "CANCELLED", close: "COMPLETED" } as const;
        const updated = await productionRequestApi.updateStatus(request.id, {
          status: next[action],
          note: reason.trim() || undefined,
        });
        toast.success("Đã cập nhật yêu cầu sản xuất");
        onChanged(updated);
      }
      setPending(null);
      setReason("");
    } catch (error) {
      const body = getApiErrorBody(error);
      toast.error(messageForCode(body?.code) ?? body?.message ?? "Không thực hiện được");
      // Tải lại khi xưởng vừa xác nhận đang làm.
      if (body?.code === "PRODUCTION_REQUEST_IN_PRODUCTION") {
        setPending(null);
        setReason("");
        try {
          onChanged(await productionRequestApi.getById(request.id));
        } catch {
          // Không tải lại được thì giữ dữ liệu cũ; câu lỗi đã nói rõ lý do.
        }
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Dialog
        open={!editing && !receiving && !pending && !viewingReceipt}
        onOpenChange={onOpenChange}
      >
        <DialogContent className="sm:max-w-3xl">
          <LiveChangeBanner event={livePending} onReload={() => onOpenChange(false)} />
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {request.code}
              <Badge variant={status.variant}>{status.label}</Badge>
              {acceptance && <Badge variant={acceptance.variant}>{acceptance.label}</Badge>}
            </DialogTitle>
            <DialogDescription>
              {request.supplier.supplierName}
              {request.supplier.phoneNumber ? ` · ${request.supplier.phoneNumber}` : ""} → giao về{" "}
              {request.location.name}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            <div>
              <span className="text-muted-foreground">Hẹn xong: </span>
              {formatDate(request.expectedReadyDate)}
            </div>
            {request.acceptedAt && (
              <div>
                <span className="text-muted-foreground">Xưởng nhận làm: </span>
                {formatDateTime(request.acceptedAt)}
                {request.acceptedBy ? ` · ${personName(request.acceptedBy)}` : ""}
              </div>
            )}
            <div>
              <span className="text-muted-foreground">Đã nhận: </span>
              {progress.received}/{progress.ordered}
            </div>
            <div>
              <span className="text-muted-foreground">Người lập: </span>
              {personName(request.createdBy) || "-"} · {formatDateTime(request.createdAt)}
            </div>
            <div>
              <span className="text-muted-foreground">Gửi xưởng: </span>
              {formatDateTime(request.sentAt)}
            </div>
            {request.note && (
              <div className="whitespace-pre-line sm:col-span-2">
                <span className="text-muted-foreground">Ghi chú: </span>
                {request.note}
              </div>
            )}
          </div>

          <div className="max-h-72 overflow-y-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Mặt hàng</TableHead>
                  <TableHead>Cho đơn</TableHead>
                  <TableHead className="text-right">Đã nhận / đặt</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {request.items.map((line) => (
                  <TableRow key={line.id}>
                    <TableCell>
                      <div className="font-medium">
                        {line.productName}
                        {line.orderItem?.isCustom && (
                          <Badge variant="outline" className="ml-2">
                            Làm riêng
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground">{line.sku ?? "-"}</div>
                      {line.attributes?.some((a) => a.name && a.value) && (
                        <div className="text-xs text-muted-foreground">
                          {line.attributes
                            .filter((a) => a.name && a.value)
                            .map((a) => `${a.name}: ${a.value}`)
                            .join(" · ")}
                        </div>
                      )}
                      {line.orderItem?.customization && (
                        <div className="mt-1 flex flex-col gap-1 text-xs">
                          <span className="text-amber-600 dark:text-amber-400">Khách đặt riêng:</span>
                          <CustomizationChips customization={line.orderItem.customization} />
                          {line.orderItem.customization.note && (
                            <span className="text-muted-foreground">Ghi chú: {line.orderItem.customization.note}</span>
                          )}
                        </div>
                      )}
                      {[...(line.orderItem?.customization?.attachmentUrls ?? []), ...(line.attachmentUrls ?? [])].length > 0 && (
                        <div className="mt-1">
                          <ImageAttachments
                            value={[...(line.orderItem?.customization?.attachmentUrls ?? []), ...(line.attachmentUrls ?? [])]}
                            onChange={() => undefined}
                            disabled
                          />
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      {line.orderItem ? (
                        <Link
                          href={`/sales/orders/${line.orderItem.orderId}`}
                          className="text-sm underline"
                        >
                          {line.orderItem.orderCode ?? "Xem đơn"}
                        </Link>
                      ) : (
                        <span className="text-sm text-muted-foreground">Hàng tồn</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {line.receivedQuantity}/{line.quantity}
                      {line.pendingDeliveryQuantity > 0 && (
                        <div className="text-xs text-amber-600">
                          xưởng báo giao {line.pendingDeliveryQuantity}
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {pendingDeliveries.length > 0 && (
            <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
              Xưởng đã báo giao {pendingDeliveries.map((d) => d.code).join(", ")} - nhận hoặc từ chối ở cột
              &ldquo;Phiếu xưởng giao&rdquo; của bảng. Còn phiếu chờ nhận thì chưa huỷ / đóng yêu cầu được.
            </div>
          )}

          {hasReceipts && (
            <div className="text-sm">
              <div className="mb-1 font-medium">Các lần nhận hàng</div>
              <ul className="space-y-1 text-muted-foreground">
                {request.receipts.map((receipt) => (
                  <li key={receipt.stockMovementId}>
                    {formatDateTime(receipt.receivedAt)} · {personName(receipt.receivedBy) || "-"}
                    {canViewImport && (
                      <>
                        {" · "}
                        <button
                          type="button"
                          className="cursor-pointer underline"
                          onClick={() => setViewingReceipt(receipt)}
                        >
                          phiếu nhập
                        </button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <DialogFooter className="flex-wrap gap-2 sm:justify-between">
            <div className="flex flex-wrap gap-2">
              {isDraft && (
                <PermissionButton
                  allowed={canDelete}
                  permission="production_requests:delete"
                  variant="outline"
                  onClick={() => setPending("delete")}
                >
                  Xoá bản nháp
                </PermissionButton>
              )}
              {request.status === "SENT" && !hasReceipts && (
                // Bản nháp chưa gửi xưởng nên chỉ xoá được, không có "huỷ".
                // Xưởng đã nhận làm thì nút vẫn hiện nhưng khoá, bấm vào nói chỉ xưởng huỷ được (BE cũng chặn).
                <PermissionButton
                  allowed={canUpdate && !acceptedByWorkshop}
                  permission={acceptedByWorkshop ? undefined : "production_requests:update"}
                  who={
                    acceptedByWorkshop
                      ? "Xưởng đã xác nhận đang làm, chỉ xưởng mới huỷ được. Liên hệ xưởng nếu cần dừng."
                      : undefined
                  }
                  variant="outline"
                  onClick={() => setPending("cancel")}
                >
                  Huỷ yêu cầu
                </PermissionButton>
              )}
              {request.status === "PARTIALLY_RECEIVED" && (
                <PermissionButton
                  allowed={canUpdate}
                  permission="production_requests:update"
                  variant="outline"
                  onClick={() => setPending("close")}
                >
                  Đóng (nhận thiếu)
                </PermissionButton>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {isDraft && (
                <>
                  <PermissionButton
                    allowed={canUpdate}
                    permission="production_requests:update"
                    variant="outline"
                    onClick={() => setEditing(true)}
                  >
                    Sửa
                  </PermissionButton>
                  <PermissionButton
                    allowed={canUpdate}
                    permission="production_requests:update"
                    onClick={() => setPending("send")}
                  >
                    Đã gửi xưởng
                  </PermissionButton>
                </>
              )}
              {isOpen && (
                <PermissionButton allowed={canReceive} permission="production:receive" onClick={() => setReceiving(true)}>
                  Nhận hàng
                </PermissionButton>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>


      <Dialog
        open={!!pending}
        onOpenChange={(next) => {
          if (!next && !busy) {
            setPending(null);
            setReason("");
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          {pending && (
            <>
              <DialogHeader>
                <DialogTitle>{CONFIRM_COPY[pending].title}</DialogTitle>
                <DialogDescription>{CONFIRM_COPY[pending].body}</DialogDescription>
              </DialogHeader>
              {(pending === "close" || pending === "cancel") && (
                <div className="grid gap-1">
                  <Label>Lý do{pending === "close" ? " *" : ""}</Label>
                  <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
                </div>
              )}
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => {
                    setPending(null);
                    setReason("");
                  }}
                  disabled={busy}
                >
                  Thôi
                </Button>
                <Button
                  variant={pending === "delete" || pending === "cancel" ? "destructive" : "default"}
                  disabled={busy || (pending === "close" && !reason.trim())}
                  onClick={() => run(pending)}
                >
                  {CONFIRM_COPY[pending].cta}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {editing && (
        <ProductionRequestFormDialog
          open
          request={request}
          onOpenChange={setEditing}
          onSaved={(saved) => {
            setEditing(false);
            onChanged(saved);
          }}
        />
      )}
      {receiving && (
        <ReceiveProductionDialog
          open
          request={request}
          onOpenChange={setReceiving}
          onReceived={(updated) => {
            setReceiving(false);
            onChanged(updated);
          }}
        />
      )}
      {viewingReceipt && (
        <ImportReceiptDialog
          movementId={viewingReceipt.stockMovementId}
          receivedAt={viewingReceipt.receivedAt}
          onClose={() => setViewingReceipt(null)}
        />
      )}
    </>
  );
}

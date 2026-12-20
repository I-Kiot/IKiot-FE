"use client";

import { useMemo, useState } from "react";
import { format } from "date-fns";
import { vi } from "date-fns/locale";
import { toast } from "sonner";
import {
  Building2,
  CalendarDays,
  Plus,
  User,
  Warehouse,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { MovementDetailHeader } from "@/app/(protected)/exchange/shared/movement-detail-header";
import { MovementActors } from "@/app/(protected)/exchange/shared/movement-actors";
import { MovementOrderNote } from "@/app/(protected)/exchange/shared/movement-order-note";
import { CancelConfirmDialog } from "@/app/(protected)/exchange/shared/cancel-confirm-dialog";
import { buildReceivePayload } from "@/app/(protected)/exchange/shared/qty";
import { serialListProblem } from "@/app/(protected)/exchange/shared/manufacturer-serial-field";
import { InfoItem } from "@/app/(protected)/exchange/shared/form-fields";
import {
  buildRetailPriceByItemId,
  validateMovementDetails,
  validateReceiveDetails,
} from "@/app/(protected)/exchange/shared/movement-detail-validation";
import {
  useOpeningEditor,
  useStockMovementDetail,
} from "@/app/(protected)/exchange/shared/use-stock-movement-detail";
import { useLiveHold } from "@/hooks/use-live-refresh";
import { LiveChangeBanner } from "@/components/live-change-banner";
import { getEffectiveLocationScope } from "@/app/(protected)/exchange/shared/auth-scope";
import type { TransferUiLabels } from "@/app/(protected)/exchange/shared/transfer-ui-labels";
import {
  MovementActionBar,
  MovementDetailsTable,
} from "@/app/(protected)/exchange/shared/movement-panel-sections";
import {
  MovementSerialSection,
  type SerialScans,
} from "@/app/(protected)/exchange/shared/movement-serial-section";
import { stockMovementApi } from "@/lib/api/stock-movement";
import { isStockMovementConflict } from "@/lib/api/error-codes";
import { getStockMovementErrorMessage } from "@/app/(protected)/exchange/shared/stock-movement-error";
import { useAuthStore } from "@/store/auth-store";
import type { StockMovement } from "@/types/stock-movement";

export type MovementImportActions = {
  handleUpdateDetails: (
    id: string,
    details: {
      productItemId: string;
      quantity: number;
      importPrice?: number;
      note?: string;
    }[],
  ) => Promise<void>;
  handleShip: (id: string) => Promise<void>;
  handleReceive: (
    id: string,
    payload: { productItemId: string; receivedQuantity: number; manufacturerSerials?: string[] }[],
    note?: string,
  ) => Promise<void>;
  handleCancel: (id: string) => Promise<void>;
};

export type MovementTransferActions = {
  handleOpen: (id: string) => Promise<void>;
  /** Người nhận khi phiếu đang mở: chỉ PATCH chi tiết (backend đóng phiếu theo fromLocation). */
  handleSubmitFromOpening: (
    id: string,
    details: {
      productItemId: string;
      quantity: number;
      importPrice?: number;
      note?: string;
    }[],
  ) => Promise<void>;
  /** Người gửi khi phiếu đang mở: updateDetails rồi close. */
  handleShipFromOpening: (
    id: string,
    details: {
      productItemId: string;
      quantity: number;
      importPrice?: number;
      note?: string;
    }[],
  ) => Promise<void>;
  /** `serials` tuỳ chọn: không quét thì BE tự gán theo FIFO. */
  handleShip: (id: string, serials?: string[]) => Promise<void>;
  handleReceive: (
    id: string,
    payload: { productItemId: string; receivedQuantity: number }[],
    note?: string,
    serials?: string[],
  ) => Promise<void>;
  handleCancel: (id: string) => Promise<void>;
  /** Tạo phiếu trả ngược từ phiếu hiện tại và xuất đi (chờ nơi gửi gốc nhận). */
  handleReturnGoods: (source: StockMovement, reason?: string) => Promise<void>;
  labels: TransferUiLabels;
};

export function MovementExpandedPanel({
  request,
  isExpanded,
  mode,
  importActions,
  transferActions,
}: {
  request: StockMovement;
  isExpanded: boolean;
  mode: "import" | "transfer";
  importActions?: MovementImportActions;
  transferActions?: MovementTransferActions;
}) {
  const { detail, loading, refreshDetail } = useStockMovementDetail(
    request,
    isExpanded,
  );

  const requireImportPrice = true; // IMPORT + chuyển kho đều hiện giá / thành tiền (UX)
  const openingEnabled =
    mode === "import"
      ? detail.movementType === "IMPORT" && detail.status === "PENDING"
      : true;

  const {
    openingDetails,
    openingProducts,
    catalogProducts,
    openingRowErrors,
    receivedQtys,
    setReceivedQtys,
    showReceiveForm,
    setShowReceiveForm,
    isActionLoading,
    updateOpeningRow,
    addOpeningRow,
    pickOpeningProduct,
    ensureOpeningProduct,
    removeOpeningRow,
    validateOpening,
    runAction,
    reset,
  } = useOpeningEditor({
    isExpanded,
    detail,
    enabled: openingEnabled,
    requireImportPrice,
  });


  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [returnConfirmOpen, setReturnConfirmOpen] = useState(false);
  const [returnReason, setReturnReason] = useState("");
  const [receiveNote, setReceiveNote] = useState("");
  // Serial đã quét theo từng dòng (productItemId) khi xuất và khi nhận.
  const [shipScans, setShipScans] = useState<SerialScans>({});
  const [receiveScans, setReceiveScans] = useState<SerialScans>({});
  const hasShipScans = Object.values(shipScans).some((list) => list.length > 0);

  // Đang sửa dòng / nhập số nhận / quét serial để xuất: người khác đổi phiếu thì hoãn tải lại và báo, không ghi đè.
  const editing =
    isExpanded &&
    (showReceiveForm ||
      hasShipScans ||
      detail.status === "OPENING" ||
      (detail.movementType === "IMPORT" && detail.status === "PENDING"));
  const { pending: livePending, clear: clearLive } = useLiveHold(editing, [request.id]);
  const locationKey = useAuthStore((s) => s.locationKey);
  const effectiveScope = useMemo(
    () => getEffectiveLocationScope(locationKey),
    [locationKey],
  );
  const labels = transferActions?.labels;

  const totalValue = detail.details.reduce(
    (sum, item) => sum + item.quantity * (item.importPrice ?? 0),
    0,
  );
  const totalQty = detail.details.reduce((sum, item) => sum + item.quantity, 0);
  const openingTotalQty = openingDetails.reduce(
    (sum, item) => sum + item.quantity,
    0,
  );
  const openingTotalValue = openingDetails.reduce(
    (sum, item) => sum + item.quantity * (item.importPrice ?? 0),
    0,
  );

  const isDraft = detail.status === "DRAFT";
  const isPending = detail.status === "PENDING";
  const isOpening = detail.status === "OPENING";
  const isClosed = detail.status === "CLOSED";
  const isInTransit = detail.status === "IN_TRANSIT";
  const isReceived = detail.status === "RECEIVED";

  const isTenantOwner = effectiveScope.role === "TENANT_OWNER";
  const matchesFromLocation = effectiveScope.locationId
    ? detail.fromLocationId === effectiveScope.locationId &&
      detail.fromLocationType === effectiveScope.locationType
    : false;
  const matchesToLocation = effectiveScope.locationId
    ? detail.toLocationId === effectiveScope.locationId &&
      detail.toLocationType === effectiveScope.locationType
    : false;

  // Tenant "all" → mọi location; BM/WM hoặc tenant đã switch → khớp locationKey/JWT.
  const canActAsFromLocation = effectiveScope.locationId
    ? matchesFromLocation
    : isTenantOwner;
  const canActAsToLocation = effectiveScope.locationId
    ? matchesToLocation
    : isTenantOwner;

  const isSender = mode === "transfer" && canActAsFromLocation;
  const isReceiver = mode === "transfer" && canActAsToLocation;

  const canOpenDraft = mode === "transfer" && isDraft && isSender;
  // Phiếu NHẬP (IMPORT): chi tiết do người ở toLocation sửa.
  const canEditOpening =
    mode === "import"
      ? detail.movementType === "IMPORT" && isPending && canActAsToLocation
      : isOpening && (isSender || isReceiver);
  const canShipClosed = mode === "transfer" && isClosed && isSender;

  // Thao tác của phiếu nhập theo trạng thái.
  // Phiếu nhập không có nơi gửi nên chỉ chủ shop bấm "Giao hàng" được, dù đang chọn địa điểm nào.
  const canShipImportPending =
    mode === "import" &&
    detail.movementType === "IMPORT" &&
    isPending &&
    isTenantOwner;

  const canReceiveTransit =
    mode === "import"
      ? detail.movementType === "IMPORT" &&
        canActAsToLocation &&
        // Đơn chưa vận chuyển chỉ chủ shop nhận được (khớp BE).
        (isInTransit || (isPending && isTenantOwner))
      : isInTransit && isReceiver;

  // Người nhận (toLocation) trả hàng: IN_TRANSIT (nhận rồi trả) hoặc đã RECEIVED.
  const canReturnGoods =
    mode === "transfer" &&
    isReceiver &&
    !!detail.fromLocationId &&
    !!transferActions?.handleReturnGoods &&
    (isReceived || isInTransit);

  // Huỷ được từ cả hai đầu.
  const canCancel =
    (canActAsFromLocation || canActAsToLocation) &&
    !isReceived &&
    detail.status !== "COMPLETED" &&
    detail.status !== "CANCELLED";

  const openStatus = !isReceived && detail.status !== "COMPLETED" && detail.status !== "CANCELLED";
  const WHO_FROM = "Chỉ người thuộc nơi gửi của phiếu này mới làm được. Chủ shop chọn đúng nơi đó, hoặc Toàn bộ chuỗi, ở góc trên thanh bên.";
  const WHO_TO = "Chỉ người thuộc nơi nhận của phiếu này mới làm được. Chủ shop chọn đúng nơi đó, hoặc Toàn bộ chuỗi, ở góc trên thanh bên.";
  const WHO_ENDS = "Chỉ người thuộc nơi gửi hoặc nơi nhận của phiếu này mới làm được.";
  const lockedActions = [
    { when: mode === "transfer" && isDraft && !isSender, label: "Mở phiếu", who: WHO_FROM },
    { when: mode === "transfer" && isOpening && !isSender, label: "Chốt phiếu (đóng)", who: WHO_FROM },
    { when: mode === "transfer" && isClosed && !isSender, label: "Xuất hàng", who: WHO_FROM },
    { when: mode === "transfer" && isInTransit && !isReceiver, label: "Xác nhận đã nhận", who: WHO_TO },
    {
      when: mode === "import" && isPending && !!detail.fromLocationId && !canActAsFromLocation,
      label: "Giao hàng",
      who: WHO_FROM,
    },
    {
      when: mode === "import" && isPending && !isTenantOwner && canActAsToLocation,
      label: "Nhận hàng",
      who: 'Chỉ nhận được khi đơn đã chuyển sang "Đang vận chuyển". Chủ shop là người bấm "Giao hàng".',
    },
    {
      when: mode === "import" && isInTransit && !canActAsToLocation,
      label: "Nhận hàng",
      who: WHO_TO,
    },
    { when: openStatus && !canCancel, label: mode === "import" ? "Huỷ đơn" : "Huỷ", who: WHO_ENDS },
  ].filter((action) => action.when);

  const showReceivedColumn =
    isReceived ||
    (showReceiveForm &&
      canReceiveTransit &&
      (isInTransit || isPending));

  const withRefresh = async (fn: () => Promise<void>) => {
    await runAction(async () => {
      try {
        await fn();
      } catch (error) {
        // Người khác vừa đổi phiếu: tải lại chi tiết để thấy trạng thái mới rồi mới ném lỗi tiếp.
        if (isStockMovementConflict(error)) await refreshDetail();
        throw error;
      }
      await refreshDetail();
    });
  };

  const onImportShip = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!importActions) return;
    const err = validateMovementDetails(
      detail.details.map((item) => ({
        productItemId: item.productItemId,
        quantity: item.quantity,
        importPrice: item.importPrice,
      })),
      {
        requireImportPrice: true,
        retailPriceByItemId: buildRetailPriceByItemId(
          catalogProducts.length > 0 ? catalogProducts : openingProducts,
        ),
      },
    );
    if (err) {
      toast.error(err);
      return;
    }
    await withRefresh(() => importActions.handleShip(detail.id));
  };

  const onImportSaveDetails = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!importActions) return;
    const { payload, ok } = validateOpening();
    if (!ok) return;
    await withRefresh(async () => {
      await importActions.handleUpdateDetails(
        detail.id,
        payload.map((item) => ({
          productItemId: item.productItemId,
          quantity: item.quantity,
          importPrice: item.importPrice,
          note: item.note,
        })),
      );
    });
  };

  const onTransferOpen = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!transferActions) return;
    void withRefresh(() => transferActions.handleOpen(detail.id));
  };

  const onTransferSaveFromOpening = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!transferActions) return;
    const { payload, ok } = validateOpening();
    if (!ok) return;
    const submitPayload = payload.filter((item) => item.productItemId);
    void withRefresh(() =>
      transferActions.handleSubmitFromOpening(detail.id, submitPayload),
    );
  };

  const onTransferShipFromOpening = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!transferActions) return;
    const { payload, ok } = validateOpening();
    if (!ok) return;
    const submitPayload = payload.filter((item) => item.productItemId);
    void withRefresh(() =>
      transferActions.handleShipFromOpening(detail.id, submitPayload),
    );
  };

  const onTransferShip = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!transferActions) return;
    const serials = Object.values(shipScans).flat();
    void withRefresh(async () => {
      await transferActions.handleShip(detail.id, serials.length ? serials : undefined);
      setShipScans({});
    });
  };

  // Quét serial nào thì tự điền số nhận của dòng đó bằng số đã quét; xoá hết chip thì về mặc định.
  const onReceiveScansChange = (productItemId: string, serials: string[]) => {
    setReceiveScans((prev) => ({ ...prev, [productItemId]: serials }));
    // Phiếu nhập NCC: serial hãng chỉ là phần của số nhận, không quyết định số nhận.
    if (mode === "import") return;
    setReceivedQtys((prev) => {
      if (serials.length > 0) return { ...prev, [productItemId]: serials.length };
      const rest = { ...prev };
      delete rest[productItemId];
      return rest;
    });
  };

  // Tổng số nhận thiếu so với số gửi, theo ô đang nhập.
  const receiveShortfall = detail.details.reduce(
    (sum, d) =>
      sum + Math.max(0, d.quantity - (receivedQtys[d.productItemId] ?? d.quantity)),
    0,
  );

  const onReceive = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!(mode === "import" ? importActions : transferActions)) return;

    const payload = buildReceivePayload(detail.details, receivedQtys);
    const err = validateReceiveDetails(payload);
    if (err) {
      toast.error(err);
      return;
    }
    // Phiếu nhập NCC: serial hãng không vượt số nhận, không lặp; chiếc không có serial thì tự sinh mã.
    if (mode === "import") {
      for (const line of payload) {
        const problem = serialListProblem(receiveScans[line.productItemId] ?? [], line.receivedQuantity);
        if (problem) {
          toast.error(problem);
          return;
        }
      }
    }
    // Phiếu chuyển: SKU có quét serial thì số nhận phải bằng số chiếc đã quét.
    const scannedLines =
      mode === "import" ? [] : Object.entries(receiveScans).filter(([, list]) => list.length > 0);
    for (const [productItemId, list] of scannedLines) {
      const line = payload.find((p) => p.productItemId === productItemId);
      if (line && line.receivedQuantity !== list.length) {
        toast.error("Số nhận phải bằng số serial đã quét, hoặc xoá bớt / quét thêm serial");
        return;
      }
    }
    const serials = scannedLines.flatMap(([, list]) => list);
    // Chuyển kho nhận thiếu: bắt buộc ghi lý do để sổ kho có chứng từ cho phần thất lạc.
    const note = receiveNote.trim();
    if (mode === "transfer" && receiveShortfall > 0 && !note) {
      toast.error("Vui lòng nhập lý do nhận thiếu");
      return;
    }
    await withRefresh(async () => {
      if (mode === "import") {
        await importActions?.handleReceive(
          detail.id,
          payload.map((line) => {
            const list = receiveScans[line.productItemId] ?? [];
            return list.length > 0 ? { ...line, manufacturerSerials: list } : line;
          }),
        );
      } else {
        await transferActions?.handleReceive(
          detail.id,
          payload,
          receiveShortfall > 0 ? note : undefined,
          serials.length ? serials : undefined,
        );
      }
      setShowReceiveForm(false);
      setReceivedQtys({});
      setReceiveScans({});
      setReceiveNote("");
    });
  };

  const onReturnGoods = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!canReturnGoods) return;
    setReturnConfirmOpen(true);
  };

  const confirmReturnGoods = async () => {
    if (!transferActions?.handleReturnGoods || !canReturnGoods) return;

    const reason = returnReason.trim();
    if (!reason) {
      toast.error("Vui lòng nhập lý do trả hàng");
      return;
    }

    await withRefresh(async () => {
      let source: StockMovement = detail;

      // IN_TRANSIT: nhận trước (đưa tồn vào nơi nhận) rồi mới tạo phiếu trả.
      if (isInTransit) {
        const payload = buildReceivePayload(detail.details, receivedQtys);
        const err = validateReceiveDetails(payload);
        if (err) {
          toast.error(err);
          throw new Error(err);
        }
        try {
          await stockMovementApi.receive(detail.id, { details: payload });
        } catch (error) {
          toast.error(
            getStockMovementErrorMessage(error, "Không thể nhận hàng"),
          );
          throw error;
        }
        const qtyByProduct = new Map(
          payload.map((p) => [p.productItemId, p.receivedQuantity]),
        );
        source = {
          ...detail,
          status: "RECEIVED",
          details: detail.details.map((d) => ({
            ...d,
            receivedQuantity:
              qtyByProduct.get(d.productItemId) ?? d.receivedQuantity ?? 0,
          })),
        };
      }

      await transferActions.handleReturnGoods(source, reason);
      setShowReceiveForm(false);
      setReceivedQtys({});
      setReturnReason("");
      setReturnConfirmOpen(false);
    });
  };

  const onCancel = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!canCancel) return;
    setCancelConfirmOpen(true);
  };

  const confirmCancel = async () => {
    if (!canCancel) return;
    const handleCancel =
      mode === "import"
        ? importActions?.handleCancel
        : transferActions?.handleCancel;
    if (!handleCancel) return;
    await withRefresh(() => handleCancel(detail.id));
    setCancelConfirmOpen(false);
  };

  const cancelDescription =
    "Bạn có chắc muốn huỷ phiếu này? Thao tác không thể hoàn tác.";

  const returnDescription =
    "Bạn có chắc muốn trả hàng phiếu này? Thao tác không thể hoàn tác.";

  if (!isExpanded) return null;

  if (loading) {
    if (mode === "import") {
      return (
        <div className="space-y-4 rounded-xl bg-card p-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex flex-col gap-1.5">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-4 w-28" />
              </div>
            ))}
          </div>
          <Skeleton className="h-32 w-full rounded-md" />
        </div>
      );
    }
    return (
      <div className="space-y-4 rounded-xl bg-card p-4">
        <Skeleton className="h-16 w-full rounded-lg" />
        <Skeleton className="h-32 w-full rounded-md" />
      </div>
    );
  }

  const headerTitle =
    mode === "import"
      ? `Nhập từ ${detail.supplierName || "nhà cung cấp"}`
      : `${detail.fromLocationName || labels?.fromColumnHeader || "-"} → ${detail.toLocationName || labels?.toColumnHeader || "-"}`;

  const headerSubtitle =
    mode === "import"
      ? `Nơi nhận: ${detail.toLocationName || "-"} · ${
          detail.toLocationType === "WAREHOUSE" ? "Kho" : "Chi nhánh"
        }`
      : `${detail.fromLocationType === "WAREHOUSE" ? "Kho" : "Chi nhánh"} → ${
          detail.toLocationType === "WAREHOUSE" ? "Kho" : "Chi nhánh"
        }`;

  return (
    <div className="rounded-xl bg-card p-4 animate-in fade-in-0 duration-200">
      <LiveChangeBanner
        className="mb-4"
        event={livePending}
        reloadLabel="Tải lại phiếu"
        onReload={() => {
          reset();
          // Serial quét theo trạng thái cũ của phiếu, tải lại thì bỏ.
          setShipScans({});
          setReceiveScans({});
          void refreshDetail();
          clearLive();
        }}
      />
      <MovementDetailHeader
        movementId={detail.id}
        title={headerTitle}
        subtitle={headerSubtitle}
        status={detail.status}
        movementType={detail.movementType}
      />

      {mode === "transfer" ? (
        <>
          <div className="mb-4 grid grid-cols-2 gap-4">
            <InfoItem
              icon={<User className="size-4" />}
              label="Người yêu cầu"
              value={
                detail.requestedByPhone
                  ? `${detail.requestedByName || "-"} · ${detail.requestedByPhone}`
                  : detail.requestedByName || "-"
              }
            />
            <InfoItem
              icon={<CalendarDays className="size-4" />}
              label="Ngày tạo"
              value={
                detail.createdAt
                  ? format(new Date(detail.createdAt), "dd/MM/yyyy HH:mm", {
                      locale: vi,
                    })
                  : "-"
              }
            />
          </div>
        </>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-3 mb-4">
          <InfoItem
            icon={<Building2 className="size-4" />}
            label="Nhà cung cấp"
            value={detail.supplierName ?? "-"}
          />
          <InfoItem
            icon={<Warehouse className="size-4" />}
            label="Nơi nhận"
            value={`${detail.toLocationName} (${detail.toLocationType === "WAREHOUSE" ? "Kho" : "Chi nhánh"})`}
          />
          <InfoItem
            icon={<User className="size-4" />}
            label="Người tạo"
            value={
              detail.requestedByPhone
                ? `${detail.requestedByName || "-"} · ${detail.requestedByPhone}`
                : detail.requestedByName || "-"
            }
          />
          <InfoItem
            icon={<CalendarDays className="size-4" />}
            label="Ngày tạo"
            value={
              detail.createdAt
                ? format(new Date(detail.createdAt), "dd/MM/yyyy HH:mm", {
                    locale: vi,
                  })
                : "-"
            }
          />
        </div>
      )}

      <MovementActors detail={detail} />

      <MovementOrderNote note={detail.note} />

      {canEditOpening && !showReceiveForm && (
        <div className="mb-3 flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="cursor-pointer shrink-0"
            onClick={addOpeningRow}
            disabled={isActionLoading}
          >
            <Plus className="mr-1 size-4" />
            Thêm mặt hàng
          </Button>
        </div>
      )}

      <MovementDetailsTable
        mode={mode}
        detail={detail}
        canEditOpening={canEditOpening && !showReceiveForm}
        isReceived={isReceived}
        isInTransit={isInTransit}
        showReceiveForm={showReceiveForm}
        showReceivedColumn={showReceivedColumn}
        openingDetails={openingDetails}
        openingProducts={openingProducts}
        catalogProducts={catalogProducts}
        openingRowErrors={openingRowErrors}
        updateOpeningRow={updateOpeningRow}
        removeOpeningRow={removeOpeningRow}
        pickOpeningProduct={pickOpeningProduct}
        ensureOpeningProduct={ensureOpeningProduct}
        receivedQtys={receivedQtys}
        setReceivedQtys={setReceivedQtys}
        totalValue={
          canEditOpening && !showReceiveForm ? openingTotalValue : totalValue
        }
        totalQty={totalQty}
        openingTotalQty={openingTotalQty}
      />

      <MovementSerialSection
        detail={detail}
        phase={
          mode === "transfer" && canShipClosed
            ? "ship"
            : showReceiveForm && canReceiveTransit
              ? "receive"
              : "view"
        }
        shipScans={shipScans}
        onShipScansChange={(id, list) => setShipScans((prev) => ({ ...prev, [id]: list }))}
        receiveScans={receiveScans}
        onReceiveScansChange={onReceiveScansChange}
        receivedQtys={receivedQtys}
        disabled={isActionLoading}
      />

      <MovementActionBar
        mode={mode}
        isPending={isPending}
        isInTransit={isInTransit}
        isReceived={isReceived}
        canOpenDraft={canOpenDraft}
        canEditOpening={canEditOpening}
        canShipClosed={canShipClosed}
        canShipImportPending={canShipImportPending}
        canReceiveTransit={canReceiveTransit}
        canReturnGoods={canReturnGoods}
        canCancel={canCancel}
        lockedActions={lockedActions}
        showReceiveForm={showReceiveForm}
        setShowReceiveForm={setShowReceiveForm}
        receiveShortfall={receiveShortfall}
        receiveNote={receiveNote}
        setReceiveNote={setReceiveNote}
        isActionLoading={isActionLoading}
        isSender={isSender}
        receiveTitle={labels?.receiveTitle}
        onImportSaveDetails={onImportSaveDetails}
        onImportShip={onImportShip}
        onTransferOpen={onTransferOpen}
        onTransferSaveFromOpening={onTransferSaveFromOpening}
        onTransferShipFromOpening={onTransferShipFromOpening}
        onTransferShip={onTransferShip}
        onReceive={onReceive}
        onReturnGoods={onReturnGoods}
        onCancel={onCancel}
      />

      <CancelConfirmDialog
        open={cancelConfirmOpen}
        onOpenChange={setCancelConfirmOpen}
        title={mode === "import" ? "Xác nhận huỷ đơn" : "Xác nhận huỷ yêu cầu"}
        description={cancelDescription}
        confirmLabel={mode === "import" ? "Huỷ đơn" : "Huỷ yêu cầu"}
        isLoading={isActionLoading}
        onConfirm={confirmCancel}
      />

      <CancelConfirmDialog
        open={returnConfirmOpen}
        onOpenChange={(open) => {
          setReturnConfirmOpen(open);
          if (!open) setReturnReason("");
        }}
        title="Xác nhận trả hàng"
        description={returnDescription}
        confirmLabel="Trả hàng"
        loadingLabel="Đang trả hàng..."
        isLoading={isActionLoading}
        onConfirm={confirmReturnGoods}
        reason={{
          value: returnReason,
          onChange: setReturnReason,
          label: "Lý do trả hàng",
          placeholder: "VD: Hàng lỗi, sai mẫu, thừa tồn...",
          required: true,
        }}
      />

      <Separator className="mt-4" />
    </div>
  );
}

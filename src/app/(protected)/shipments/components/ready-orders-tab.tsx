"use client";

// Tab "Chờ giao": đơn đã đóng gói.

import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PermissionButton } from "@/components/permission-button";
import { getCachedUser } from "@/lib/auth";
import { orderJourneyApi } from "@/lib/api/order-journey";
import { SHIPMENT_PAGE_SIZE, shipmentApi } from "@/lib/api/shipment";
import type { HandOverReadyListItem } from "@/types/order-flow";
import { CHANGE_RESOURCES } from "@/types/change-feed";
import { PagedTable, usePagedList, type PageParams, type PagedLive } from "./paged-table";
import { ShipmentNoteDialog } from "./shipment-detail-sheet";
import { reportShipmentError } from "./shipment-ui";

const LIVE: PagedLive<HandOverReadyListItem> = {
  resources: [CHANGE_RESOURCES.ORDERS, CHANGE_RESOURCES.SHIPMENTS],
  idsOf: (row) => [row.id],
};

/** Khai báo ngoài component để `usePagedList` nhận một hàm ổn định. */
const loadReadyOrders = (query: PageParams) => orderJourneyApi.listHandOverReady(query.page, query.limit);

/**
 * Người đang xem có phải chính shipper được gán, và lần giao còn chờ lấy hàng không.
 * Chỉ khi đó mới hiện nút xác nhận; chủ shop / người phụ trách vẫn xác nhận được ở chi tiết đơn.
 */
function isMyPendingPickUp(order: HandOverReadyListItem, userId: string | undefined): boolean {
  if (userId === undefined) return false;
  if (!order.driver || order.driver.id !== userId) return false;
  if (!order.latestShipment) return false;
  return order.latestShipment.status === "CREATED";
}

/** Cột bảng đơn chờ giao; quyền, người đang xem và các handler từ trang nên nhận qua tham số. */
function readyOrdersColumns(
  canHandOver: boolean,
  userId: string | undefined,
  onHandOver: (order: HandOverReadyListItem) => void,
  onPickUp: (order: HandOverReadyListItem) => void,
): ColumnDef<HandOverReadyListItem>[] {
  return [
    {
      accessorKey: "code",
      header: "Mã đơn",
      cell: ({ row }) => <span className="font-medium">{row.original.code}</span>,
    },
    {
      id: "customer",
      header: "Khách hàng",
      cell: ({ row }) => row.original.customer.name,
    },
    {
      id: "recipient",
      header: "Người nhận / địa chỉ",
      cell: ({ row }) => (
        <div className="max-w-xs">
          {row.original.recipientName ?? "—"}
          {row.original.recipientPhone && <span className="text-muted-foreground"> · {row.original.recipientPhone}</span>}
          {row.original.deliveryAddress && (
            <span className="block truncate text-xs text-muted-foreground">{row.original.deliveryAddress}</span>
          )}
        </div>
      ),
    },
    {
      id: "branch",
      header: "Chi nhánh",
      cell: ({ row }) => row.original.branch.name,
    },
    {
      accessorKey: "createdAt",
      header: "Ngày tạo",
      cell: ({ row }) => new Date(row.original.createdAt).toLocaleString("vi-VN"),
    },
    {
      id: "actions",
      header: () => <span className="sr-only">Thao tác</span>,
      cell: ({ row }) => {
        // Chính shipper được gán: xác nhận lấy hàng ngay tại đây.
        if (isMyPendingPickUp(row.original, userId)) {
          return (
            <Button size="sm" onClick={() => onPickUp(row.original)}>
              Xác nhận đã lấy hàng
            </Button>
          );
        }
        // Đã gán shipper của shop: đơn vẫn PACKED tới khi shipper xác nhận lấy hàng - không giao lần nữa.
        const driver = row.original.driver;
        if (driver) {
          return <Badge variant="info">Chờ {driver.name} lấy hàng</Badge>;
        }
        return (
          <PermissionButton
            allowed={canHandOver}
            permission="shipments:create"
            size="sm"
            onClick={() => onHandOver(row.original)}
          >
            Giao cho shipper
          </PermissionButton>
        );
      },
    },
  ];
}

interface ReadyOrdersTabProps {
  reloadKey: number;
  canHandOver: boolean;
  onHandOver: (order: HandOverReadyListItem) => void;
  /** Một bước vừa xong (hoặc dữ liệu đã cũ) - trang tải lại các tab. */
  onChanged: () => void;
}

/** Bảng đơn chờ giao, phân trang ở server. */
export function ReadyOrdersTab({ reloadKey, canHandOver, onHandOver, onChanged }: ReadyOrdersTabProps) {
  const [query, setQuery] = useState<PageParams>({ page: 1, limit: SHIPMENT_PAGE_SIZE });
  const state = usePagedList(loadReadyOrders, query, setQuery, reloadKey, LIVE);
  // Đơn đang mở dialog xác nhận lấy hàng.
  const [pickUpOrder, setPickUpOrder] = useState<HandOverReadyListItem | null>(null);
  const userId = getCachedUser()?.id;
  const columns = useMemo(
    () => readyOrdersColumns(canHandOver, userId, onHandOver, setPickUpOrder),
    [canHandOver, userId, onHandOver],
  );

  /** Đóng dialog và tải lại danh sách. */
  const closeAndReload = () => {
    setPickUpOrder(null);
    onChanged();
  };

  /** Gọi BE xác nhận lấy hàng; dữ liệu đã cũ (bị đổi shipper, đơn bị huỷ...) thì cũng đóng và tải lại. */
  const confirmPickUp = (order: HandOverReadyListItem, shipmentId: string, note: string | undefined) =>
    shipmentApi.pickUp(shipmentId, note).then(
      () => {
        toast.success(`Đơn ${order.code} đã được shipper lấy hàng`);
        closeAndReload();
      },
      (error: unknown) => {
        if (reportShipmentError(error, "Xác nhận lấy hàng thất bại, vui lòng thử lại")) {
          closeAndReload();
        }
      },
    );

  const pickUpShipmentId = pickUpOrder?.latestShipment?.id;

  return (
    <>
      <PagedTable
        state={state}
        query={query}
        onQueryChange={setQuery}
        columns={columns}
        unit="đơn"
        errorText="Không tải được danh sách đơn chờ giao - bấm Tải lại để thử lại"
      />
      {pickUpOrder && pickUpShipmentId && (
        <ShipmentNoteDialog
          holdIds={[pickUpShipmentId, pickUpOrder.id]}
          open
          title="Xác nhận đã lấy hàng"
          description={`Xác nhận bạn đã nhận đủ hàng của đơn ${pickUpOrder.code} tại kho. Đơn chuyển sang ĐVVC đã lấy hàng; tồn kho chưa bị trừ.`}
          confirmLabel="Đã lấy hàng"
          onClose={() => setPickUpOrder(null)}
          onConfirm={(note) => confirmPickUp(pickUpOrder, pickUpShipmentId, note)}
        />
      )}
    </>
  );
}

/** Hợp đồng `/stock-units`, phản chiếu BE `src/common/constants/stock-unit.ts`. */
export type TrackingMode = "NONE" | "SERIAL";
export type SerialSource = "GENERATED" | "MANUFACTURER";

export type UnitStatus = "IN_STOCK" | "PACKED" | "IN_TRANSIT" | "SOLD" | "RETURNED" | "WRITTEN_OFF" | "LOST";

export type UnitEventType =
  | "RECEIVE"
  | "OPENING"
  | "PUTAWAY"
  | "MOVE_BIN"
  | "TRANSFER_OUT"
  | "TRANSFER_IN"
  | "TRANSFER_CANCELLED"
  | "TRANSFER_LOSS"
  | "PACK"
  | "UNPACK"
  | "SHIP"
  | "SALE_REVERSAL"
  | "RETURN"
  | "MARK_DAMAGED"
  | "REPAIR"
  | "WRITE_OFF"
  | "COUNT_FOUND"
  | "COUNT_MISSING"
  | "SERIAL_CORRECTED";

export const UNIT_STATUSES: readonly UnitStatus[] = [
  "IN_STOCK",
  "PACKED",
  "IN_TRANSIT",
  "SOLD",
  "RETURNED",
  "WRITTEN_OFF",
  "LOST",
];

/** Trạng thái còn đang hoạt động: chưa được tắt theo dõi SKU khi còn chiếc ở đây. */
export const ACTIVE_UNIT_STATUSES: readonly UnitStatus[] = ["IN_STOCK", "PACKED", "IN_TRANSIT", "RETURNED"];

export const UNIT_STATUS_LABELS: Record<UnitStatus, string> = {
  IN_STOCK: "Trong kho",
  PACKED: "Đã đóng gói",
  IN_TRANSIT: "Đang vận chuyển",
  SOLD: "Đã bán",
  RETURNED: "Hàng hoàn",
  WRITTEN_OFF: "Đã huỷ",
  LOST: "Thất lạc",
};

export const UNIT_EVENT_LABELS: Record<UnitEventType, string> = {
  RECEIVE: "Nhập kho",
  OPENING: "Ghi nhận tồn đầu",
  PUTAWAY: "Cất vào ô",
  MOVE_BIN: "Đổi ô",
  TRANSFER_OUT: "Xuất chuyển kho",
  TRANSFER_IN: "Nhận chuyển kho",
  TRANSFER_CANCELLED: "Huỷ chuyển kho",
  TRANSFER_LOSS: "Thất lạc khi chuyển kho",
  PACK: "Đóng gói cho đơn",
  UNPACK: "Bỏ đóng gói",
  SHIP: "Xuất giao hàng",
  SALE_REVERSAL: "Hoàn tác bán",
  RETURN: "Khách trả hàng",
  MARK_DAMAGED: "Đánh dấu hỏng",
  REPAIR: "Sửa xong",
  WRITE_OFF: "Huỷ hàng hỏng",
  COUNT_FOUND: "Kiểm kê thấy",
  COUNT_MISSING: "Kiểm kê thiếu",
  SERIAL_CORRECTED: "Sửa serial",
};

export interface StockUnitLocationRef {
  id: string;
  name: string;
  type?: "BRANCH" | "WAREHOUSE";
}

export interface StockUnitNodeRef {
  id: string;
  code: string;
  name?: string | null;
}

/** Một dòng của `GET /stock-units`. */
export interface StockUnit {
  id: string;
  serialCode: string;
  /** MANUFACTURER = `serialCode` là serial thật của hãng; GENERATED = hệ thống tự sinh. */
  serialSource: SerialSource;
  status: UnitStatus;
  isSellable: boolean;
  transferCount: number;
  receivedAt: string;
  lastMovedAt: string | null;
  productItem: { id: string; sku: string | null; productName: string; productCode: string };
  location: StockUnitLocationRef | null;
  storageNode: StockUnitNodeRef | null;
  lot: {
    id: string;
    receivedAt: string;
    sourceType: string;
    supplierName: string | null;
    orderItemId: string | null;
  };
  order: { id: string; code: string } | null;
  lastEvent: { type: UnitEventType; autoAssigned: boolean; createdAt: string } | null;
}

export interface StockUnitEvent {
  id: string;
  type: UnitEventType;
  createdAt: string;
  actor: { id: string; name: string } | null;
  fromStatus: UnitStatus | null;
  toStatus: UnitStatus | null;
  fromLocation: StockUnitLocationRef | null;
  toLocation: StockUnitLocationRef | null;
  fromStorageNode: StockUnitNodeRef | null;
  toStorageNode: StockUnitNodeRef | null;
  referenceType: string | null;
  referenceId: string | null;
  referenceCode: string | null;
  autoAssigned: boolean;
  note: string | null;
}

/** Một chặng của đường đi: nơi chiếc đã đứng và các ô trong chặng đó. */
export interface StockUnitPathStep {
  location: { id: string; name: string };
  arrivedAt: string;
  leftAt: string | null;
  bins: string[];
}

/** `GET /stock-units/:id` và `/by-serial/:serial`. */
export interface StockUnitDetail extends StockUnit {
  events: StockUnitEvent[];
  path: StockUnitPathStep[];
}

export interface StockUnitQueryParams {
  productItemId?: string;
  locationId?: string;
  /** CSV các `UnitStatus`. */
  status?: string;
  storageNodeId?: string;
  /** Chiếc nhận / chuyển trên phiếu này, dùng để in nhãn. */
  movementId?: string;
  /** Chỉ chiếc IN_STOCK chưa có ô. */
  unplaced?: boolean;
  /** Tìm theo serial (gồm serial hãng). */
  q?: string;
  serialSource?: SerialSource;
  page?: number;
  limit?: number;
}

export interface StockUnitPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface StockUnitListResponse {
  data: StockUnit[];
  pagination: StockUnitPagination;
  summary: { byStatus: Partial<Record<UnitStatus, number>> };
}

export interface SetTrackingResult {
  productItemId: string;
  /** Mã SKU (hoặc mã hàng nếu SKU trống), BE trả kèm. */
  sku: string;
  trackingMode: TrackingMode;
  createdUnits: number;
}

export interface CorrectSerialPayload {
  serialCode: string;
  reason: string;
}

export interface CorrectSerialResult {
  id: string;
  serialCode: string;
  previousSerial: string;
}

export interface MoveUnitsPayload {
  serials?: string[];
  unitIds?: string[];
  /** Null = bỏ khỏi ô (chưa cất). */
  toStorageNodeId: string | null;
  allowOverCapacity?: boolean;
  note?: string;
}

export interface MoveUnitsResult {
  moved: number;
  /** Mã ô đích; null khi bỏ khỏi ô. */
  toCode?: string | null;
  units: StockUnit[];
}

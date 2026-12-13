import type { LocationType } from "./location";

export type { LocationType } from "./location";

export type MovementType = "IMPORT" | "EXPORT" | "RETURN" | "ADJUST";

export type MovementStatus =
  | "DRAFT"
  | "OPENING"
  | "CLOSED"
  | "PENDING"
  | "IN_TRANSIT"
  | "RECEIVED"
  | "CANCELLED"
  | "COMPLETED";

export interface StockMovementDetail {
  productItemId: string;
  productName: string;
  sku: string;
  quantity: number;
  importPrice: number;
  receivedQuantity: number;
  /** Số lỗi trong số nhận; phiếu xưởng chỉ tính tiền phần đạt. */
  defectQuantity: number;
  note?: string;
  /** Chế độ theo dõi của SKU; chỉ SERIAL mới có `units`. */
  trackingMode?: "NONE" | "SERIAL";
  /** Các chiếc đã gắn vào dòng này khi xuất / nhập. */
  units?: StockMovementUnit[];
}

/** Một chiếc trên dòng phiếu kho, kèm mốc xuất / nhận / thất lạc / huỷ. */
export interface StockMovementUnit {
  unitId: string;
  serialCode: string;
  /** false = hệ thống tự gán (FIFO), true = người dùng đã quét. */
  scanned: boolean;
  shippedAt: string | null;
  receivedAt: string | null;
  lostAt: string | null;
  cancelledAt: string | null;
}

/** Nguồn của phiếu IMPORT: mua từ nhà cung cấp, hoặc hàng xưởng giao theo yêu cầu sản xuất. */
export type ImportSource = "SUPPLIER" | "WORKSHOP";

export interface StockMovement {
  id: string;
  tenantId: string;
  movementType: MovementType;
  status: MovementStatus;
  /** Tổng tiền backend đã tính; dùng khi cần số khớp công nợ thay vì tự nhân lại. */
  totalPrice: number;
  fromSupplierId?: string;
  supplierName?: string;
  fromLocationId?: string;
  fromLocationName?: string;
  fromLocationType?: LocationType;
  toLocationId: string;
  toLocationName: string;
  toLocationType: LocationType;
  requestedBy: string;
  requestedByName: string;
  requestedByPhone: string;
  note?: string;
  details: StockMovementDetail[];
  /** Ai giao / nhận / duyệt / huỷ phiếu và lúc nào (rỗng nếu bước đó chưa xảy ra hoặc phiếu cũ). */
  shippedByName?: string;
  shippedAt?: string;
  receivedByName?: string;
  receivedAt?: string;
  approvedByName?: string;
  approvedAt?: string;
  cancelledByName?: string;
  cancelledAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateImportPayload {
  movementType: "IMPORT";
  fromSupplierId: string;
  toLocationId: string;
  toLocationType: LocationType;
  /** FE gắn = toLocation để WM ship/cancel (BE auth fromLocation). */
  fromLocationId?: string;
  fromLocationType?: LocationType;
  note?: string;
  details: {
    productItemId: string;
    quantity: number;
    importPrice: number;
    note?: string;
  }[];
}

export interface CreateExportPayload {
  movementType: "EXPORT" | "RETURN";
  fromLocationId: string;
  fromLocationType: LocationType;
  toLocationId: string;
  toLocationType: LocationType;
  note?: string;
  details: {
    productItemId: string;
    quantity: number;
    importPrice?: number;
    note?: string;
  }[];
}

export interface CreateAdjustPayload {
  movementType: "ADJUST";
  fromLocationId: string;
  fromLocationType: LocationType;
  note?: string;
  details: {
    productItemId: string;
    /** Tồn thực tế sau kiểm kê - BE tự snapshot quantity hệ thống */
    receivedQuantity: number;
    note?: string;
  }[];
}

export interface ReceiveRequestPayload {
  details: {
    productItemId: string;
    receivedQuantity: number;
    /** Phiếu nhập NCC: serial thật của hãng cho các chiếc nhận về; thiếu thì chiếc còn lại tự sinh mã. */
    manufacturerSerials?: string[];
  }[];
  /** Phiếu chuyển kho: serial đã quét; SKU nào có quét thì số chiếc phải bằng `receivedQuantity`. */
  serials?: string[];
  /** Lý do nhận thiếu (phiếu chuyển kho), lưu vào sổ kho cùng số thiếu. */
  note?: string;
}

export interface UpdateDetailsPayload {
  details: {
    productItemId: string;
    quantity?: number;
    receivedQuantity?: number;
    importPrice?: number;
    note?: string;
  }[];
}

export interface StockMovementListResponse {
  data: StockMovement[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface StockMovementQueryParams {
  page?: number;
  limit?: number;
  status?: MovementStatus;
  movementType?: MovementType;
  importSource?: ImportSource;
}

export interface StockMovementSupplierOption {
  id: string;
  name: string;
  /** Hàng của XƯỞNG chỉ về qua YCSX (B-5), không bao giờ nhập thường. */
  type?: "GOODS" | "WORKSHOP";
}

export interface StockMovementLocationOption {
  id: string;
  name: string;
  type: LocationType;
}

export interface StockMovementProductItemOption {
  id: string;
  name: string;
  sku: string;
  /** Id sản phẩm cha - dùng để tải suppliers khi cần. */
  productId?: string;
  costPrice?: number;
  retailPrice?: number;
  /** Thumbnail URL (item hoặc product) */
  imageUrl?: string;
  /** Thuộc tính biến thể (Màu, dung lượng, …) */
  productDetails?: Array<{ name: string; value: string }>;
  /** Id NCC đã gắn với biến thể (ProductItem.suppliers) */
  supplierIds?: string[];
  /** Có bản ghi tồn kho tại location đang chọn */
  atLocation?: boolean;
  /** Tồn tại location nguồn (chuyển kho) */
  stock?: number;
}

/** Hợp đồng sơ đồ kho, phản chiếu BE `src/common/constants/storage-node.ts` và `rack-generator.ts`. */
export type StorageNodeType = "AREA" | "AISLE" | "RACK" | "LEVEL" | "BIN" | "FLOOR_ZONE" | "DISPLAY_ZONE";

/** Loại vị trí chứa hàng được (chiếc / hàng đặt chỉ gắn vào các loại này). */
export const STOCK_HOLDING_TYPES: readonly StorageNodeType[] = ["BIN", "FLOOR_ZONE", "DISPLAY_ZONE"];

export type RackType = "SELECTIVE_PALLET" | "SHELVING" | "CANTILEVER";

export const RACK_TYPE_LABELS: Record<RackType, string> = {
  SELECTIVE_PALLET: "Kệ pallet",
  SHELVING: "Kệ tầng",
  CANTILEVER: "Kệ cánh tay",
};

/** Thông số một kệ, chụp vào `StorageNode.rackSpec` lúc sinh. */
export interface RackSpec {
  rackType: RackType;
  bays: number;
  levels: number;
  slotsPerBay: number;
  /** Bề rộng một khoang (m). */
  bayWidth: number;
  /** Chiều sâu MỘT mặt kệ (m); kệ hai mặt có tổng sâu = depth * sides. */
  depth: number;
  /** Chiều cao từng tầng từ sàn lên (m), độ dài = levels. */
  levelHeights: number[];
  sides: number;
  binCapacity?: number | null;
}

/** Mẫu kệ của shop (`/rack-templates`). */
export interface RackTemplate {
  id: string;
  tenantId?: string;
  name: string;
  rackType: RackType;
  bays: number;
  levels: number;
  slotsPerBay: number;
  bayWidth: number;
  depth: number;
  levelHeights: number[];
  sides: number;
  binCapacity: number | null;
  color: string | null;
  status?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface RackTemplatePayload {
  name: string;
  rackType: RackType;
  bays: number;
  levels: number;
  slotsPerBay?: number;
  bayWidth: number;
  depth: number;
  levelHeights: number[];
  sides?: 1 | 2;
  binCapacity?: number | null;
  color?: string | null;
}

/** Mọi trường tuỳ chọn; BE kiểm lại thông số sau khi gộp với bản cũ. */
export type RackTemplateUpdatePayload = Partial<RackTemplatePayload>;

/** Một vị trí trong sơ đồ kho (danh sách phẳng, bỏ DELETED). */
export interface StorageNodeDto {
  id: string;
  parentId: string | null;
  type: StorageNodeType;
  code: string;
  name: string | null;
  status: string;
  posX: number;
  posY: number;
  posZ: number;
  width: number;
  depth: number;
  height: number;
  rotation: number;
  capacity: number | null;
  templateId: string | null;
  rackSpec: RackSpec | null;
  bayIndex: number | null;
  levelIndex: number | null;
  slotIndex: number | null;
  pickSequence: number | null;
}

export interface StorageLayout {
  width: number;
  depth: number;
  height: number;
  gridStep: number;
  version: number;
  updatedAt: string;
}

/** `GET /warehouse-layouts/:locationId`. */
export interface StorageLayoutDto {
  layout: StorageLayout | null;
  nodes: StorageNodeDto[];
  templates: RackTemplate[];
}

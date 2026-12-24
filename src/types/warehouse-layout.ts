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

/** Loại node tạo tay qua `POST /nodes` (kệ đi qua `/racks`). */
export type PlainNodeType = "AREA" | "AISLE" | "FLOOR_ZONE" | "DISPLAY_ZONE";

/** `PUT /warehouse-layouts/:locationId`. */
export interface StorageLayoutPayload {
  width: number;
  depth: number;
  height?: number;
  gridStep?: number;
  /** Gửi khi sửa layout đã có, để BE phát hiện sửa chồng. */
  version?: number;
}

/** Một node gốc đổi vị trí trong `PUT /arrangement`. */
export interface ArrangementNodeInput {
  id: string;
  posX: number;
  posY: number;
  rotation: number;
  parentId?: string | null;
}

export interface ArrangementPayload {
  version: number;
  nodes: ArrangementNodeInput[];
}

/** Kết quả `PUT /arrangement`. */
export interface ArrangementResult {
  version: number;
  nodes: StorageNodeDto[];
}

export interface CreateNodePayload {
  type: PlainNodeType;
  parentId?: string | null;
  code: string;
  name?: string;
  posX: number;
  posY: number;
  width: number;
  depth: number;
  height?: number;
  rotation?: number;
  capacity?: number | null;
}

export interface CreateRackPayload {
  parentId?: string | null;
  code: string;
  name?: string;
  posX: number;
  posY: number;
  rotation?: number;
  templateId?: string;
  spec?: RackSpec;
}

export interface CreateRackResult {
  rack: StorageNodeDto;
  children: StorageNodeDto[];
}

export interface UpdateNodePayload {
  code?: string;
  name?: string | null;
  status?: string;
  capacity?: number | null;
  pickSequence?: number | null;
  posX?: number;
  posY?: number;
  posZ?: number;
  width?: number;
  depth?: number;
  height?: number;
  rotation?: number;
}

/** Độ đầy một node (`GET /occupancy`). */
export interface NodeOccupancy {
  nodeId: string;
  unitCount: number;
  damagedCount: number;
  placementQty: number;
  skuCount: number;
  capacity: number | null;
  /** Null khi node không có sức chứa. */
  fill: number | null;
}

export interface OccupancyDto {
  nodes: NodeOccupancy[];
  /** Số chiếc IN_STOCK của nơi này chưa được cất vào ô nào. */
  unplacedUnits: number;
}

export interface LayoutSearchMatch {
  nodeId: string;
  kind: "UNIT" | "PLACEMENT";
  serialCode?: string;
  productItemId: string;
  sku: string;
  productName: string;
  /** Chiếc đã cất luôn là 1; hàng ghi sẵn chưa nhập số thì null. */
  quantity: number | null;
}

export interface LayoutSearchResult {
  matches: LayoutSearchMatch[];
}

/** Một chiếc trong `GET /storage-nodes/:id/contents` (như item của `GET /stock-units`). */
export interface NodeContentUnit {
  id: string;
  serialCode: string;
  serialSource: "GENERATED" | "MANUFACTURER";
  status: string;
  isSellable: boolean;
  transferCount: number;
  receivedAt: string;
  lastMovedAt: string | null;
  productItem: { id: string; sku: string | null; productName: string; productCode: string | null };
  location: { id: string; name: string; type: string } | null;
  storageNode: { id: string; code: string; name: string | null } | null;
}

export interface NodePlacement {
  productItemId: string;
  sku: string;
  productName: string;
  quantity: number | null;
  isDefault: boolean;
}

export interface NodeContentsDto {
  node: StorageNodeDto;
  units: NodeContentUnit[];
  placements: NodePlacement[];
}

export interface PlacementPayload {
  quantity?: number | null;
  isDefault?: boolean;
}

import * as THREE from "three";

import type { NodeOccupancy, RackSpec, StorageNodeDto } from "@/types/warehouse-layout";

/** Trục: X mặt bằng -> X 3D, Y mặt bằng -> Z 3D, cao -> Y 3D. */
export interface RackModel {
  node: StorageNodeDto;
  spec: RackSpec;
  width: number;
  depth: number;
  height: number;
  /** Khung kệ -> thế giới (gốc = góc trái-trước-sàn của kệ). */
  matrix: THREE.Matrix4;
}

export interface BinModel {
  node: StorageNodeDto;
  matrix: THREE.Matrix4;
  /** Hộp nguyên kích thước (đã tính khung kệ), dùng cho viền chọn / bay camera. */
  box: { x: number; y: number; z: number; w: number; d: number; h: number };
  rack: RackModel;
}

export interface SceneModel {
  racks: RackModel[];
  bins: BinModel[];
  zones: StorageNodeDto[];
  /** Ma trận (gồm scale) của hộp bao mọi node vẽ được, để chọn / bay tới. */
  boxMatrix: Map<string, THREE.Matrix4>;
}

export const ZONE_TYPES = new Set(["FLOOR_ZONE", "DISPLAY_ZONE", "AREA", "AISLE"]);

const DEG = Math.PI / 180;

/** Khung node gốc: góc trên-trái (posX, posY), quay theo chiều kim đồng hồ quanh tâm. */
export function rootFrame(node: StorageNodeDto, width: number, depth: number): THREE.Matrix4 {
  const m = new THREE.Matrix4().makeTranslation(node.posX + width / 2, 0, node.posY + depth / 2);
  m.multiply(new THREE.Matrix4().makeRotationY(-(node.rotation ?? 0) * DEG));
  m.multiply(new THREE.Matrix4().makeTranslation(-width / 2, 0, -depth / 2));
  return m;
}

/** Ma trận hộp (có scale) cho hộp trong một khung: (x, y mặt bằng, z cao). */
export function composeBox(
  frame: THREE.Matrix4,
  b: { x: number; y: number; z: number; w: number; d: number; h: number },
  grow = 1,
): THREE.Matrix4 {
  const local = new THREE.Matrix4().compose(
    new THREE.Vector3(b.x + b.w / 2, b.z + b.h / 2, b.y + b.d / 2),
    new THREE.Quaternion(),
    new THREE.Vector3(b.w * grow, b.h * grow, b.d * grow),
  );
  return new THREE.Matrix4().multiplyMatrices(frame, local);
}

/** Thông số kệ: lấy `rackSpec`, thiếu thì suy từ các con. */
function specOf(rack: StorageNodeDto, children: StorageNodeDto[]): RackSpec {
  if (rack.rackSpec) return rack.rackSpec;
  const bins = children.filter((c) => c.type === "BIN");
  const bays = Math.max(1, ...bins.map((b) => b.bayIndex ?? 1));
  const front = children
    .filter((c) => c.type === "LEVEL" && c.posY === 0)
    .sort((a, b) => a.posZ - b.posZ);
  const levelHeights = front.length > 0 ? front.map((l) => l.height) : [rack.height || 1];
  const perSide = front[0]?.depth || rack.depth || 1;
  const sides = Math.max(1, Math.round((rack.depth || perSide) / perSide));
  return {
    rackType: "SHELVING",
    bays,
    levels: levelHeights.length,
    slotsPerBay: 1,
    bayWidth: (rack.width || bays) / bays,
    depth: perSide,
    levelHeights,
    sides,
  };
}

/** Dựng mô hình 3D từ danh sách node phẳng. */
export function buildSceneModel(nodes: StorageNodeDto[]): SceneModel {
  const childrenOf = new Map<string, StorageNodeDto[]>();
  const byId = new Map<string, StorageNodeDto>();
  for (const n of nodes) {
    byId.set(n.id, n);
    if (n.parentId) {
      const list = childrenOf.get(n.parentId) ?? [];
      list.push(n);
      childrenOf.set(n.parentId, list);
    }
  }

  const boxMatrix = new Map<string, THREE.Matrix4>();
  const racks: RackModel[] = [];
  const rackById = new Map<string, RackModel>();
  const zones: StorageNodeDto[] = [];

  for (const n of nodes) {
    if (n.type === "RACK") {
      const spec = specOf(n, descendants(n.id, childrenOf));
      const width = spec.bays * spec.bayWidth;
      const depth = spec.depth * spec.sides;
      const height = spec.levelHeights.reduce((a, b) => a + b, 0);
      const rack: RackModel = { node: n, spec, width, depth, height, matrix: rootFrame(n, width, depth) };
      racks.push(rack);
      rackById.set(n.id, rack);
      boxMatrix.set(n.id, composeBox(rack.matrix, { x: 0, y: 0, z: 0, w: width, d: depth, h: height }));
    } else if (ZONE_TYPES.has(n.type)) {
      zones.push(n);
      const h = n.type === "AREA" || n.type === "AISLE" ? 0.05 : Math.max(n.height || 1, 0.3);
      boxMatrix.set(n.id, composeBox(rootFrame(n, n.width, n.depth), { x: 0, y: 0, z: 0, w: n.width, d: n.depth, h }));
    }
  }

  const bins: BinModel[] = [];
  for (const n of nodes) {
    if (n.type !== "BIN") continue;
    // Tìm kệ tổ tiên (BIN -> LEVEL -> RACK).
    let cur: StorageNodeDto | undefined = n;
    let rack: RackModel | undefined;
    for (let i = 0; i < 5 && cur?.parentId; i++) {
      cur = byId.get(cur.parentId);
      if (cur && rackById.has(cur.id)) {
        rack = rackById.get(cur.id);
        break;
      }
    }
    if (!rack) continue;
    const box = { x: n.posX, y: n.posY, z: n.posZ, w: n.width, d: n.depth, h: n.height };
    const matrix = composeBox(rack.matrix, box);
    bins.push({ node: n, matrix, box, rack });
    boxMatrix.set(n.id, matrix);
  }

  return { racks, bins, zones, boxMatrix };
}

function descendants(id: string, childrenOf: Map<string, StorageNodeDto[]>): StorageNodeDto[] {
  const out: StorageNodeDto[] = [];
  const stack = [...(childrenOf.get(id) ?? [])];
  while (stack.length) {
    const n = stack.pop()!;
    out.push(n);
    stack.push(...(childrenOf.get(n.id) ?? []));
  }
  return out;
}

export const BIN_COLORS = {
  empty: "#cbd5e1",
  low: "#22c55e",
  mid: "#eab308",
  full: "#ef4444",
  // Tím (violet-600), khác hẳn đỏ của «Đầy» để không nhầm hai trạng thái (WL-09).
  damaged: "#7c3aed",
  hover: "#3b82f6",
  highlight: "#06b6d4",
  dim: "#e8edf3",
} as const;

/** Màu theo độ đầy: xám = trống / không dữ liệu, xanh < 70 %, vàng < 100 %, đỏ >= 100 %. */
export function fillColor(occ: NodeOccupancy | undefined): string {
  const fill = occ?.fill;
  if (fill == null || fill <= 0) return BIN_COLORS.empty;
  if (fill < 0.7) return BIN_COLORS.low;
  if (fill < 1) return BIN_COLORS.mid;
  return BIN_COLORS.full;
}

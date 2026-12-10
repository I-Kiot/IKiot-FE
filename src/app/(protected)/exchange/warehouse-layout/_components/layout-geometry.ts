import type { RackSpec, StorageNodeDto } from "@/types/warehouse-layout";

/**
 * Màu hai chiều của mặt bằng và của vật trên sàn, dùng chung cho 2D, 3D và nhãn ô nhập:
 * rộng = trục ngang (X, `width`), dài = trục dọc (Y trên 2D / Z trên 3D, cột `depth`).
 */
export const EDGE_COLORS = { width: "#ec4899", length: "#14b8a6" } as const;

/**
 * Quy ước: (posX, posY) là góc trên-trái của hình chữ nhật CHƯA xoay (mét, theo mặt bằng);
 * `rotation` là độ, quay theo chiều kim đồng hồ quanh TÂM hình chữ nhật.
 */
export interface Point {
  x: number;
  y: number;
}

export interface OrientedRect {
  cx: number;
  cy: number;
  w: number;
  d: number;
  /** Độ. */
  rotation: number;
}

/** Node gốc = hiện trên mặt bằng; LEVEL / BIN đi theo khung kệ nên không vẽ riêng. */
export function isRootNode(node: StorageNodeDto): boolean {
  return node.type !== "LEVEL" && node.type !== "BIN";
}

/** Kích thước một kệ từ spec (rộng theo khoang, dài theo số mặt). */
export function rackSize(spec: RackSpec): { width: number; depth: number } {
  return { width: spec.bays * spec.bayWidth, depth: spec.depth * spec.sides };
}

/** Kích thước node trên mặt bằng; kệ có `rackSpec` thì lấy từ spec. */
export function nodeSize(node: Pick<StorageNodeDto, "type" | "width" | "depth" | "rackSpec">): {
  width: number;
  depth: number;
} {
  if (node.type === "RACK" && node.rackSpec) return rackSize(node.rackSpec);
  return { width: node.width, depth: node.depth };
}

/** Hình chữ nhật có hướng của một node gốc. */
export function nodeRect(node: StorageNodeDto): OrientedRect {
  const { width, depth } = nodeSize(node);
  return {
    cx: node.posX + width / 2,
    cy: node.posY + depth / 2,
    w: width,
    d: depth,
    rotation: node.rotation ?? 0,
  };
}

/** Chuẩn hoá góc về [0, 360). */
export function normalizeAngle(deg: number): number {
  const a = deg % 360;
  return a < 0 ? a + 360 : a;
}

/** Xoay một điểm quanh tâm (độ, chiều kim đồng hồ trên màn hình có trục y hướng xuống). */
export function rotatePoint(p: Point, center: Point, deg: number): Point {
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = p.x - center.x;
  const dy = p.y - center.y;
  return { x: center.x + dx * cos - dy * sin, y: center.y + dx * sin + dy * cos };
}

/** Bốn đỉnh sau khi xoay. */
export function rectCorners(r: OrientedRect): Point[] {
  const c = { x: r.cx, y: r.cy };
  const hw = r.w / 2;
  const hd = r.d / 2;
  return [
    { x: r.cx - hw, y: r.cy - hd },
    { x: r.cx + hw, y: r.cy - hd },
    { x: r.cx + hw, y: r.cy + hd },
    { x: r.cx - hw, y: r.cy + hd },
  ].map((p) => rotatePoint(p, c, r.rotation));
}

/** Khung bao thẳng trục (AABB) của hình chữ nhật xoay. */
export function boundingBox(r: OrientedRect): { minX: number; minY: number; maxX: number; maxY: number } {
  const pts = rectCorners(r);
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

const EPS = 1e-6;

/** Hai hình chữ nhật xoay có chồng lấn không (SAT); chỉ chạm cạnh thì không tính. */
export function rectsOverlap(a: OrientedRect, b: OrientedRect): boolean {
  const ca = rectCorners(a);
  const cb = rectCorners(b);
  // Mỗi hình chữ nhật có hai trục cạnh độc lập.
  const axes: Point[] = [];
  for (const pts of [ca, cb]) {
    for (let i = 0; i < 2; i++) {
      const e = { x: pts[i + 1].x - pts[i].x, y: pts[i + 1].y - pts[i].y };
      axes.push({ x: -e.y, y: e.x });
    }
  }
  for (const axis of axes) {
    const len = Math.hypot(axis.x, axis.y) || 1;
    const proj = (pts: Point[]) => {
      const v = pts.map((p) => (p.x * axis.x + p.y * axis.y) / len);
      return { min: Math.min(...v), max: Math.max(...v) };
    };
    const pa = proj(ca);
    const pb = proj(cb);
    if (pa.max <= pb.min + EPS || pb.max <= pa.min + EPS) return false;
  }
  return true;
}

/** Hình chữ nhật xoay có nằm trọn trong sàn (0..floorW, 0..floorD) không. */
export function isInsideFloor(r: OrientedRect, floorW: number, floorD: number): boolean {
  const b = boundingBox(r);
  return b.minX >= -EPS && b.minY >= -EPS && b.maxX <= floorW + EPS && b.maxY <= floorD + EPS;
}

/** Làm tròn về bội gần nhất của `step` (step <= 0 thì giữ nguyên), bỏ sai số số thực. */
export function snap(value: number, step: number): number {
  if (!(step > 0)) return value;
  return Math.round(Math.round(value / step) * step * 1e6) / 1e6;
}

/** Làm tròn mét tới 1 mm cho hiển thị / lưu. */
export function roundMeters(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** Id các node gốc đang vi phạm: chồng lấn node khác hoặc ra ngoài sàn. */
export function findViolations(nodes: StorageNodeDto[], floorW: number, floorD: number): Set<string> {
  // AREA là vùng chứa nên cho phép kệ nằm trong; các loại còn lại không được chồng nhau.
  const items = nodes
    .filter(isRootNode)
    .map((n) => ({ id: n.id, type: n.type, rect: nodeRect(n) }));
  const bad = new Set<string>();
  for (const it of items) {
    if (!isInsideFloor(it.rect, floorW, floorD)) bad.add(it.id);
  }
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (items[i].type === "AREA" || items[j].type === "AREA") continue;
      if (rectsOverlap(items[i].rect, items[j].rect)) {
        bad.add(items[i].id);
        bad.add(items[j].id);
      }
    }
  }
  return bad;
}

/*
 * Luật không gian, bản FE của `IKiot-BE/src/modules/warehouse-layouts/layout-space.ts`: dùng để báo ngay khi
 * đang nhập và khoá nút lưu. BE vẫn chặn thật; hai bên phải giữ cùng luật.
 */

/** Một vật trên sàn đang xét: hình chữ nhật có hướng + chiều cao (null là không khai báo). */
export interface SpaceItem {
  id: string;
  code: string;
  type: StorageNodeDto["type"];
  rect: OrientedRect;
  height: number | null;
}

export type SpaceConflict =
  | { reason: "OVERLAP"; code: string; withCode: string }
  | { reason: "OUTSIDE_FLOOR"; code: string }
  | { reason: "TOO_TALL"; code: string; height: number; maxHeight: number }
  | { reason: "TOO_BIG"; code: string; width: number; depth: number; maxWidth: number; maxDepth: number };

type Floor = { width: number; depth: number; height: number };

/** Node gốc thành vật trên sàn; `patch` đè vị trí / kích thước / chiều cao định đổi. */
export function spaceItemOf(
  node: StorageNodeDto,
  patch: Partial<Pick<StorageNodeDto, "posX" | "posY" | "rotation" | "width" | "depth">> & { height?: number | null } = {},
): SpaceItem {
  const size = nodeSize(node);
  const width = patch.width ?? size.width;
  const depth = patch.depth ?? size.depth;
  const posX = patch.posX ?? node.posX;
  const posY = patch.posY ?? node.posY;
  const height = patch.height !== undefined ? patch.height : (node.height ?? null);
  return {
    id: node.id,
    code: node.code,
    type: node.type,
    rect: { cx: posX + width / 2, cy: posY + depth / 2, w: width, d: depth, rotation: patch.rotation ?? node.rotation ?? 0 },
    height: height != null && height > 0 ? height : null,
  };
}

/**
 * Lỗi đầu tiên của các vật đang đổi, xét trên sàn sau khi đổi. Chỉ vật đang đổi bị xét: hai vật cũ đã chồng
 * nhau từ trước không chặn thao tác khác. AREA là vùng chứa nên được bao lên vật khác.
 */
export function firstSpaceConflict(changed: SpaceItem[], nodes: StorageNodeDto[], floor: Floor | null): SpaceConflict | null {
  const changedIds = new Set(changed.map((c) => c.id));
  const world = [...nodes.filter((n) => isRootNode(n) && !changedIds.has(n.id)).map((n) => spaceItemOf(n)), ...changed];
  for (const it of changed) {
    if (floor) {
      if (it.height != null && it.height > floor.height + EPS) {
        return { reason: "TOO_TALL", code: it.code, height: it.height, maxHeight: floor.height };
      }
      if (!isInsideFloor(it.rect, floor.width, floor.depth)) return { reason: "OUTSIDE_FLOOR", code: it.code };
    }
    for (const o of world) {
      if (o.id === it.id || o.type === "AREA" || it.type === "AREA") continue;
      if (rectsOverlap(it.rect, o.rect)) return { reason: "OVERLAP", code: it.code, withCode: o.code };
    }
  }
  return null;
}

/**
 * Kích thước có vừa mặt bằng không, bỏ qua vị trí: không cao hơn trần, và rộng x dài đặt lọt sàn theo một
 * trong hai chiều xoay. Đây là luật khi sửa kích thước / thông số kệ: đè lên vật khác hay lòi ra ngoài ở chỗ
 * đang đứng vẫn được lưu, người dùng phải tự kéo ra chỗ trống rồi mới lưu được sắp xếp.
 */
export function sizeConflict(
  item: { code: string; width: number; depth: number; height: number | null },
  floor: Floor | null,
): SpaceConflict | null {
  if (!floor) return null;
  if (item.height != null && item.height > floor.height + EPS) {
    return { reason: "TOO_TALL", code: item.code, height: item.height, maxHeight: floor.height };
  }
  const fits = (w: number, d: number) => w <= floor.width + EPS && d <= floor.depth + EPS;
  if (!fits(item.width, item.depth) && !fits(item.depth, item.width)) {
    return {
      reason: "TOO_BIG",
      code: item.code,
      width: item.width,
      depth: item.depth,
      maxWidth: floor.width,
      maxDepth: floor.depth,
    };
  }
  return null;
}

/** Lỗi đầu tiên của cả sàn (mọi vật, không chỉ vật vừa dời): luật khi lưu sắp xếp. */
export function firstLayoutConflict(nodes: StorageNodeDto[], floor: Floor | null, patched: SpaceItem[] = []): SpaceConflict | null {
  const patchedIds = new Set(patched.map((p) => p.id));
  const world = [...nodes.filter((n) => isRootNode(n) && !patchedIds.has(n.id)).map((n) => spaceItemOf(n)), ...patched];
  if (floor) {
    for (const it of world) {
      if (it.height != null && it.height > floor.height + EPS) {
        return { reason: "TOO_TALL", code: it.code, height: it.height, maxHeight: floor.height };
      }
      if (!isInsideFloor(it.rect, floor.width, floor.depth)) return { reason: "OUTSIDE_FLOOR", code: it.code };
    }
  }
  for (let i = 0; i < world.length; i++) {
    for (let j = i + 1; j < world.length; j++) {
      const a = world[i];
      const b = world[j];
      if (a.type === "AREA" || b.type === "AREA") continue;
      if (rectsOverlap(a.rect, b.rect)) return { reason: "OVERLAP", code: a.code, withCode: b.code };
    }
  }
  return null;
}

export function spaceConflictText(c: SpaceConflict): string {
  switch (c.reason) {
    case "OVERLAP":
      return `${c.code} đè lên ${c.withCode}`;
    case "OUTSIDE_FLOOR":
      return `${c.code} nằm ra ngoài mặt sàn`;
    case "TOO_TALL":
      return `${c.code} cao ${roundMeters(c.height)} m, vượt chiều cao mặt bằng ${roundMeters(c.maxHeight)} m`;
    case "TOO_BIG":
      return `${c.code} ${roundMeters(c.width)} x ${roundMeters(c.depth)} m không lọt mặt bằng ${roundMeters(c.maxWidth)} x ${roundMeters(c.maxDepth)} m`;
  }
}

/** Mã các vật bị cắt khi đổi mặt bằng: trước còn vừa, sau không vừa (ra ngoài sàn hoặc cao hơn trần). */
export function cutByResize(nodes: StorageNodeDto[], before: Floor | null, after: Floor): string[] {
  const fits = (it: SpaceItem, f: Floor) =>
    isInsideFloor(it.rect, f.width, f.depth) && (it.height == null || it.height <= f.height + EPS);
  return nodes
    .filter(isRootNode)
    .map((n) => spaceItemOf(n))
    .filter((it) => (before ? fits(it, before) : true) && !fits(it, after))
    .map((it) => it.code);
}

/** Tổng chiều cao kệ khi đổi chiều cao tầng `levelIndex` (1-based); tầng trên dịch lên theo nên không đè nhau. */
export function restackedHeight(levelHeights: number[], levelIndex: number, height: number): number {
  return roundMeters(levelHeights.reduce((sum, h, i) => sum + (i === levelIndex - 1 ? height : h), 0));
}

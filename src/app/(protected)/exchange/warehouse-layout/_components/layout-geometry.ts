import type { RackSpec, StorageNodeDto } from "@/types/warehouse-layout";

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

/** Kích thước một kệ từ spec (ngang theo khoang, sâu theo số mặt). */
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

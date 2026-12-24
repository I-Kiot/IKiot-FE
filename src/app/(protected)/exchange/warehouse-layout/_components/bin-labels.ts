import { STOCK_HOLDING_TYPES } from "@/types/warehouse-layout";
import type { StorageNodeDto } from "@/types/warehouse-layout";
import type { QrLabel } from "@/lib/labels/print-qr-labels";

/** Các ô chứa hàng nằm dưới `rootId` (gồm chính nó nếu là ô / khu chứa hàng), sắp theo mã. */
export function holdingNodesUnder(nodes: StorageNodeDto[], rootId: string): StorageNodeDto[] {
  const children = new Map<string, StorageNodeDto[]>();
  for (const n of nodes) {
    if (!n.parentId) continue;
    const list = children.get(n.parentId) ?? [];
    list.push(n);
    children.set(n.parentId, list);
  }
  const out: StorageNodeDto[] = [];
  const walk = (id: string) => {
    const node = nodes.find((n) => n.id === id);
    if (node && STOCK_HOLDING_TYPES.includes(node.type)) out.push(node);
    for (const c of children.get(id) ?? []) walk(c.id);
  };
  walk(rootId);
  return out.sort((a, b) => a.code.localeCompare(b.code, "vi", { numeric: true }));
}

/** Mọi ô chứa hàng của sơ đồ. */
export function allHoldingNodes(nodes: StorageNodeDto[]): StorageNodeDto[] {
  return nodes
    .filter((n) => STOCK_HOLDING_TYPES.includes(n.type))
    .sort((a, b) => a.code.localeCompare(b.code, "vi", { numeric: true }));
}

/** Ô dùng được khi chính nó và toàn bộ kệ / khu cha đều đang hoạt động. */
export function isNodeActive(nodes: StorageNodeDto[], node: StorageNodeDto): boolean {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const seen = new Set<string>();
  let current: StorageNodeDto | undefined = node;
  while (current && !seen.has(current.id)) {
    if (current.status !== "ACTIVE") return false;
    seen.add(current.id);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return true;
}

/** Nhãn QR cho các ô: mã ô làm QR + chữ, dòng phụ là tên kho. */
export function toBinLabels(bins: StorageNodeDto[], locationName: string | null): QrLabel[] {
  return bins.map((b) => {
    const parts: string[] = [];
    if (b.name) parts.push(b.name);
    else if (b.levelIndex != null) parts.push(`Tầng ${b.levelIndex}`, ...(b.bayIndex != null ? [`Khoang ${b.bayIndex}`] : []));
    return { code: b.code, title: parts.join(" · ") || null, subtitle: locationName };
  });
}

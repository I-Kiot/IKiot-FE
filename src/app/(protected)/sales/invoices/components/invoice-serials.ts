import type { InvoiceLineSerial } from "@/types/invoice";

export interface SerialGroup {
  /** Tên và SKU món bên trong combo; null với dòng hàng thường (serial thuộc chính dòng đó). */
  label: string | null;
  codes: string[];
}

function componentLabel(serial: InvoiceLineSerial): string | null {
  const { productName, sku } = serial;
  if (productName && sku) return `${productName} (${sku})`;
  return productName ?? sku;
}

/**
 * Gom serial của một dòng hoá đơn theo món. Combo luôn ghi tên món con, kể cả khi chỉ một món có serial,
 * để người đọc biết serial này của món nào trong bộ.
 */
export function serialGroups(serials: readonly InvoiceLineSerial[] | undefined): SerialGroup[] {
  const groups = new Map<string, SerialGroup>();
  for (const serial of serials ?? []) {
    const label = serial.component ? componentLabel(serial) : null;
    const key = `${serial.component ? "c" : "l"}:${serial.sku ?? ""}`;
    const group = groups.get(key) ?? { label, codes: [] };
    group.codes.push(serial.serialCode);
    groups.set(key, group);
  }
  return [...groups.values()];
}

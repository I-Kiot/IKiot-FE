import type { InvoiceLineSerial } from "@/types/invoice";

export interface SerialGroup {
  /** SKU món bên trong combo; null khi cả dòng chỉ có một SKU (dòng hàng thường). */
  label: string | null;
  codes: string[];
}

/** Gom serial của một dòng hoá đơn theo SKU; combo nhiều món thì mỗi món một nhóm. */
export function serialGroups(serials: readonly InvoiceLineSerial[]): SerialGroup[] {
  const bySku = new Map<string, string[]>();
  for (const serial of serials) {
    const key = serial.sku ?? "";
    bySku.set(key, [...(bySku.get(key) ?? []), serial.serialCode]);
  }
  const single = bySku.size === 1;
  return [...bySku].map(([sku, codes]) => ({ label: single || !sku ? null : sku, codes }));
}

import { parseLocationKey } from "@/lib/location-key";

export const LAYOUT_LIST_HREF = "/exchange/warehouse-layout";

/** URL màn chi tiết sơ đồ của nơi đang chọn ở thanh bên; null khi đang ở "Tổng". */
export function layoutDetailHref(locationKey: string | null | undefined): string | null {
  const parsed = parseLocationKey(locationKey);
  if (!parsed) return null;
  const type = parsed.locationType === "BRANCH" ? "branch" : "warehouse";
  return `${LAYOUT_LIST_HREF}/${parsed.locationId}?type=${type}`;
}

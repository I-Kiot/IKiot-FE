import type { StorageNodeType } from "@/types/warehouse-layout";

/** Tên loại vị trí hiển thị cho người dùng. */
export const NODE_TYPE_LABELS: Record<StorageNodeType, string> = {
  AREA: "Khu vực",
  AISLE: "Lối đi",
  RACK: "Kệ",
  LEVEL: "Tầng kệ",
  BIN: "Ô",
  FLOOR_ZONE: "Khu sàn",
  DISPLAY_ZONE: "Khu trưng bày",
};

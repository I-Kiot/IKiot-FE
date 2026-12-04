"use client"

// Tên nơi đang chọn ở ô chọn nơi trên thanh bên, để ghép vào tiêu đề màn ("Đơn hàng - Chi nhánh Cầu Giấy").

import { useEffect, useState } from "react"
import { branchApi } from "@/lib/api/branch"
import { warehouseApi } from "@/lib/api/warehouse"
import { getCachedUser } from "@/lib/auth"
import { parseLocationKey } from "@/lib/location-key"
import { useAuthStore } from "@/store/auth-store"

/** Nhãn của mục "toàn chuỗi", trùng với ô chọn nơi. */
export const ALL_LOCATIONS_LABEL = "Tổng"

// Tên theo id, dùng chung cho mọi màn; xoá khi chi nhánh / kho được sửa.
let namesById: Map<string, string> | null = null
let loading: Promise<Map<string, string>> | null = null

if (typeof window !== "undefined") {
  window.addEventListener("branches-updated", () => {
    namesById = null
    loading = null
  })
}

function loadNames(locationKey: string): Promise<Map<string, string>> {
  if (namesById) return Promise.resolve(namesById)
  if (loading) return loading
  const user = getCachedUser()
  const parsed = parseLocationKey(locationKey)
  const toMap = (rows: { id: string; name: string }[]) =>
    new Map(rows.map((row) => [row.id, row.name]))

  // Chủ shop đọc cả danh sách; nhân viên chỉ đọc được nơi mình được gán.
  const request: Promise<Map<string, string>> =
    user?.role === "TENANT_OWNER"
      ? Promise.all([
          branchApi.getList({ limit: 100 }).catch(() => ({ data: [] })),
          warehouseApi.getList({ limit: 100 }).catch(() => ({ data: [] })),
        ]).then(([branches, warehouses]) =>
          toMap([...(branches.data ?? []), ...(warehouses.data ?? [])]),
        )
      : parsed?.locationType === "BRANCH"
        ? branchApi.getById(parsed.locationId).then((b) => toMap([b]))
        : parsed?.locationType === "WAREHOUSE"
          ? warehouseApi.getById(parsed.locationId).then((w) => toMap([w]))
          : Promise.resolve(new Map<string, string>())

  loading = request
    .then((map) => {
      namesById = map
      return map
    })
    .catch(() => {
      loading = null
      return new Map<string, string>()
    })
  return loading
}

/**
 * Nhãn nơi đang xem cho tiêu đề màn.
 * `branchOnly`: màn chỉ lọc được theo chi nhánh (đơn hàng, khách, khuyến mãi...) - chọn kho thì dữ liệu là toàn chuỗi,
 * nên tiêu đề ghi "Tổng" chứ không ghi tên kho.
 */
export function useLocationLabel(options?: { branchOnly?: boolean }): string {
  const locationKey = useAuthStore((state) => state.locationKey)
  const parsed = parseLocationKey(locationKey)
  const [names, setNames] = useState<Map<string, string> | null>(namesById)

  useEffect(() => {
    if (!parsed) return
    let cancelled = false
    void loadNames(locationKey).then((map) => {
      if (!cancelled) setNames(map)
    })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locationKey])

  if (!parsed) return ALL_LOCATIONS_LABEL
  if (options?.branchOnly && parsed.locationType !== "BRANCH") return ALL_LOCATIONS_LABEL
  return (
    names?.get(parsed.locationId) ??
    (parsed.locationType === "BRANCH" ? "Chi nhánh" : "Kho")
  )
}

import client from '@/lib/api/client'

export type MovementPool = 'SELLABLE' | 'DAMAGED'
export type MovementGroupBy = 'ITEM' | 'ITEM_LOCATION'

export interface InventoryMovementParams {
  /** Bỏ trống = chế độ "Tồn tại ngày" (chỉ có cột tồn cuối). */
  fromDate?: string
  toDate?: string
  branchId?: string
  warehouseId?: string
  groupBy?: MovementGroupBy
  pool?: MovementPool
  search?: string
  categoryId?: string
  onlyMoving?: boolean
  page?: number
  limit?: number
}

export interface QtyValue {
  quantity: number
  value: number
}

export interface MovementSide extends QtyValue {
  /** Số liệu theo từng cột (khoá như `supplier`, `sale`...). */
  columns: Record<string, QtyValue>
}

/** Số liệu một dòng; chế độ "Tồn tại ngày" chỉ có `closing`. */
export interface MovementFigures {
  opening?: QtyValue
  inbound?: MovementSide
  outbound?: MovementSide
  closing: QtyValue
}

export interface InventoryMovementRow extends MovementFigures {
  productItemId: string
  sku: string | null
  productCode: string
  productName: string
  locationId?: string | null
  locationName?: string | null
  locationType?: string | null
}

export interface InventoryMovementReport {
  data: InventoryMovementRow[]
  pagination: { total: number; page: number; limit: number; totalPages: number }
  totals: MovementFigures
  period: { mode: 'PERIOD' | 'AT_DATE'; fromDate: string | null; toDate: string; pool: MovementPool; groupBy: string }
  ledgerStartsAt: string | null
  ledgerIncomplete: boolean
  inTransit: (QtyValue & { items: (QtyValue & { productItemId: string; sku: string | null; productName: string })[] }) | null
}

/** Nhãn cột nhập / xuất (khớp file Excel do server dựng). */
export const MOVEMENT_COLUMN_LABELS: Record<string, string> = {
  supplier: 'Nhập NCC',
  workshop: 'Nhập xưởng',
  transferIn: 'Chuyển đến',
  customerReturn: 'Khách trả / huỷ xuất',
  adjustSurplus: 'Kiểm kê thừa / tồn đầu',
  defect: 'Hàng lỗi xưởng',
  returnDamaged: 'Khách trả hỏng',
  markedDamaged: 'Chuyển từ hàng tốt',
  other: 'Khác',
  sale: 'Bán',
  transferOut: 'Chuyển đi',
  adjustShortage: 'Kiểm kê thiếu',
  toDamaged: 'Chuyển sang hàng hỏng',
  repaired: 'Sửa xong',
  writeOff: 'Huỷ / thanh lý',
}

export const movementColumnLabel = (key: string): string => MOVEMENT_COLUMN_LABELS[key] ?? key

export const inventoryMovementApi = {
  getReport: async (params: InventoryMovementParams): Promise<InventoryMovementReport> => {
    const res = await client.get<InventoryMovementReport & { success: boolean }>('/stats/inventory-movement', { params })
    return res.data
  },
  /** File .xlsx cùng bộ lọc, không phân trang. */
  exportReport: async (params: Omit<InventoryMovementParams, 'page' | 'limit'>): Promise<Blob> => {
    const res = await client.get<Blob>('/stats/export/inventory-movement', { params, responseType: 'blob' })
    return res.data
  },
}

import client from '@/lib/api/client'

export type DebtKind = 'CUSTOMER' | 'SUPPLIER'

export interface DebtReportParams {
  fromDate?: string
  toDate?: string
  /** Chỉ dùng cho báo cáo khách; người gắn chi nhánh bị BE khoá về chi nhánh của mình. */
  branchId?: string
  search?: string
  onlyActive?: boolean
  page?: number
  limit?: number
}

/** Bốn số nợ (đồng, số nguyên); `decrease` là số dương. */
export interface DebtFigures {
  opening: number
  increase: number
  decrease: number
  closing: number
}

export interface DebtRow extends DebtFigures {
  customerId?: string
  supplierId?: string
  code: string | null
  name: string
  phone: string | null
}

export interface DebtReport {
  data: DebtRow[]
  pagination: { total: number; page: number; limit: number; totalPages: number }
  totals: DebtFigures
  period: { fromDate: string; toDate: string }
}

export const debtReportApi = {
  getReport: async (kind: DebtKind, params: DebtReportParams): Promise<DebtReport> => {
    const path = kind === 'CUSTOMER' ? '/stats/customer-debts' : '/stats/supplier-debts'
    const res = await client.get<DebtReport & { success: boolean }>(path, { params })
    return res.data
  },
  /** File .xlsx cùng bộ lọc, không phân trang. */
  exportReport: async (kind: DebtKind, params: Omit<DebtReportParams, 'page' | 'limit'>): Promise<Blob> => {
    const res = await client.get<Blob>('/stats/export/debts', { params: { ...params, kind }, responseType: 'blob' })
    return res.data
  },
}

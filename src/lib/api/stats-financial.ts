import client from '@/lib/api/client'

/** Báo cáo tài chính nhiều kỳ (`GET /stats/financial-statement`). */

export type FinancialGranularity = 'MONTH' | 'QUARTER' | 'YEAR'

export interface FinancialStatementParams {
  granularity: FinancialGranularity
  /** Số cột; BE mặc định 6 tháng / 4 quý / 3 năm. */
  periods?: number
  /** Kỳ cuối (cột phải nhất): `2026-12`, `2026-Q4`, `2026`. Bỏ trống = kỳ hiện tại. */
  endPeriod?: string
  /** Người gắn chi nhánh bị BE khoá về chi nhánh của mình. */
  branchId?: string
}

export interface FinancialPeriod {
  key: string
  /** `T12/2026`, `Q4/2026`, `2026`. */
  label: string
  fromDate: string
  toDate: string
}

/** ITEM khoản thường, TOTAL dòng cộng (=), MEMO dòng "trong đó", BALANCE số dư cuối kỳ. */
export type StatementLineKind = 'ITEM' | 'TOTAL' | 'MEMO' | 'BALANCE'

export interface StatementLine {
  code: string
  label: string
  kind: StatementLineKind
  /** Mỗi kỳ một số, cùng thứ tự `periods`. Dương = tiền vào / doanh thu, âm = chi phí / nợ; null = không áp dụng. */
  values: (number | null)[]
}

export interface StatementSection {
  code: 'INCOME' | 'CASH' | 'DEBT'
  title: string
  basis: string
  lines: StatementLine[]
}

export interface FinancialStatement {
  granularity: FinancialGranularity
  periods: FinancialPeriod[]
  sections: StatementSection[]
}

export const financialStatementApi = {
  get: async (params: FinancialStatementParams): Promise<FinancialStatement> => {
    const res = await client.get<{ success: boolean; data: FinancialStatement }>('/stats/financial-statement', {
      params,
    })
    return res.data.data
  },
}

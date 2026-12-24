// [Query – báo cáo tài chính nhiều kỳ của trang Báo cáo tổng hợp]
'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  financialStatementApi,
  type FinancialGranularity,
  type FinancialStatement,
} from '@/lib/api/stats-financial'

export const GRANULARITY_OPTIONS: { value: FinancialGranularity; label: string }[] = [
  { value: 'MONTH', label: 'Theo tháng' },
  { value: 'QUARTER', label: 'Theo quý' },
  { value: 'YEAR', label: 'Theo năm' },
]

/** Số cột cho chọn; số đầu tiên là mặc định (khớp mặc định của BE). */
export const PERIOD_COUNT_OPTIONS: Record<FinancialGranularity, number[]> = {
  MONTH: [6, 3, 12],
  QUARTER: [4, 8],
  YEAR: [3, 5],
}

/** Bao nhiêu kỳ gần nhất cho chọn làm "kỳ cuối". */
const END_PERIOD_CHOICES: Record<FinancialGranularity, number> = { MONTH: 24, QUARTER: 12, YEAR: 5 }

export interface PeriodChoice {
  key: string
  label: string
}

/** Các kỳ gần nhất, mới trước cũ sau, tính theo ngày giờ Việt Nam. */
export function recentPeriods(granularity: FinancialGranularity, today: string): PeriodChoice[] {
  const year = Number(today.slice(0, 4))
  const month = Number(today.slice(5, 7))
  const count = END_PERIOD_CHOICES[granularity]
  return Array.from({ length: count }, (_, i) => {
    if (granularity === 'YEAR') return { key: String(year - i), label: `Năm ${year - i}` }
    if (granularity === 'QUARTER') {
      const index = year * 4 + Math.ceil(month / 3) - 1 - i
      const y = Math.floor(index / 4)
      const q = (index % 4) + 1
      return { key: `${y}-Q${q}`, label: `Quý ${q}/${y}` }
    }
    const index = year * 12 + month - 1 - i
    const y = Math.floor(index / 12)
    const m = (index % 12) + 1
    return { key: `${y}-${String(m).padStart(2, '0')}`, label: `Tháng ${m}/${y}` }
  })
}

function todayLocal(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' })
}

/** Bộ lọc riêng của báo cáo tài chính (kỳ, số cột, kỳ cuối) và số liệu theo nơi đang xem của trang. */
export function useFinancialStatement(branchId: string | undefined) {
  const [granularity, setGranularityState] = useState<FinancialGranularity>('MONTH')
  const [periodCount, setPeriodCount] = useState<number>(PERIOD_COUNT_OPTIONS.MONTH[0])
  const [endPeriod, setEndPeriod] = useState<string>('')
  const [data, setData] = useState<FinancialStatement | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [reloadTick, setReloadTick] = useState(0)

  const endChoices = useMemo(() => recentPeriods(granularity, todayLocal()), [granularity])
  const effectiveEnd = endPeriod || endChoices[0].key

  /** Đổi kiểu kỳ thì số cột và kỳ cuối về mặc định của kiểu đó. */
  const setGranularity = (next: FinancialGranularity) => {
    setGranularityState(next)
    setPeriodCount(PERIOD_COUNT_OPTIONS[next][0])
    setEndPeriod('')
  }

  // Chỉ bộ lọc đã gửi mới quyết định "đang tải": tải lại vì bấm làm mới thì giữ bảng cũ, không nháy.
  const paramsKey = `${granularity}|${periodCount}|${effectiveEnd}|${branchId ?? ''}`
  const loadedKey = useRef<string | null>(null)

  useEffect(() => {
    let cancelled = false
    if (loadedKey.current !== paramsKey) setIsLoading(true)
    financialStatementApi
      .get({ granularity, periods: periodCount, endPeriod: effectiveEnd, branchId })
      .then((result) => {
        if (cancelled) return
        loadedKey.current = paramsKey
        setData(result)
      })
      .catch(() => {
        if (!cancelled) toast.error('Không tải được báo cáo tài chính')
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [granularity, periodCount, effectiveEnd, branchId, paramsKey, reloadTick])

  return {
    granularity,
    setGranularity,
    periodCount,
    setPeriodCount,
    endPeriod: effectiveEnd,
    setEndPeriod,
    endChoices,
    data,
    isLoading,
    refetch: () => setReloadTick((n) => n + 1),
  }
}

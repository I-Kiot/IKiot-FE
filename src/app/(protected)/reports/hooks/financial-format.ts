// Định dạng ô số của báo cáo tài chính: luôn có dấu như bảng CafeF.

import { formatNumber } from '@/lib/stats-format'
import type { StatementLineKind } from '@/lib/api/stats-financial'

/** `+1.090.000`, `-590.000`, `0`; không áp dụng thì `—`. Dấu trừ ASCII để dán sang Excel vẫn là số âm. */
export function formatSignedAmount(value: number | null): string {
  if (value === null) return '—'
  if (value === 0) return '0'
  return `${value > 0 ? '+' : '-'}${formatNumber(Math.abs(value))}`
}

/** Dương xanh, âm đỏ, 0 và ô không áp dụng nhạt; dòng "trong đó" chỉ để tham khảo nên không tô màu. */
export function signedAmountClass(value: number | null, kind: StatementLineKind): string {
  if (value === null || value === 0 || kind === 'MEMO') return 'text-muted-foreground'
  return value > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V']

export const romanOf = (index: number): string => ROMAN[index] ?? String(index + 1)

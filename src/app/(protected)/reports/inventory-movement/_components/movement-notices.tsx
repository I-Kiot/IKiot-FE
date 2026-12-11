// Cảnh báo sổ kho chưa đầy đủ và khối hàng đang chuyển.
import { Info, Truck } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { formatNumber, formatVND } from '@/lib/stats-format'
import type { InventoryMovementReport } from '@/lib/api/stats-inventory-movement'

/** Nhắc khi kỳ xem bắt đầu trước ngày sổ kho ghi đầy đủ. */
export function LedgerNotice({ report }: { report: InventoryMovementReport }) {
  if (!report.ledgerIncomplete) return null
  const since = report.ledgerStartsAt
    ? new Date(report.ledgerStartsAt).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
    : null
  return (
    <p
      role="status"
      className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200"
    >
      <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <span>
        Sổ kho {since ? `đầy đủ từ ngày ${since}` : 'chưa đầy đủ'}; số liệu trước thời điểm này có thể thiếu hoặc lệch.
      </span>
    </p>
  )
}

/** Hàng đã xuất khỏi kho gửi nhưng chưa tới kho nhận. */
export function InTransitBlock({ report }: { report: InventoryMovementReport }) {
  const { inTransit } = report
  if (!inTransit || inTransit.items.length === 0) return null
  return (
    <Card className="space-y-2 p-4">
      <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
        <Truck className="size-4" aria-hidden />
        Hàng đang chuyển: {formatNumber(inTransit.quantity)} sản phẩm, giá trị {formatVND(inTransit.value)}
      </div>
      <p className="text-xs text-muted-foreground">Chưa tính vào tồn của kho nào cho tới khi kho nhận xác nhận.</p>
      <ul className="grid gap-1 text-sm sm:grid-cols-2">
        {inTransit.items.map((item) => (
          <li key={item.productItemId} className="flex justify-between gap-3">
            <span className="truncate">
              {item.sku ? `${item.sku} - ` : ''}
              {item.productName}
            </span>
            <span className="shrink-0 tabular-nums text-muted-foreground">
              {formatNumber(item.quantity)} / {formatVND(item.value)}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

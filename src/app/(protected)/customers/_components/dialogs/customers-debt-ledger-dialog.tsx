// [Dialog – Sổ công nợ một khách hàng]
'use client'

import { useCallback, useEffect, useState } from 'react'
import { BookOpen, Loader2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { HistoryPager } from '@/components/history/history-pager'
import { historyPersonLabel } from '@/components/history/history-person'
import { useHistoryPage } from '@/components/history/use-history-page'
import { useLiveTick } from '@/hooks/use-live-refresh'
import { CHANGE_RESOURCES } from '@/types/change-feed'
import { formatVND } from '@/lib/stats-format'
import { cn } from '@/lib/utils'
import { formatVietnamDateTime, getVietnamDateString } from '@/app/(protected)/staffs/shared/vietnam-datetime'
import { customerApi } from '@/lib/api/customer'
import type { Customer, CustomerDebtEntry, CustomerDebtEntryType, CustomerDebtOrder } from '@/types/customer'

const PAGE_SIZE = 10
const LIVE_RESOURCES = [CHANGE_RESOURCES.CUSTOMERS, CHANGE_RESOURCES.ORDERS] as const

const ENTRY_TYPE_LABELS: Record<CustomerDebtEntryType, string> = {
  OPENING: 'Số dư đầu',
  CHARGE: 'Ghi nợ khi giao',
  PAYMENT: 'Thu nợ',
  RETURN: 'Trả hàng giảm nợ',
  ADJUST: 'Điều chỉnh',
}

const formatDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '-'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  customer: Customer | null
}

export function CustomersDebtLedgerDialog({ open, onOpenChange, customer }: Props) {
  const [entryType, setEntryType] = useState<CustomerDebtEntryType | 'ALL'>('ALL')
  const [debt, setDebt] = useState<number | null>(null)
  const [orders, setOrders] = useState<CustomerDebtOrder[] | null>(null)
  const [ordersError, setOrdersError] = useState(false)
  const customerId = customer?.id
  const today = getVietnamDateString()
  const tick = useLiveTick({ resources: LIVE_RESOURCES, enabled: open && !!customerId })

  const fetchPage = useCallback(
    async (page: number) => {
      const res = await customerApi.getDebtEntries(customerId as string, {
        entryType: entryType === 'ALL' ? undefined : entryType,
        page,
        limit: PAGE_SIZE,
      })
      setDebt(res.customer.outstandingDebt)
      return res
    },
    // `tick` đổi khi có thay đổi realtime thì tải lại trang.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [customerId, entryType, tick],
  )

  const { rows, pagination, loading, error, setPage } = useHistoryPage<CustomerDebtEntry>(
    fetchPage,
    open && !!customerId,
    `${customerId}:${entryType}`,
  )

  // Đơn còn nợ: tải lại mỗi lần mở hoặc có thay đổi realtime.
  useEffect(() => {
    if (!open || !customerId) return
    let cancelled = false
    customerApi
      .getDebtOrders(customerId)
      .then((res) => {
        if (cancelled) return
        setOrders(res)
        setOrdersError(false)
      })
      .catch(() => {
        if (!cancelled) setOrdersError(true)
      })
    return () => {
      cancelled = true
    }
  }, [open, customerId, tick])

  if (!customer) return null
  const currentDebt = debt ?? customer.outstandingDebt ?? 0

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BookOpen className="size-5 text-primary" />
            Sổ công nợ - {customer.name}
          </DialogTitle>
          <DialogDescription>
            Mỗi lần công nợ đổi là một dòng ghi thêm, không sửa được. Mới nhất ở trên.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm">
          <div>
            <span className="text-muted-foreground">Công nợ hiện tại: </span>
            <Badge
              variant={currentDebt > 0 ? 'destructive' : 'secondary'}
              className="tabular-nums text-sm font-bold"
            >
              {formatVND(currentDebt)}
            </Badge>
          </div>
          {(customer.creditLimit ?? 0) > 0 && (
            <div>
              <span className="text-muted-foreground">Hạn mức: </span>
              <span className="tabular-nums font-medium">{formatVND(customer.creditLimit ?? 0)}</span>
            </div>
          )}
        </div>

        <Tabs defaultValue="orders">
          <TabsList>
            <TabsTrigger value="orders" className="cursor-pointer">
              Đơn còn nợ
              {orders && (
                <Badge variant="secondary" className="ml-1.5 text-xs">
                  {orders.length}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="history" className="cursor-pointer">
              Lịch sử
            </TabsTrigger>
          </TabsList>

          <TabsContent value="orders">
            <div className="max-h-[50vh] overflow-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mã đơn</TableHead>
                    <TableHead>Ngày giao</TableHead>
                    <TableHead>Hạn trả</TableHead>
                    <TableHead className="text-right">Tuổi nợ</TableHead>
                    <TableHead className="text-right">Ghi nợ</TableHead>
                    <TableHead className="text-right">Đã thu</TableHead>
                    <TableHead className="text-right">Trả hàng</TableHead>
                    <TableHead className="text-right">Còn nợ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ordersError ? (
                    <TableRow>
                      <TableCell colSpan={8} className="h-24 text-center text-destructive">
                        Không tải được danh sách đơn còn nợ.
                      </TableCell>
                    </TableRow>
                  ) : !orders ? (
                    <TableRow>
                      <TableCell colSpan={8} className="h-24 text-center text-muted-foreground">
                        <Loader2 className="mx-auto size-4 animate-spin" />
                      </TableCell>
                    </TableRow>
                  ) : orders.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="h-24 text-center text-muted-foreground">
                        Không có đơn nào còn nợ.
                      </TableCell>
                    </TableRow>
                  ) : (
                    orders.map((o) => {
                      const overdue = !!o.debtDueDate && o.debtDueDate.slice(0, 10) < today
                      return (
                        <TableRow key={o.orderId}>
                          <TableCell className="font-mono text-xs">{o.code}</TableCell>
                          <TableCell className="whitespace-nowrap text-xs">{formatDate(o.deliveredAt)}</TableCell>
                          <TableCell
                            className={cn('whitespace-nowrap text-xs', overdue && 'font-medium text-destructive')}
                          >
                            {formatDate(o.debtDueDate)}
                            {overdue && ' (quá hạn)'}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{o.ageDays} ngày</TableCell>
                          <TableCell className="text-right tabular-nums">{formatVND(o.debtAmount)}</TableCell>
                          <TableCell className="text-right tabular-nums">{formatVND(o.debtPaid)}</TableCell>
                          <TableCell className="text-right tabular-nums">{formatVND(o.debtReturned)}</TableCell>
                          <TableCell className="text-right font-medium tabular-nums text-destructive">
                            {formatVND(o.debtOutstanding)}
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          <TabsContent value="history" className="space-y-3">
            <div className="flex justify-end">
              <Select value={entryType} onValueChange={(v) => setEntryType(v as CustomerDebtEntryType | 'ALL')}>
                <SelectTrigger className="w-48" aria-label="Lọc theo loại">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Tất cả loại</SelectItem>
                  {(Object.keys(ENTRY_TYPE_LABELS) as CustomerDebtEntryType[]).map((t) => (
                    <SelectItem key={t} value={t}>
                      {ENTRY_TYPE_LABELS[t]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="max-h-[45vh] overflow-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Thời gian</TableHead>
                    <TableHead>Loại</TableHead>
                    <TableHead className="text-right">Số tiền</TableHead>
                    <TableHead className="text-right">Dư sau</TableHead>
                    <TableHead>Đơn</TableHead>
                    <TableHead>Ghi chú</TableHead>
                    <TableHead>Người làm</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading && rows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                        <Loader2 className="mx-auto size-4 animate-spin" />
                      </TableCell>
                    </TableRow>
                  ) : error ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-24 text-center text-destructive">
                        Không tải được sổ công nợ.
                      </TableCell>
                    </TableRow>
                  ) : rows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                        Chưa có dòng nào.
                      </TableCell>
                    </TableRow>
                  ) : (
                    rows.map((entry, i) => (
                      <TableRow key={`${entry.createdAt}-${i}`}>
                        <TableCell className="whitespace-nowrap text-xs">
                          {formatVietnamDateTime(entry.createdAt)}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{ENTRY_TYPE_LABELS[entry.entryType] ?? entry.entryType}</Badge>
                        </TableCell>
                        <TableCell
                          className={cn(
                            'text-right font-medium tabular-nums',
                            entry.amount < 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-orange-600 dark:text-orange-400',
                          )}
                        >
                          {entry.amount > 0 ? '+' : ''}
                          {formatVND(entry.amount)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{formatVND(entry.balanceAfter)}</TableCell>
                        <TableCell className="font-mono text-xs">{entry.referenceCode ?? '-'}</TableCell>
                        <TableCell className="max-w-48 truncate text-xs" title={entry.note ?? undefined}>
                          {entry.note ?? '-'}
                        </TableCell>
                        <TableCell className="text-xs">{historyPersonLabel(entry.createdBy)}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
            <HistoryPager pagination={pagination} disabled={loading} onPageChange={setPage} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}

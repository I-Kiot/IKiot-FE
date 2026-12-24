// Bảng công nợ theo kỳ: nợ đầu kỳ, tăng, giảm, nợ cuối kỳ và dòng tổng.
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatVND } from '@/lib/stats-format'
import type { DebtFigures, DebtKind, DebtReport } from '@/lib/api/stats-debts'

const num = 'text-right tabular-nums whitespace-nowrap'

function Figures({ row }: { row: DebtFigures }) {
  return (
    <>
      <TableCell className={num}>{formatVND(row.opening)}</TableCell>
      <TableCell className={num}>{formatVND(row.increase)}</TableCell>
      <TableCell className={num}>{formatVND(row.decrease)}</TableCell>
      <TableCell className={`${num} font-medium`}>{formatVND(row.closing)}</TableCell>
    </>
  )
}

export function DebtTable({ kind, report }: { kind: DebtKind; report: DebtReport }) {
  const isCustomer = kind === 'CUSTOMER'
  const lead = isCustomer ? 3 : 2
  return (
    <Table>
      <TableHeader>
        <TableRow>
          {isCustomer && <TableHead>Mã khách</TableHead>}
          <TableHead>{isCustomer ? 'Tên khách hàng' : 'Nhà cung cấp'}</TableHead>
          <TableHead>SĐT</TableHead>
          <TableHead className="text-right">Nợ đầu kỳ</TableHead>
          <TableHead className="text-right">Tăng</TableHead>
          <TableHead className="text-right">Giảm</TableHead>
          <TableHead className="text-right">Nợ cuối kỳ</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {report.data.length === 0 && (
          <TableRow>
            <TableCell colSpan={lead + 4} className="py-8 text-center text-muted-foreground">
              Không có dữ liệu trong kỳ này.
            </TableCell>
          </TableRow>
        )}
        {report.data.map((row) => (
          <TableRow key={row.customerId ?? row.supplierId ?? row.name}>
            {isCustomer && <TableCell className="whitespace-nowrap">{row.code ?? '-'}</TableCell>}
            {/* TODO: tab khách mở sổ nợ khách khi trang / dialog sổ nợ khách có. */}
            <TableCell>{row.name}</TableCell>
            <TableCell className="whitespace-nowrap">{row.phone ?? '-'}</TableCell>
            <Figures row={row} />
          </TableRow>
        ))}
        {report.data.length > 0 && (
          <TableRow className="bg-muted/50 font-semibold">
            <TableCell colSpan={lead}>Tổng (toàn bộ kết quả lọc)</TableCell>
            <Figures row={report.totals} />
          </TableRow>
        )}
      </TableBody>
    </Table>
  )
}

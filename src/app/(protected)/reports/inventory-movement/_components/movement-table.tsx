// Bảng Nhập - Xuất - Tồn với tiêu đề hai tầng; cột nhập / xuất lấy theo khoá có trong dòng tổng.
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatNumber, formatVND } from '@/lib/stats-format'
import { movementColumnLabel, type InventoryMovementReport, type MovementFigures } from '@/lib/api/stats-inventory-movement'

const num = 'text-right tabular-nums whitespace-nowrap'

function FigureCells({ row, inCols, outCols, atDate }: { row: MovementFigures; inCols: string[]; outCols: string[]; atDate: boolean }) {
  return (
    <>
      {!atDate && (
        <>
          <TableCell className={num}>{formatNumber(row.opening?.quantity ?? 0)}</TableCell>
          <TableCell className={num}>{formatVND(row.opening?.value ?? 0)}</TableCell>
          {inCols.map((key) => (
            <TableCell key={`in-${key}`} className={num}>
              {formatNumber(row.inbound?.columns[key]?.quantity ?? 0)}
            </TableCell>
          ))}
          <TableCell className={`${num} font-medium`}>{formatNumber(row.inbound?.quantity ?? 0)}</TableCell>
          <TableCell className={num}>{formatVND(row.inbound?.value ?? 0)}</TableCell>
          {outCols.map((key) => (
            <TableCell key={`out-${key}`} className={num}>
              {formatNumber(row.outbound?.columns[key]?.quantity ?? 0)}
            </TableCell>
          ))}
          <TableCell className={`${num} font-medium`}>{formatNumber(row.outbound?.quantity ?? 0)}</TableCell>
          <TableCell className={num}>{formatVND(row.outbound?.value ?? 0)}</TableCell>
        </>
      )}
      <TableCell className={`${num} font-medium`}>{formatNumber(row.closing.quantity)}</TableCell>
      <TableCell className={num}>{formatVND(row.closing.value)}</TableCell>
    </>
  )
}

export function MovementTable({ report }: { report: InventoryMovementReport }) {
  const { period, totals, data } = report
  const atDate = period.mode === 'AT_DATE'
  const byLocation = period.groupBy === 'ITEM_LOCATION'
  const inCols = Object.keys(totals.inbound?.columns ?? {})
  const outCols = Object.keys(totals.outbound?.columns ?? {})
  const lead = byLocation ? 3 : 2
  const head = 'text-center border-l'

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead rowSpan={2} colSpan={lead} className="align-bottom">
            Hàng hoá
          </TableHead>
          {!atDate && (
            <>
              <TableHead colSpan={2} className={head}>
                Đầu kỳ
              </TableHead>
              <TableHead colSpan={inCols.length + 2} className={head}>
                Nhập trong kỳ
              </TableHead>
              <TableHead colSpan={outCols.length + 2} className={head}>
                Xuất trong kỳ
              </TableHead>
            </>
          )}
          <TableHead colSpan={2} className={head}>
            {atDate ? 'Tồn tại ngày' : 'Cuối kỳ'}
          </TableHead>
        </TableRow>
        <TableRow>
          {!atDate && (
            <>
              <TableHead className={`${num} border-l`}>SL</TableHead>
              <TableHead className={num}>Giá trị</TableHead>
              {inCols.map((key, i) => (
                <TableHead key={key} className={`${num} ${i === 0 ? 'border-l' : ''}`}>
                  {movementColumnLabel(key)}
                </TableHead>
              ))}
              <TableHead className={`${num} ${inCols.length === 0 ? 'border-l' : ''}`}>Tổng nhập</TableHead>
              <TableHead className={num}>Giá trị nhập</TableHead>
              {outCols.map((key, i) => (
                <TableHead key={key} className={`${num} ${i === 0 ? 'border-l' : ''}`}>
                  {movementColumnLabel(key)}
                </TableHead>
              ))}
              <TableHead className={`${num} ${outCols.length === 0 ? 'border-l' : ''}`}>Tổng xuất</TableHead>
              <TableHead className={num}>Giá trị xuất</TableHead>
            </>
          )}
          <TableHead className={`${num} border-l`}>SL</TableHead>
          <TableHead className={num}>Giá trị</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {data.length === 0 && (
          <TableRow>
            <TableCell colSpan={99} className="py-8 text-center text-muted-foreground">
              Không có hàng nào khớp bộ lọc.
            </TableCell>
          </TableRow>
        )}
        {data.map((row) => (
          <TableRow key={`${row.productItemId}-${row.locationId ?? ''}`}>
            <TableCell className="whitespace-nowrap font-mono text-xs">{row.sku ?? row.productCode}</TableCell>
            <TableCell className="min-w-48">{row.productName}</TableCell>
            {byLocation && <TableCell className="whitespace-nowrap">{row.locationName ?? '-'}</TableCell>}
            <FigureCells row={row} inCols={inCols} outCols={outCols} atDate={atDate} />
          </TableRow>
        ))}
        {data.length > 0 && (
          <TableRow className="bg-muted/50 font-semibold hover:bg-muted/50">
            <TableCell colSpan={lead}>Tổng cộng</TableCell>
            <FigureCells row={totals} inCols={inCols} outCols={outCols} atDate={atDate} />
          </TableRow>
        )}
      </TableBody>
    </Table>
  )
}

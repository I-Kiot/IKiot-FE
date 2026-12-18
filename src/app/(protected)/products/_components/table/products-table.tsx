'use client'

import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import {
  type ColumnFiltersState,
  type ExpandedState,
  type PaginationState,
  type SortingState,
  type Updater,
  type VisibilityState,
  flexRender,
  getCoreRowModel,
  getExpandedRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { DataTableEmpty } from '@/components/data-table/data-table-empty'
import { DataTableLoading } from '@/components/data-table/data-table-loading'
import { DataTablePagination } from '@/components/data-table/data-table-pagination'
import { cn } from '@/lib/utils'
import { parseLocationKey } from '@/lib/location-key'
import { useAuthStore } from '@/store/auth-store'
import { useProducts } from '../../_context/products-provider'
import { getProductsColumns } from './products-columns'
import { ProductsToolbar } from './products-toolbar'
import { ProductsExpandedPanel } from './products-expanded-panel'
import { clearListSnapshot, offsetInScrollParent, readListSnapshot, saveListSnapshot } from './list-snapshot'

// Từ khoá ngắn hơn thế khớp gần như mọi SKU: không tự mở dòng nào.
const MIN_MATCH_LENGTH = 2
// Khớp một phần với nhiều hàng hơn thế thì từ khoá còn quá rộng: để người dùng gõ tiếp.
const MAX_AUTO_EXPAND = 5

/**
 * Các dòng trên trang tự mở khi tìm theo SKU / mã hàng.
 * Có dòng trùng khớp hoàn toàn thì chỉ mở những dòng đó; không có thì mở các dòng khớp một phần, tối đa MAX_AUTO_EXPAND.
 */
function skuMatchedIds(
  rows: { id: string; name: string }[],
  index: Map<string, string>,
  names: Map<string, string>,
  term: string,
): string[] {
  if (term.length < MIN_MATCH_LENGTH) return []
  const exact: string[] = []
  const partial: string[] = []
  for (const { id, name } of rows) {
    const codes = index.get(id) ?? ''
    if (codes.split(' ').includes(term)) exact.push(id)
    else if (codes.includes(term) || variantNameOnlyMatch(name, names.get(id), term)) partial.push(id)
  }
  if (exact.length > 0) return exact
  return partial.length <= MAX_AUTO_EXPAND ? partial : []
}

/**
 * Tên phiên bản khớp mà tên hàng hoá thì không. Phiên bản thường mang tên hàng hoá,
 * nên tìm theo tên hàng hoá không tính là khớp phiên bản (không tự mở cả trang).
 */
function variantNameOnlyMatch(productName: string, variantNames: string | undefined, term: string): boolean {
  return !!variantNames?.includes(term) && !productName.toLowerCase().includes(term)
}

export function ProductsTable() {
  const { screen, products, isLoading, setSelectedIds, selectionVersion, brands, categories, skuSearchIndex, variantNameIndex } =
    useProducts()
  const locationKey = useAuthStore((state) => state.locationKey)
  const isLocationScoped = parseLocationKey(locationKey) !== null
  const columns = useMemo(
    () =>
      getProductsColumns(brands, categories, isLocationScoped && screen.showChainStock).filter(
        (column) => screen.showStock || column.id !== 'stock',
      ),
    [brands, categories, isLocationScoped, screen.showStock, screen.showChainStock],
  )

  // Quay lại từ trang chi tiết một SKU: dựng bảng đúng như lúc bấm (trang, lọc, dòng đang mở, vị trí cuộn).
  const [snapshot] = useState(() => readListSnapshot(screen.path))
  useEffect(() => clearListSnapshot(screen.path), [screen.path])

  const [sorting, setSorting] = useState<SortingState>(
    () => snapshot?.sorting ?? [{ id: 'status', desc: false }],
  )
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>(() => snapshot?.columnFilters ?? [])
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({})
  const [rowSelection, setRowSelection] = useState({})
  const [globalFilter, setGlobalFilter] = useState(() => snapshot?.globalFilter ?? '')
  const [expanded, setExpanded] = useState<ExpandedState>(() => snapshot?.expanded ?? {})
  // Tự điều khiển trang: tự reset của TanStack đưa về trang 1 khi danh sách nạp xong, làm mất trang đã lưu.
  const [pagination, setPagination] = useState<PaginationState>(() => ({
    pageIndex: snapshot?.pageIndex ?? 0,
    pageSize: snapshot?.pageSize ?? 10,
  }))
  // Từ khoá đã ngừng gõ: mở dòng và nạp chi tiết theo nó, không theo từng phím.
  const [matchTerm, setMatchTerm] = useState(() => (snapshot?.globalFilter ?? '').trim().toLowerCase())
  // Từ khoá khôi phục khi quay lại: không cuộn tới SKU khớp, vị trí cũ được ưu tiên. Gõ từ khoá khác thì hết.
  const [restoredTerm, setRestoredTerm] = useState<string | null>(() =>
    snapshot ? snapshot.globalFilter.trim().toLowerCase() : null,
  )

  useEffect(() => {
    const timer = setTimeout(() => {
      const next = globalFilter.trim().toLowerCase()
      setMatchTerm(next)
      setRestoredTerm((current) => (current === next ? current : null))
    }, 400)
    return () => clearTimeout(timer)
  }, [globalFilter])

  // Đổi lọc / sắp xếp thì về trang 1, như hành vi mặc định đã tắt.
  const resetPage = () => setPagination((prev) => (prev.pageIndex === 0 ? prev : { ...prev, pageIndex: 0 }))
  const changeFilter = <T,>(setter: (value: Updater<T>) => void) => (value: Updater<T>) => {
    setter(value)
    resetPage()
  }

  const table = useReactTable({
    data: products,
    columns,
    getRowId: (row) => row.id,
    autoResetPageIndex: false,
    onPaginationChange: setPagination,
    onSortingChange: changeFilter<SortingState>(setSorting),
    onColumnFiltersChange: changeFilter<ColumnFiltersState>(setColumnFilters),
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    onGlobalFilterChange: changeFilter<string>(setGlobalFilter),
    onExpandedChange: setExpanded,
    // Khớp tên hàng hoá, SKU / mã hàng (skuSearchIndex) và tên phiên bản (variantNameIndex).
    globalFilterFn: (row, _columnId, filterValue) => {
      const term = String(filterValue ?? '').trim().toLowerCase()
      if (!term) return true
      if (row.original.name.toLowerCase().includes(term)) return true
      return (
        (skuSearchIndex.get(row.original.id) ?? '').includes(term) ||
        (variantNameIndex.get(row.original.id) ?? '').includes(term)
      )
    },
    state: {
      sorting,
      columnFilters,
      columnVisibility,
      rowSelection,
      globalFilter,
      expanded,
      pagination,
    },
  })

  // Trang đã lưu vượt quá số trang hiện có (hàng hoá bị xoá ở nơi khác): về trang cuối.
  const pageCount = table.getPageCount()
  useEffect(() => {
    if (pageCount > 0 && pagination.pageIndex >= pageCount) {
      setPagination((prev) => ({ ...prev, pageIndex: pageCount - 1 }))
    }
  }, [pageCount, pagination.pageIndex])

  function rememberPosition(productId: string, itemId: string, element: HTMLElement) {
    saveListSnapshot(screen.path, {
      expanded: expanded === true ? {} : expanded,
      pageIndex: pagination.pageIndex,
      pageSize: pagination.pageSize,
      globalFilter,
      sorting,
      columnFilters,
      productId,
      itemId,
      offsetTop: offsetInScrollParent(element),
    })
  }

  useEffect(() => {
    const ids = table.getFilteredSelectedRowModel().rows.map((r) => r.original.id)
    setSelectedIds(ids)
  }, [rowSelection, table, setSelectedIds])

  useEffect(() => {
    if (selectionVersion > 0) setRowSelection({})
  }, [selectionVersion])

  const rows = table.getRowModel().rows
  // Chuỗi id ổn định: mở dòng làm đổi mảng rows nhưng không đổi chuỗi này, nên không lặp vô hạn.
  const pageIds = rows.map((row) => row.original.id).join(',')
  const autoIds = useMemo(() => {
    const nameOf = new Map(products.map((product) => [product.id, product.name]))
    const pageRows = (pageIds ? pageIds.split(',') : []).map((id) => ({ id, name: nameOf.get(id) ?? '' }))
    return skuMatchedIds(pageRows, skuSearchIndex, variantNameIndex, matchTerm)
  }, [pageIds, products, skuSearchIndex, variantNameIndex, matchTerm])
  const highlightTerm = matchTerm.length >= MIN_MATCH_LENGTH ? matchTerm : ''
  // Chỉ đóng những dòng chính lần tìm trước đã tự mở; dòng người dùng tự mở giữ nguyên.
  const autoExpandedRef = useRef<string[]>([])

  useEffect(() => {
    const previous = autoExpandedRef.current
    autoExpandedRef.current = autoIds
    if (previous.length === 0 && autoIds.length === 0) return
    setExpanded((prev) => {
      if (prev === true) return prev
      const next = { ...prev }
      for (const id of previous) delete next[id]
      for (const id of autoIds) next[id] = true
      return next
    })
  }, [autoIds])

  const columnCount = table.getVisibleLeafColumns().length
  // Skeleton chỉ khi chưa có dữ liệu nào; lúc thêm/sửa/xoá (cũng bật isLoading) vẫn giữ các dòng cũ.
  const showLoading = isLoading && products.length === 0

  return (
    <div className="space-y-4">
      <ProductsToolbar table={table} />

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead key={header.id}>
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {showLoading && <DataTableLoading columnCount={columnCount} />}
            {!showLoading && rows.length === 0 && <DataTableEmpty columnCount={columnCount} />}
            {!showLoading &&
              rows.map((row, index) => (
                <Fragment key={row.id}>
                  <TableRow
                    data-state={row.getIsSelected() ? 'selected' : undefined}
                    onClick={() => row.toggleExpanded()}
                    className={cn(
                      'cursor-pointer',
                      index === rows.length - 1 && 'border-b-0',
                      row.getIsExpanded() &&
                        'bg-primary/15 shadow-[inset_0_1px_0_hsl(var(--primary)/0.7),inset_1px_0_0_hsl(var(--primary)/0.7),inset_-1px_0_0_hsl(var(--primary)/0.7)]',
                    )}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <TableCell
                        key={cell.id}
                        onClick={
                          cell.column.id === 'select' ? (e) => e.stopPropagation() : undefined
                        }
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    ))}
                  </TableRow>
                  <TableRow
                    className={cn(
                      'hover:bg-transparent transition-colors duration-300 border-transparent',
                      row.getIsExpanded() &&
                        'shadow-[inset_0_-1px_0_hsl(var(--primary)/0.7),inset_1px_0_0_hsl(var(--primary)/0.7),inset_-1px_0_0_hsl(var(--primary)/0.7)]',
                    )}
                  >
                    <TableCell colSpan={row.getVisibleCells().length} className="p-0">
                      <div
                        className={cn(
                          'sticky left-0 w-[100cqw] grid transition-[grid-template-rows] duration-300 ease-in-out',
                          row.getIsExpanded() ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
                        )}
                      >
                        <div className="overflow-hidden">
                          <ProductsExpandedPanel
                            product={row.original}
                            isExpanded={row.getIsExpanded()}
                            isLastRow={index === rows.length - 1}
                            highlightTerm={highlightTerm}
                            scrollToMatch={row.id === autoIds[0] && matchTerm !== restoredTerm}
                            restoreTo={
                              snapshot && row.id === snapshot.productId
                                ? { itemId: snapshot.itemId, offsetTop: snapshot.offsetTop }
                                : undefined
                            }
                            onOpenDetail={(itemId, element) => rememberPosition(row.id, itemId, element)}
                          />
                        </div>
                      </div>
                    </TableCell>
                  </TableRow>
                </Fragment>
              ))}
          </TableBody>
        </Table>
      </div>

      <DataTablePagination
        page={table.getState().pagination.pageIndex + 1}
        pageCount={table.getPageCount()}
        pageSize={table.getState().pagination.pageSize}
        total={table.getFilteredRowModel().rows.length}
        unit={screen.noun}
        onPageChange={(page) => table.setPageIndex(page - 1)}
        onPageSizeChange={(pageSize) => {
          table.setPageSize(pageSize)
          table.setPageIndex(0)
        }}
      />
    </div>
  )
}

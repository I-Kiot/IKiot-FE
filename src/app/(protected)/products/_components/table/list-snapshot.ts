import type { ColumnFiltersState, SortingState } from '@tanstack/react-table'

/**
 * Trạng thái bảng Hàng hóa / Combo lúc bấm vào chi tiết một SKU, để quay lại thấy đúng chỗ cũ.
 * Lưu theo `screen.path` nên hai màn không đè lên nhau; đọc một lần rồi xoá.
 */
export type ListSnapshot = {
  expanded: Record<string, boolean>
  pageIndex: number
  pageSize: number
  globalFilter: string
  sorting: SortingState
  columnFilters: ColumnFiltersState
  /** Hàng hoá và phiên bản vừa mở: khi quay lại, cuộn sao cho phiên bản này nằm đúng chỗ cũ. */
  productId: string
  itemId: string
  /** Khoảng cách từ mép trên vùng cuộn tới phiên bản lúc bấm. */
  offsetTop: number
  savedAt: number
}

// Quá lâu thì người dùng đã sang việc khác: mở màn danh sách lại từ đầu.
const MAX_AGE_MS = 30 * 60 * 1000

const keyOf = (path: string) => `product-list-snapshot:${path}`

export function saveListSnapshot(path: string, snapshot: Omit<ListSnapshot, 'savedAt'>) {
  try {
    sessionStorage.setItem(keyOf(path), JSON.stringify({ ...snapshot, savedAt: Date.now() }))
  } catch {
    // Hết chỗ hoặc bị chặn: quay lại chỉ mất vị trí, không lỗi.
  }
}

export function readListSnapshot(path: string): ListSnapshot | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(keyOf(path))
    if (!raw) return null
    const snapshot = JSON.parse(raw) as ListSnapshot
    return Date.now() - snapshot.savedAt <= MAX_AGE_MS ? snapshot : null
  } catch {
    return null
  }
}

export function clearListSnapshot(path: string) {
  try {
    sessionStorage.removeItem(keyOf(path))
  } catch {
    // bỏ qua
  }
}

/**
 * Vùng cuộn của trang: khung nội dung của layout (`data-scroll-root`), không phải cả cửa sổ.
 * Không dò theo `overflow`: khung bảng là `overflow-x-auto`, mà CSS tính chiều dọc của nó thành `auto` luôn,
 * nên dò sẽ dừng ở khung bảng (không cuộn dọc) và vị trí lưu / khôi phục đều sai.
 */
export function scrollParentOf(element: HTMLElement): HTMLElement {
  return (
    element.closest<HTMLElement>('[data-scroll-root]') ?? (document.scrollingElement as HTMLElement)
  )
}

/** Mép trên của vùng cuộn trên màn hình; cả trang cuộn thì là 0. */
function viewportTopOf(parent: HTMLElement): number {
  return parent === document.scrollingElement ? 0 : parent.getBoundingClientRect().top
}

/** Khoảng cách từ mép trên vùng cuộn tới phần tử. */
export function offsetInScrollParent(element: HTMLElement): number {
  return element.getBoundingClientRect().top - viewportTopOf(scrollParentOf(element))
}

/**
 * Cuộn sao cho phần tử nằm cách mép trên vùng cuộn `offsetTop`.
 * Các dòng phía trên còn đang nạp chi tiết sẽ đẩy nó xuống, nên chỉnh lại liên tục trong `durationMs`,
 * và dừng ngay khi người dùng tự cuộn. Trả về hàm huỷ.
 */
export function anchorElement(element: HTMLElement, offsetTop: number, durationMs = 1500): () => void {
  const parent = scrollParentOf(element)
  const align = () => {
    const delta = offsetInScrollParent(element) - offsetTop
    if (Math.abs(delta) > 1) parent.scrollTop += delta
  }
  align()
  const timer = setInterval(align, 100)
  const stopTimer = setTimeout(stop, durationMs)
  const target: HTMLElement | Window = parent === document.scrollingElement ? window : parent
  const userEvents = ['wheel', 'touchstart', 'keydown', 'mousedown'] as const
  function stop() {
    clearInterval(timer)
    clearTimeout(stopTimer)
    for (const type of userEvents) target.removeEventListener(type, stop)
  }
  for (const type of userEvents) target.addEventListener(type, stop, { passive: true })
  return stop
}

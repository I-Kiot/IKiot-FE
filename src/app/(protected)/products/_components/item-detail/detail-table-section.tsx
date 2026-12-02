"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ChevronDown } from "lucide-react";
import { HistoryPager } from "@/components/history/history-pager";
import {
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { HistoryPagination } from "@/types/history";

/*
 * Mọi bảng của màn chi tiết phiên bản cao đúng "tiêu đề cột + 5 dòng", dù có 0, 3 hay 50 dòng:
 * nhiều hơn thì cuộn trong khung, ít hơn thì khung vẫn giữ nguyên, nên trang không co giãn
 * mỗi lần đổi trang / đổi bộ lọc. Mỗi dòng cao bằng dòng có nút thao tác (h-9).
 */

/** Chiều cao một dòng dữ liệu; dùng cho mọi `TableRow` trong các bảng này. */
export const DETAIL_ROW = "h-9";

/** Tiêu đề khối + phần phụ bên phải (tổng, bộ lọc...). */
export function DetailBlock({
  title,
  aside,
  children,
}: {
  title: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col">
      <div className="mb-1.5 flex min-h-7 flex-wrap items-center gap-2">
        <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground/70">
          {title}
        </div>
        {aside && <div className="ml-auto">{aside}</div>}
      </div>
      {children}
    </div>
  );
}

// 2rem tiêu đề cột + 5 × 2.25rem dòng + viền.
const FIVE_ROWS = "h-[13.4rem]";
// Khung ngoài cuộn thay cho khung bọc sẵn của <Table>, để tiêu đề cột dính được.
const UNWRAP_TABLE = "[&>[data-slot=table-container]]:overflow-visible";

/**
 * Khung cao đúng 5 dòng, KHÔNG cuộn: cho bảng có phân trang 5 dòng/trang (đơn hàng, lịch sử giá),
 * nên không bao giờ hiện thanh cuộn dọc. Rộng quá thì vẫn cuộn ngang như mọi bảng.
 */
export function FixedTableFrame({ children }: { children: ReactNode }) {
  return (
    <div
      className={cn(
        FIVE_ROWS,
        "overflow-x-auto overflow-y-hidden rounded-lg border",
        UNWRAP_TABLE,
      )}
    >
      {children}
    </div>
  );
}

/**
 * Bảng cuộn được (tồn kho, thuộc tính): tiêu đề cột đứng yên, chỉ phần dòng cuộn; thanh cuộn chỉ
 * hiện khi nhiều hơn 5 dòng. Tiêu đề và thân là hai <table> `table-fixed` cùng `columns` để cột
 * thẳng hàng; cả hai giữ chỗ thanh cuộn (`scrollbar-gutter: stable`) nên không lệch khi nó hiện.
 * Còn dòng bên dưới thì đáy mờ dần kèm nhắc "Cuộn xem thêm".
 */
export function ScrollTableFrame({
  columns,
  header,
  children,
}: {
  /** Lớp độ rộng mỗi cột (vd `"w-14"`); chuỗi rỗng = cột chia phần còn lại. */
  columns?: string[];
  /** Một `<TableRow>` các `<TableHead>`; không có thì thân là nội dung tự do (cây combo). */
  header?: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [moreBelow, setMoreBelow] = useState(false);

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setMoreBelow(el.scrollTop + el.clientHeight < el.scrollHeight - 2);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, [measure]);

  // Đổi số dòng (thêm / xoá thuộc tính) đổi chiều cao bảng bên trong: ResizeObserver ở trên đã bắt.

  const colgroup = columns && (
    <colgroup>
      {columns.map((width, index) => (
        <col key={index} className={width} />
      ))}
    </colgroup>
  );
  const gutter = "[scrollbar-gutter:stable]";

  return (
    <div className="relative overflow-hidden rounded-lg border">
      {header && (
        <div className={cn("overflow-y-hidden border-b bg-muted", gutter)}>
          <table className="w-full table-fixed text-xs">
            {colgroup}
            <TableHeader className="[&_th]:h-8 [&_tr]:border-0">
              {header}
            </TableHeader>
          </table>
        </div>
      )}
      <div
        ref={ref}
        onScroll={measure}
        className={cn(
          // Chỗ cho 5 dòng; có tiêu đề cột thì cả khung cao bằng các bảng phân trang.
          header ? "h-[11.4rem]" : FIVE_ROWS,
          "overflow-y-auto",
          gutter,
          "[scrollbar-color:var(--border)_transparent] [scrollbar-width:thin]",
        )}
      >
        {header ? (
          <table className="w-full table-fixed text-xs">
            {colgroup}
            <TableBody>{children}</TableBody>
          </table>
        ) : (
          children
        )}
      </div>
      {moreBelow && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex h-10 items-end justify-center bg-gradient-to-t from-background via-background/80 to-transparent pb-1">
          <span className="flex items-center gap-0.5 text-[11px] text-muted-foreground">
            <ChevronDown className="size-3" />
            Cuộn xem thêm
          </span>
        </div>
      )}
    </div>
  );
}

/** Tiêu đề cột dính trên cùng khi cuộn. */
export function StickyTableHeader({ children }: { children: ReactNode }) {
  return (
    <TableHeader className="sticky top-0 z-10 bg-muted [&_th]:h-8">
      {children}
    </TableHeader>
  );
}

/** Bảng có phân trang (đơn hàng, lịch sử giá): khung cố định + thanh trang luôn giữ chỗ. */
export function DetailTableFrame({
  pagination,
  loading,
  onPageChange,
  children,
}: {
  pagination: HistoryPagination | null;
  loading: boolean;
  onPageChange: (page: number) => void;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col">
      <FixedTableFrame>{children}</FixedTableFrame>
      {/* Thanh trang ẩn khi không có dòng; giữ chỗ để khối không co lại. */}
      <div className="min-h-9">
        <HistoryPager
          pagination={pagination}
          disabled={loading}
          onPageChange={onPageChange}
        />
      </div>
    </div>
  );
}

/** Một dòng chiếm hết bảng (đang tải / lỗi / trống), cao bằng 5 dòng để khung không trống nửa trên. */
export function TableMessageRow({
  colSpan,
  children,
  tone = "muted",
}: {
  colSpan: number;
  children: ReactNode;
  tone?: "muted" | "error";
}) {
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell
        colSpan={colSpan}
        className={cn(
          "h-[11rem] text-center text-sm",
          tone === "error" ? "text-destructive" : "text-muted-foreground",
        )}
      >
        {children}
      </TableCell>
    </TableRow>
  );
}

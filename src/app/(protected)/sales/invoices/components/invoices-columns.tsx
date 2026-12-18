import { type ColumnDef } from "@tanstack/react-table";
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ChevronsUpDown,
  Printer,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import type { InvoiceKind, InvoiceLineComponent, InvoiceLineSerial, InvoiceStatus, InvoiceType } from "@/types/invoice";
import { printInvoice } from "./invoice-print";
import { FULFILLMENT_TYPE_LABELS, type FulfillmentType } from "@/types/order-flow";

export type { InvoiceKind };

export interface InvoiceItem {
  productItemId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  /** Tiền giảm của cả dòng (không phải mỗi cái). */
  discountAmount: number;
  /** Thành tiền dòng sau giảm, lấy thẳng từ hoá đơn - không tính lại để khỏi lệch số lẻ. */
  lineTotal: number;
  serials: InvoiceLineSerial[];
  /** Món bên trong combo kèm serial; rỗng với dòng thường. */
  components: InvoiceLineComponent[];
}

export interface Invoice {
  id: string;
  invoiceCode: string;
  tenantId: string;
  branchId: string;
  customerId: string;
  customer: {
    code: string;
    name: string;
    phone: string;
    gender: "MALE" | "FEMALE" | "OTHER";
    address: string;
  };
  status: InvoiceStatus;
  type: InvoiceType;
  /** Null tới khi ISSUED; `invoiceCode` tạm dùng mã đơn đến lúc đó. */
  invoiceNumber: string | null;
  orderId: string;
  orderCode: string;
  /** COUNTER = bán tại quầy (TAKEAWAY); ORDERED = đơn nhận để giao sau. */
  kind: InvoiceKind;
  fulfillmentType: FulfillmentType;
  reason?: string | null;
  userId: string;
  seller: {
    name: string;
    email: string;
    role: string;
  };
  /** Null với đơn chưa thanh toán tại quầy (đặt cọc, thu khi giao). */
  paymentMethod: "CASH" | "BANK_TRANSFER" | "MOMO" | "VNPAY" | "SEPAY" | null;
  grandTotal: number;
  customerPay: number | null;
  change: number | null;
  note: string;
  items: InvoiceItem[];
  discountType?: "ORDER" | "PROMOTION" | null;
  discountValue?: number;
  appliedPromotions?: {
    promotionId: string;
    promoName: string;
    discountAmount: number;
    id?: string;
  }[] | null;
  createdAt: string;
  updatedAt: string;
}

const formatVND = (value: number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(
    value,
  );

export const INVOICE_KIND_LABELS: Record<InvoiceKind, string> = {
  COUNTER: "Bán tại quầy",
  ORDERED: "Đơn hàng đặt",
};

export const STATUS_MAP: Record<
  InvoiceStatus,
  { label: string; variant: "success" | "warning" | "error" | "info" }
> = {
  PENDING: { label: "Chờ xuất", variant: "warning" },
  ISSUED: { label: "Đã xuất", variant: "success" },
  CANCELLED: { label: "Đã hủy", variant: "error" },
};

export const INVOICE_TYPE_LABELS: Record<InvoiceType, string> = {
  SALE: "Bán hàng",
  ADJUSTMENT: "Điều chỉnh",
};

export const PAYMENT_METHOD_MAP: Record<NonNullable<Invoice["paymentMethod"]>, string> = {
  CASH: "Tiền mặt",
  BANK_TRANSFER: "Chuyển khoản",
  MOMO: "Ví MoMo",
  VNPAY: "Ví VNPay",
  SEPAY: "Cổng SePay",
};

function SortableHeader({
  label,
  column,
}: {
  label: string;
  column: {
    getIsSorted: () => false | "asc" | "desc";
    toggleSorting: (desc?: boolean) => void;
  };
}) {
  const sorted = column.getIsSorted();
  return (
    <button
      className="flex items-center gap-1 cursor-pointer hover:text-foreground font-semibold"
      onClick={() => column.toggleSorting(sorted === "asc")}
    >
      {label}
      {sorted === "asc" ? (
        <ChevronUp className="size-3" />
      ) : sorted === "desc" ? (
        <ChevronDown className="size-3" />
      ) : (
        <ChevronsUpDown className="size-3 text-muted-foreground" />
      )}
    </button>
  );
}

export const invoicesColumns: ColumnDef<Invoice>[] = [
  {
    id: "select",
    header: ({ table }) => (
      <div className="flex items-center justify-center px-2">
        <Checkbox
          checked={
            table.getIsAllPageRowsSelected() ||
            (table.getIsSomePageRowsSelected() && "indeterminate")
          }
          onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
          aria-label="Chọn tất cả"
        />
      </div>
    ),
    cell: ({ row }) => (
      <div className="flex items-center justify-center px-2">
        <Checkbox
          checked={row.getIsSelected()}
          onCheckedChange={(value) => row.toggleSelected(!!value)}
          aria-label="Chọn dòng"
        />
      </div>
    ),
    enableSorting: false,
    enableHiding: false,
    size: 50,
  },
  {
    accessorKey: "invoiceCode",
    header: ({ column }) => (
      <SortableHeader label="Mã hóa đơn" column={column} />
    ),
    cell: ({ row }) => {
      const { status, type, invoiceNumber, orderCode } = row.original;
      return (
        <div className="flex flex-col">
          <span className="flex items-center gap-1.5 font-mono text-sm font-semibold text-primary">
            {row.getValue("invoiceCode")}
            {type === "ADJUSTMENT" && <Badge variant="outline">{INVOICE_TYPE_LABELS.ADJUSTMENT}</Badge>}
          </span>
          {/* Đơn gốc; hiện khi hoá đơn đã có số riêng. */}
          {invoiceNumber && status !== "PENDING" && (
            <span className="font-mono text-xs text-muted-foreground">Đơn {orderCode}</span>
          )}
        </div>
      );
    },
  },
  {
    accessorKey: "createdAt",
    header: ({ column }) => (
      <SortableHeader label="Thời gian" column={column} />
    ),
    cell: ({ row }) => {
      const date = new Date(row.getValue("createdAt"));
      return (
        <span className="text-sm text-muted-foreground">
          {date.toLocaleString("vi-VN", {
            hour: "2-digit",
            minute: "2-digit",
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
          })}
        </span>
      );
    },
  },
  {
    accessorKey: "customer.code",
    header: "Mã khách hàng",
    cell: ({ row }) => (
      <span className="font-mono text-xs font-medium bg-muted py-0.5 px-1.5 rounded">
        {row.original.customer.code}
      </span>
    ),
  },
  {
    accessorKey: "customer.name",
    header: "Khách hàng",
    cell: ({ row }) => (
      <div className="flex flex-col">
        <span className="font-medium text-sm text-foreground">
          {row.original.customer.name}
        </span>
        <span className="text-xs text-muted-foreground">
          {row.original.customer.phone}
        </span>
      </div>
    ),
  },
  {
    accessorKey: "seller.name",
    header: "Người bán",
    cell: ({ row }) => (
      <span className="text-sm font-medium">{row.original.seller.name}</span>
    ),
  },
  {
    accessorKey: "grandTotal",
    header: ({ column }) => (
      <SortableHeader label="Tổng tiền hàng" column={column} />
    ),
    cell: ({ row }) => (
      <span className="text-sm font-semibold tabular-nums text-foreground">
        {formatVND(row.getValue("grandTotal"))}
      </span>
    ),
  },
  {
    accessorKey: "customerPay",
    header: "Khách đã trả",
    cell: ({ row }) => (
      <span className="text-sm tabular-nums text-muted-foreground">
        {row.original.customerPay === null ? "-" : formatVND(row.original.customerPay)}
      </span>
    ),
  },
  {
    accessorKey: "fulfillmentType",
    header: "Hình thức giao",
    cell: ({ row }) => (
      <span className="text-sm">
        {FULFILLMENT_TYPE_LABELS[row.original.fulfillmentType] ?? row.original.fulfillmentType}
      </span>
    ),
  },
  {
    accessorKey: "paymentMethod",
    header: "Thanh toán",
    cell: ({ row }) => {
      const method = row.getValue("paymentMethod") as Invoice["paymentMethod"];
      return method ? PAYMENT_METHOD_MAP[method] || "-" : "-";
    },
    filterFn: (row, columnId, value: string) => {
      if (!value || value === "all") return true;
      return row.getValue(columnId) === value;
    },
  },
  {
    accessorKey: "status",
    header: "Trạng thái",
    cell: ({ row }) => {
      const status = row.original.status;
      // Giữ nhánh mặc định: trạng thái mới từ contract không được làm sập cả danh sách.
      const { label, variant } = STATUS_MAP[status] ?? { label: String(status), variant: "info" as const };
      return (
        <Badge variant={variant}>
          {label}
        </Badge>
      );
    },
    filterFn: (row, columnId, value: string) => {
      if (!value || value === "all") return true;
      return row.getValue(columnId) === value;
    },
  },
  {
    id: "actions",
    header: "Thao tác",
    // Chỉ hoá đơn ISSUED mới in được: PENDING chưa có số, CANCELLED đã bị thu hồi.
    cell: ({ row }) =>
      row.original.status === "ISSUED" ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 cursor-pointer gap-1.5"
          onClick={(event) => {
            // Click dòng mở/đóng panel chi tiết; in thì không được kích hoạt việc đó.
            event.stopPropagation();
            if (!printInvoice(row.original)) {
              toast.error("Trình duyệt đang chặn cửa sổ in. Hãy cho phép popup rồi thử lại.");
            }
          }}
        >
          <Printer className="size-4" />
          In hóa đơn
        </Button>
      ) : null,
    enableSorting: false,
    enableHiding: false,
  },
    {
    id: "expand",
    header: "",
    cell: ({ row }) => (
      <ChevronRight
        className={cn(
          "size-5 text-muted-foreground transition-transform duration-200 cursor-pointer p-0.5 rounded-full hover:bg-muted",
          row.getIsExpanded() && "rotate-90 text-primary bg-primary/10",
        )}
      />
    ),
    size: 40,
    enableSorting: false,
    enableHiding: false,
  },
];

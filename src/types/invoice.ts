// Hoá đơn: SALE theo đơn, ADJUSTMENT âm khi trả hàng.
import type { FulfillmentType } from "@/types/order-flow";

export const INVOICE_STATUSES = ["PENDING", "ISSUED", "CANCELLED"] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export type InvoiceType = "SALE" | "ADJUSTMENT";

/** COUNTER = lên đơn tại quầy (`fulfillmentType` TAKEAWAY); ORDERED = đơn nhận trước, giao sau. */
export type InvoiceKind = "COUNTER" | "ORDERED";

export interface InvoiceLineDto {
  id: string;
  orderItemId: string | null;
  description: string;
  quantity: number;
  unitPrice: number;
  vatRate: number;
  /** Thành tiền sau chiết khấu dòng; âm với ADJUSTMENT. */
  amount: number;
  position: number;
  /** Serial chốt theo lúc phát hành; combo ghi kèm SKU món bên trong. Thiếu ở BE cũ. */
  serials?: InvoiceLineSerial[];
  /** Các món bên trong combo, mỗi món kèm serial của nó; rỗng với dòng thường. Thiếu ở BE cũ. */
  components?: InvoiceLineComponent[];
}

export interface InvoiceLineComponent {
  id: string;
  sku: string | null;
  productName: string | null;
  /** Số lượng món theo dòng hoá đơn (âm trên hoá đơn điều chỉnh). */
  quantity: number;
  serials: InvoiceLineSerial[];
}

export interface InvoiceLineSerial {
  serialCode: string;
  serialSource: "GENERATED" | "MANUFACTURER";
  sku: string | null;
  productName: string | null;
  /** True khi serial thuộc một món bên trong combo. Thiếu ở BE cũ. */
  component?: boolean;
  componentId?: string | null;
}

export interface InvoiceDto {
  id: string;
  /** Null cho tới khi ISSUED. */
  invoiceNumber: string | null;
  type: InvoiceType;
  status: InvoiceStatus;
  kind: InvoiceKind;
  originalInvoiceId: string | null;
  reason: string | null;
  subtotal: number;
  vatAmount: number;
  total: number;
  buyerName: string | null;
  issuedAt: string | null;
  createdAt: string;
  updatedAt: string;
  order: {
    id: string;
    code: string;
    status: string;
    fulfillmentType: string;
    paymentMethod: string | null;
    paymentStatus: string;
    customerPay: number | null;
    change: number | null;
    note: string | null;
  };
  branch: { id: string; name: string } | null;
  customer: {
    id: string;
    customerCode: string | null;
    name: string;
    phone: string | null;
    gender: string | null;
    address: string | null;
  };
  seller: { id: string; name: string; phoneNumber: string } | null;
  lines: InvoiceLineDto[];
}

export interface InvoiceQuery {
  page?: number;
  limit?: number;
  status?: InvoiceStatus;
  type?: InvoiceType;
  kind?: InvoiceKind;
  fulfillmentType?: FulfillmentType;
  branchId?: string;
  search?: string;
  fromDate?: string;
  toDate?: string;
}

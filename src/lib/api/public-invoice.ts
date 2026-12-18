import axios from "axios";
import type { InvoiceLineComponent, InvoiceLineSerial, InvoiceType } from "@/types/invoice";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3800";

/** Hoá đơn trên trang xem công khai: chỉ những gì in trên hoá đơn. */
export interface PublicInvoice {
  shop: {
    name: string;
    logoUrl: string | null;
    address: string | null;
    phone: string | null;
  };
  invoice: {
    invoiceNumber: string | null;
    type: InvoiceType;
    reason: string | null;
    issuedAt: string | null;
    subtotal: number;
    vatAmount: number;
    total: number;
    buyerName: string | null;
    buyerAddress: string | null;
    branchName: string | null;
    orderCode: string;
    lines: {
      description: string;
      quantity: number;
      unitPrice: number;
      vatRate: number;
      amount: number;
      discountAmount: number;
      serials: InvoiceLineSerial[];
      components?: InvoiceLineComponent[];
    }[];
  };
}

/**
 * Không dùng `client` chung: nó gắn token đăng nhập và đẩy về trang đăng nhập khi gặp 401, còn khách xem
 * hoá đơn không có tài khoản. Trả `null` khi link sai hoặc hoá đơn không có.
 */
export async function fetchPublicInvoice(
  token: string,
): Promise<PublicInvoice | null> {
  try {
    const res = await axios.get<{ data: PublicInvoice }>(
      `${API_BASE_URL}/public/invoices/${encodeURIComponent(token)}`,
    );
    return res.data.data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 404)
      return null;
    throw error;
  }
}

"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  fetchPublicInvoice,
  type PublicInvoice,
} from "@/lib/api/public-invoice";
import { ComboComponentsAccordion } from "@/app/(protected)/sales/invoices/components/invoice-components";
import { serialGroups } from "@/app/(protected)/sales/invoices/components/invoice-serials";

const formatVND = (value: number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(
    value,
  );

const formatDate = (value: string | null) =>
  value
    ? new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })
    : "-";

type State =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "error" }
  | { status: "ready"; data: PublicInvoice };

/** Trang xem hoá đơn điện tử cho khách, mở bằng link trong email; không cần đăng nhập. */
export default function PublicInvoicePage() {
  const { token } = useParams<{ token: string }>();
  const [state, setState] = React.useState<State>({ status: "loading" });

  React.useEffect(() => {
    let cancelled = false;
    fetchPublicInvoice(token)
      .then((data) => {
        if (!cancelled)
          setState(data ? { status: "ready", data } : { status: "missing" });
      })
      .catch(() => {
        if (!cancelled) setState({ status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (state.status === "loading") {
    return (
      <p className="p-10 text-center text-muted-foreground">
        Đang tải hoá đơn...
      </p>
    );
  }
  if (state.status !== "ready") {
    return (
      <div className="mx-auto max-w-md p-10 text-center">
        <h1 className="text-xl font-semibold">
          {state.status === "missing"
            ? "Không tìm thấy hoá đơn"
            : "Không tải được hoá đơn"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {state.status === "missing"
            ? "Link có thể đã sai hoặc bị cắt ngắn. Hãy mở lại link trong email hoặc liên hệ cửa hàng."
            : "Vui lòng thử lại sau ít phút."}
        </p>
      </div>
    );
  }

  const { shop, invoice } = state.data;
  const adjustment = invoice.type === "ADJUSTMENT";
  const discountTotal = invoice.lines.reduce(
    (sum, line) => sum + line.discountAmount,
    0,
  );

  return (
    <main className="mx-auto my-6 max-w-3xl rounded-lg border bg-background p-6 text-sm print:my-0 print:max-w-none print:border-0 print:p-0">
      <div className="mb-4 flex justify-end print:hidden">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => window.print()}
        >
          <Printer className="mr-2 size-4" />
          In / Lưu PDF
        </Button>
      </div>

      <header className="mb-4 space-y-1 text-center">
        {shop.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={shop.logoUrl}
            alt="Logo"
            className="mx-auto mb-2 max-h-16 max-w-[180px]"
          />
        )}
        <div className="text-base font-bold">{shop.name}</div>
        {shop.address && <div>{shop.address}</div>}
        {shop.phone && <div>ĐT: {shop.phone}</div>}
      </header>

      <h1 className="text-center text-xl font-bold">
        {adjustment ? "HÓA ĐƠN ĐIỀU CHỈNH" : "HÓA ĐƠN BÁN HÀNG"}
      </h1>
      <p className="mb-4 text-center text-muted-foreground">
        Số {invoice.invoiceNumber ?? "-"} · {formatDate(invoice.issuedAt)}
      </p>

      <div className="mb-4 space-y-1">
        <div>
          Khách hàng: <strong>{invoice.buyerName ?? "-"}</strong>
        </div>
        {invoice.buyerAddress && <div>Địa chỉ: {invoice.buyerAddress}</div>}
        <div>Mã đơn hàng: {invoice.orderCode}</div>
        {invoice.branchName && <div>Chi nhánh: {invoice.branchName}</div>}
        {adjustment && invoice.reason && (
          <div>Lý do điều chỉnh: {invoice.reason}</div>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-muted text-left">
              <th className="p-2 text-center">#</th>
              <th className="p-2">Sản phẩm</th>
              <th className="p-2 text-right">SL</th>
              <th className="p-2 text-right">Đơn giá</th>
              <th className="p-2 text-right">Giảm</th>
              <th className="p-2 text-right">Thành tiền</th>
            </tr>
          </thead>
          <tbody>
            {invoice.lines.map((line, index) => (
              <tr key={index} className="border-b align-top">
                <td className="p-2 text-center">{index + 1}</td>
                <td className="p-2">
                  {line.description}
                  <ComboComponentsAccordion components={line.components ?? []} />
                  {(line.components ?? []).length === 0 && serialGroups(line.serials).map((group) => (
                    <div
                      key={group.label ?? "single"}
                      className="mt-0.5 text-xs text-muted-foreground"
                    >
                      {group.label ? `${group.label} · ` : ""}Serial:{" "}
                      {group.codes.join(", ")}
                    </div>
                  ))}
                </td>
                <td className="p-2 text-right">{line.quantity}</td>
                <td className="p-2 text-right">{formatVND(line.unitPrice)}</td>
                <td className="p-2 text-right">
                  {line.discountAmount > 0
                    ? `-${formatVND(line.discountAmount)}`
                    : "-"}
                </td>
                <td className="p-2 text-right">{formatVND(line.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="ml-auto mt-4 w-full max-w-xs space-y-1">
        {discountTotal > 0 && (
          <div className="flex justify-between">
            <span>Đã giảm</span>
            <span>-{formatVND(discountTotal)}</span>
          </div>
        )}
        {invoice.vatAmount > 0 && (
          <div className="flex justify-between">
            <span>Trong đó VAT</span>
            <span>{formatVND(invoice.vatAmount)}</span>
          </div>
        )}
        <div className="flex justify-between border-t border-foreground pt-2 text-base font-bold">
          <span>Tổng cộng</span>
          <span>{formatVND(invoice.total)}</span>
        </div>
      </div>

      <p className="mt-8 text-center text-xs text-muted-foreground">
        Cảm ơn quý khách đã mua hàng.
      </p>
    </main>
  );
}

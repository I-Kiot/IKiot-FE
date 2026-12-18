"use client";

import * as React from "react";
import { AlertCircle, AlertTriangle, Pencil, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { customerApi } from "@/lib/api/customer";
import { EditCustomerDialog } from "./edit-customer-dialog";

export interface PickedCustomer {
  id: string;
  customerCode: string;
  name: string;
  phone: string;
  address: string;
  /** Thiếu hoặc rỗng nghĩa là khách chưa có email nên không nhận được hoá đơn điện tử. */
  email?: string;
  /** Dư nợ và hạn mức (thiếu khi BE chưa trả). */
  outstandingDebt?: number;
  creditLimit?: number;
}

const vnd = new Intl.NumberFormat("vi-VN");

/** Dòng "Đang nợ" của khách; null khi không nợ. */
function DebtLine({ customer }: { customer: PickedCustomer }) {
  if (!customer.outstandingDebt || customer.outstandingDebt <= 0) return null;
  return (
    <span className="text-sm font-medium text-amber-600">
      Đang nợ: {vnd.format(customer.outstandingDebt)} ₫
      {customer.creditLimit && customer.creditLimit > 0
        ? ` / hạn mức ${vnd.format(customer.creditLimit)} ₫`
        : ""}
    </span>
  );
}

/** Khách vãng lai dùng chung cho mọi đơn lẻ: không sửa được, cũng không có email để cảnh báo. */
const WALK_IN_CODE = "KH_VANGLAI";

interface CustomerPickerProps {
  value: PickedCustomer | null;
  onChange: (value: PickedCustomer | null) => void;
  error?: string;
}

/** Chọn khách có sẵn; thêm khách mới làm ở chế độ "Khách mới / vãng lai" của form. */
export function CustomerPicker({
  value,
  onChange,
  error,
}: CustomerPickerProps) {
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<PickedCustomer[]>([]);
  const [open, setOpen] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [editOpen, setEditOpen] = React.useState(false);
  const wrapperRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const term = query.trim();
    if (!term) {
      setResults([]);
      setOpen(false);
      setLoading(false);
      return;
    }
    setOpen(true);
    setLoading(true);
    let stale = false;
    const timer = setTimeout(() => {
      customerApi
        .getList({ search: term, limit: 10 })
        .then((page) => {
          if (!stale) setResults(page.data);
        })
        .catch(() => {
          if (!stale) setResults([]);
        })
        .finally(() => {
          if (!stale) setLoading(false);
        });
    }, 300);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query]);

  React.useEffect(() => {
    const onMouseDown = (event: MouseEvent) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(event.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, []);

  const pick = (customer: PickedCustomer | null) => {
    setQuery("");
    setOpen(false);
    onChange(customer);
  };

  return (
    <div className="space-y-1.5">
      {value ? (
        <>
          <div className="flex items-center justify-between border bg-primary/5 border-primary/20 rounded-lg p-2.5">
            <div>
              <div className="font-bold text-lg text-foreground">
                {value.name}
              </div>
              <div className="text-sm text-muted-foreground font-mono mt-0.5">
                {value.phone ? `SĐT: ${value.phone}` : "Chưa có SĐT"}
                {value.customerCode ? ` • ${value.customerCode}` : ""}
              </div>
              <DebtLine customer={value} />
            </div>
            <div className="flex items-center gap-1">
              {value.customerCode !== WALK_IN_CODE && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Chỉnh sửa khách hàng"
                  title="Chỉnh sửa khách hàng"
                  onClick={() => setEditOpen(true)}
                  className="size-7 rounded-full text-muted-foreground hover:bg-muted cursor-pointer"
                >
                  <Pencil className="size-4" />
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Bỏ chọn khách hàng"
                onClick={() => pick(null)}
                className="size-7 rounded-full text-muted-foreground hover:bg-muted cursor-pointer"
              >
                <X className="size-4" />
              </Button>
            </div>
          </div>
          {value.customerCode !== WALK_IN_CODE && !value.email?.trim() && (
            <p className="flex items-start gap-1.5 text-sm text-amber-600">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span>
                Khách chưa có email nên sẽ không nhận được hoá đơn điện tử.{" "}
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="cursor-pointer font-medium underline underline-offset-2"
                >
                  Thêm email
                </button>
              </span>
            </p>
          )}
        </>
      ) : (
        <div className="flex gap-2">
          <div className="relative flex-1" ref={wrapperRef}>
            <Input
              type="text"
              placeholder="Tìm khách hàng (Tên, SĐT)..."
              aria-label="Tìm khách hàng"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="h-11 w-full text-base"
            />
            {open && query.trim() !== "" && (
              <div className="absolute top-full left-0 right-0 mt-1 z-50 bg-popover text-popover-foreground border rounded-md shadow-lg max-h-[200px] overflow-y-auto divide-y w-full text-base scrollbar-thin">
                {loading ? (
                  <div className="p-4 text-center text-muted-foreground flex items-center justify-center gap-2">
                    <span className="animate-spin size-4 border-2 border-primary border-t-transparent rounded-full" />
                    <span>Đang tìm kiếm khách hàng...</span>
                  </div>
                ) : results.length > 0 ? (
                  results.map((customer) => (
                    <div
                      key={customer.id}
                      onClick={() => pick(customer)}
                      className="p-2 hover:bg-muted cursor-pointer flex flex-col gap-0.5"
                    >
                      <span className="font-bold text-base text-foreground">
                        {customer.name}
                      </span>
                      <span className="text-sm text-muted-foreground font-mono">
                        {customer.phone} • {customer.customerCode}
                      </span>
                      <DebtLine customer={customer} />
                    </div>
                  ))
                ) : (
                  <div className="p-4 text-center text-base text-muted-foreground flex flex-col items-center justify-center gap-1.5">
                    <AlertCircle className="size-5 text-yellow-500" />
                    <span>Khách hàng không tồn tại</span>
                    <span className="text-sm">
                      Chuyển sang &quot;Khách mới / vãng lai&quot; để thêm
                      khách.
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}

      {value && editOpen && (
        <EditCustomerDialog
          open={editOpen}
          onOpenChange={setEditOpen}
          customerId={value.id}
          onSaved={(customer) => onChange(customer)}
        />
      )}
    </div>
  );
}

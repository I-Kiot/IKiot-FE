"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { stockUnitApi } from "@/lib/api/stock-unit";
import { getApiErrorBody, messageForCode } from "@/lib/api/error-codes";
import { UNIT_STATUS_LABELS, type StockUnitDetail } from "@/types/stock-unit";

/** Kết quả kiểm một serial: serial chuẩn (theo BE) hoặc câu báo lỗi. */
export type SerialCheckResult = { ok: true; serial: string } | { ok: false; message: string };

type Props = {
  /** Nhãn hiện trên ô nhập, thường là tên + SKU của dòng. */
  label: string;
  /** Số chiếc tối đa được quét (số lượng của dòng). */
  max: number;
  value: string[];
  onChange: (next: string[]) => void;
  /** Kiểm một serial trước khi thêm chip. */
  check: (serial: string) => Promise<SerialCheckResult>;
  placeholder?: string;
  hint?: string;
  disabled?: boolean;
  /** Báo cha khi bắt đầu / xong kiểm serial, để cha khoá nút gửi trong lúc còn serial chưa kiểm xong. */
  onBusyChange?: (busy: boolean) => void;
};

/** Tách chuỗi dán / quét thành các serial: theo dòng, dấu phẩy, chấm phẩy hoặc khoảng trắng. */
export function splitSerials(raw: string): string[] {
  return raw
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Tra serial ở BE, đổi lỗi sang câu tiếng Việt; trả chiếc hoặc câu báo lỗi. */
async function lookupUnit(serial: string): Promise<StockUnitDetail | string> {
  try {
    return await stockUnitApi.getBySerial(serial);
  } catch (error) {
    const body = getApiErrorBody(error);
    if (body?.code === "STOCK_UNIT_NOT_FOUND") return `Không tìm thấy serial ${serial}`;
    return messageForCode(body?.code) ?? `Không kiểm tra được serial ${serial}`;
  }
}

/** Kiểm serial khi xuất: đúng SKU của dòng, đang IN_STOCK tại nơi gửi. */
export function makeShipSerialCheck(opts: { productItemId: string; fromLocationId?: string }) {
  return async (serial: string): Promise<SerialCheckResult> => {
    const unit = await lookupUnit(serial);
    if (typeof unit === "string") return { ok: false, message: unit };
    if (unit.productItem.id !== opts.productItemId) {
      const sku = unit.productItem.sku || unit.productItem.productCode;
      return { ok: false, message: `Serial ${unit.serialCode} thuộc mặt hàng khác (${sku}), không đúng dòng này` };
    }
    if (unit.status !== "IN_STOCK") {
      return { ok: false, message: `Serial ${unit.serialCode} đang ở trạng thái "${UNIT_STATUS_LABELS[unit.status]}", không xuất được` };
    }
    if (opts.fromLocationId && unit.location?.id !== opts.fromLocationId) {
      return { ok: false, message: `Serial ${unit.serialCode} không nằm ở nơi gửi của phiếu` };
    }
    return { ok: true, serial: unit.serialCode };
  };
}

/** Ô quét serial: nhận Enter từ máy quét bàn phím và dán nhiều dòng; hiện chip kèm đếm. */
export function SerialScanField({ label, max, value, onChange, check, placeholder, hint, disabled, onBusyChange }: Props) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Hàng đợi serial chờ kiểm: máy quét gõ serial mới khi serial trước còn đang kiểm thì xếp hàng, không mất phím.
  const queueRef = useRef<string[]>([]);
  const drainingRef = useRef(false);
  // Danh sách đã quét mới nhất. Kiểm serial là bất đồng bộ nên không dùng `value` của lần render cũ,
  // tránh hai lần quét sát nhau cùng thêm vào một danh sách cũ rồi ghi đè lên nhau.
  const valueRef = useRef(value);
  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  /** Đổi trạng thái đang kiểm và báo cho cha (cha khoá nút gửi trong lúc này). */
  function changeBusy(next: boolean) {
    setBusy(next);
    onBusyChange?.(next);
  }

  /** Kiểm và thêm một serial; trả câu báo lỗi, hoặc null nếu đã thêm. */
  async function addOne(token: string): Promise<string | null> {
    const before = valueRef.current;
    if (before.length >= max) {
      // Đã đủ: bỏ luôn các serial còn chờ, chỉ báo một lần
      queueRef.current = [];
      return `Đã đủ ${max} chiếc cho dòng này, không thêm được ${token}`;
    }
    if (before.some((s) => s.toUpperCase() === token.toUpperCase())) {
      return `Serial ${token} đã được quét`;
    }
    const res = await check(token);
    if (!res.ok) return res.message;

    // Đọc lại sau khi chờ BE: trong lúc đó người dùng có thể đã xoá chip hoặc danh sách đã đổi
    const latest = valueRef.current;
    if (latest.includes(res.serial)) return `Serial ${res.serial} đã được quét`;
    if (latest.length >= max) return `Đã đủ ${max} chiếc cho dòng này, không thêm được ${res.serial}`;
    const next = [...latest, res.serial];
    valueRef.current = next;
    onChange(next);
    return null;
  }

  /** Kiểm lần lượt từng serial trong hàng đợi cho tới khi hết. */
  async function drainQueue() {
    drainingRef.current = true;
    changeBusy(true);
    setError(null);
    const errors: string[] = [];
    try {
      while (queueRef.current.length > 0) {
        const token = queueRef.current.shift() as string;
        const message = await addOne(token);
        if (message) errors.push(message);
      }
    } finally {
      drainingRef.current = false;
      changeBusy(false);
      if (errors.length) setError(errors.slice(0, 3).join(". "));
    }
  }

  /** Nhận chuỗi vừa quét / dán: tách serial, đưa vào hàng đợi, xoá ô nhập để quét tiếp ngay. */
  function addSerials(raw: string) {
    const tokens = splitSerials(raw);
    setText("");
    if (tokens.length === 0) return;
    queueRef.current.push(...tokens);
    if (!drainingRef.current) void drainQueue();
  }

  return (
    <div className="space-y-1.5" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-sm font-medium">{label}</span>
        <span className="shrink-0 text-xs text-muted-foreground">
          Đã quét {value.length}/{max}
        </span>
      </div>
      <div className="relative">
        {/* Không khoá ô nhập khi đang kiểm (busy): ô bị disabled sẽ mất focus và máy quét gõ tiếp vào hư không. */}
        <Input
          aria-label={`Quét serial ${label}`}
          value={text}
          disabled={disabled}
          placeholder={placeholder ?? "Quét hoặc nhập serial rồi nhấn Enter"}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addSerials(text);
            }
          }}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData("text");
            if (/[\s,;]/.test(pasted.trim())) {
              e.preventDefault();
              addSerials(`${text} ${pasted}`);
            }
          }}
        />
        {busy && <Loader2 className="absolute right-2 top-2.5 size-4 animate-spin text-muted-foreground" />}
      </div>
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p className="text-xs text-destructive">{error}</p>}
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((serial) => (
            <span
              key={serial}
              className="inline-flex items-center gap-1 rounded-md border bg-muted px-2 py-0.5 font-mono text-xs"
            >
              {serial}
              <button
                type="button"
                aria-label={`Xoá ${serial}`}
                className="cursor-pointer text-muted-foreground hover:text-foreground"
                disabled={disabled}
                onClick={() => {
                  const next = valueRef.current.filter((s) => s !== serial);
                  valueRef.current = next;
                  onChange(next);
                }}
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { stockUnitApi } from "@/lib/api/stock-unit";
import { useLeaveGuard } from "@/lib/leave-guard";
import { SerialScanField, splitSerials, type SerialCheckResult } from "./serial-scan-field";

/** Độ dài tối đa của serial hãng, khớp BE. */
const MAX_SERIAL_LENGTH = 64;

/** Bỏ khoảng trắng trong serial, giữ nguyên hoa/thường (giống BE). */
export const normalizeSerial = (raw: string) => raw.replace(/\s+/g, "");

/** Tách danh sách dán vào thành serial đã chuẩn hoá, bỏ mục trống. */
export const parseSerialList = (raw: string): string[] => splitSerials(raw).map(normalizeSerial).filter(Boolean);

/**
 * Lý do danh sách serial hãng của một dòng chưa gửi được, hoặc null. Số serial không cần bằng số nhận:
 * chiếc nào không có serial hãng thì hệ thống tự sinh mã.
 */
export function serialListProblem(list: string[], max: number): string | null {
  if (list.length > max) return `Có ${list.length} serial nhưng chỉ nhận ${max} chiếc`;
  const seen = new Set<string>();
  for (const serial of list) {
    if (serial.length > MAX_SERIAL_LENGTH) return `Serial ${serial.slice(0, 12)}... dài quá ${MAX_SERIAL_LENGTH} ký tự`;
    const key = serial.toLowerCase();
    if (seen.has(key)) return `Serial ${serial} bị lặp`;
    seen.add(key);
  }
  return null;
}

/** Báo sớm khi quét: serial đã có trên một chiếc khác. BE vẫn kiểm lại lúc lưu. */
async function checkNotTaken(raw: string): Promise<SerialCheckResult> {
  const serial = normalizeSerial(raw);
  if (serial.length > MAX_SERIAL_LENGTH) return { ok: false, message: `Serial dài quá ${MAX_SERIAL_LENGTH} ký tự` };
  try {
    const res = await stockUnitApi.getList({ q: serial, limit: 5 });
    if (res.data.some((u) => u.serialCode.toLowerCase() === serial.toLowerCase())) {
      return { ok: false, message: `Serial ${serial} đã có trên một chiếc khác trong kho` };
    }
  } catch {
    // Không tra được thì để BE quyết lúc lưu.
  }
  return { ok: true, serial };
}

type Props = {
  /** Nhãn của dòng, thường là tên + SKU. */
  label: string;
  /** Số chiếc nhận của dòng; serial nhập không được vượt số này. */
  max: number;
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
};

/**
 * Nhập serial thật của hãng cho hàng nhận từ NCC / Xưởng, hai cách: quét từng cái (máy quét, camera, gõ tay)
 * hoặc dán cả danh sách. Cả hai cùng ghi vào một mảng. Không nhập thì chiếc đó tự sinh mã như trước.
 */
export function ManufacturerSerialField({ label, max, value, onChange, disabled }: Props) {
  const [mode, setMode] = useState<"scan" | "list">("scan");
  const [text, setText] = useState("");
  const problem = serialListProblem(value, max);
  // Chế độ quét đã tự chặn trong SerialScanField, nhưng "Dán danh sách" thì không, và đổi chế độ gỡ ô quét đi.
  // Đăng ký ở đây để cả hai chế độ đều hỏi trước khi thoát / thu gọn phiếu khi đã nhập serial chưa lưu.
  useLeaveGuard(
    value.length > 0,
    `Đã nhập ${value.length} serial cho "${label}" nhưng chưa lưu. Thoát sẽ mất các serial này. Bạn có muốn thoát không?`,
  );

  const switchTo = (next: "scan" | "list") => {
    if (next === "list") setText(value.join("\n"));
    setMode(next);
  };

  return (
    <div className="space-y-1.5" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-sm font-medium">{label}</span>
        <div className="flex shrink-0 gap-1">
          <Button
            type="button"
            size="sm"
            variant={mode === "scan" ? "secondary" : "ghost"}
            className="h-7 cursor-pointer px-2 text-xs"
            onClick={() => switchTo("scan")}
          >
            Quét từng cái
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mode === "list" ? "secondary" : "ghost"}
            className="h-7 cursor-pointer px-2 text-xs"
            onClick={() => switchTo("list")}
          >
            Dán danh sách
          </Button>
        </div>
      </div>
      {mode === "scan" ? (
        <SerialScanField
          label={label}
          hideLabel
          max={max}
          value={value}
          onChange={onChange}
          check={checkNotTaken}
          hint="Chiếc nào hãng không có serial thì bỏ qua, hệ thống tự sinh mã"
          disabled={disabled}
        />
      ) : (
        <>
          <Textarea
            rows={4}
            className="font-mono text-xs"
            aria-label={`Danh sách serial hãng ${label}`}
            placeholder="Mỗi dòng một serial (hoặc cách nhau bằng dấu phẩy)"
            value={text}
            disabled={disabled}
            onChange={(e) => {
              setText(e.target.value);
              onChange(parseSerialList(e.target.value));
            }}
          />
          <p className="text-xs text-muted-foreground">
            Đã nhập {value.length}/{max} · Chiếc nào hãng không có serial thì bỏ qua, hệ thống tự sinh mã
          </p>
        </>
      )}
      {problem && <p className="text-xs text-destructive">{problem}</p>}
    </div>
  );
}

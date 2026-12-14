"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "@/components/ui/popover";
import { stockUnitApi } from "@/lib/api/stock-unit";
import { getApiErrorBody, messageForCode } from "@/lib/api/error-codes";
import { UNIT_STATUS_LABELS, type StockUnitDetail } from "@/types/stock-unit";
import { useLeaveGuard } from "@/lib/leave-guard";
import {
  SerialCameraDialog,
  type CameraScanFeedback,
} from "./serial-camera-dialog";

/** Kết quả kiểm một serial: serial chuẩn (theo BE) hoặc câu báo lỗi. */
export type SerialCheckResult =
  { ok: true; serial: string } | { ok: false; message: string };

/** Một serial gợi ý khi gõ tay; `hint` là chữ phụ (ô đang cất, ...). */
export type SerialSuggestion = { serial: string; hint?: string };

type Props = {
  /** Nhãn hiện trên ô nhập, thường là tên + SKU của dòng. */
  label: string;
  /** Ẩn tên ở đầu ô khi cha đã hiện tên ngay phía trên (nhãn vẫn dùng cho aria và câu hỏi khi thoát). */
  hideLabel?: boolean;
  /** Số chiếc tối đa được quét (số lượng của dòng). */
  max: number;
  value: string[];
  onChange: (next: string[]) => void;
  /** Kiểm một serial trước khi thêm chip. */
  check: (serial: string) => Promise<SerialCheckResult>;
  /**
   * Gợi ý serial theo chữ đang gõ (thường là chiếc của đúng SKU, đúng nơi). Gọi sau khi ngừng gõ
   * `SUGGEST_DEBOUNCE_MS`; không truyền thì không có danh sách gợi ý.
   */
  suggest?: (query: string) => Promise<SerialSuggestion[]>;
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
    if (body?.code === "STOCK_UNIT_NOT_FOUND")
      return `Không tìm thấy serial ${serial}`;
    return messageForCode(body?.code) ?? `Không kiểm tra được serial ${serial}`;
  }
}

// Số gợi ý tối đa mỗi lần; người dùng gõ thêm để thu hẹp.
const SUGGEST_LIMIT = 8;

/**
 * Gợi ý chiếc đang trong kho (IN_STOCK) theo chữ đang gõ, lọc theo SKU / nơi nếu có. Hàng hỏng bị bỏ khi
 * `sellableOnly`, vì xuất chuyển kho chỉ lấy hàng bán được. Chữ phụ là ô đang cất.
 */
export function makeInStockSuggest(opts: {
  productItemId?: string;
  locationId?: string;
  sellableOnly?: boolean;
}) {
  return async (query: string): Promise<SerialSuggestion[]> => {
    const res = await stockUnitApi.getList({
      productItemId: opts.productItemId,
      locationId: opts.locationId,
      status: "IN_STOCK",
      q: query,
      limit: SUGGEST_LIMIT,
    });
    return res.data
      .filter((u) => !opts.sellableOnly || u.isSellable)
      .map((u) => ({
        serial: u.serialCode,
        hint: u.storageNode?.code ?? "Chưa cất",
      }));
  };
}

/** Kiểm serial khi xuất: đúng SKU của dòng, đang IN_STOCK tại nơi gửi. */
export function makeShipSerialCheck(opts: {
  productItemId: string;
  fromLocationId?: string;
}) {
  return async (serial: string): Promise<SerialCheckResult> => {
    const unit = await lookupUnit(serial);
    if (typeof unit === "string") return { ok: false, message: unit };
    if (unit.productItem.id !== opts.productItemId) {
      const sku = unit.productItem.sku || unit.productItem.productCode;
      return {
        ok: false,
        message: `Serial ${unit.serialCode} thuộc mặt hàng khác (${sku}), không đúng dòng này`,
      };
    }
    if (unit.status !== "IN_STOCK") {
      return {
        ok: false,
        message: `Serial ${unit.serialCode} đang ở trạng thái "${UNIT_STATUS_LABELS[unit.status]}", không xuất được`,
      };
    }
    if (opts.fromLocationId && unit.location?.id !== opts.fromLocationId) {
      return {
        ok: false,
        message: `Serial ${unit.serialCode} không nằm ở nơi gửi của phiếu`,
      };
    }
    return { ok: true, serial: unit.serialCode };
  };
}

/**
 * Kiểm serial khi đóng gói đơn: đúng SKU của dòng, đang IN_STOCK, bán được, tại nơi xuất, và không thuộc lô làm
 * riêng cho dòng đơn khác. Cùng các điều kiện `takeUnits` (pool SHELF) của BE kiểm, để báo ngay lúc quét. Quầy không
 * dùng hàm này mà tra qua `GET /orders/pos/serials/:serial` (`lookupTillSerial`), vì thu ngân thường không có
 * `stock_units:read`.
 */
export function makePackSerialCheck(opts: {
  productItemId: string;
  locationId?: string;
  orderItemId?: string;
}) {
  return async (serial: string): Promise<SerialCheckResult> => {
    const unit = await lookupUnit(serial);
    if (typeof unit === "string") return { ok: false, message: unit };
    if (unit.productItem.id !== opts.productItemId) {
      const sku = unit.productItem.sku || unit.productItem.productCode;
      return {
        ok: false,
        message: `Serial ${unit.serialCode} thuộc mặt hàng khác (${sku}), không đúng dòng này`,
      };
    }
    if (unit.status !== "IN_STOCK") {
      return {
        ok: false,
        message: `Serial ${unit.serialCode} đang ở trạng thái "${UNIT_STATUS_LABELS[unit.status]}", không đóng gói được`,
      };
    }
    if (opts.locationId && unit.location?.id !== opts.locationId) {
      return {
        ok: false,
        message: `Serial ${unit.serialCode} không nằm ở nơi xuất hàng của đơn`,
      };
    }
    if (!unit.isSellable) {
      return {
        ok: false,
        message: `Serial ${unit.serialCode} là hàng hỏng, không đóng gói để bán được`,
      };
    }
    if (unit.lot.orderItemId && unit.lot.orderItemId !== opts.orderItemId) {
      return {
        ok: false,
        message: `Serial ${unit.serialCode} được làm riêng cho đơn khác`,
      };
    }
    return { ok: true, serial: unit.serialCode };
  };
}

// Ngừng gõ bao lâu mới gọi gợi ý; máy quét gõ cả mã rồi Enter trong vài chục ms nên không kịp gọi.
const SUGGEST_DEBOUNCE_MS = 300;
const SUGGEST_MIN_CHARS = 2;

/** Kết quả thêm một loạt serial: các serial đã thêm và câu lỗi của những serial bị bỏ. */
type AddOutcome = { added: string[]; errors: string[] };

/** Một serial chờ kiểm; `done` báo kết quả cho lần quét / dán đã đưa nó vào. */
type QueuedSerial = {
  token: string;
  done: (added: string | null, error: string | null) => void;
};

/**
 * Ô quét serial: nhận Enter từ máy quét bàn phím, dán nhiều dòng, quét QR bằng camera, và gõ tay có gợi ý.
 * Mọi đường đều đi qua `addSerials`, nên cùng một hàng đợi và cùng một bước `check`.
 */
export function SerialScanField({
  label,
  hideLabel,
  max,
  value,
  onChange,
  check,
  suggest,
  placeholder,
  hint,
  disabled,
  onBusyChange,
}: Props) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [found, setFound] = useState<{
    query: string;
    list: SerialSuggestion[];
  } | null>(null);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);

  // Hàng đợi serial chờ kiểm: máy quét gõ serial mới khi serial trước còn đang kiểm thì xếp hàng, không mất phím.
  const queueRef = useRef<QueuedSerial[]>([]);
  const drainingRef = useRef(false);
  // Danh sách đã quét mới nhất. Kiểm serial là bất đồng bộ (và camera thêm liên tiếp) nên không dùng `value`
  // của lần render cũ, tránh hai lần quét sát nhau cùng thêm vào một danh sách cũ rồi ghi đè lên nhau.
  const valueRef = useRef(value);
  useEffect(() => {
    valueRef.current = value;
  }, [value]);
  const requestSeq = useRef(0);
  // Đã quét mà chưa lưu: rời trang / đổi nơi / thu gọn phiếu thì hỏi trước. Gỡ khi danh sách rỗng hoặc ô bị gỡ
  // (lưu xong, phiếu sang bước khác).
  useLeaveGuard(
    value.length > 0,
    `Đã quét ${value.length} serial cho "${label}" nhưng chưa lưu. Thoát sẽ mất các serial này. Bạn có muốn thoát không?`,
  );
  // Nơi dùng thường tạo `suggest` mới mỗi lần render: đọc qua ref để chỉ chữ đang gõ mới kích hoạt gọi lại.
  const suggestRef = useRef(suggest);
  useEffect(() => {
    suggestRef.current = suggest;
  }, [suggest]);

  const query = text.trim();
  // Đang dán / quét nhiều mã một lúc thì không gợi ý.
  const canSuggest =
    !!suggest && query.length >= SUGGEST_MIN_CHARS && !/[\s,;]/.test(query);

  // Kết quả gợi ý gắn với chữ đã tìm; "đang tìm" suy ra khi chữ hiện tại chưa có kết quả.
  useEffect(() => {
    if (!canSuggest) return;
    const seq = ++requestSeq.current;
    const timer = setTimeout(() => {
      const run = suggestRef.current;
      if (!run) return;
      run(query)
        // Lỗi gợi ý không chặn việc nhập: coi như không có gợi ý.
        .catch(() => [] as SerialSuggestion[])
        .then((list) => {
          // Bỏ kết quả của lần gõ cũ.
          if (seq !== requestSeq.current) return;
          setFound({ query, list });
          setActive(-1);
        });
    }, SUGGEST_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [canSuggest, query]);

  const chosen = new Set(value.map((s) => s.toUpperCase()));
  const suggesting = canSuggest && found?.query !== query;
  // Đang tìm chữ mới thì giữ danh sách cũ cho đỡ nháy.
  const suggestions = canSuggest ? (found?.list ?? []) : [];
  const visibleSuggestions = suggestions.filter(
    (s) => !chosen.has(s.serial.toUpperCase()),
  );
  const showSuggestions =
    suggestOpen &&
    canSuggest &&
    (suggesting || visibleSuggestions.length > 0 || !!query);

  /** Đổi trạng thái đang kiểm và báo cho cha (cha khoá nút gửi trong lúc này). */
  function changeBusy(next: boolean) {
    setBusy(next);
    onBusyChange?.(next);
  }

  /** Kiểm và thêm một serial; trả serial đã thêm hoặc câu báo lỗi. `full` = danh sách đã đủ. */
  async function addOne(
    token: string,
  ): Promise<{ added: string | null; error: string | null; full?: boolean }> {
    const before = valueRef.current;
    if (before.length >= max) {
      return {
        added: null,
        error: `Đã đủ ${max} chiếc cho dòng này, không thêm được ${token}`,
        full: true,
      };
    }
    if (before.some((s) => s.toUpperCase() === token.toUpperCase())) {
      return { added: null, error: `Serial ${token} đã được quét` };
    }
    const res = await check(token);
    if (!res.ok) return { added: null, error: res.message };

    // Đọc lại sau khi chờ BE: trong lúc đó người dùng có thể đã xoá chip hoặc danh sách đã đổi
    const latest = valueRef.current;
    if (latest.includes(res.serial))
      return { added: null, error: `Serial ${res.serial} đã được quét` };
    if (latest.length >= max) {
      return {
        added: null,
        error: `Đã đủ ${max} chiếc cho dòng này, không thêm được ${res.serial}`,
        full: true,
      };
    }
    const next = [...latest, res.serial];
    valueRef.current = next;
    onChange(next);
    return { added: res.serial, error: null };
  }

  /** Kiểm lần lượt từng serial trong hàng đợi cho tới khi hết. */
  async function drainQueue() {
    drainingRef.current = true;
    changeBusy(true);
    setError(null);
    const errors: string[] = [];
    try {
      while (queueRef.current.length > 0) {
        const item = queueRef.current.shift() as QueuedSerial;
        const out = await addOne(item.token);
        if (out.error) errors.push(out.error);
        item.done(out.added, out.error);
        if (out.full) {
          // Đã đủ: các serial còn chờ không thêm được nữa, báo xong cho người gọi nhưng chỉ hiện một câu lỗi
          const rest = queueRef.current;
          queueRef.current = [];
          for (const r of rest) r.done(null, null);
        }
      }
    } finally {
      drainingRef.current = false;
      changeBusy(false);
      if (errors.length) setError(errors.slice(0, 3).join(". "));
    }
  }

  /** Nhận chuỗi vừa quét / dán / chọn: tách serial, xếp hàng, xoá ô nhập để quét tiếp ngay. Xong khi cả loạt đã kiểm. */
  function addSerials(raw: string): Promise<AddOutcome> {
    const tokens = splitSerials(raw);
    setText("");
    setFound(null);
    setActive(-1);
    if (tokens.length === 0) return Promise.resolve({ added: [], errors: [] });
    return new Promise((resolve) => {
      const out: AddOutcome = { added: [], errors: [] };
      let left = tokens.length;
      for (const token of tokens) {
        queueRef.current.push({
          token,
          done: (added, err) => {
            if (added) out.added.push(added);
            if (err) out.errors.push(err);
            if (--left === 0) resolve(out);
          },
        });
      }
      if (!drainingRef.current) void drainQueue();
    });
  }

  async function addFromInput(raw: string) {
    await addSerials(raw);
    inputRef.current?.focus();
  }

  async function addFromCamera(code: string): Promise<CameraScanFeedback> {
    const { added, errors } = await addSerials(code);
    if (added.length > 0)
      return { ok: true, text: `Đã thêm ${added.join(", ")}` };
    return { ok: false, text: errors[0] ?? `Không thêm được ${code}` };
  }

  return (
    <div className="space-y-1.5" onClick={(e) => e.stopPropagation()}>
      {!hideLabel && <p className="truncate text-sm font-medium">{label}</p>}
      <div className="flex gap-2">
        {/* Danh sách gợi ý nằm trong Popover (portal): đặt tuyệt đối trong ô thì bị khung cuộn của dialog cắt mất. */}
        <Popover
          open={showSuggestions}
          onOpenChange={(next) => !next && setSuggestOpen(false)}
        >
          <PopoverAnchor asChild>
            <div ref={anchorRef} className="relative flex-1">
              <Input
                ref={inputRef}
                aria-label={`Quét serial ${label}`}
                role={suggest ? "combobox" : undefined}
                aria-expanded={suggest ? showSuggestions : undefined}
                aria-autocomplete={suggest ? "list" : undefined}
                value={text}
                // Không khoá ô khi đang kiểm (busy): ô bị disabled mất focus và máy quét gõ tiếp vào hư không; serial xếp hàng đợi.
                disabled={disabled}
                placeholder={
                  placeholder ??
                  (suggest
                    ? "Quét, hoặc gõ serial để tìm rồi chọn / Enter"
                    : "Quét hoặc nhập serial rồi nhấn Enter")
                }
                onChange={(e) => {
                  setText(e.target.value);
                  setSuggestOpen(true);
                }}
                onFocus={() => setSuggestOpen(true)}
                onBlur={() => setSuggestOpen(false)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown" && visibleSuggestions.length > 0) {
                    e.preventDefault();
                    setSuggestOpen(true);
                    setActive((i) => (i + 1) % visibleSuggestions.length);
                  } else if (
                    e.key === "ArrowUp" &&
                    visibleSuggestions.length > 0
                  ) {
                    e.preventDefault();
                    setActive((i) =>
                      i <= 0 ? visibleSuggestions.length - 1 : i - 1,
                    );
                  } else if (e.key === "Escape") {
                    setSuggestOpen(false);
                  } else if (e.key === "Enter") {
                    e.preventDefault();
                    const picked =
                      showSuggestions && active >= 0
                        ? visibleSuggestions[active]
                        : null;
                    void addFromInput(picked ? picked.serial : text);
                  }
                }}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData("text");
                  if (/[\s,;]/.test(pasted.trim())) {
                    e.preventDefault();
                    void addFromInput(`${text} ${pasted}`);
                  }
                }}
              />
              {(busy || (suggesting && suggestOpen)) && (
                <Loader2 className="absolute right-2 top-2.5 size-4 animate-spin text-muted-foreground" />
              )}
            </div>
          </PopoverAnchor>
          <PopoverContent
            align="start"
            className="max-h-56 w-(--radix-popover-trigger-width) overflow-y-auto p-1 text-sm"
            // Focus phải ở lại ô nhập: máy quét gõ tiếp vào đó.
            onOpenAutoFocus={(e) => e.preventDefault()}
            onCloseAutoFocus={(e) => e.preventDefault()}
            onInteractOutside={(e) => {
              if (anchorRef.current?.contains(e.target as Node))
                e.preventDefault();
            }}
            // Giữ focus ở ô nhập để onBlur không đóng danh sách trước khi bấm chọn.
            onMouseDown={(e) => e.preventDefault()}
          >
            <ul role="listbox">
              {visibleSuggestions.map((s, i) => (
                <li
                  key={s.serial}
                  role="option"
                  aria-selected={i === active}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-sm px-2 py-1.5 ${
                    i === active
                      ? "bg-accent text-accent-foreground"
                      : "hover:bg-accent/60"
                  }`}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => void addFromInput(s.serial)}
                >
                  <span className="font-mono">{s.serial}</span>
                  {s.hint && (
                    <span className="truncate text-xs text-muted-foreground">
                      {s.hint}
                    </span>
                  )}
                </li>
              ))}
              {!suggesting && visibleSuggestions.length === 0 && (
                <li className="px-2 py-1.5 text-xs text-muted-foreground">
                  Không có serial nào khớp
                </li>
              )}
              {suggesting && visibleSuggestions.length === 0 && (
                <li className="px-2 py-1.5 text-xs text-muted-foreground">
                  Đang tìm...
                </li>
              )}
            </ul>
          </PopoverContent>
        </Popover>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="shrink-0 cursor-pointer"
          aria-label={`Quét QR bằng camera cho ${label}`}
          title="Quét QR bằng camera"
          disabled={disabled || value.length >= max}
          onClick={() => setCameraOpen(true)}
        >
          <Camera className="size-4" />
        </Button>
      </div>
      {/* Số đã quét đi chung dòng với gợi ý, không chiếm một dòng riêng phía trên ô. */}
      <p className="text-xs text-muted-foreground">
        Đã quét {value.length}/{max}
        {hint && !error && ` · ${hint}`}
      </p>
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
      <SerialCameraDialog
        open={cameraOpen}
        onOpenChange={setCameraOpen}
        title={label}
        scanned={value.length}
        max={max}
        onDetected={addFromCamera}
      />
    </div>
  );
}

"use client";

import { useRef, useState } from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { productApi } from "@/lib/api/product";
import { useProducts } from "../../_context/products-provider";

type LocationStock = {
  id: string;
  name: string;
  kind: "BRANCH" | "WAREHOUSE";
  stock: number;
  damaged: number;
};

const KIND_LABEL: Record<LocationStock["kind"], string> = {
  BRANCH: "Chi nhánh",
  WAREHOUSE: "Kho",
};

/**
 * Mũi tên nhỏ cạnh số tồn ở danh sách hàng hoá: bấm mở MỌI chi nhánh / kho của shop, kể cả nơi
 * chưa có hàng, mỗi nơi "tồn | hỏng" (hỏng màu đỏ). Cộng mọi phiên bản; có `itemId` thì chỉ phiên
 * bản đó. Chỉ tải khi mở, và luôn lấy toàn chuỗi dù đang xem một nơi.
 */
export function StockLocationsPopover({
  productId,
  itemId,
}: {
  productId: string;
  itemId?: string;
}) {
  const { branchOptions, warehouseOptions, ensureLocationOptionsLoaded } =
    useProducts();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<
    | { status: "loading" }
    | { status: "error" }
    | { status: "done"; byLocation: Map<string, LocationStock> }
  >({ status: "loading" });

  // Mỗi lần mở là một lượt tải; lượt cũ về muộn (mở / đóng / mở nhanh) thì bỏ, không ghi đè số mới.
  const requestRef = useRef(0);

  async function load() {
    const request = ++requestRef.current;
    setState({ status: "loading" });
    try {
      const detail = await productApi.getById(productId, {
        allLocations: true,
      });
      const byLocation = new Map<string, LocationStock>();
      const items = (detail.items ?? []).filter(
        (item) => !itemId || item.id === itemId,
      );
      for (const item of items) {
        for (const sd of item.stockDetails ?? []) {
          const row = byLocation.get(sd.location.id) ?? {
            id: sd.location.id,
            name: sd.location.name,
            kind: sd.location.type === "WAREHOUSE" ? "WAREHOUSE" : "BRANCH",
            stock: 0,
            damaged: 0,
          };
          row.stock += sd.stock;
          row.damaged += sd.damagedQuantity ?? 0;
          byLocation.set(sd.location.id, row);
        }
      }
      if (request === requestRef.current)
        setState({ status: "done", byLocation });
    } catch {
      if (request === requestRef.current) setState({ status: "error" });
    }
  }

  // Ghép danh sách nơi của shop (có cả nơi chưa có dòng tồn) với số tồn đã tải. Tài khoản không đọc
  // được danh sách chi nhánh / kho thì vẫn thấy những nơi có tồn.
  const rows: LocationStock[] = [];
  if (state.status === "done") {
    const seen = new Set<string>();
    const add = (id: string, name: string, kind: LocationStock["kind"]) => {
      seen.add(id);
      rows.push(
        state.byLocation.get(id) ?? { id, name, kind, stock: 0, damaged: 0 },
      );
    };
    branchOptions.forEach((o) => add(o.value, o.label, "BRANCH"));
    warehouseOptions.forEach((o) => add(o.value, o.label, "WAREHOUSE"));
    for (const row of state.byLocation.values()) {
      if (!seen.has(row.id)) rows.push(row);
    }
    // Nơi có hàng lên trước; cùng mức thì chi nhánh trước kho, rồi theo tên.
    rows.sort(
      (a, b) =>
        b.stock - a.stock ||
        b.damaged - a.damaged ||
        a.kind.localeCompare(b.kind) ||
        a.name.localeCompare(b.name, "vi"),
    );
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          ensureLocationOptionsLoaded();
          void load();
        }
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          aria-label="Xem tồn theo chi nhánh / kho"
          title="Tồn theo chi nhánh / kho"
          // Mờ khi chưa rê chuột để không tranh chỗ với số tồn; rõ lên khi rê / đang mở.
          className="cursor-pointer rounded p-0.5 text-muted-foreground/50 transition-colors hover:bg-muted hover:text-foreground data-[state=open]:bg-muted data-[state=open]:text-foreground"
        >
          <ChevronDown className="size-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-72 p-0"
        // Popover nằm trong portal nhưng sự kiện React vẫn nổi lên dòng bảng: chặn để không mở / đóng dòng.
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b px-3 py-2 text-xs font-semibold text-muted-foreground">
          <span>Tồn theo chi nhánh / kho</span>
          <span>
            Tồn | <span className="text-destructive">Hỏng</span>
          </span>
        </div>
        <div className="max-h-64 overflow-y-auto py-1 text-sm">
          {state.status === "loading" ? (
            <div className="flex justify-center py-4">
              <Loader2 className="size-4 animate-spin text-muted-foreground" />
            </div>
          ) : state.status === "error" ? (
            <p className="px-3 py-3 text-destructive">
              Không tải được tồn kho.
            </p>
          ) : rows.length === 0 ? (
            <p className="px-3 py-3 text-muted-foreground">
              Shop chưa có chi nhánh / kho nào.
            </p>
          ) : (
            rows.map((row) => (
              <div
                key={row.id}
                className={cn(
                  "flex items-center justify-between gap-3 px-3 py-1.5",
                  row.stock === 0 &&
                    row.damaged === 0 &&
                    "text-muted-foreground",
                )}
              >
                <span className="min-w-0 truncate">
                  {row.name}
                  <span className="ml-1 text-[11px] text-muted-foreground">
                    {KIND_LABEL[row.kind]}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5 tabular-nums">
                  <span className="font-semibold">
                    {row.stock.toLocaleString("vi-VN")}
                  </span>
                  <span className="text-muted-foreground/60">|</span>
                  <span
                    className={cn(
                      row.damaged > 0
                        ? "font-semibold text-destructive"
                        : "text-destructive/60",
                    )}
                  >
                    {row.damaged.toLocaleString("vi-VN")}
                  </span>
                </span>
              </div>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

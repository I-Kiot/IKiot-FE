"use client";

import { useEffect, useMemo, useState } from "react";
import { Crosshair, Loader2, Search, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getApiErrorMessage } from "@/lib/api/staff-mapper";
import { warehouseLayoutApi } from "@/lib/api/warehouse-layout";
import { useLiveTick } from "@/hooks/use-live-refresh";
import { CHANGE_RESOURCES } from "@/types/change-feed";
import type { LayoutSearchMatch, StorageNodeDto } from "@/types/warehouse-layout";

const LIVE_RESOURCES = [CHANGE_RESOURCES.WAREHOUSE_LAYOUTS, CHANGE_RESOURCES.STOCK_UNITS] as const;
const DEBOUNCE_MS = 350;

interface Props {
  locationId: string;
  nodes: StorageNodeDto[];
  /** Các ô khớp (rỗng khi xoá từ khoá), để 2D / 3D sáng lên. */
  onMatchIds: (ids: string[]) => void;
  /** Bấm một dòng: chọn ô đó. */
  onPick: (nodeId: string) => void;
  /** "Đi tới": camera 3D bay tới các ô này. */
  onGoto: (nodeIds: string[]) => void;
}

/** Ô tìm serial / SKU / tên trên thanh công cụ; kết quả là danh sách ô khớp. */
export function LayoutSearch({ locationId, nodes, onMatchIds, onPick, onGoto }: Props) {
  const [q, setQ] = useState("");
  const [matches, setMatches] = useState<LayoutSearchMatch[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const liveTick = useLiveTick({ resources: LIVE_RESOURCES });
  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  // Gọi tìm sau khi ngừng gõ; từ khoá trống thì bỏ sáng.
  useEffect(() => {
    const term = q.trim();
    if (!term) return;
    let cancelled = false;
    const t = setTimeout(() => {
      setLoading(true);
      warehouseLayoutApi
        .search(locationId, term)
        .then((res) => {
          if (cancelled) return;
          setMatches(res.matches);
          setError(null);
          onMatchIds([...new Set(res.matches.map((m) => m.nodeId))]);
        })
        .catch((e) => {
          if (cancelled) return;
          setError(getApiErrorMessage(e));
          setMatches(null);
          onMatchIds([]);
        })
        .finally(() => !cancelled && setLoading(false));
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // onMatchIds ổn định do cha truyền setState.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, locationId, liveTick]);

  // Đổi từ khoá; xoá hết thì bỏ sáng ngay.
  const changeQuery = (v: string) => {
    setQ(v);
    if (!v.trim()) {
      setMatches(null);
      setError(null);
      onMatchIds([]);
    }
  };

  const nodeIds = useMemo(() => [...new Set((matches ?? []).map((m) => m.nodeId))], [matches]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <div className="relative w-72 max-w-full">
          <Search className="pointer-events-none absolute left-2 top-2 size-4 text-muted-foreground" />
          <Input
            className="h-8 pl-8 pr-8"
            placeholder="Tìm serial, SKU, tên hàng"
            value={q}
            onChange={(e) => changeQuery(e.target.value)}
          />
          {loading ? (
            <Loader2 className="absolute right-2 top-2 size-4 animate-spin text-muted-foreground" />
          ) : q ? (
            <button
              type="button"
              className="absolute right-2 top-2 text-muted-foreground hover:text-foreground"
              onClick={() => changeQuery("")}
              title="Xoá từ khoá"
            >
              <X className="size-4" />
            </button>
          ) : null}
        </div>
        {nodeIds.length > 0 ? (
          <Button size="sm" variant="outline" onClick={() => onGoto(nodeIds)}>
            <Crosshair className="size-4" />
            Đi tới ({nodeIds.length} ô)
          </Button>
        ) : null}
      </div>

      {error ? <p className="text-xs text-destructive">{error}</p> : null}
      {matches && !loading && matches.length === 0 ? (
        <p className="text-xs text-muted-foreground">Không thấy hàng khớp trong sơ đồ (chỉ tìm chiếc đã cất vào ô và hàng khai báo ở ô).</p>
      ) : null}
      {matches && matches.length > 0 ? (
        <div className="max-h-48 overflow-y-auto rounded-md border text-sm">
          {matches.map((m, i) => {
            const node = nodeById.get(m.nodeId);
            return (
              <button
                key={`${m.kind}-${m.nodeId}-${m.serialCode ?? m.productItemId}-${i}`}
                type="button"
                onClick={() => onPick(m.nodeId)}
                className="flex w-full items-center justify-between gap-3 px-3 py-1.5 text-left hover:bg-muted"
              >
                <span className="min-w-0 truncate">
                  <span className="font-mono">{m.kind === "UNIT" ? m.serialCode : m.sku}</span>
                  <span className="pl-2 text-xs text-muted-foreground">
                    {m.kind === "UNIT" ? `${m.sku} - ` : ""}
                    {m.productName}
                  </span>
                </span>
                <span className="shrink-0 text-xs">
                  <span className="font-mono">{node?.code ?? "?"}</span>
                  <span className="pl-2 text-muted-foreground">
                    {m.kind === "UNIT" ? "1 chiếc" : `≈ ${m.quantity}`}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { warehouseLayoutApi } from "@/lib/api/warehouse-layout";
import { getApiErrorMessage } from "@/lib/api/staff-mapper";
import { firstSpaceConflict, spaceConflictText, spaceItemOf } from "./layout-geometry";
import type { SpaceConflict } from "./layout-geometry";
import { layoutErrorMessage } from "./layout-errors";
import { getApiErrorBody } from "@/lib/api/error-codes";
import { useLiveTick } from "@/hooks/use-live-refresh";
import { CHANGE_RESOURCES } from "@/types/change-feed";
import type {
  OccupancyDto,
  StorageLayout,
  StorageLayoutDto,
  StorageLayoutPayload,
  StorageNodeDto,
} from "@/types/warehouse-layout";

// Mảng hằng ở cấp module để tham chiếu ổn định.
const LIVE_RESOURCES = [CHANGE_RESOURCES.WAREHOUSE_LAYOUTS, CHANGE_RESOURCES.STOCK_UNITS] as const;

/** Vị trí node gốc đã kéo / xoay nhưng chưa lưu. */
export interface NodeDraft {
  posX: number;
  posY: number;
  rotation: number;
}

/** Tải sơ đồ + độ đầy của một nơi, giữ bản nháp sắp xếp và `version` để lưu. */
export function useWarehouseLayout(locationId: string) {
  const [dto, setDto] = useState<StorageLayoutDto | null>(null);
  const [occupancy, setOccupancy] = useState<OccupancyDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, NodeDraft>>({});
  const [saving, setSaving] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  // Tải lại khi người khác đổi sơ đồ hoặc chuyển chiếc.
  const liveTick = useLiveTick({ resources: LIVE_RESOURCES });

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const layout = await warehouseLayoutApi.get(locationId);
        // Độ đầy lỗi thì vẫn hiện sơ đồ.
        const occ = layout.layout ? await warehouseLayoutApi.getOccupancy(locationId).catch(() => null) : null;
        if (cancelled) return;
        setDto(layout);
        setOccupancy(occ);
        setError(null);
      } catch (e) {
        if (!cancelled) setError(getApiErrorMessage(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [locationId, liveTick, reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  const layout: StorageLayout | null = dto?.layout ?? null;
  const version = layout?.version ?? 0;

  // Node đã áp bản nháp, để editor vẽ.
  const nodes: StorageNodeDto[] = useMemo(() => {
    const base = dto?.nodes ?? [];
    return base.map((n) => (drafts[n.id] ? { ...n, ...drafts[n.id] } : n));
  }, [dto, drafts]);

  const dirty = Object.keys(drafts).length > 0;

  // Vật vừa kéo / xoay đè vật khác, ra ngoài sàn: không cho lưu (BE cũng chặn).
  const draftConflict: SpaceConflict | null = useMemo(() => {
    const ids = new Set(Object.keys(drafts));
    if (ids.size === 0) return null;
    const changed = nodes.filter((n) => ids.has(n.id)).map((n) => spaceItemOf(n));
    return firstSpaceConflict(changed, nodes, dto?.layout ?? null);
  }, [drafts, nodes, dto]);

  /** Đổi vị trí / góc xoay một node gốc trong bản nháp. */
  const moveNode = useCallback(
    (id: string, patch: Partial<NodeDraft>) => {
      const node = dto?.nodes.find((n) => n.id === id);
      if (!node) return;
      setDrafts((prev) => {
        const current = prev[id] ?? { posX: node.posX, posY: node.posY, rotation: node.rotation };
        return { ...prev, [id]: { ...current, ...patch } };
      });
    },
    [dto],
  );

  const discardDraft = useCallback(() => setDrafts({}), []);

  /** Lưu bản nháp; lệch version thì báo, bỏ nháp và tải lại. */
  const saveArrangement = useCallback(async (): Promise<boolean> => {
    const ids = Object.keys(drafts);
    if (ids.length === 0 || !layout) return true;
    if (draftConflict) {
      toast.error(`Chưa lưu được: ${spaceConflictText(draftConflict)}`);
      return false;
    }
    setSaving(true);
    try {
      const result = await warehouseLayoutApi.saveArrangement(locationId, {
        version: layout.version,
        nodes: ids.map((id) => ({ id, ...drafts[id] })),
      });
      setDrafts({});
      setDto((prev) =>
        prev && prev.layout ? { ...prev, layout: { ...prev.layout, version: result.version }, nodes: result.nodes } : prev,
      );
      toast.success("Đã lưu sắp xếp");
      return true;
    } catch (e) {
      if (getApiErrorBody(e)?.code === "STORAGE_LAYOUT_STALE") {
        toast.error(getApiErrorMessage(e));
        setDrafts({});
        reload();
      } else {
        toast.error(layoutErrorMessage(e));
      }
      return false;
    } finally {
      setSaving(false);
    }
  }, [drafts, draftConflict, layout, locationId, reload]);

  /** Tạo mặt bằng hoặc đổi kích thước (gửi version khi đã có layout). */
  const saveLayoutSize = useCallback(
    async (payload: StorageLayoutPayload): Promise<boolean> => {
      setSaving(true);
      try {
        const saved = await warehouseLayoutApi.upsert(locationId, {
          ...payload,
          version: layout ? layout.version : undefined,
        });
        setDto((prev) => ({ layout: saved, nodes: prev?.nodes ?? [], templates: prev?.templates ?? [] }));
        toast.success(layout ? "Đã cập nhật mặt bằng" : "Đã tạo mặt bằng");
        return true;
      } catch (e) {
        toast.error(layoutErrorMessage(e));
        if (getApiErrorBody(e)?.code === "STORAGE_LAYOUT_STALE") reload();
        return false;
      } finally {
        setSaving(false);
      }
    },
    [layout, locationId, reload],
  );

  return {
    layout,
    version,
    nodes,
    templates: dto?.templates ?? [],
    occupancy,
    loading,
    error,
    saving,
    dirty,
    draftConflict,
    drafts,
    moveNode,
    discardDraft,
    saveArrangement,
    saveLayoutSize,
    reload,
  };
}

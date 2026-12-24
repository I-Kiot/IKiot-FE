import client from "./client";
import type {
  ArrangementPayload,
  ArrangementResult,
  CreateNodePayload,
  CreateRackPayload,
  CreateRackResult,
  LayoutSearchResult,
  NodeContentsDto,
  NodePlacement,
  OccupancyDto,
  PlacementPayload,
  RackSpec,
  RackTemplate,
  RackTemplatePayload,
  RackTemplateUpdatePayload,
  StorageLayout,
  StorageLayoutDto,
  StorageLayoutPayload,
  StorageNodeDto,
  UpdateNodePayload,
} from "@/types/warehouse-layout";

/** Sơ đồ kho / chi nhánh theo `locationId` (hợp đồng mục 3B của plan). */
export const warehouseLayoutApi = {
  /** GET /warehouse-layouts/:locationId */
  get: async (locationId: string): Promise<StorageLayoutDto> => {
    const res = await client.get<{ data: StorageLayoutDto }>(`/warehouse-layouts/${locationId}`);
    return res.data.data;
  },

  /** PUT /warehouse-layouts/:locationId - tạo hoặc đổi kích thước mặt bằng. */
  upsert: async (locationId: string, payload: StorageLayoutPayload): Promise<StorageLayout> => {
    const res = await client.put<{ data: StorageLayout }>(`/warehouse-layouts/${locationId}`, payload);
    return res.data.data;
  },

  /** PUT /warehouse-layouts/:locationId/arrangement - lệch version thì 409 STORAGE_LAYOUT_STALE. */
  saveArrangement: async (locationId: string, payload: ArrangementPayload): Promise<ArrangementResult> => {
    const res = await client.put<{ data: ArrangementResult }>(
      `/warehouse-layouts/${locationId}/arrangement`,
      payload,
    );
    return res.data.data;
  },

  /** POST /warehouse-layouts/:locationId/nodes */
  createNode: async (locationId: string, payload: CreateNodePayload): Promise<StorageNodeDto> => {
    const res = await client.post<{ data: StorageNodeDto }>(`/warehouse-layouts/${locationId}/nodes`, payload);
    return res.data.data;
  },

  /** POST /warehouse-layouts/:locationId/racks - BE tự sinh LEVEL + BIN. */
  createRack: async (locationId: string, payload: CreateRackPayload): Promise<CreateRackResult> => {
    const res = await client.post<{ data: CreateRackResult }>(`/warehouse-layouts/${locationId}/racks`, payload);
    return res.data.data;
  },

  /** GET /warehouse-layouts/:locationId/occupancy */
  getOccupancy: async (locationId: string): Promise<OccupancyDto> => {
    const res = await client.get<{ data: OccupancyDto }>(`/warehouse-layouts/${locationId}/occupancy`);
    return res.data.data;
  },

  /** GET /warehouse-layouts/:locationId/search?q= */
  search: async (locationId: string, q: string): Promise<LayoutSearchResult> => {
    const res = await client.get<{ data: LayoutSearchResult }>(`/warehouse-layouts/${locationId}/search`, {
      params: { q },
    });
    return res.data.data;
  },
};

/** Từng vị trí (`/storage-nodes/:id`). */
export const storageNodeApi = {
  /** PATCH /storage-nodes/:id */
  update: async (id: string, payload: UpdateNodePayload): Promise<StorageNodeDto> => {
    const res = await client.patch<{ data: StorageNodeDto }>(`/storage-nodes/${id}`, payload);
    return res.data.data;
  },

  /** PUT /storage-nodes/:id/rack-spec - dựng lại các con; còn hàng thì 409 STORAGE_NODE_NOT_EMPTY. */
  setRackSpec: async (id: string, spec: RackSpec): Promise<CreateRackResult> => {
    const res = await client.put<{ data: CreateRackResult }>(`/storage-nodes/${id}/rack-spec`, { spec });
    return res.data.data;
  },

  /** PUT /storage-nodes/:id/level-heights - đổi chiều cao các tầng, giữ ô và hàng; tầng trên dịch theo. */
  setLevelHeights: async (id: string, levelHeights: number[]): Promise<CreateRackResult> => {
    const res = await client.put<{ data: CreateRackResult }>(`/storage-nodes/${id}/level-heights`, { levelHeights });
    return res.data.data;
  },

  /** DELETE /storage-nodes/:id - xoá mềm cả cây con. */
  remove: async (id: string): Promise<void> => {
    await client.delete(`/storage-nodes/${id}`);
  },

  /** GET /storage-nodes/:id/contents */
  getContents: async (id: string): Promise<NodeContentsDto> => {
    const res = await client.get<{ data: NodeContentsDto }>(`/storage-nodes/${id}/contents`);
    return res.data.data;
  },

  /** PUT /storage-nodes/:id/placements/:productItemId */
  setPlacement: async (id: string, productItemId: string, payload: PlacementPayload): Promise<NodePlacement> => {
    const res = await client.put<{ data: NodePlacement }>(
      `/storage-nodes/${id}/placements/${productItemId}`,
      payload,
    );
    return res.data.data;
  },

  /** DELETE /storage-nodes/:id/placements/:productItemId */
  removePlacement: async (id: string, productItemId: string): Promise<void> => {
    await client.delete(`/storage-nodes/${id}/placements/${productItemId}`);
  },
};

export const rackTemplateApi = {
  getList: async (): Promise<RackTemplate[]> => {
    const res = await client.get<{ data: RackTemplate[] }>("/rack-templates");
    return res.data.data;
  },

  create: async (payload: RackTemplatePayload): Promise<RackTemplate> => {
    const res = await client.post<{ data: RackTemplate }>("/rack-templates", payload);
    return res.data.data;
  },

  update: async (id: string, payload: RackTemplateUpdatePayload): Promise<RackTemplate> => {
    const res = await client.patch<{ data: RackTemplate }>(`/rack-templates/${id}`, payload);
    return res.data.data;
  },

  remove: async (id: string): Promise<void> => {
    await client.delete(`/rack-templates/${id}`);
  },
};

import client from "./client";
import type {
  CorrectSerialPayload,
  CorrectSerialResult,
  MoveUnitsPayload,
  MoveUnitsResult,
  SetTrackingResult,
  StockUnitDetail,
  StockUnitListResponse,
  StockUnitQueryParams,
  TrackingMode,
} from "@/types/stock-unit";

export const stockUnitApi = {
  /** Danh sách chiếc, kèm đếm theo trạng thái. */
  getList: async (params?: StockUnitQueryParams): Promise<StockUnitListResponse> => {
    const res = await client.get<StockUnitListResponse & { success: boolean }>("/stock-units", { params });
    const { data, pagination, summary } = res.data;
    return { data, pagination, summary: summary ?? { byStatus: {} } };
  },

  /** Sửa serial hãng nhập sai; BE chỉ cho mã MANUFACTURER, chiếc còn trong kho. */
  correctSerial: async (id: string, payload: CorrectSerialPayload): Promise<CorrectSerialResult> => {
    const res = await client.patch<{ data: CorrectSerialResult }>(
      `/stock-units/${encodeURIComponent(id)}/serial`,
      payload,
    );
    return res.data.data;
  },

  getById: async (id: string): Promise<StockUnitDetail> => {
    const res = await client.get<{ data: StockUnitDetail }>(`/stock-units/${encodeURIComponent(id)}`);
    return res.data.data;
  },

  /** Tra theo serial; không có thì BE trả 404 `STOCK_UNIT_NOT_FOUND`. */
  getBySerial: async (serial: string): Promise<StockUnitDetail> => {
    const res = await client.get<{ data: StockUnitDetail }>(`/stock-units/by-serial/${encodeURIComponent(serial)}`);
    return res.data.data;
  },

  /** Bật / tắt theo dõi từng chiếc của một SKU. */
  setTracking: async (productItemId: string, mode: TrackingMode): Promise<SetTrackingResult> => {
    const res = await client.put<{ data: SetTrackingResult }>(
      `/stock-units/items/${encodeURIComponent(productItemId)}/tracking`,
      { mode },
    );
    return res.data.data;
  },

  /** Cất / đổi ô cho các chiếc. */
  move: async (payload: MoveUnitsPayload): Promise<MoveUnitsResult> => {
    const res = await client.post<{ data: MoveUnitsResult }>("/stock-units/move", payload);
    return res.data.data;
  },
};

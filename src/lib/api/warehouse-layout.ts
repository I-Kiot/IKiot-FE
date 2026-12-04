import client from "./client";
import type { RackTemplate, RackTemplatePayload, RackTemplateUpdatePayload } from "@/types/warehouse-layout";

// Phần layout / node / placement để FE-5 bổ sung.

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

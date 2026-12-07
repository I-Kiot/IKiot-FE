import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { branchApi } from "@/lib/api/branch";
import { branchIdOf } from "@/lib/location-key";
import { useAuthStore } from "@/store/auth-store";
import type { Branch } from "@/types/branch";

/** Một nơi bán: chi nhánh ở /check-out, chi nhánh hoặc kho ở màn tạo đơn. */
export interface SalesPlace {
  id: string;
  name: string;
  type?: "BRANCH" | "WAREHOUSE";
  defaultFulfillmentLocationId?: string | null;
}

export interface SalesBranch {
  /** Nơi ghi nhận đơn; "" cho tới khi người bán chọn. */
  branchId: string;
  /** True khi switcher hoặc tài khoản đã cố định chi nhánh: selector không được đổi. */
  locked: boolean;
  branches: SalesPlace[];
  ready: boolean;
  setBranchId: (id: string) => void;
}

/** One "nơi bán" shared by both tabs of /check-out. */
export function useSalesBranch(): SalesBranch {
  const locationKey = useAuthStore((state) => state.locationKey);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [ready, setReady] = useState(false);
  const [picked, setPicked] = useState("");
  // Chi nhánh ghim ở ô chọn nơi (nhân viên luôn bị ghim vào chi nhánh được gán); rỗng thì người bán tự chọn.
  const locked = branchIdOf(locationKey) ?? "";

  useEffect(() => {
    let stale = false;
    branchApi
      .getList({ limit: 100 })
      .then((res) => {
        if (!stale) setBranches(res.data || []);
      })
      .catch(() => toast.error("Không tải được danh sách chi nhánh"))
      .finally(() => {
        if (!stale) setReady(true);
      });
    return () => {
      stale = true;
    };
  }, []);

  // Chi nhánh đã ghim không đổi được từ đây.
  const setBranchId = useCallback(
    (id: string) => {
      if (!locked) setPicked(id);
    },
    [locked],
  );

  const branchId = locked || picked || (branches.length === 1 ? branches[0].id : "");
  return {
    branchId,
    locked: Boolean(locked),
    branches,
    ready,
    setBranchId,
  };
}

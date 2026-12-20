"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { canManageCashDrawer } from "@/components/sidebar/constants/role-permissions";
import { getApiErrorBody } from "@/lib/api/error-codes";
import { useAuth } from "@/store/hooks/use-auth";
import { DrawerShortageSummary, TopUpDrawerDialog } from "./top-up-drawer-dialog";

type Shortage =
  | { kind: "NONE_OPEN" }
  | { kind: "INSUFFICIENT"; sessionId: string; balance: number; required: number; shortfall: number };

/** Khoản chi tiền mặt bị chặn vì két: chưa mở, hoặc không đủ tiền. Lỗi khác trả `null`. */
export function drawerShortageOf(error: unknown): Shortage | null {
  const body = getApiErrorBody(error);
  if (body?.code === "CASH_DRAWER_NONE_OPEN") return { kind: "NONE_OPEN" };
  if (body?.code !== "CASH_DRAWER_INSUFFICIENT") return null;
  const { sessionId, balance, required, shortfall } = body;
  if (
    typeof sessionId !== "string" ||
    typeof balance !== "number" ||
    typeof required !== "number" ||
    typeof shortfall !== "number"
  ) {
    return null;
  }
  return { kind: "INSUFFICIENT", sessionId, balance, required, shortfall };
}

interface ShortageOptions {
  /** Làm lại đúng việc vừa bị chặn, sau khi két đã đủ tiền. */
  retry: () => void;
  /** Tên việc đó, đứng sau "Nạp và …": "thanh toán", "hoàn tiền". */
  action: string;
  /** Lý do điền sẵn cho lần nạp. */
  reason: string;
  /** Cách khác không cần nạp tiền, vd. đổi sang chuyển khoản. */
  hint?: string;
}

/**
 * Mọi màn chi tiền mặt dùng chung: gọi `handleShortage(error, …)` trong `catch`, trả `true` nghĩa là lỗi thuộc về két
 * và hộp thoại đã mở (nơi gọi không báo lỗi nữa). Đặt `shortageDialog` vào JSX của màn.
 */
export function useDrawerShortage(): {
  handleShortage: (error: unknown, options: ShortageOptions) => boolean;
  shortageDialog: ReactNode;
  isShortageOpen: boolean;
} {
  const { user } = useAuth();
  const [state, setState] = useState<{ shortage: Shortage; options: ShortageOptions; id: number } | null>(null);
  const [open, setOpen] = useState(false);
  const canTopUp = canManageCashDrawer(user?.role);

  const handleShortage = (error: unknown, options: ShortageOptions) => {
    const shortage = drawerShortageOf(error);
    if (!shortage) return false;
    setState((previous) => ({ shortage, options, id: (previous?.id ?? 0) + 1 }));
    setOpen(true);
    return true;
  };

  let shortageDialog: ReactNode = null;
  if (state) {
    const { shortage, options } = state;
    if (shortage.kind === "INSUFFICIENT" && canTopUp) {
      shortageDialog = (
        <TopUpDrawerDialog
          key={state.id}
          open={open}
          onOpenChange={setOpen}
          sessionId={shortage.sessionId}
          balance={shortage.balance}
          shortage={{ required: shortage.required, shortfall: shortage.shortfall }}
          defaultReason={options.reason}
          continueLabel={options.action}
          hint={options.hint}
          onToppedUp={options.retry}
        />
      );
    } else {
      shortageDialog = (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>
                {shortage.kind === "NONE_OPEN" ? "Chi nhánh chưa mở két" : "Két không đủ tiền mặt"}
              </DialogTitle>
              <DialogDescription>
                {shortage.kind === "NONE_OPEN"
                  ? `Phải mở két trước khi chi tiền mặt.${canTopUp ? "" : " Nhờ người có quyền mở két mở giúp."}`
                  : "Nhờ người có quyền mở két nạp thêm tiền vào két, rồi bấm Thử lại."}
                {options.hint ? ` ${options.hint}` : ""}
              </DialogDescription>
            </DialogHeader>
            {shortage.kind === "INSUFFICIENT" && <DrawerShortageSummary {...shortage} />}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} className="cursor-pointer">
                Đóng
              </Button>
              {shortage.kind === "NONE_OPEN" && canTopUp && (
                <Button asChild variant="outline">
                  {/* Tab mới: giỏ hàng / số liệu đang nhập ở màn này không mất. */}
                  <Link href="/cash-drawers" target="_blank">
                    Mở két
                  </Link>
                </Button>
              )}
              <Button
                type="button"
                onClick={() => {
                  setOpen(false);
                  options.retry();
                }}
                className="cursor-pointer"
              >
                Thử lại
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      );
    }
  }

  return { handleShortage, shortageDialog, isShortageOpen: open };
}

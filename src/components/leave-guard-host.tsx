"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { answerLeave, confirmLeave, useLeaveGuardState } from "@/lib/leave-guard";

// Đánh dấu mục lịch sử "chặn Back" do host tự thêm.
const TRAP_KEY = "__leaveGuard";

const isTrapEntry = () => !!(window.history.state as Record<string, unknown> | null)?.[TRAP_KEY];

/** Gắn một lần ở layout: chặn link, Back, đóng tab khi có việc dở, và hiện dialog xác nhận. */
export function LeaveGuardHost() {
  const { active, pending } = useLeaveGuardState();
  const router = useRouter();

  useEffect(() => {
    if (!active) return;

    // Đóng / tải lại tab, gõ URL khác: trình duyệt chỉ cho hiện hộp hỏi của chính nó.
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };

    // Bấm link trong app (sidebar, breadcrumb...): chặn ở capture của document, trước handler của Next Link.
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor || (anchor.target && anchor.target !== "_self") || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      // Link về đúng trang đang đứng (chỉ khác #) không làm mất gì.
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      e.preventDefault();
      e.stopPropagation();
      void confirmLeave().then((leave) => {
        if (leave) router.push(`${url.pathname}${url.search}${url.hash}`);
      });
    };

    // Back của trình duyệt: không huỷ được popstate, nên đệm một mục lịch sử cùng URL. Back rời mục đệm
    // (vẫn trang này) thì hỏi: ở lại thì đệm lại, thoát thì Back thêm một bước. Giữ nguyên state của Next
    // (`__NA`...) trong mục đệm, không thì App Router tải lại cả trang khi quay về nó.
    let bypass = false;
    const arm = () => {
      if (isTrapEntry()) return;
      window.history.pushState({ ...(window.history.state ?? {}), [TRAP_KEY]: true }, "", window.location.href);
    };
    const onPopState = () => {
      if (bypass) {
        bypass = false;
        return;
      }
      if (isTrapEntry()) return;
      void confirmLeave().then((leave) => {
        if (leave) {
          bypass = true;
          window.history.back();
        } else {
          arm();
        }
      });
    };

    arm();
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPopState);
      // Mục đệm ở lại trong lịch sử (cùng URL): gỡ bằng history.back() sẽ đua với lần đệm kế tiếp nếu việc
      // dở bật lại ngay, nên để nguyên; nó chỉ tốn thêm một lần Back và lần bật sau dùng lại nó.
    };
  }, [active, router]);

  return (
    <Dialog open={!!pending} onOpenChange={(open) => !open && answerLeave(false)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Thoát khi chưa xong?</DialogTitle>
          <DialogDescription>{pending?.message}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => answerLeave(false)} autoFocus>
            Ở lại
          </Button>
          <Button variant="destructive" onClick={() => answerLeave(true)}>
            Thoát
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

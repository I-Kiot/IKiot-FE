"use client";

import * as React from "react";
import { PermissionButton } from "@/components/permission-button";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { CommandSearch, SearchTrigger } from "@/components/command-search";
import { ModeToggle } from "@/components/mode-toggle";
import { Logo } from "@/components/logo";
import { ShoppingCart } from "lucide-react";
import { useAuthStore } from "@/store/auth-store";
import { NotificationBell } from "@/components/notification-bell";
import { AdminNotificationBell } from "@/components/admin-notification-bell";
import { canOpenCheckout } from "@/components/sidebar/utils/get-sidebar";

export function SiteHeader() {
  const { user } = useAuthStore();
  const [searchOpen, setSearchOpen] = React.useState(false);

  React.useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setSearchOpen((open) => !open);
      }
    };

    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, []);

  return (
    <>
      <header className="sticky top-0 z-30 flex h-(--header-height) shrink-0 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)">
        <div className="flex w-full items-center gap-1 px-4 py-3 lg:gap-2 lg:px-6">
          <SidebarTrigger className="-ml-1" />
          <Separator
            orientation="vertical"
            className="mx-2 data-[orientation=vertical]:h-4"
          />
          <div className="flex-1 max-w-sm">
            <SearchTrigger onClick={() => setSearchOpen(true)} />
          </div>
          <div className="ml-auto flex items-center gap-2">
            {/* Tài khoản nền tảng không bán hàng nên không có nút này. */}
            {user?.role !== "ADMIN" && (
              <PermissionButton
                allowed={canOpenCheckout(user?.role)}
                permission="orders:create"
                variant="default"
                asChild
                size="sm"
                className="hidden sm:flex mr-1"
              >
                <a
                  href="/check-out"
                  rel="noopener noreferrer"
                  target="_blank"
                  className="flex items-center"
                >
                  <ShoppingCart className="h-4 w-4 mr-2" />
                  Bán tại quầy
                </a>
              </PermissionButton>
            )}
            {user?.role === "ADMIN" ? <AdminNotificationBell /> : <NotificationBell />}
            <ModeToggle />
            {/* Thương hiệu ngoài cùng bên phải: tên rồi đến logo, giống thanh điều hướng trang landing. */}
            <Separator
              orientation="vertical"
              className="mx-1 data-[orientation=vertical]:h-4"
            />
            <div className="flex items-center gap-2">
              <span className="hidden font-bold sm:inline">iKiot</span>
              <Logo size={28} />
            </div>
          </div>
        </div>
      </header>
      <CommandSearch open={searchOpen} onOpenChange={setSearchOpen} />
    </>
  );
}

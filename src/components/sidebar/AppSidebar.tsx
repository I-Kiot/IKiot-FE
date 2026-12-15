"use client";

import * as React from "react";
import { BranchSwitcher } from "@/components/switcher/branch-switcher";
import { SidebarNotification } from "./SidebarNotification";
import { NavMain } from "./NavMain";
import { NavUser } from "./NavUser";
import { Logo } from "@/components/logo";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
} from "@/components/ui/sidebar";

import { useAuthStore } from "@/store/auth-store";
import { useShopProfileStore } from "@/store/shop-profile-store";
import { getFilteredSidebar } from "./utils/get-sidebar";
import { getUserRoleLabel } from "@/types/role";

const defaultUserData = {
  name: "iKiot",
  roleLabel: "-",
  avatar: "",
};

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { user } = useAuthStore();

  const formattedUser = React.useMemo(() => {
    if (!user) {
      return defaultUserData;
    }
    // Dòng 1 là họ tên, dòng 2 là tên vai trò của tài khoản.
    const name =
      [user.profile?.lastName, user.profile?.firstName]
        .filter(Boolean)
        .join(" ")
        .trim() ||
      user.email ||
      defaultUserData.name;
    return {
      name,
      roleLabel: user.roleName?.trim() || getUserRoleLabel(user.role),
      avatar: user.profile?.avatarUrl || "",
    };
  }, [user]);

  // Tên và logo shop cho khung chọn chi nhánh và bản in hoá đơn. ADMIN không thuộc shop nào.
  const loadShopProfile = useShopProfileStore((s) => s.load);
  React.useEffect(() => {
    void loadShopProfile(user?.role === "ADMIN" ? null : user?.tenantId);
  }, [loadShopProfile, user?.role, user?.tenantId]);

  const navGroups = React.useMemo(
    () => getFilteredSidebar(user?.role),
    [user?.role],
  );

  return (
    <Sidebar {...props}>
      <SidebarHeader>
        {user?.role === "ADMIN" ? (
          <div className="flex items-center gap-2.5 px-3 py-2">
            <Logo size={28} className="shrink-0" />
            <span className="font-semibold text-sm tracking-tight text-neutral-900 dark:text-neutral-100">
              iKiot Admin
            </span>
          </div>
        ) : (
          <BranchSwitcher />
        )}
      </SidebarHeader>

      <SidebarContent>
        {navGroups.map((group) => (
          <NavMain key={group.label} label={group.label} items={group.items} />
        ))}
      </SidebarContent>

      <SidebarFooter>
        <NavUser user={formattedUser} role={user?.role} />
      </SidebarFooter>
    </Sidebar>
  );
}

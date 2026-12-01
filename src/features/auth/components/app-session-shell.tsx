"use client";

import { BootScreen } from "@/components/feedback/boot-screen";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/features/auth/state/auth-provider";
import { clearCageQueues } from "@/features/harvest-lots/cage-write-queue";

function getInitials(displayName: string): string {
  return displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((part) => part[0]?.toLocaleUpperCase("vi"))
    .join("");
}

export function AppSessionShell({ children }: { children: ReactNode }) {
  const { logout, state } = useAuth();
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useEffect(() => {
    if (state.status === "anonymous" && !isLoggingOut) {
      router.replace("/login");
    }
  }, [isLoggingOut, router, state.status]);

  async function handleLogout() {
    if (isLoggingOut) return;

    setIsLoggingOut(true);
    // Cages typed for the weighing sheet belong to the account that signed out.
    clearCageQueues();
    router.replace("/login");
    try {
      await logout();
    } catch {
      // Local auth state is already cleared. Offline/server retry is handled
      // only after its contract is confirmed.
    } finally {
      setIsLoggingOut(false);
    }
  }

  if (state.status !== "authenticated") {
    return (
      <BootScreen
        message={state.status === "loading" ? "Đang kiểm tra phiên đăng nhập..." : "Đang chuyển về trang đăng nhập..."}
      />
    );
  }

  const account = state.account;

  return (
    <AppShell
      access={account.access}
      accountInitials={getInitials(account.displayName)}
      accountLabel={account.displayName}
      accountRole={account.primaryRoleLabel}
      accountScope={account.scopeLabel}
      isLoggingOut={isLoggingOut}
      onLogout={handleLogout}
    >
      {children}
    </AppShell>
  );
}

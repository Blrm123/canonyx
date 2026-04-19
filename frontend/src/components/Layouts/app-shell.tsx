"use client";

import { Header } from "@/components/Layouts/header";
import { usePathname } from "next/navigation";
import type { PropsWithChildren } from "react";

const PUBLIC_ROUTES = new Set(["/", "/login", "/signup", "/dashboard", "/monitor", "/chat", "/history", "/actions"]);

export function AppShell({ children }: PropsWithChildren) {
  const pathname = usePathname();
  const isPublicRoute = PUBLIC_ROUTES.has(pathname);

  if (isPublicRoute) {
    return <main className="min-h-screen">{children}</main>;
  }

  return (
    <div className="min-h-screen w-full bg-gray-2 dark:bg-[#020d1a]">
      <Header />

      <main className="isolate mx-auto w-full max-w-screen-2xl overflow-hidden p-4 md:p-6 2xl:p-10">
        {children}
      </main>
    </div>
  );
}

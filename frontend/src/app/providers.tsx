"use client";

import { SidebarProvider } from "@/components/Layouts/sidebar/sidebar-context";
import { ThemeProvider } from "next-themes";
import { DriverAlertSystem } from "@/components/alerts/DriverAlertSystem";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider defaultTheme="light" attribute="class">
      <SidebarProvider>
        <DriverAlertSystem />
        {children}
      </SidebarProvider>
    </ThemeProvider>
  );
}

"use client";

import { cn } from "@/lib/utils";
import * as React from "react";

type DropdownCtx = {
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
};

const Ctx = React.createContext<DropdownCtx | null>(null);

function useCtx() {
  const ctx = React.useContext(Ctx);
  if (!ctx) throw new Error("DropdownMenu components must be used together");
  return ctx;
}

export function DropdownMenu({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  return <Ctx.Provider value={{ open, setOpen }}><div className="relative">{children}</div></Ctx.Provider>;
}

export function DropdownMenuTrigger({ asChild, children }: { asChild?: boolean; children: React.ReactNode }) {
  const { open, setOpen } = useCtx();
  if (asChild && React.isValidElement(children)) {
    const child = children as React.ReactElement<{ onClick?: () => void }>;
    return React.cloneElement(child, {
      onClick: () => setOpen(!open),
    });
  }

  return <button onClick={() => setOpen(!open)}>{children}</button>;
}

export function DropdownMenuContent({ className, children }: { className?: string; children: React.ReactNode }) {
  const { open, setOpen } = useCtx();
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    function onClick(e: MouseEvent) {
      if (!ref.current) return;
      if (!ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open, setOpen]);

  if (!open) return null;

  return (
    <div
      ref={ref}
      className={cn(
        "absolute right-0 z-50 mt-2 min-w-[190px] rounded-lg border border-[#1e3a5f] bg-[#0d1424] p-1",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function DropdownMenuItem({ className, onClick, children }: { className?: string; onClick?: () => void; children: React.ReactNode }) {
  const { setOpen } = useCtx();
  return (
    <button
      className={cn(
        "flex w-full items-center rounded-md px-3 py-2 text-left text-sm text-[#f0f4ff] hover:bg-[#1e3a5f]/40",
        className,
      )}
      onClick={() => {
        onClick?.();
        setOpen(false);
      }}
    >
      {children}
    </button>
  );
}

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium",
  {
    variants: {
      variant: {
        default: "border-[#1e3a5f] text-[#f0f4ff]",
        danger: "border-[#ef4444]/50 bg-[#ef4444]/10 text-[#ef4444]",
        warning: "border-[#f59e0b]/50 bg-[#f59e0b]/10 text-[#f59e0b]",
        success: "border-[#22c55e]/50 bg-[#22c55e]/10 text-[#22c55e]",
        cyan: "border-[#00c8ff]/50 bg-[#00c8ff]/10 text-[#00c8ff]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

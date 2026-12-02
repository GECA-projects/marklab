import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "border-[#e6e8ee] bg-[#f7f8fa] text-[#374151]",
        navy: "border-[#1a1b1e]/15 bg-[#1a1b1e] text-white",
        indigo: "border-[#146ef5]/20 bg-[#146ef5]/10 text-[#146ef5]",
        success: "border-[#16b33e]/20 bg-[#16b33e]/10 text-[#128a30]",
        pink: "border-[#f62a7c]/20 bg-[#f62a7c]/10 text-[#d61a68]",
        warning: "border-amber-200 bg-amber-50 text-amber-800",
        destructive: "border-red-200 bg-red-50 text-red-700",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

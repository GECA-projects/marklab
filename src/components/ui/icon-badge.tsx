import * as React from "react";
import { cn } from "@/lib/utils";

export type AccentTone = "green" | "blue" | "pink";

const TONE_CLASSES: Record<
  AccentTone,
  { ring: string; fill: string }
> = {
  green: {
    ring: "border-[#16b33e]/30 bg-[#16b33e]/10",
    fill: "bg-[#16b33e] text-white",
  },
  blue: {
    ring: "border-[#146ef5]/30 bg-[#146ef5]/10",
    fill: "bg-[#146ef5] text-white",
  },
  pink: {
    ring: "border-[#f62a7c]/30 bg-[#f62a7c]/10",
    fill: "bg-[#f62a7c] text-white",
  },
};

export function IconBadge({
  tone,
  children,
  className,
}: {
  tone: AccentTone;
  children: React.ReactNode;
  className?: string;
}) {
  const styles = TONE_CLASSES[tone];
  return (
    <span
      className={cn(
        "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 p-[3px]",
        styles.ring,
        className,
      )}
    >
      <span
        className={cn(
          "flex h-full w-full items-center justify-center rounded-full shadow-xs",
          styles.fill,
        )}
      >
        {children}
      </span>
    </span>
  );
}

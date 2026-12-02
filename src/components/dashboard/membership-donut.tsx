import * as React from "react";

export interface RingSegment {
  label: string;
  count: number;
  color: string;
  hatchClass: string;
}

export function MembershipDonut({
  total,
  centerLabel,
  segments,
}: {
  total: number;
  centerLabel: string;
  segments: RingSegment[];
}) {
  const radius = 62;
  const strokeWidth = 14;
  const circumference = 2 * Math.PI * radius;
  const safeTotal = total > 0 ? total : 1;

  // Gap between arcs for crisp segmented appearance matching reference
  const nonZero = segments.filter((s) => s.count > 0);
  const gapLen = nonZero.length > 1 ? 10 : 0;

  const arcs = nonZero.reduce<
    Array<
      RingSegment & {
        drawLen: number;
        dashOffset: number;
        pct: number;
        nextOffset: number;
      }
    >
  >((acc, seg) => {
    const startOffset = acc.length > 0 ? acc[acc.length - 1]!.nextOffset : 0;
    const rawLen = (seg.count / safeTotal) * circumference;
    const drawLen = Math.max(0, rawLen - gapLen);
    return [
      ...acc,
      {
        ...seg,
        drawLen,
        dashOffset: -startOffset,
        pct: Math.round((seg.count / safeTotal) * 100),
        nextOffset: startOffset + rawLen,
      },
    ];
  }, []);

  const lead = arcs[0];

  return (
    <div className="flex flex-col items-center">
      <div className="relative flex h-44 w-44 items-center justify-center">
        <svg
          viewBox="0 0 160 160"
          className="h-full w-full -rotate-90"
          aria-label={centerLabel}
        >
          <circle
            cx="80"
            cy="80"
            r={radius}
            fill="none"
            stroke="#f2f3f6"
            strokeWidth={strokeWidth}
          />
          {arcs.map((arc) => (
            <circle
              key={arc.label}
              cx="80"
              cy="80"
              r={radius}
              fill="none"
              stroke={arc.color}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={`${arc.drawLen} ${circumference}`}
              strokeDashoffset={arc.dashOffset}
            />
          ))}
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[32px] font-medium leading-none tracking-[-0.03em] tabular-nums text-[#111318]">
            {total}
          </span>
          <span className="mt-1 text-xs font-medium text-[#6b7280]">
            {centerLabel}
          </span>
        </div>

        {lead ? (
          <div className="absolute -left-2 top-3 inline-flex items-center gap-1.5 rounded-full border border-[#e6e8ee] bg-white px-2.5 py-1 text-[11px] font-medium text-[#111318] shadow-xs">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: lead.color }}
            />
            <span>
              {lead.count} ({lead.pct}%)
            </span>
          </div>
        ) : null}
      </div>

      <div className="mt-5 w-full space-y-3.5">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.count / total) * 100) : 0;
          return (
            <div key={seg.label} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#6b7280]">{seg.label}</span>
                <span className="tabular-nums font-medium text-[#111318]">
                  {seg.count}
                  <span className="text-[#9ca3af]">/{total}</span>
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#f2f3f6]">
                <div
                  className={`h-full rounded-full transition-all ${seg.hatchClass}`}
                  style={{ width: `${Math.max(pct, seg.count > 0 ? 6 : 0)}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

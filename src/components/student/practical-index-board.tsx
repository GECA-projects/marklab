"use client";

import * as React from "react";
import type { SubjectPracticalIndexView } from "@/lib/data/evaluation-store";
import { PracticalIndexTable } from "@/components/index/practical-index-table";
import { EmptyState } from "@/components/feedback/state-views";

export function PracticalIndexBoard({
  indexes,
}: {
  indexes: SubjectPracticalIndexView[];
}) {
  const [selectedOfferingId, setSelectedOfferingId] = React.useState(
    indexes[0]?.subjectOfferingId ?? "",
  );

  if (indexes.length === 0) {
    return (
      <EmptyState
        title="No practical subjects enrolled"
        description="Your subject-specific digital practical index will appear here once you are enrolled in practical subjects."
      />
    );
  }

  const active =
    indexes.find((i) => i.subjectOfferingId === selectedOfferingId) ??
    indexes[0]!;

  return (
    <div className="space-y-4">
      {indexes.length > 1 ? (
        <div className="flex flex-wrap gap-2">
          {indexes.map((idx) => (
            <button
              key={idx.subjectOfferingId}
              type="button"
              onClick={() => setSelectedOfferingId(idx.subjectOfferingId)}
              className={`cursor-pointer rounded-full px-4 py-2 text-xs font-medium transition-all ${
                active.subjectOfferingId === idx.subjectOfferingId
                  ? "bg-[#1a1b1e] text-white"
                  : "bg-white text-[#4b5563] ring-1 ring-black/[0.05] hover:bg-[#f0f1f5]"
              }`}
            >
              {idx.subjectShortName} ({idx.subjectCode}) · {idx.completedCount}/
              {idx.totalPracticals}
            </button>
          ))}
        </div>
      ) : null}

      <PracticalIndexTable index={active} mode="student" />
    </div>
  );
}

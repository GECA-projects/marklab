import { AlertTriangle, Inbox, Loader2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

export function LoadingState({
  label = "Loading workspace...",
}: {
  label?: string;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center justify-center py-12 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#146ef5]" />
        <p className="mt-3 text-sm font-medium text-[#374151]">{label}</p>
      </CardContent>
    </Card>
  );
}

export function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[18px] border border-dashed border-[#e2e5ec] bg-[#f7f8fa]/70 px-6 py-10 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#6b7280] shadow-2xs ring-1 ring-black/[0.04]">
        <Inbox className="h-5 w-5" />
      </div>
      <h4 className="mt-3 text-sm font-medium text-[#111318]">{title}</h4>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-[#6b7280]">
        {description}
      </p>
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  description,
}: {
  title?: string;
  description: string;
}) {
  return (
    <Card className="border-red-200 bg-red-50/40">
      <CardContent className="flex items-start gap-3 py-5">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
        <div>
          <h4 className="text-sm font-medium text-red-900">{title}</h4>
          <p className="mt-1 text-sm text-red-800">{description}</p>
        </div>
      </CardContent>
    </Card>
  );
}

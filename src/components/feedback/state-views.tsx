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
        <Loader2 className="h-6 w-6 animate-spin text-[#1e3a5f]" />
        <p className="mt-3 text-sm font-medium text-slate-700">{label}</p>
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
    <Card className="border-dashed bg-slate-50/60">
      <CardContent className="flex flex-col items-center justify-center py-10 text-center">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500">
          <Inbox className="h-5 w-5" />
        </div>
        <h4 className="mt-3 text-sm font-semibold text-slate-900">{title}</h4>
        <p className="mt-1 max-w-md text-sm text-slate-600">{description}</p>
      </CardContent>
    </Card>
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
          <h4 className="text-sm font-semibold text-red-900">{title}</h4>
          <p className="mt-1 text-sm text-red-800">{description}</p>
        </div>
      </CardContent>
    </Card>
  );
}

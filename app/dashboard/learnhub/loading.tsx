import { Skeleton } from "@/components/ui/skeleton";

export default function LearnHubLoading() {
  return (
    <div className="space-y-5">
      {/* Studio Top Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-56" />
          <Skeleton className="h-8 w-48" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-36" />
          <Skeleton className="h-9 w-32" />
        </div>
      </div>

      {/* Sidebar History + Split-Screen Study Area */}
      <div className="grid gap-5 xl:grid-cols-[280px_1fr]">
        {/* History Rail */}
        <div className="hidden space-y-3 rounded-xl border border-border/80 bg-card/60 p-4 xl:block">
          <Skeleton className="h-9 w-full" />
          <div className="space-y-2.5 pt-2">
            {Array.from({ length: 5 }).map((_, index) => (
              <Skeleton key={index} className="h-20 w-full rounded-lg" />
            ))}
          </div>
        </div>

        {/* Main Workspace Split */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-card/60 p-4">
            <div className="space-y-2">
              <Skeleton className="h-6 w-64" />
              <div className="flex gap-2">
                <Skeleton className="h-5 w-16 rounded-full" />
                <Skeleton className="h-5 w-24 rounded-full" />
              </div>
            </div>
            <Skeleton className="h-9 w-40" />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-3 rounded-xl border border-border/80 bg-card/60 p-5">
              <div className="flex gap-2">
                <Skeleton className="h-9 w-28" />
                <Skeleton className="h-9 w-28" />
              </div>
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-11/12" />
              <Skeleton className="h-32 w-full rounded-lg" />
              <Skeleton className="h-4 w-5/6" />
            </div>

            <div className="flex flex-col justify-between space-y-4 rounded-xl border border-border/80 bg-card/60 p-5">
              <div className="space-y-3">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-16 w-5/6 rounded-lg" />
                <Skeleton className="ml-auto h-14 w-2/3 rounded-lg" />
                <Skeleton className="h-20 w-11/12 rounded-lg" />
              </div>
              <Skeleton className="h-11 w-full rounded-lg" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

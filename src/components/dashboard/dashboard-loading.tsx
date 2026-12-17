import { Skeleton } from "@/components/ui/skeleton";

/** Reusable loading skeleton matching the Phase 4 Business Overview layout. */
export function DashboardLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Memuat dashboard NexaPOS">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-8 w-56 rounded-xl bg-white/[0.07]" />
          <Skeleton className="h-4 w-80 max-w-full rounded-lg bg-white/[0.05]" />
        </div>
        <Skeleton className="h-9 w-36 rounded-xl bg-white/[0.06]" />
      </div>

      {/* 4 Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-32 rounded-2xl bg-white/[0.06]" />
        ))}
      </div>

      {/* Revenue Chart + Sales Overview */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Skeleton className="h-[360px] rounded-2xl bg-white/[0.06] lg:col-span-8" />
        <Skeleton className="h-[360px] rounded-2xl bg-white/[0.06] lg:col-span-4" />
      </div>

      {/* Recent Transactions + Top Products */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Skeleton className="h-[300px] rounded-2xl bg-white/[0.06] lg:col-span-7" />
        <Skeleton className="h-[300px] rounded-2xl bg-white/[0.06] lg:col-span-5" />
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="p-6 lg:p-8 space-y-6 animate-pulse">
      <div className="h-8 w-48 bg-surface2 rounded-lg" />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="h-96 bg-surface2 rounded-2xl lg:col-span-1" />
        <div className="h-96 bg-surface2 rounded-2xl lg:col-span-2" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="h-64 bg-surface2 rounded-2xl" />
        <div className="h-64 bg-surface2 rounded-2xl" />
      </div>
    </div>
  );
}

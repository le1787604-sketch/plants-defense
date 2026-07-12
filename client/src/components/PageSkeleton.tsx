/**
 * Lightweight page skeleton for React.lazy loading states.
 * Shows while the page JS chunk is being downloaded.
 */
export function PageSkeleton() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 animate-pulse">
      <div className="w-12 h-12 rounded-full bg-white/5" />
      <div className="w-48 h-4 rounded bg-white/5" />
      <div className="w-64 h-3 rounded bg-white/[0.03]" />
    </div>
  );
}

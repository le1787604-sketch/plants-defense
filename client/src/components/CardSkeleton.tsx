/**
 * CardSkeleton – lightweight shimmer placeholder matching MediaCard dimensions.
 * Pure CSS animation, zero dependencies, ~0 extra JS weight.
 */
export function CardSkeleton() {
  return (
    <div className="rounded-3xl border border-white/8 bg-card/30 overflow-hidden">
      {/* Image area */}
      <div className="relative h-44 w-full bg-white/5 skeleton-shimmer" />

      {/* Content area */}
      <div className="p-4 space-y-3">
        {/* Badge row */}
        <div className="flex gap-2">
          <div className="h-5 w-14 rounded-full bg-white/8 skeleton-shimmer" />
          <div className="h-5 w-10 rounded-full bg-white/5 skeleton-shimmer" />
        </div>
        {/* Title */}
        <div className="h-4 w-3/4 rounded-lg bg-white/10 skeleton-shimmer" />
        {/* Subtitle */}
        <div className="h-3 w-full rounded-lg bg-white/6 skeleton-shimmer" />
        <div className="h-3 w-2/3 rounded-lg bg-white/5 skeleton-shimmer" />
        {/* Action button */}
        <div className="h-8 w-28 rounded-2xl bg-white/6 skeleton-shimmer mt-2" />
      </div>
    </div>
  );
}

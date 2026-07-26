import * as React from "react";
import { Search, Sparkles, Leaf, Skull, PlayCircle } from "lucide-react";
import { SectionHeader } from "@/components/SectionHeader";
import { MediaCard } from "@/components/MediaCard";
import { EmptyState } from "@/components/EmptyState";
import { Badge } from "@/components/ui/badge";
import { useFusions } from "@/hooks/use-fusions";
import { cn, getImageUrl } from "@/lib/utils";
import { useLocation } from "wouter";
import { useLanguage } from "@/hooks/use-language";

type FilterType = "All" | "Plant" | "Zombie";

export default function FusionDex() {
  const { t } = useLanguage();
  const fusions = useFusions();
  const [, setLocation] = useLocation();
  const [query, setQuery] = React.useState("");
  const [filterType, setFilterType] = React.useState<FilterType>("All");

  const filters: { value: FilterType; label: string }[] = [
    { value: "All", label: t("dex.filter.all") },
    { value: "Plant", label: t("dex.filter.plant") },
    { value: "Zombie", label: t("dex.filter.zombie") },
  ];

  const items = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = fusions.data ?? [];
    return list
      .filter((f) => (filterType === "All" ? true : f.type === filterType))
      .filter((f) => {
        if (!q) return true;
        return (
          f.name.toLowerCase().includes(q) ||
          f.recipe.toLowerCase().includes(q) ||
          f.ability.toLowerCase().includes(q)
        );
      });
  }, [fusions.data, query, filterType]);

    return (
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 md:py-12">
        <SectionHeader
          eyebrow={t("nav.dex").toUpperCase()}
          breadcrumb={[{ label: t("nav.dex") }]}
          title={
            <span>
              {t("dex.title")}
            </span>
          }
          description={t("dex.subtitle")}
          right={
            <div className="flex w-full flex-col gap-2 md:w-auto md:flex-row md:items-center">
              <div className="relative w-full md:w-[340px]">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className={cn(
                    "w-full rounded-2xl border border-white/5 bg-card/30 px-11 py-3 text-sm text-foreground",
                    "placeholder:text-muted-foreground/80",
                    "focus:outline-none focus:border-secondary focus:ring-4 focus:ring-secondary/10 transition-all duration-200",
                  )}
                  placeholder={t("dex.search")}
                  data-testid="dex-search"
                />
              </div>
              <div className="flex items-center gap-2" data-testid="dex-type-filter">
                {filters.map((f) => (
                  <button
                    key={f.value}
                    type="button"
                    onClick={() => setFilterType(f.value)}
                    className={cn(
                      "rounded-xl border px-4 py-2 text-xs font-semibold transition-all",
                      "border-white/5 bg-card/30 hover:bg-card/50",
                      filterType === f.value ? "bg-primary/10 text-primary border-primary/20" : "text-muted-foreground",
                    )}
                    data-testid={`dex-type-${f.value.toLowerCase()}`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          }
          data-testid="dex-header"
        />

        <div className="mt-8">
          {fusions.isLoading ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" data-testid="dex-loading">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-[320px] rounded-3xl border border-white/10 bg-card/35 animate-pulse" />
              ))}
            </div>
          ) : fusions.error ? (
            <EmptyState
              icon={<Sparkles className="h-6 w-6 text-secondary" />}
              title={t("dex.error.title")}
              description={(fusions.error as Error)?.message ?? t("common.error")}
              action={
                <button
                  type="button"
                  onClick={() => fusions.refetch()}
                  className="inline-flex w-full items-center justify-center rounded-2xl bg-secondary px-5 py-3 font-semibold text-secondary-foreground hover:bg-secondary/90 transition-all duration-300 ring-focus"
                  data-testid="dex-retry"
                >
                  {t("common.retry")}
                </button>
              }
              data-testid="dex-error"
            />
          ) : items.length === 0 ? (
            <EmptyState
              icon={<Sparkles className="h-6 w-6 text-accent" />}
              title={t("dex.empty.title")}
              description={t("dex.empty.desc")}
              data-testid="dex-empty"
            />
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" data-testid="dex-grid">
              {items.map((f) => (
                <MediaCard
                  key={f.id}
                  title={f.name}
                  subtitle={f.recipe}
                  imageUrl={f.imageUrl}
                  tone={f.type === "Plant" ? "primary" : "accent"}
                  badges={
                    <>
                      <Badge
                        className={cn(
                          "border font-bold px-2.5 py-1 text-xs backdrop-blur-md shadow-md",
                          f.type === "Plant"
                            ? "bg-primary text-primary-foreground border-transparent shadow-lg"
                            : "bg-purple-900/90 text-purple-100 border-purple-400/50",
                        )}
                        data-testid={`fusion-${f.id}-badge-type`}
                      >
                        {f.type === "Plant" ? <Leaf className="mr-1 h-3.5 w-3.5" /> : <Skull className="mr-1 h-3.5 w-3.5 text-purple-300" />}
                        {f.type === "Plant" ? t("dex.type.plant") : t("dex.type.zombie")}
                      </Badge>
                      {f.fileUrl ? <Badge className="bg-black/80 text-emerald-400 font-semibold border border-emerald-500/40 backdrop-blur-md px-2 py-0.5 text-xs">{t("common.download")}</Badge> : null}
                      {f.videoUrl ? (
                        <Badge className="bg-white/95 text-slate-950 font-bold border border-white/80 shadow-md backdrop-blur-md px-2.5 py-1 text-xs flex items-center">
                          <span className="mr-1.5 h-2.5 w-2.5 rounded-full bg-red-600 animate-pulse shrink-0 inline-block shadow-[0_0_6px_#dc2626]" />
                          Video
                        </Badge>
                      ) : (
                        <Badge className="bg-slate-900/60 text-slate-500 border border-slate-800/80 opacity-50 px-2 py-0.5 text-xs">
                          Video
                        </Badge>
                      )}
                    </>
                  }
                  onClick={() => setLocation(`/dex/${f.id}`)}
                  data-testid={`fusion-card-${f.id}`}
                />
              ))}
            </div>
          )}
        </div>
    </div>
  );
}

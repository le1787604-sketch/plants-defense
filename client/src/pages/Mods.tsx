import * as React from "react";
import { Download, Search, Gamepad2 } from "lucide-react";
import { SectionHeader } from "@/components/SectionHeader";
import { MediaCard } from "@/components/MediaCard";
import { EmptyState } from "@/components/EmptyState";
import { Badge } from "@/components/ui/badge";
import { useMods } from "@/hooks/use-mods";
import { cn, getImageUrl } from "@/lib/utils";
import { useLocation } from "wouter";
import { useLanguage } from "@/hooks/use-language";

export default function Mods() {
  const { t } = useLanguage();
  const mods = useMods();
  const [, setLocation] = useLocation();
  const [query, setQuery] = React.useState("");

  const items = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = mods.data ?? [];
    if (!q) return list;
    return list.filter((m) => {
      return (
        m.title.toLowerCase().includes(q) ||
        m.version.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        (m.changelog ?? "").toLowerCase().includes(q)
      );
    });
  }, [mods.data, query]);

    return (
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 md:py-12">
        <SectionHeader
          eyebrow={t("nav.mods").toUpperCase()}
          breadcrumb={[{ label: t("nav.mods") }]}
          title={
            <span>
              {t("mods.title")}
            </span>
          }
          description={t("mods.subtitle")}
          right={
            <div className="relative w-full md:w-[360px]">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className={cn(
                  "w-full rounded-2xl border border-white/5 bg-card/30 px-11 py-3 text-sm text-foreground",
                  "placeholder:text-muted-foreground/80",
                  "focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition-all duration-200",
                )}
                placeholder={t("mods.search")}
                data-testid="mods-search"
              />
            </div>
          }
          data-testid="mods-header"
        />

        <div className="mt-8">
          {mods.isLoading ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" data-testid="mods-loading">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-[320px] rounded-3xl border border-white/10 bg-card/35 animate-pulse"
                />
              ))}
            </div>
          ) : mods.error ? (
            <EmptyState
              icon={<Gamepad2 className="h-6 w-6 text-primary" />}
              title={t("mods.error.title")}
              description={(mods.error as Error)?.message ?? t("common.error")}
              action={
                <button
                  type="button"
                  onClick={() => mods.refetch()}
                  className="inline-flex w-full items-center justify-center rounded-2xl bg-primary px-5 py-3 font-semibold text-primary-foreground hover:bg-primary/90 transition-all duration-300 ring-focus"
                  data-testid="mods-retry"
                >
                  {t("common.retry")}
                </button>
              }
              data-testid="mods-error"
            />
          ) : items.length === 0 ? (
            <EmptyState
              icon={<Gamepad2 className="h-6 w-6 text-secondary" />}
              title={t("mods.empty.title")}
              description={t("mods.empty.desc")}
              data-testid="mods-empty"
            />
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" data-testid="mods-grid">
              {items.map((m) => (
                <MediaCard
                  key={m.id}
                  title={m.title}
                  subtitle={m.description}
                  imageUrl={m.imageUrl}
                  tone="primary"
                  badges={
                    <>
                      <Badge className="bg-black/80 text-emerald-400 font-bold border border-emerald-500/50 shadow-md backdrop-blur-md px-2.5 py-1 text-xs" data-testid={`mod-${m.id}-badge-version`}>
                        v{m.version}
                      </Badge>
                      {m.changelog ? (
                        <Badge className="bg-amber-500/90 text-slate-950 font-bold border border-amber-300/60 shadow-md backdrop-blur-md px-2.5 py-1 text-xs">
                          {t("common.changelog")}
                        </Badge>
                      ) : null}
                    </>
                  }
                  actions={
                    <button
                      type="button"
                      className="inline-flex items-center gap-2 rounded-2xl border border-white/10 bg-card/50 px-3 py-2 text-xs font-semibold text-foreground hover:bg-card/80 transition-all duration-300 ring-focus"
                      onClick={(e) => {
                        e.stopPropagation();
                        window.open(m.fileUrl, "_blank", "noopener,noreferrer");
                      }}
                      data-testid={`mod-${m.id}-download`}
                    >
                      <Download className="h-4 w-4 text-secondary" />
                      {t("common.download")}
                    </button>
                  }
                  onClick={() => setLocation(`/mods/${m.id}`)}
                  data-testid={`mod-card-${m.id}`}
                />
              ))}
            </div>
          )}
        </div>
    </div>
  );
}

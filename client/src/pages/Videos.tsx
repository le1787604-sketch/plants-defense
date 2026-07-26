import * as React from "react";
import { Search, Video, ExternalLink, Play, Download } from "lucide-react";
import { SectionHeader } from "@/components/SectionHeader";
import { MediaCard } from "@/components/MediaCard";
import { EmptyState } from "@/components/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useVideos } from "@/hooks/use-videos";
import { cn } from "@/lib/utils";

import { useLanguage } from "@/hooks/use-language";

export default function Videos() {
  const { t } = useLanguage();
  const videos = useVideos();
  const [query, setQuery] = React.useState("");
  const [openId, setOpenId] = React.useState<number | null>(null);

  const items = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = videos.data ?? [];
    if (!q) return list;
    return list.filter((v) => {
      return v.title.toLowerCase().includes(q) || (v.description ?? "").toLowerCase().includes(q);
    });
  }, [videos.data, query]);

  const selected = items.find((v) => v.id === openId) ?? null;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 md:py-12">
      <SectionHeader
        eyebrow={t("nav.videos").toUpperCase()}
        breadcrumb={[{ label: t("nav.videos") }]}
        title={
          <span>
            {t("videos.title")}
          </span>
        }
        description={t("videos.subtitle")}
        right={
          <div className="relative w-full md:w-[360px]">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className={cn(
                "w-full rounded-2xl border border-white/5 bg-card/30 px-11 py-3 text-sm text-foreground",
                "placeholder:text-muted-foreground/80",
                "focus:outline-none focus:border-accent focus:ring-4 focus:ring-accent/10 transition-all duration-200",
              )}
              placeholder={t("videos.search")}
              data-testid="videos-search"
            />
          </div>
        }
        data-testid="videos-header"
      />

      <div className="mt-8">
        {videos.isLoading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" data-testid="videos-loading">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-[320px] rounded-3xl border border-white/10 bg-card/35 animate-pulse" />
            ))}
          </div>
        ) : videos.error ? (
          <EmptyState
            icon={<Video className="h-6 w-6 text-accent" />}
            title={t("videos.error.title")}
            description={(videos.error as Error)?.message ?? t("common.error")}
            action={
              <button
                type="button"
                onClick={() => videos.refetch()}
                className="inline-flex w-full items-center justify-center rounded-2xl bg-accent px-5 py-3 font-semibold text-accent-foreground hover:bg-accent/90 transition-all duration-300 ring-focus"
                data-testid="videos-retry"
              >
                {t("common.retry")}
              </button>
            }
            data-testid="videos-error"
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Video className="h-6 w-6 text-secondary" />}
            title={t("videos.empty.title")}
            description={t("videos.empty.desc")}
            data-testid="videos-empty"
          />
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" data-testid="videos-grid">
            {items.map((v) => (
              <MediaCard
                key={v.id}
                title={v.title}
                subtitle={v.description ?? t("videos.no_desc")}
                imageUrl={v.thumbnailUrl}
                tone="accent"
                badges={
                  <>
                    <Badge className="bg-red-600/90 text-white font-bold border border-red-400/40 shadow-md backdrop-blur-md px-2.5 py-1 text-xs" data-testid={`video-${v.id}-badge`}>
                      <Play className="mr-1.5 h-3.5 w-3.5 fill-white" />
                      YouTube
                    </Badge>
                  </>
                }
                actions={
                  <button
                    type="button"
                    className="inline-flex items-center gap-2 rounded-2xl border border-white/10 bg-card/50 px-3 py-2 text-xs font-semibold text-foreground hover:bg-card/80 transition-all duration-300 ring-focus"
                    onClick={(e) => {
                      e.stopPropagation();
                      window.open(v.youtubeUrl, "_blank", "noopener,noreferrer");
                    }}
                    data-testid={`video-${v.id}-open`}
                  >
                    <ExternalLink className="h-4 w-4 text-secondary" />
                    {t("videos.open")}
                  </button>
                }
                onClick={() => setOpenId(v.id)}
                data-testid={`video-card-${v.id}`}
              />
            ))}
          </div>
        )}
      </div>

      <Dialog open={openId !== null} onOpenChange={(o) => !o && setOpenId(null)}>
        <DialogContent className="max-w-3xl border-white/10 bg-card/75 backdrop-blur-xl" data-testid="videos-dialog">
          {selected ? (
            <div className="animate-enter">
              <DialogHeader>
                <DialogTitle className="text-2xl text-shadow">{selected.title}</DialogTitle>
              </DialogHeader>

              <div className="mt-5 grid gap-6 md:grid-cols-[1fr_0.95fr]">
                <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-black/20">
                  <img
                    src={selected.thumbnailUrl}
                    alt={selected.title}
                    className="h-full w-full object-cover"
                    data-testid="videos-dialog-image"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-background/90 via-transparent to-transparent" />
                  <div className="absolute bottom-4 left-4">
                    <Badge className="bg-accent/15 text-accent border border-accent/25">{t("videos.featured")}</Badge>
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <div className="text-sm font-semibold text-foreground">{t("common.description")}</div>
                    <p className="mt-2 text-sm text-muted-foreground leading-relaxed" data-testid="videos-dialog-description">
                      {selected.description ?? t("videos.no_desc")}
                    </p>
                  </div>

                  <div className="flex flex-col gap-3 pt-2">
                    <Button
                      onClick={() => window.open(selected.youtubeUrl, "_blank", "noopener,noreferrer")}
                      className="w-full h-12 rounded-2xl bg-accent text-accent-foreground shadow-[0_20px_60px_-40px_hsl(var(--accent)/0.8)]"
                      data-testid="videos-dialog-open-youtube"
                    >
                      <ExternalLink className="mr-2 h-4 w-4" />
                      {t("videos.open_youtube")}
                    </Button>

                    {selected.downloadUrl && (
                      <Button
                        onClick={() => window.open(selected.downloadUrl!, "_blank", "noopener,noreferrer")}
                        className="w-full h-12 rounded-2xl glow-green"
                        data-testid="videos-dialog-download"
                      >
                        <Download className="mr-2 h-4 w-4" />
                        {t("videos.download_mod")}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

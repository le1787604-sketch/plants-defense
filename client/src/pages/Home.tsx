import { Link } from "wouter";
import { Gamepad2, Sparkles, Video, ArrowRight, ChevronRight, Calendar, Leaf, Skull, ExternalLink, Download } from "lucide-react";
const heroImg = "/images/hero-banner.webp";
import { useLanguage } from "@/hooks/use-language";
import { useQuery } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import * as React from "react";

function WikiSectionHeader({ title, tone = "primary", icon: Icon }: { title: string; tone?: "primary" | "secondary" | "accent"; icon?: any }) {
  return (
    <div className={cn("wiki-section-title", tone !== "primary" ? tone : "")}>
      {Icon && <Icon className={cn("h-4 w-4 shrink-0", tone === "primary" ? "text-primary" : tone === "secondary" ? "text-secondary" : "text-accent")} />}
      <span>{title}</span>
    </div>
  );
}

function getImageUrl(url: string) {
  if (!url) return "https://placehold.co/600x400/1a1a1a/ffffff?text=No+Image";
  const firstUrl = url.split("|")[0].trim();
  if (firstUrl.startsWith("http")) return firstUrl;
  if (firstUrl.startsWith("data:")) return firstUrl;
  if (firstUrl.startsWith("/api/")) return firstUrl;
  if (firstUrl.startsWith("/objects/")) return `/api/objects/${firstUrl.split("/").pop()}`;
  if (firstUrl.startsWith("/uploads/")) return `/api/uploads/${firstUrl.split("/").pop()}`;
  return firstUrl;
}

// Animated counter
function AnimCounter({ value }: { value: number | string }) {
  const [display, setDisplay] = React.useState(0);
  React.useEffect(() => {
    if (typeof value !== "number") return;
    let start = 0;
    const end = value;
    const duration = 700;
    const step = Math.ceil(end / (duration / 16));
    const timer = setInterval(() => {
      start += step;
      if (start >= end) { setDisplay(end); clearInterval(timer); }
      else setDisplay(start);
    }, 16);
    return () => clearInterval(timer);
  }, [value]);
  if (typeof value !== "number") return <>{value}</>;
  return <>{display}</>;
}

export default function Home() {
  const { t } = useLanguage();
  const mods = useQuery<any[]>({ queryKey: ["/api/mods"] });
  const fusions = useQuery<any[]>({ queryKey: ["/api/fusions"] });
  const videos = useQuery<any[]>({ queryKey: ["/api/videos"] });
  const categories = useQuery<any[]>({ queryKey: ["/api/categories"] });

  const latestMod = mods.data?.[0];
  const recentMods = mods.data?.slice(0, 4) ?? [];
  const featuredFusions = fusions.data?.slice(0, 4) ?? [];
  const recentVideos = videos.data?.slice(0, 3) ?? [];

  return (
    <div className="animate-enter">
      {/* ── HERO BANNER ── */}
      <div className="relative overflow-hidden" style={{ height: "280px" }}>
        <img
          src={heroImg}
          alt="PvZ Fusion"
          loading="eager"
          fetchPriority="high"
          className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-[8s] ease-linear"
          style={{ transform: "scale(1.03)" }}
        />
        <div className="absolute inset-0 bg-gradient-to-r from-background via-background/75 to-background/20" />
        <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-transparent" />
        <div className="absolute inset-0 hero-grid opacity-20" />

        {/* Animated corner particles */}
        <div className="absolute top-4 right-8 w-2 h-2 rounded-full bg-primary/60 float-anim" style={{ animationDelay: "0s" }} />
        <div className="absolute top-12 right-24 w-1.5 h-1.5 rounded-full bg-secondary/60 float-anim" style={{ animationDelay: "0.8s" }} />
        <div className="absolute top-8 right-40 w-1 h-1 rounded-full bg-accent/60 float-anim" style={{ animationDelay: "1.6s" }} />

        <div className="relative h-full flex flex-col justify-center px-8 max-w-3xl">
          <div className="inline-flex items-center gap-2 bg-primary/20 border border-primary/30 rounded-full px-3 py-1 w-fit mb-3 animate-enter" style={{ animationDelay: "50ms" }}>
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            <span className="text-xs font-gaming text-primary tracking-widest">WIKI</span>
          </div>
          <h1 className="text-4xl md:text-5xl font-display font-bold leading-tight animate-enter" style={{ animationDelay: "100ms" }}>
            <span className="gradient-text-rgb">PvZ Fusion Hub</span>
          </h1>
          <p className="mt-2 text-sm md:text-base text-muted-foreground max-w-xl leading-relaxed animate-enter" style={{ animationDelay: "150ms" }}>
            {t("hero.subtitle")}
          </p>
          <div className="flex flex-wrap gap-2 mt-4 animate-enter" style={{ animationDelay: "200ms" }}>
            <Link href="/mods">
              <button className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-all duration-200 glow-green hover:scale-105 active:scale-95">
                <Gamepad2 className="h-4 w-4" />
                {t("hero.cta.mods")}
              </button>
            </Link>
            <Link href="/dex">
              <button className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/10 px-4 py-2 text-sm font-semibold hover:bg-white/20 transition-all duration-200 hover:scale-105 hover:border-white/25 active:scale-95">
                <Sparkles className="h-4 w-4 text-secondary" />
                {t("hero.cta.dex")}
              </button>
            </Link>
          </div>
        </div>
      </div>

      {/* ── STATS BAR ── */}
      <div className="border-y border-white/5 bg-card px-4 py-2.5">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center gap-x-6 gap-y-1 text-xs text-muted-foreground animate-enter-stagger">
          <span className="font-gaming text-[10px] text-primary/70 tracking-widest hidden sm:inline">WIKI STATS</span>
          <span className="flex items-center gap-1.5">
            <Gamepad2 className="h-3.5 w-3.5 text-primary" />
            <b className="text-foreground"><AnimCounter value={mods.data?.length ?? "—"} /></b> bản mod
          </span>
          <span className="flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-secondary" />
            <b className="text-foreground"><AnimCounter value={fusions.data?.length ?? "—"} /></b> fusion
          </span>
          <span className="flex items-center gap-1.5">
            <Video className="h-3.5 w-3.5 text-accent" />
            <b className="text-foreground"><AnimCounter value={videos.data?.length ?? "—"} /></b> video
          </span>
        </div>
      </div>

      {/* ── MAIN CONTENT ── */}
      <div className="max-w-5xl mx-auto px-4 py-6">
        <div className="grid gap-5 lg:grid-cols-[1fr_280px]">

          {/* LEFT: Main column */}
          <div className="space-y-5 min-w-0">

            {/* Featured Mod */}
            {mods.isLoading ? (
              <div className="wiki-panel">
                <Skeleton className="h-[150px] w-full" />
              </div>
            ) : latestMod && (
              <div className="wiki-panel card-glow-hover animate-enter" style={{ animationDelay: "80ms" }}>
                <WikiSectionHeader title={t("home.section.featured_mod")} icon={Gamepad2} />
                <div className="wiki-section-body">
                  <div className="flex gap-4">
                    <div className="shrink-0 w-[140px] h-[90px] rounded-lg overflow-hidden border border-white/10 img-zoom-hover shadow-[0_4px_20px_-6px_rgba(0,0,0,0.5)]">
                      <img
                        src={getImageUrl(latestMod.imageUrl)}
                        alt={latestMod.title}
                        className="w-full h-full object-cover"
                        onError={(e) => { const t = e.target as HTMLImageElement; if (!t.src.includes("placehold")) t.src = "https://placehold.co/600x400/1a1a1a/fff?text=No+Image"; }}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="font-display font-bold text-lg leading-tight">{latestMod.title}</h2>
                        <Badge className="bg-primary/15 text-primary border border-primary/25 text-xs">v{latestMod.version}</Badge>
                      </div>
                      <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed line-clamp-3">{latestMod.description}</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Link href="/mods">
                          <button className="inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20 hover:border-primary/50 hover:shadow-[0_0_12px_-4px_hsl(var(--primary)/0.5)] transition-all duration-200 hover:scale-105 active:scale-95">
                            {t("home.btn.view_detail")} <ArrowRight className="h-3 w-3" />
                          </button>
                        </Link>
                        <button
                          onClick={() => window.open(latestMod.fileUrl, "_blank")}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-white/10 hover:border-white/20 transition-all duration-200 hover:scale-105 active:scale-95"
                        >
                          <Download className="h-3 w-3" /> {t("home.btn.download")}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* FusionDex Nổi Bật */}
            {fusions.isLoading ? (
              <div className="wiki-panel">
                <Skeleton className="h-[200px] w-full" />
              </div>
            ) : featuredFusions.length > 0 && (
              <div className="wiki-panel card-glow-hover animate-enter" style={{ animationDelay: "130ms" }}>
                <WikiSectionHeader title={t("home.section.featured_fusions")} icon={Sparkles} tone="secondary" />
                <div className="wiki-section-body">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 animate-enter-stagger">
                    {featuredFusions.map((f) => (
                      <Link key={f.id} href="/dex">
                        <div className="group cursor-pointer">
                          <div className="aspect-square rounded-lg overflow-hidden border border-white/10 bg-card/50 mb-2 img-zoom-hover transition-all duration-300 group-hover:border-secondary/30 group-hover:shadow-[0_4px_20px_-6px_hsl(var(--secondary)/0.3)]">
                            <img
                              src={getImageUrl(f.imageUrl)}
                              alt={f.name}
                              className="w-full h-full object-cover"
                              onError={(e) => { const t = e.target as HTMLImageElement; if (!t.src.includes("placehold")) t.src = "https://placehold.co/200x200/1a1a1a/fff?text=?"; }}
                            />
                          </div>
                          <div className="text-xs font-semibold text-center text-foreground group-hover:text-secondary transition-colors duration-200 leading-tight">{f.name}</div>
                          <div className="flex justify-center mt-1">
                            <Badge className={cn("text-[10px] px-1.5 py-0 border", f.type === "Plant" ? "bg-primary/10 text-primary border-primary/20" : "bg-accent/10 text-accent border-accent/20")}>
                              {f.type === "Plant" ? <Leaf className="h-2.5 w-2.5 mr-0.5" /> : <Skull className="h-2.5 w-2.5 mr-0.5" />}
                              {f.type === "Plant" ? t("dex.type.plant") : t("dex.type.zombie")}
                            </Badge>
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                  <div className="mt-3 pt-3 border-t border-white/5">
                    <Link href="/dex">
                      <button className="text-xs text-secondary hover:text-secondary/80 flex items-center gap-1 font-medium transition-all duration-200 hover:gap-2">
                        {t("home.btn.view_all_dex")} <ArrowRight className="h-3 w-3" />
                      </button>
                    </Link>
                  </div>
                </div>
              </div>
            )}

            {/* Video gần đây */}
            {videos.isLoading ? (
              <div className="wiki-panel">
                <Skeleton className="h-[200px] w-full" />
              </div>
            ) : recentVideos.length > 0 && (
              <div className="wiki-panel card-glow-hover animate-enter" style={{ animationDelay: "180ms" }}>
                <WikiSectionHeader title={t("home.section.recent_videos")} icon={Video} tone="accent" />
                <div className="wiki-section-body space-y-2">
                  {recentVideos.map((v, i) => (
                    <div
                      key={v.id}
                      className="flex items-center gap-3 py-1.5 border-b border-white/5 last:border-0 group animate-enter"
                      style={{ animationDelay: `${i * 60}ms` }}
                    >
                      <div className="shrink-0 w-14 h-10 rounded-lg overflow-hidden border border-white/10 img-zoom-hover transition-all duration-300 group-hover:border-accent/30">
                        <img
                          src={getImageUrl(v.thumbnailUrl)}
                          alt={v.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-foreground truncate group-hover:text-accent transition-colors duration-200">{v.title}</div>
                        {v.description && <div className="text-xs text-muted-foreground truncate">{v.description}</div>}
                      </div>
                      <button
                        onClick={() => window.open(v.youtubeUrl, "_blank")}
                        className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-accent/20 bg-accent/10 px-2 py-1 text-[11px] font-semibold text-accent hover:bg-accent/25 hover:border-accent/40 hover:shadow-[0_0_10px_-3px_hsl(var(--accent)/0.5)] transition-all duration-200 hover:scale-105 active:scale-95"
                      >
                        <ExternalLink className="h-3 w-3" /> {t("videos.open")}
                      </button>
                    </div>
                  ))}
                  <div className="pt-1">
                    <Link href="/videos">
                      <button className="text-xs text-accent hover:text-accent/80 flex items-center gap-1 font-medium transition-all duration-200 hover:gap-2">
                        {t("home.btn.view_all_videos")} <ArrowRight className="h-3 w-3" />
                      </button>
                    </Link>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT: Sidebar */}
          <div className="space-y-4">

            {/* About Wiki */}
            <div className="wiki-panel card-glow-hover animate-enter" style={{ animationDelay: "100ms" }}>
              <WikiSectionHeader title={t("home.section.about")} />
              <div className="wiki-section-body text-sm text-muted-foreground space-y-2 leading-relaxed">
                <p>{t("home.about.intro")} <b className="text-foreground">PvZ Fusion Wiki Hub</b> {t("home.about.desc")}</p>
                <div className="grid grid-cols-2 gap-1.5 pt-1 animate-enter-stagger">
                  {[
                    { label: t("home.stat.mods"), val: mods.data?.length, color: "text-primary", shadow: "shadow-[0_0_8px_-2px_hsl(var(--primary)/0.4)]" },
                    { label: t("home.stat.fusions"), val: fusions.data?.length, color: "text-secondary", shadow: "shadow-[0_0_8px_-2px_hsl(var(--secondary)/0.4)]" },
                    { label: t("home.stat.videos"), val: videos.data?.length, color: "text-accent", shadow: "shadow-[0_0_8px_-2px_hsl(var(--accent)/0.4)]" },
                    { label: t("home.stat.categories"), val: categories.data?.length, color: "text-primary", shadow: "shadow-[0_0_8px_-2px_hsl(var(--primary)/0.4)]" },
                  ].map((s) => (
                    <div key={s.label} className="flex items-center justify-between rounded-lg border border-white/5 bg-card/30 px-2.5 py-1.5 hover:border-white/10 hover:bg-card/50 transition-all duration-200">
                      <span className="text-xs">{s.label}</span>
                      <span className={cn("text-sm font-display font-bold", s.color, s.shadow)}>
                        <AnimCounter value={s.val ?? "—"} />
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Quick Navigation */}
            <div className="wiki-panel card-glow-hover animate-enter" style={{ animationDelay: "150ms" }}>
              <WikiSectionHeader title={t("home.section.quick_nav")} />
              <div className="wiki-section-body space-y-1">
                {[
                  { href: "/mods", label: t("nav.mods"), icon: Gamepad2, color: "text-primary" },
                  { href: "/dex", label: t("nav.dex"), icon: Sparkles, color: "text-secondary" },
                  { href: "/videos", label: t("nav.videos"), icon: Video, color: "text-accent" },
                ].map((item) => (
                  <Link key={item.href} href={item.href}>
                    <div className="group flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-muted-foreground hover:bg-white/6 hover:text-foreground transition-all duration-200 cursor-pointer">
                      <item.icon className={cn("h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-hover:scale-110", item.color)} />
                      {item.label}
                      <ChevronRight className="h-3 w-3 ml-auto opacity-0 group-hover:opacity-60 transition-all duration-200 -translate-x-1 group-hover:translate-x-0" />
                    </div>
                  </Link>
                ))}
                {(categories.data ?? []).map((cat: any) => (
                  <Link key={cat.id} href={`/category/${cat.slug}`}>
                    <div className="group flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-muted-foreground hover:bg-white/6 hover:text-foreground transition-all duration-200 cursor-pointer">
                      <span className="h-3.5 w-3.5 shrink-0 text-center text-[10px] text-muted-foreground">◆</span>
                      {cat.name}
                      <ChevronRight className="h-3 w-3 ml-auto opacity-0 group-hover:opacity-60 transition-all duration-200 -translate-x-1 group-hover:translate-x-0" />
                    </div>
                  </Link>
                ))}
              </div>
            </div>

            {/* Recent Mods */}
            {recentMods.length > 1 && (
              <div className="wiki-panel card-glow-hover animate-enter" style={{ animationDelay: "200ms" }}>
                <WikiSectionHeader title={t("home.section.recent_updates")} icon={Gamepad2} />
                <div className="wiki-section-body space-y-0">
                  {recentMods.map((m, i) => (
                    <Link key={m.id} href="/mods">
                      <div className={cn(
                        "group flex items-start gap-2 py-2 text-sm cursor-pointer hover:bg-white/5 rounded-lg px-1 transition-all duration-200",
                        i < recentMods.length - 1 && "border-b border-white/5"
                      )}>
                        <Calendar className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0 group-hover:text-primary transition-colors duration-200" />
                        <div className="min-w-0">
                          <div className="font-medium text-foreground/90 truncate group-hover:text-foreground transition-colors duration-200">{m.title}</div>
                          <div className="text-xs text-muted-foreground">v{m.version}</div>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ── EXPLORE GRID ── */}
        <div className="mt-8">
          <div className="wiki-panel card-glow-hover animate-enter" style={{ animationDelay: "250ms" }}>
            <WikiSectionHeader title={t("home.section.explore")} />
            <div className="wiki-section-body">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 animate-enter-stagger">
                {[
                  { href: "/mods", label: t("nav.mods"), desc: t("home.feature.mods.desc"), color: "from-primary/40", icon: Gamepad2, hoverGlow: "group-hover:shadow-[0_8px_32px_-8px_hsl(var(--primary)/0.5)]" },
                  { href: "/dex", label: t("nav.dex"), desc: t("home.feature.dex.desc"), color: "from-secondary/40", icon: Sparkles, hoverGlow: "group-hover:shadow-[0_8px_32px_-8px_hsl(var(--secondary)/0.5)]" },
                  { href: "/videos", label: t("nav.videos"), desc: t("home.feature.videos.desc"), color: "from-accent/40", icon: Video, hoverGlow: "group-hover:shadow-[0_8px_32px_-8px_hsl(var(--accent)/0.5)]" },
                  ...(categories.data ?? []).slice(0, 3).map((c: any) => ({
                    href: `/category/${c.slug}`,
                    label: c.name,
                    desc: "Xem nội dung danh mục",
                    color: "from-primary/20",
                    icon: Sparkles,
                    hoverGlow: "group-hover:shadow-[0_8px_32px_-8px_hsl(var(--primary)/0.3)]",
                  })),
                ].map((item) => (
                  <Link key={item.href} href={item.href}>
                    <div className={cn(
                      "group relative overflow-hidden rounded-xl border border-white/10 bg-card hover:border-white/25 transition-all duration-300 cursor-pointer aspect-[4/3]",
                      "hover:scale-[1.03]",
                      item.hoverGlow,
                    )}>
                      <div className={cn("absolute inset-0 bg-gradient-to-br opacity-30 group-hover:opacity-60 transition-opacity duration-300", item.color, "to-transparent")} />
                      <div className="absolute inset-0 hero-grid opacity-20" />
                      <div className="relative h-full flex flex-col items-center justify-center gap-2 p-4 text-center">
                        <item.icon className="h-7 w-7 text-white/70 group-hover:text-white group-hover:scale-110 transition-all duration-300" />
                        <div className="font-display font-bold text-base text-white leading-tight">{item.label}</div>
                        <div className="text-[11px] text-white/50 leading-relaxed line-clamp-2">{item.desc}</div>
                      </div>
                      <div className="absolute bottom-0 right-0 p-2 opacity-0 group-hover:opacity-100 transition-all duration-300 translate-y-1 group-hover:translate-y-0">
                        <ChevronRight className="h-4 w-4 text-white/60" />
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

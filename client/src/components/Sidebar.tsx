import { Link, useLocation, useRouter } from "wouter";
import { Home, Gamepad2, Sparkles, Video, Shield, Layers, ChevronRight, LogIn, UserPlus, Search, X, Settings, Send } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import { useMe } from "@/hooks/use-auth";
import { useQuery } from "@tanstack/react-query";
import { useSettings } from "@/hooks/use-settings";
import { useOnlineCount } from "@/hooks/use-online";
import { queryClient, STALE_TIMES } from "@/lib/queryClient";
import * as React from "react";

// ─── Prefetch map: route → API paths to prefetch ──────────────
const PREFETCH_MAP: Record<string, string[]> = {
  "/":       ["/api/mods", "/api/fusions", "/api/videos"],
  "/mods":   ["/api/mods"],
  "/dex":    ["/api/fusions"],
  "/videos": ["/api/videos"],
};

function prefetchRoute(href: string) {
  const paths = PREFETCH_MAP[href];
  if (!paths) return;
  for (const path of paths) {
    queryClient.prefetchQuery({
      queryKey: [path],
      staleTime: STALE_TIMES.STATIC,
    });
  }
}

// ─── Type icons per result type ───────────────────────────────
const TYPE_META: Record<string, { icon: any; color: string; href: (id: number) => string; label: string }> = {
  mod:    { icon: Gamepad2, color: "text-primary",   href: () => "/mods",   label: "Mod"    },
  fusion: { icon: Sparkles, color: "text-secondary", href: () => "/dex",    label: "Fusion" },
  video:  { icon: Video,    color: "text-accent",    href: () => "/videos", label: "Video"  },
};

// ─── Search Dropdown ────────────────────────────────────────────
function SearchDropdown({
  query,
  onSelect,
}: {
  query: string;
  onSelect: () => void;
}) {
  const trimmed = query.trim();
  const { data, isLoading } = useQuery<any[]>({
    queryKey: ["/api/search", trimmed],
    queryFn: async () => {
      if (!trimmed) return [];
      const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`);
      return res.json();
    },
    enabled: trimmed.length > 0,
    staleTime: 10_000,
  });

  if (!trimmed) return null;

  return (
    <div
      className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-xl border border-white/10 bg-card/95 backdrop-blur-2xl shadow-[0_8px_40px_-8px_rgba(0,0,0,0.6)] overflow-hidden"
      style={{ animation: "page-enter 200ms cubic-bezier(0.22,1,0.36,1) both" }}
    >
      {isLoading && (
        <div className="flex items-center gap-2 px-3 py-3 text-xs text-muted-foreground">
          <div className="h-3 w-3 rounded-full border border-primary/40 border-t-primary animate-spin" />
          Đang tìm...
        </div>
      )}

      {!isLoading && data && data.length === 0 && (
        <div className="px-3 py-3 text-xs text-muted-foreground text-center">
          Không tìm thấy kết quả nào
        </div>
      )}

      {!isLoading && data && data.length > 0 && (
        <div className="py-1 max-h-72 overflow-y-auto">
          {data.map((item, i) => {
            const meta = TYPE_META[item.type] ?? TYPE_META.mod;
            const Icon = meta.icon;
            return (
              <Link key={`${item.type}-${item.id}`} href={meta.href(item.id)} onClick={onSelect}>
                <div
                  className="group flex items-center gap-2.5 px-3 py-2 hover:bg-white/6 transition-colors duration-150 cursor-pointer"
                  style={{ animation: `page-enter ${160 + i * 30}ms cubic-bezier(0.22,1,0.36,1) both` }}
                >
                  {/* Thumbnail */}
                  {item.imageUrl ? (
                    <div className="h-8 w-8 shrink-0 rounded-md overflow-hidden border border-white/10 bg-card">
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        className="h-full w-full object-cover"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = "none";
                        }}
                      />
                    </div>
                  ) : (
                    <div className={cn("h-8 w-8 shrink-0 rounded-md border border-white/10 bg-card/50 flex items-center justify-center", meta.color)}>
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                  )}

                  {/* Text */}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-foreground truncate group-hover:text-white transition-colors">
                      {item.title}
                    </div>
                    <div className="text-[10px] text-muted-foreground truncate">{item.subtitle}</div>
                  </div>

                  {/* Type badge */}
                  <span className={cn("text-[9px] font-gaming shrink-0 opacity-50 group-hover:opacity-80 transition-opacity", meta.color)}>
                    {meta.label}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Nav Section ────────────────────────────────────────────────
interface SidebarNavSectionProps {
  title: string;
  children: React.ReactNode;
}

function SidebarNavSection({ title, children }: SidebarNavSectionProps) {
  return (
    <div>
      <div className="px-3 mb-1">
        <span className="text-[9px] font-gaming text-muted-foreground/40 tracking-[0.15em] uppercase px-1">{title}</span>
      </div>
      <div className="space-y-0.5 animate-enter-stagger">{children}</div>
    </div>
  );
}

// ─── Nav Item ───────────────────────────────────────────────────
function SidebarNavItem({
  href, icon: Icon, label, active, onNavigate,
}: {
  href: string; icon: any; label: string; active: boolean; onNavigate?: () => void;
}) {
  const handleClick = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    onNavigate?.();
  };

  // Prefetch data when user hovers over a nav item
  const handleMouseEnter = () => {
    prefetchRoute(href);
  };

  return (
    <Link href={href} onClick={handleClick}>
      <div
        onMouseEnter={handleMouseEnter}
        className={cn(
        "group relative flex items-center gap-2.5 rounded-lg mx-1 px-3 py-2 text-sm font-medium transition-all duration-200 cursor-pointer overflow-hidden",
        active
          ? "bg-primary/15 text-primary shadow-[inset_0_0_12px_-4px_hsl(var(--primary)/0.2)]"
          : "text-muted-foreground hover:bg-white/6 hover:text-foreground",
      )}>
        {active && (
          <div className="active-indicator absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 rounded-r-full bg-primary shadow-[0_0_8px_2px_hsl(var(--primary)/0.6)]" />
        )}
        <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"
          style={{ background: "linear-gradient(105deg, transparent 30%, rgba(255,255,255,0.04) 50%, transparent 70%)" }}
        />
        <Icon className={cn(
          "h-4 w-4 shrink-0 transition-all duration-200",
          active ? "text-primary drop-shadow-[0_0_6px_hsl(var(--primary)/0.8)]" : "group-hover:text-foreground group-hover:scale-110",
        )} />
        <span className="flex-1 truncate">{label}</span>
        {active && <div className="h-1.5 w-1.5 rounded-full bg-primary shrink-0 glow-breathe" />}
        {!active && (
          <ChevronRight className="h-3 w-3 opacity-0 group-hover:opacity-40 transition-all duration-200 -translate-x-1 group-hover:translate-x-0" />
        )}
      </div>
    </Link>
  );
}

// ─── Sidebar Content ────────────────────────────────────────────
export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const [loc] = useLocation();
  const me = useMe();
  const { t } = useLanguage();
  const [searchVal, setSearchVal] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const onlineCount = useOnlineCount();

  const { data: categories } = useQuery<any[]>({ queryKey: ["/api/categories"] });

  const isActive = (href: string) =>
    href === "/" ? loc === "/" : loc === href || loc.startsWith(href + "/");

  const mainNavItems = [
    { href: "/",      label: t("nav.home"),  icon: Home     },
    { href: "/mods",  label: t("nav.mods"),  icon: Gamepad2 },
    { href: "/dex",   label: t("nav.dex"),   icon: Sparkles },
    { href: "/videos",label: t("nav.videos") || "Videos",icon: Video    },
    { href: "/settings", label: t("nav.settings") || "Settings", icon: Settings },
    ...(me.data?.role === "ADMIN" ? [{ href: "/admin", label: t("nav.admin") || "Admin", icon: Shield }] : []),
  ];

  // Close dropdown on outside click
  React.useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleSelect = () => {
    setOpen(false);
    setSearchVal("");
    onNavigate?.();
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Brand */}
      <Link href="/" onClick={onNavigate}>
        <div className="group relative flex items-center gap-3 px-4 py-4 border-b border-white/5 hover:bg-white/3 transition-all duration-300 cursor-pointer overflow-hidden">
          <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
            style={{ background: "linear-gradient(105deg, transparent 20%, rgba(255,255,255,0.03) 50%, transparent 80%)" }}
          />
          <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary/30 to-secondary/20 ring-1 ring-primary/30 group-hover:ring-primary/60 transition-all duration-300 group-hover:shadow-[0_0_14px_2px_hsl(var(--primary)/0.35)] float-anim">
            <Gamepad2 className="h-5 w-5 text-primary transition-transform duration-300 group-hover:scale-110" />
          </div>
          <div>
            <div className="font-display font-bold text-base leading-none">
              PvZ <span className="text-primary transition-all duration-300 group-hover:drop-shadow-[0_0_8px_hsl(var(--primary)/0.8)]">Fusion</span>
            </div>
            <div className="text-[9px] font-gaming text-secondary/60 mt-1 tracking-widest">WIKI DEX</div>
          </div>
        </div>
      </Link>

      {/* Search */}
      <div className="px-3 py-2.5 border-b border-white/5">
        <div ref={wrapRef} className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 pointer-events-none transition-colors duration-200 z-10"
            style={{ color: open && searchVal ? "hsl(var(--primary))" : undefined }}
          />
          <input
            value={searchVal}
            onChange={(e) => { setSearchVal(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            onKeyDown={(e) => {
              if (e.key === "Escape") { setOpen(false); setSearchVal(""); }
            }}
            placeholder={t("sidebar.search_placeholder")}
            className="w-full rounded-lg border border-white/8 bg-black/20 py-1.5 pl-8 pr-7 text-xs text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/50 focus:bg-black/30 focus:shadow-[0_0_0_3px_hsl(var(--primary)/0.12)] transition-all duration-200"
          />
          {searchVal && (
            <button
              onClick={() => { setSearchVal(""); setOpen(false); }}
              className="absolute right-2 top-1/2 -translate-y-1/2 h-4 w-4 rounded-full flex items-center justify-center text-muted-foreground/50 hover:text-foreground transition-colors"
            >
              <X className="h-3 w-3" />
            </button>
          )}

          {/* Dropdown */}
          {open && searchVal.trim().length > 0 && (
            <SearchDropdown query={searchVal} onSelect={handleSelect} />
          )}
        </div>
      </div>

      {/* Navigation */}
      <div className="flex-1 overflow-y-auto py-3 space-y-4">
        <SidebarNavSection title={t("sidebar.section.navigation")}>
          {mainNavItems.map((item) => (
            <SidebarNavItem
              key={item.href}
              href={item.href}
              icon={item.icon}
              label={item.label}
              active={isActive(item.href)}
              onNavigate={onNavigate}
            />
          ))}
        </SidebarNavSection>

        {categories && categories.length > 0 && (
          <SidebarNavSection title={t("sidebar.section.categories")}>
            {categories.map((cat) => {
              const href = `/category/${cat.slug}`;
              return (
                <SidebarNavItem
                  key={cat.id}
                  href={href}
                  icon={Layers}
                  label={cat.name}
                  active={loc === href}
                  onNavigate={onNavigate}
                />
              );
            })}
          </SidebarNavSection>
        )}

        {!me.isLoading && !me.data && (
          <SidebarNavSection title={t("sidebar.section.account")}>
            <SidebarNavItem href="/login"    icon={LogIn}    label={t("nav.login")}    active={loc === "/login"}    onNavigate={onNavigate} />
            <SidebarNavItem href="/register" icon={UserPlus} label={t("nav.register")} active={loc === "/register"} onNavigate={onNavigate} />
          </SidebarNavSection>
        )}
      </div>

      {/* Footer */}
      <div className="border-t border-white/5 px-4 py-2.5 flex items-center justify-between">
        <div className="text-[10px] flex items-center gap-2 font-gaming text-muted-foreground/80 tracking-widest" title="Số người đang online">
          <div className="h-2 w-2 rounded-full bg-green-500 glow-breathe shadow-[0_0_8px_rgba(34,197,94,0.8)]" />
          {onlineCount} ONLINE
        </div>
        <div className="text-[9px] text-muted-foreground/30 font-gaming tracking-wider">PVZ WIKI ©</div>
      </div>
    </div>
  );
}

export function Sidebar() {
  const { sidebarCollapsed } = useSettings();

  return (
    <aside className={cn(
      "hidden lg:flex flex-col fixed inset-y-0 left-0 w-60 z-40 border-r border-white/5 bg-background/97 backdrop-blur-xl transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]",
      sidebarCollapsed ? "-translate-x-full pointer-events-none opacity-0" : "translate-x-0 opacity-100"
    )}>
      <div className="w-60 h-full shrink-0">
        <SidebarContent />
      </div>
    </aside>
  );
}

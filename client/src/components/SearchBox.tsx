import * as React from "react";
import { useLocation } from "wouter";
import { Search, Gamepad2, Sparkles, Video, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface SearchResult {
  type: "mod" | "fusion" | "video";
  id: number;
  title: string;
  subtitle: string;
  imageUrl: string;
}

function getImageUrl(url: string) {
  if (!url) return "";
  if (url.startsWith("http")) return url;
  if (url.startsWith("/objects/")) return `/api/objects/${url.split("/").pop()}`;
  return url;
}

function typeIcon(type: string) {
  if (type === "mod") return <Gamepad2 className="h-3.5 w-3.5 text-primary shrink-0" />;
  if (type === "fusion") return <Sparkles className="h-3.5 w-3.5 text-secondary shrink-0" />;
  return <Video className="h-3.5 w-3.5 text-accent shrink-0" />;
}

function typeLabel(type: string) {
  if (type === "mod") return "Bản Mod";
  if (type === "fusion") return "Fusion";
  return "Video";
}

function typeRoute(type: string) {
  if (type === "mod") return "/mods";
  if (type === "fusion") return "/dex";
  return "/videos";
}

function typeBadgeClass(type: string) {
  if (type === "mod") return "bg-primary/10 text-primary border-primary/20";
  if (type === "fusion") return "bg-secondary/10 text-secondary border-secondary/20";
  return "bg-accent/10 text-accent border-accent/20";
}

export function SearchBox({ onNavigate }: { onNavigate?: () => void }) {
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<SearchResult[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [, navigate] = useLocation();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const debounceRef = React.useRef<ReturnType<typeof setTimeout>>();
  const abortRef = React.useRef<AbortController>();

  React.useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults([]);
      setOpen(false);
      return;
    }
    setLoading(true);
    clearTimeout(debounceRef.current);

    // Cancel any in-flight request before starting a new one
    abortRef.current?.abort();

    debounceRef.current = setTimeout(async () => {
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        const data = await res.json();
        setResults(data);
        setOpen(data.length > 0);
      } catch (err) {
        // Don't clear results on abort — a newer request is in progress
        if ((err as Error).name !== "AbortError") {
          setResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 300);
    return () => {
      clearTimeout(debounceRef.current);
      abortRef.current?.abort();
    };
  }, [query]);

  React.useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  function handleSelect(result: SearchResult) {
    const route = typeRoute(result.type);
    navigate(`${route}?q=${encodeURIComponent(result.title)}`);
    setQuery("");
    setOpen(false);
    onNavigate?.();
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      setOpen(false);
      inputRef.current?.blur();
    }
    if (e.key === "Enter" && results.length > 0) {
      handleSelect(results[0]);
    }
  }

  const grouped = React.useMemo(() => {
    const map: Record<string, SearchResult[]> = {};
    for (const r of results) {
      if (!map[r.type]) map[r.type] = [];
      map[r.type].push(r);
    }
    return map;
  }, [results]);

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => results.length > 0 && setOpen(true)}
          placeholder="Tìm kiếm..."
          className="w-full rounded-lg border border-white/8 bg-black/20 py-1.5 pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/40 transition-colors"
          data-testid="input-search"
          autoComplete="off"
        />
        {loading && (
          <Loader2 className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground animate-spin" />
        )}
      </div>

      {open && results.length > 0 && (
        <div className="absolute left-0 right-0 top-full mt-1 z-50 rounded-xl border border-white/10 bg-card/97 backdrop-blur-xl shadow-2xl shadow-black/40 overflow-hidden">
          {Object.entries(grouped).map(([type, items]) => (
            <div key={type}>
              <div className="flex items-center gap-1.5 px-3 py-1.5 border-b border-white/5 bg-white/2">
                {typeIcon(type)}
                <span className="text-[10px] font-gaming tracking-widest text-muted-foreground/60 uppercase">
                  {typeLabel(type)}
                </span>
              </div>
              {items.map((item) => (
                <button
                  key={`${item.type}-${item.id}`}
                  onMouseDown={(e) => { e.preventDefault(); handleSelect(item); }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-white/5 transition-colors"
                  data-testid={`search-result-${item.type}-${item.id}`}
                >
                  {item.imageUrl ? (
                    <div className="h-8 w-8 shrink-0 rounded overflow-hidden border border-white/10 bg-card/50">
                      <img
                        src={getImageUrl(item.imageUrl)}
                        alt={item.title}
                        className="h-full w-full object-cover"
                        onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                      />
                    </div>
                  ) : (
                    <div className="h-8 w-8 shrink-0 rounded border border-white/10 bg-card/50 flex items-center justify-center">
                      {typeIcon(type)}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-foreground truncate">{item.title}</div>
                    <div className="text-[11px] text-muted-foreground truncate">{item.subtitle}</div>
                  </div>
                  <span className={cn("shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold", typeBadgeClass(type))}>
                    {typeLabel(type)}
                  </span>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}

      {open && query.trim() && !loading && results.length === 0 && (
        <div className="absolute left-0 right-0 top-full mt-1 z-50 rounded-xl border border-white/10 bg-card/97 backdrop-blur-xl shadow-2xl text-center py-4 text-xs text-muted-foreground">
          Không tìm thấy kết quả cho "{query}"
        </div>
      )}
    </div>
  );
}

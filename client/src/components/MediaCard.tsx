import * as React from "react";
import { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function MediaCard({
  title,
  subtitle,
  imageUrl,
  tone = "primary",
  badges,
  actions,
  onClick,
  "data-testid": testId,
}: {
  title: string;
  subtitle?: string;
  imageUrl: string;
  tone?: "primary" | "secondary" | "accent";
  badges?: ReactNode;
  actions?: ReactNode;
  onClick?: () => void;
  "data-testid"?: string;
}) {
  const cardRef = React.useRef<HTMLDivElement>(null);

  const accentColor = {
    primary: "group-hover:shadow-[0_20px_60px_-30px_hsl(var(--primary)/0.5)] group-hover:border-primary/15",
    secondary: "group-hover:shadow-[0_20px_60px_-30px_hsl(var(--secondary)/0.45)] group-hover:border-secondary/15",
    accent: "group-hover:shadow-[0_20px_60px_-30px_hsl(var(--accent)/0.5)] group-hover:border-accent/15",
  }[tone];

  const badgeAccent = {
    primary: "before:bg-primary",
    secondary: "before:bg-secondary",
    accent: "before:bg-accent",
  }[tone];

  const getImageUrl = (url: string) => {
    if (!url) return "https://placehold.co/600x400/1a1a1a/ffffff?text=No+Image";
    const firstUrl = url.split("|")[0].trim();
    if (firstUrl.startsWith("http")) return firstUrl;
    if (firstUrl.startsWith("data:")) return firstUrl;
    if (firstUrl.startsWith("/api/")) return firstUrl;
    if (firstUrl.startsWith("/objects/")) {
      const entityId = firstUrl.split("/").pop();
      return `/api/objects/${entityId}`;
    }
    if (firstUrl.startsWith("/uploads/")) {
      const filename = firstUrl.split("/").pop();
      return `/api/uploads/${filename}`;
    }
    return firstUrl;
  };

  return (
    <div
      ref={cardRef}
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-2xl border border-white/5 bg-card/30 backdrop-blur-sm",
        "transition-all duration-300 ease-out hover:scale-[1.02] transform-gpu backface-hidden hover:shadow-xl hover:bg-card/50",
        accentColor,
      )}
      data-testid={testId}
    >
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "absolute inset-0 z-10",
          onClick ? "cursor-pointer" : "cursor-default",
        )}
        aria-label={onClick ? `Open ${title}` : undefined}
        data-testid={testId ? `${testId}-click` : undefined}
      />

      <div className="relative aspect-[16/9] shrink-0 overflow-hidden bg-muted/30">
        <img
          src={getImageUrl(imageUrl)}
          alt={title}
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          loading="lazy"
          onError={(e) => {
            const target = e.target as HTMLImageElement;
            if (!target.src.includes("placehold.co")) {
              target.src = "https://placehold.co/600x400/1a1a1a/ffffff?text=No+Image";
            }
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-card/80 via-card/10 to-transparent" />

        {badges && (
          <div className="absolute left-3 top-3 z-10 flex flex-wrap gap-1.5">
            {badges}
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4 gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold text-base text-foreground leading-snug truncate group-hover:text-white transition-colors">
              {title}
            </h3>
            {subtitle ? (
              <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed line-clamp-2">
                {subtitle}
              </p>
            ) : null}
          </div>
          {actions ? (
            <div className="relative z-20 shrink-0 pt-0.5">{actions}</div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

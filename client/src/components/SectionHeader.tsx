import { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ChevronRight, Home } from "lucide-react";
import { Link } from "wouter";

export function SectionHeader({
  eyebrow,
  title,
  description,
  right,
  className,
  breadcrumb,
  "data-testid": testId,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  right?: ReactNode;
  className?: string;
  breadcrumb?: { label: string; href?: string }[];
  "data-testid"?: string;
}) {
  return (
    <div className={cn("space-y-4", className)} data-testid={testId}>
      {breadcrumb && breadcrumb.length > 0 && (
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Link href="/" className="hover:text-foreground transition-colors flex items-center gap-1">
            <Home className="h-3 w-3" />
          </Link>
          {breadcrumb.map((item, i) => (
            <span key={i} className="flex items-center gap-1.5">
              <ChevronRight className="h-3 w-3 opacity-40" />
              {item.href ? (
                <Link href={item.href} className="hover:text-foreground transition-colors">
                  {item.label}
                </Link>
              ) : (
                <span className="text-foreground/70">{item.label}</span>
              )}
            </span>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          {eyebrow ? (
            <div className="inline-flex items-center gap-2 mb-3">
              <div className="h-px w-6 bg-secondary/60" />
              <span className="font-gaming text-[10px] text-secondary/80 tracking-widest">{eyebrow}</span>
            </div>
          ) : null}
          <h2 className="text-2xl md:text-3xl lg:text-4xl font-display font-bold tracking-tight">{title}</h2>
          {description ? (
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              {description}
            </p>
          ) : null}
        </div>
        {right ? <div className="flex items-center gap-3 flex-wrap">{right}</div> : null}
      </div>

      <div className="h-px bg-gradient-to-r from-white/5 via-white/10 to-transparent" />
    </div>
  );
}

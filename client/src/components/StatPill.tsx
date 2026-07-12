import { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function StatPill({
  icon,
  label,
  value,
  tone = "primary",
  "data-testid": testId,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  tone?: "primary" | "secondary" | "accent";
  "data-testid"?: string;
}) {
  const toneClasses =
    tone === "primary"
      ? "border-primary/25 bg-primary/10 text-primary"
      : tone === "secondary"
        ? "border-secondary/25 bg-secondary/10 text-secondary"
        : "border-accent/25 bg-accent/10 text-accent";

  return (
    <div
      className={cn(
        "group relative overflow-hidden rounded-2xl border px-4 py-3",
        "shadow-[0_16px_40px_-28px_rgba(0,0,0,0.9)]",
        "transition-all duration-300 ease-out hover:scale-[1.02] hover:shadow-[0_30px_70px_-40px_rgba(0,0,0,0.9)]",
        toneClasses,
      )}
      data-testid={testId}
    >
      <div className="flex items-center gap-3">
        <div className="grid h-10 w-10 place-items-center rounded-xl bg-black/30 ring-1 ring-white/10">
          {icon}
        </div>
        <div className="min-w-0">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</div>
          <div className="mt-0.5 text-base font-semibold text-foreground">{value}</div>
        </div>
      </div>
      <div className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
        <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-white/10 blur-2xl" />
      </div>
    </div>
  );
}

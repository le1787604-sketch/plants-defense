import { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function GradientShell({
  children,
  className,
  "data-testid": testId,
}: {
  children: ReactNode;
  className?: string;
  "data-testid"?: string;
}) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-3xl border border-white/10 bg-card/60 shadow-[0_30px_90px_-45px_rgba(0,0,0,0.9)]",
        "before:pointer-events-none before:absolute before:inset-0 before:bg-[radial-gradient(1000px_460px_at_10%_0%,hsl(var(--secondary)/0.16),transparent_60%),radial-gradient(900px_420px_at_95%_15%,hsl(var(--accent)/0.16),transparent_56%),radial-gradient(1000px_600px_at_40%_120%,hsl(var(--primary)/0.14),transparent_55%)]",
        className,
      )}
      data-testid={testId}
    >
      <div className="relative noise p-5 sm:p-7 md:p-10">{children}</div>
    </div>
  );
}

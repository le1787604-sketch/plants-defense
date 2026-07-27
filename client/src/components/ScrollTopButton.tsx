import * as React from "react";
import { ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * ScrollTopButton – appears after scrolling 300px, smoothly scrolls back to top.
 * Pure React + CSS, no extra libraries. <1KB of JS.
 */
export function ScrollTopButton() {
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 300);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (!visible) return null;

  return (
    <button
      type="button"
      aria-label="Cuộn lên đầu trang"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      className={cn(
        "fixed bottom-6 right-6 z-50",
        "h-10 w-10 rounded-full",
        "bg-primary text-primary-foreground",
        "flex items-center justify-center",
        "shadow-[0_4px_20px_-4px_hsl(var(--primary)/0.6)]",
        "hover:scale-110 active:scale-95",
        "transition-transform duration-150",
        "border border-primary/30",
      )}
      data-testid="scroll-to-top"
    >
      <ArrowUp className="h-4 w-4" />
    </button>
  );
}

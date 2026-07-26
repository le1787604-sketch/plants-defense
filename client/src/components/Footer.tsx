import { Link } from "wouter";
import { Gamepad2, Sparkles, Video, Shield } from "lucide-react";
import { useMe } from "@/hooks/use-auth";
import { useLanguage } from "@/hooks/use-language";

export function Footer() {
  const me = useMe();
  const { t } = useLanguage();
  const isAdmin = !!me.data && (me.data as any).role === "ADMIN";

  return (
    <footer className="border-t border-white/5 bg-background/60 backdrop-blur-xl mt-8">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <div className="py-8 grid gap-6 md:grid-cols-3">
          <div>
            <div className="flex items-center gap-2.5 mb-3">
              <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-primary/25 to-secondary/20 ring-1 ring-white/10 flex items-center justify-center">
                <Gamepad2 className="h-4 w-4 text-primary" />
              </div>
              <div>
                <div className="font-display font-bold text-sm">PvZ Fusion Dex</div>
                <div className="text-[10px] font-gaming text-muted-foreground/60 mt-0.5 tracking-wider">WIKI DEX</div>
              </div>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {t("footer.desc")}
            </p>
          </div>

          <div>
            <h4 className="text-[10px] font-display font-bold text-muted-foreground/60 tracking-widest uppercase mb-3">{t("footer.content")}</h4>
            <div className="space-y-2">
              {[
                { href: "/mods", label: t("nav.mods"), icon: Gamepad2 },
                { href: "/dex", label: t("nav.dex"), icon: Sparkles },
                { href: "/videos", label: t("nav.videos"), icon: Video },
              ].map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors"
                >
                  <item.icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              ))}
            </div>
          </div>

          {isAdmin && (
            <div>
              <h4 className="text-[10px] font-display font-bold text-muted-foreground/60 tracking-widest uppercase mb-3">{t("footer.admin")}</h4>
              <div className="space-y-2">
                <Link
                  href="/admin"
                  className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors"
                  data-testid="footer-admin-link"
                >
                  <Shield className="h-3.5 w-3.5" />
                  Admin Console
                </Link>
              </div>
            </div>
          )}
        </div>

        <div className="border-t border-white/5 py-4 flex items-center justify-between">
          <div className="text-[11px] text-muted-foreground/50">© 2026 PvZ Fusion Dex</div>
          <div className="text-[10px] font-gaming text-muted-foreground/30 tracking-widest">WIKI DEX v2</div>
        </div>
      </div>
    </footer>
  );
}

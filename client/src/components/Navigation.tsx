import { Link, useLocation } from "wouter";
import { Shield, Gamepad2, Sparkles, Video, Home, LogOut, User2, Globe, LogIn, Menu, Layers, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLogout, useMe } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/hooks/use-language";
import { useQuery } from "@tanstack/react-query";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetTrigger,
} from "@/components/ui/sheet";
import { SidebarContent } from "@/components/Sidebar";
import { useSettings } from "@/hooks/use-settings";
import { NotificationsDropdown } from "@/components/NotificationsDropdown";
import { ThemeToggle } from "@/components/ThemeToggle";
import * as React from "react";

export function Navigation() {
  const [loc] = useLocation();
  const me = useMe();
  const logout = useLogout();
  const { language, setLanguage, t } = useLanguage();
  const { sidebarCollapsed, setSidebarCollapsed } = useSettings();
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [scrolled, setScrolled] = React.useState(false);

  React.useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <header className={cn(
      "sticky top-0 z-30 h-14 border-b flex items-center transition-all duration-300",
      scrolled
        ? "border-white/8 bg-background/95 backdrop-blur-xl shadow-[0_1px_20px_-5px_hsl(var(--primary)/0.15)]"
        : "border-white/5 bg-background/80 backdrop-blur-md"
    )}>
      <div className="flex items-center w-full px-4 gap-3">
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-lg hover:bg-white/5 lg:hidden shrink-0 transition-all duration-200 hover:scale-105"
              data-testid="button-menu"
              aria-label="Menu"
            >
              <Menu className="h-4 w-4" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="p-0 w-60 bg-background/98 backdrop-blur-xl border-white/5">
            <SidebarContent onNavigate={() => setSheetOpen(false)} />
          </SheetContent>
        </Sheet>

        <Button
          variant="ghost"
          size="icon"
          onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
          className="h-8 w-8 rounded-lg hover:bg-white/5 hidden lg:flex shrink-0 transition-all duration-200 hover:scale-105"
        >
          <Menu className="h-4 w-4" />
        </Button>

        <Link
          href="/"
          className={cn(
            "flex items-center gap-2 group transition-all",
            !sidebarCollapsed && "lg:hidden"
          )}
        >
          <div className="p-1.5 rounded-lg bg-primary/15 ring-1 ring-primary/20 group-hover:ring-primary/50 group-hover:shadow-[0_0_10px_hsl(var(--primary)/0.3)] transition-all duration-300">
            <Gamepad2 className="h-4 w-4 text-primary transition-transform duration-300 group-hover:scale-110" />
          </div>
          <span className="font-display font-bold text-sm tracking-tight">
            PvZ <span className="text-primary">Fusion</span>
          </span>
        </Link>

        <div className="flex-1" />

        <div className="flex items-center gap-1.5">
          <ThemeToggle />
          
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 px-2.5 gap-1.5 rounded-lg hover:bg-white/5 transition-all duration-200 hover:scale-105"
              >
                <Globe className="h-3.5 w-3.5" />
                <span className="uppercase text-xs font-bold">{language}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-36 bg-card/95 backdrop-blur-xl border-white/5 rounded-xl shadow-[0_8px_32px_-8px_rgba(0,0,0,0.4)]">
              <DropdownMenuItem
                onClick={() => setLanguage("vi")}
                className={cn("rounded-lg text-sm transition-colors duration-150", language === "vi" && "bg-primary/10 text-primary")}
              >
                🇻🇳 Tiếng Việt
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => setLanguage("en")}
                className={cn("rounded-lg text-sm transition-colors duration-150", language === "en" && "bg-primary/10 text-primary")}
              >
                🇺🇸 English
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <NotificationsDropdown />

          <div className="h-4 w-px bg-white/10 mx-0.5" />

          {!me.isLoading && !me.data && (
            <Link href="/login">
              <Button
                size="sm"
                className="h-8 px-3 rounded-xl gap-1.5 glow-green text-xs font-bold transition-all duration-200 hover:scale-105"
              >
                <LogIn className="h-3.5 w-3.5" />
                {t("nav.login")}
              </Button>
            </Link>
          )}

          {me.data && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 gap-1.5 rounded-lg hover:bg-white/5 px-2.5 transition-all duration-200 group"
                >
                  <div className="h-5 w-5 rounded-full bg-primary/20 ring-1 ring-primary/30 flex items-center justify-center group-hover:ring-primary/60 group-hover:shadow-[0_0_8px_hsl(var(--primary)/0.4)] transition-all duration-300">
                    <User2 className="h-3 w-3 text-primary" />
                  </div>
                  <span className="hidden sm:inline max-w-[100px] truncate text-xs">{me.data.email}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52 bg-card/95 backdrop-blur-xl border-white/5 rounded-xl shadow-[0_8px_32px_-8px_rgba(0,0,0,0.4)]">
                <div className="px-2 py-2 border-b border-white/5 mb-1">
                  <div className="text-xs font-medium text-foreground truncate">{me.data.email}</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">
                    {me.data.role === "ADMIN" ? t("common.admin") : t("common.guest")}
                  </div>
                </div>
                <DropdownMenuItem
                  onClick={() => logout.mutate()}
                  className="text-destructive focus:text-destructive rounded-lg text-sm transition-colors duration-150"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  {t("nav.logout")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
    </header>
  );
}

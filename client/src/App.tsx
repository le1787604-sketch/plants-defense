import * as React from "react";
import { useState, useEffect } from "react";
import { Switch, Route, useLocation } from "wouter";
import { useRealtime } from "@/hooks/use-realtime";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Navigation } from "@/components/Navigation";
import { Sidebar } from "@/components/Sidebar";
import { Footer } from "@/components/Footer";
import { PageTransition } from "@/components/PageTransition";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { PageSkeleton } from "@/components/PageSkeleton";
import { ScrollTopButton } from "@/components/ScrollTopButton";
import { cn } from "@/lib/utils";
import { useSettings } from "@/hooks/use-settings";
import { ContributionWidget } from "@/components/ContributionWidget";

// ─── Eager-load frequently visited pages (keeps animations smooth) ──
import Home from "@/pages/Home";

// ─── Lazy-load less-visited pages (reduces initial bundle) ──────────
const Mods = React.lazy(() => import("@/pages/Mods"));
const FusionDex = React.lazy(() => import("@/pages/FusionDex"));
const NotFound = React.lazy(() => import("@/pages/not-found"));
const ModDetail = React.lazy(() => import("@/pages/ModDetail"));
const FusionDetail = React.lazy(() => import("@/pages/FusionDetail"));
const Videos = React.lazy(() => import("@/pages/Videos"));
const Admin = React.lazy(() => import("@/pages/Admin"));
const Login = React.lazy(() => import("@/pages/Login"));
const Register = React.lazy(() => import("@/pages/Register"));
const CategoryPage = React.lazy(() => import("@/pages/CategoryPage"));
const Settings = React.lazy(() => import("@/pages/Settings"));

/**
 * Scroll to top when location changes.
 */
function ScrollToTop() {
  const [location] = useLocation();
  const prevLocation = React.useRef(location);

  React.useEffect(() => {
    if (location !== prevLocation.current) {
      prevLocation.current = location;
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [location]);

  return null;
}

function GlobalPrefetch() {
  React.useEffect(() => {
    const handleMouseOver = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const link = target.closest("a");
      if (link && link.href) {
        try {
          const url = new URL(link.href);
          if (url.origin === window.location.origin) {
            const p = url.pathname;
            if (p.startsWith("/admin")) import("@/pages/Admin");
            else if (p === "/videos") import("@/pages/Videos");
            else if (p === "/login") import("@/pages/Login");
            else if (p === "/register") import("@/pages/Register");
            else if (p === "/settings") import("@/pages/Settings");
            else if (p.startsWith("/mods/")) import("@/pages/ModDetail");
            else if (p.startsWith("/fusions/")) import("@/pages/FusionDetail");
            else if (p.startsWith("/category/")) import("@/pages/CategoryPage");
          }
        } catch {}
      }
    };
    document.addEventListener("mouseover", handleMouseOver, { passive: true });
    return () => document.removeEventListener("mouseover", handleMouseOver);
  }, []);
  return null;
}

function Router() {
  const { sidebarCollapsed, lowEndMode } = useSettings();
  const [lockedOut, setLockedOut] = useState<{ message: string } | null>(null);

  useRealtime();

  useEffect(() => {
    if (lowEndMode) {
      document.body.classList.add("low-end-mode");
    } else {
      document.body.classList.remove("low-end-mode");
    }
  }, [lowEndMode]);

  useEffect(() => {
    const onLocked = ((e: CustomEvent) => {
      setLockedOut({ message: e.detail.message });
      // Remove other content if we want a hard lock
      window.scrollTo({ top: 0, behavior: "instant" });
    }) as EventListener;

    window.addEventListener("bruteforce_locked", onLocked);
    return () => window.removeEventListener("bruteforce_locked", onLocked);
  }, []);

  if (lockedOut) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-background">
        <div className="max-w-md w-full bg-card/50 border border-destructive/20 rounded-2xl p-8 text-center space-y-4 shadow-xl">
          <div className="w-16 h-16 bg-destructive/10 text-destructive rounded-full flex items-center justify-center mx-auto mb-4 border border-destructive/20">
            <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          </div>
          <h1 className="text-2xl font-bold text-destructive">Tài Khoản Đang Bị Khóa</h1>
          <p className="text-muted-foreground">{lockedOut.message}</p>
          <div className="pt-4 mt-4 border-t border-white/5">
            <button 
              onClick={() => {
                setLockedOut(null);
                window.location.href = "/login";
              }} 
              className="text-primary hover:underline font-semibold"
            >
              Về trang đăng nhập
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen">

      <Sidebar />

      <div className={cn(
        "flex min-h-screen flex-col transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]",
        sidebarCollapsed ? "lg:pl-0" : "lg:pl-60"
      )}>
        <Navigation />
        <main className="flex-1">
          <ScrollToTop />
          <GlobalPrefetch />
          <PageTransition>
            <React.Suspense fallback={<PageSkeleton />}>
              <ErrorBoundary resetKey={useLocation()[0]}>
                <Switch>
                  <Route path="/" component={Home} />
                  <Route path="/mods" component={Mods} />
                  <Route path="/mods/:id" component={ModDetail} />
                  <Route path="/dex" component={FusionDex} />
                  <Route path="/dex/:id" component={FusionDetail} />
                  <Route path="/videos" component={Videos} />
                  <Route path="/admin" component={Admin} />
                  <Route path="/settings" component={Settings} />
                  <Route path="/login" component={Login} />
                  <Route path="/register" component={Register} />
                  <Route path="/category/:slug" component={CategoryPage} />
                  <Route component={NotFound} />
                </Switch>
              </ErrorBoundary>
            </React.Suspense>
          </PageTransition>
        </main>
        <Footer />
        <ScrollTopButton />
      </div>
    </div>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <Router />
          <ContributionWidget />
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;

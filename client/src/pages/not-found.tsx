import { Link } from "wouter";
import { Ghost, ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16">
      <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-card/40 p-10 shadow-[0_30px_90px_-70px_rgba(0,0,0,0.9)] noise">
        <div className="absolute -right-24 -top-24 h-64 w-64 rounded-full bg-accent/10 blur-3xl" />
        <div className="absolute -left-24 -bottom-24 h-72 w-72 rounded-full bg-secondary/10 blur-3xl" />

        <div className="relative flex flex-col items-start gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-4">
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-black/30 ring-1 ring-white/10">
              <Ghost className="h-7 w-7 text-secondary" />
            </div>
            <div>
              <div className="font-gaming text-[11px] text-secondary text-shadow">404</div>
              <h1 className="mt-2 text-3xl text-shadow-lg">Page not found</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                The page you’re looking for doesn’t exist — or it got eaten by a zombie.
              </p>
            </div>
          </div>

          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-2xl bg-primary px-5 py-3 font-semibold text-primary-foreground shadow-[0_22px_60px_-35px_hsl(var(--primary)/0.9)] hover:-translate-y-0.5 transition-all duration-300 ring-focus"
            data-testid="notfound-home"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="ml-2">Back to Home</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

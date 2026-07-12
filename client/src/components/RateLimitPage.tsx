import * as React from "react";
import { ShieldAlert, RefreshCw } from "lucide-react";

/**
 * Beautiful rate-limit / blocked page.
 * Shows when the user is rate-limited or blocked by anomaly detection.
 */
export function RateLimitPage({
  message,
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  const [countdown, setCountdown] = React.useState(60);

  React.useEffect(() => {
    const timer = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          clearInterval(timer);
          onRetry?.();
          return 0;
        }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [onRetry]);

  return (
    <div className="flex items-center justify-center min-h-[70vh] px-4">
      <div
        className="text-center max-w-md w-full"
        style={{
          animation: "page-enter 500ms cubic-bezier(0.22, 1, 0.36, 1) both",
        }}
      >
        {/* Icon */}
        <div className="mx-auto mb-6 w-20 h-20 rounded-full bg-gradient-to-br from-yellow-500/20 to-orange-500/10 border border-yellow-500/20 flex items-center justify-center shadow-[0_0_40px_rgba(234,179,8,0.15)]">
          <ShieldAlert className="w-9 h-9 text-yellow-500" />
        </div>

        {/* Title */}
        <h1
          className="text-2xl font-bold mb-3"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Chờ một chút <span className="text-yellow-500">nhé!</span>
        </h1>

        {/* Message */}
        <p className="text-sm text-muted-foreground mb-6 leading-relaxed">
          {message ||
            "Hệ thống phát hiện quá nhiều request. Vui lòng đợi một chút rồi thử lại."}
        </p>

        {/* Countdown */}
        <div className="inline-flex items-center gap-3 bg-white/5 border border-white/10 rounded-xl px-5 py-3 mb-6">
          <div className="relative w-10 h-10">
            <svg className="w-10 h-10 -rotate-90" viewBox="0 0 36 36">
              <circle
                className="text-white/10"
                strokeWidth="3"
                stroke="currentColor"
                fill="transparent"
                r="15.9155"
                cx="18"
                cy="18"
              />
              <circle
                className="text-yellow-500 transition-all duration-1000 ease-linear"
                strokeWidth="3"
                strokeDasharray={`${(countdown / 60) * 100}, 100`}
                strokeLinecap="round"
                stroke="currentColor"
                fill="transparent"
                r="15.9155"
                cx="18"
                cy="18"
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-xs font-bold text-yellow-500">
              {countdown}
            </span>
          </div>
          <div className="text-left">
            <div className="text-xs font-semibold text-foreground">
              Tự động thử lại
            </div>
            <div className="text-[10px] text-muted-foreground">
              sau {countdown} giây
            </div>
          </div>
        </div>

        {/* Retry button */}
        <div>
          <button
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-white/15 bg-white/5 text-sm font-semibold text-foreground hover:bg-white/10 hover:border-white/20 transition-all duration-200 active:scale-95"
          >
            <RefreshCw className="w-4 h-4" />
            Thử lại ngay
          </button>
        </div>

        <p className="mt-6 text-[11px] text-muted-foreground/40">
          Nếu bạn không phải bot, lỗi này sẽ tự hết sau vài phút.
        </p>
      </div>
    </div>
  );
}

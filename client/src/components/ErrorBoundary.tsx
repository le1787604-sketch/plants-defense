import * as React from "react";

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
  resetKey?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

/**
 * Error boundary — catches React render errors and shows a fallback UI
 * instead of crashing the entire app. Includes retry and auto-reset functionality.
 */
export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.props.resetKey !== prevProps.resetKey && this.state.hasError) {
      this.setState({ hasError: false, error: null });
    }
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("[ErrorBoundary] Caught:", error, errorInfo);
    
    // Auto-reload on chunk load error (stale chunk hash after deployment)
    const isChunkLoadError = 
      error.message?.includes("Failed to fetch dynamically imported module") ||
      error.name === "ChunkLoadError" ||
      error.message?.includes("Importing a module script failed");
      
    if (isChunkLoadError) {
      const reloaded = sessionStorage.getItem("chunk_reload");
      if (!reloaded) {
        sessionStorage.setItem("chunk_reload", "true");
        window.location.reload();
      }
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  handleGoHome = () => {
    this.setState({ hasError: false, error: null });
    window.location.href = "/";
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            minHeight: "50vh",
            padding: "2rem",
            textAlign: "center",
            gap: "1rem",
          }}
        >
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: "50%",
              background: "rgba(239, 68, 68, 0.1)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "1.5rem",
            }}
          >
            ⚠️
          </div>
          <h2 style={{ fontSize: "1.25rem", fontWeight: 700, margin: 0 }}>
            Đã xảy ra lỗi
          </h2>
          <p
            style={{
              color: "rgba(255,255,255,0.5)",
              margin: 0,
              maxWidth: 400,
            }}
          >
            Có lỗi không mong muốn xảy ra. Vui lòng thử lại.
          </p>
          <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", justifyContent: "center" }}>
            <button
              onClick={this.handleRetry}
              style={{
                padding: "0.5rem 1.5rem",
                borderRadius: "0.5rem",
                border: "1px solid rgba(255,255,255,0.2)",
                background: "rgba(255,255,255,0.05)",
                color: "#fff",
                cursor: "pointer",
                fontSize: "0.9rem",
                fontWeight: 600,
                transition: "all 0.2s",
              }}
              onMouseOver={(e) => {
                (e.target as HTMLButtonElement).style.background =
                  "rgba(255,255,255,0.1)";
              }}
              onMouseOut={(e) => {
                (e.target as HTMLButtonElement).style.background =
                  "rgba(255,255,255,0.05)";
              }}
            >
              Thử lại
            </button>

            <button
              onClick={this.handleGoHome}
              style={{
                padding: "0.5rem 1.5rem",
                borderRadius: "0.5rem",
                border: "1px solid rgba(34,197,94,0.4)",
                background: "rgba(34,197,94,0.15)",
                color: "#22c55e",
                cursor: "pointer",
                fontSize: "0.9rem",
                fontWeight: 600,
                transition: "all 0.2s",
              }}
              onMouseOver={(e) => {
                (e.target as HTMLButtonElement).style.background =
                  "rgba(34,197,94,0.25)";
              }}
              onMouseOut={(e) => {
                (e.target as HTMLButtonElement).style.background =
                  "rgba(34,197,94,0.15)";
              }}
            >
              Về Trang Chủ
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

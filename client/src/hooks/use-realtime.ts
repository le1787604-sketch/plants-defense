import { useEffect, useRef, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

/**
 * Real-time WebSocket listener.
 * Listens for content_update and notification events from the server.
 * Auto-invalidates TanStack Query cache when content changes.
 * Shows toast notifications for new content.
 */
export function useRealtime() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout>>();

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws/online`);
    wsRef.current = ws;

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        // Content update → invalidate cache so data auto-refreshes
        if (data.type === "content_update") {
          const entity = data.entity as string;
          if (entity === "mod") {
            queryClient.invalidateQueries({ queryKey: ["/api/mods"] });
            queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
          } else if (entity === "fusion") {
            queryClient.invalidateQueries({ queryKey: ["/api/fusions"] });
            queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
          } else if (entity === "video") {
            queryClient.invalidateQueries({ queryKey: ["/api/videos"] });
          }
        }

        // Notification → show toast
        if (data.type === "notification") {
          toast({
            title: data.title || "Cập nhật mới!",
            description: data.message || "Nội dung mới đã được thêm.",
          });
        }
      } catch {
        // Not JSON, likely online_count — ignore
      }
    };

    ws.onclose = () => {
      wsRef.current = null;
      // Reconnect after 3 seconds
      reconnectTimer.current = setTimeout(connect, 3000);
    };

    ws.onerror = () => {
      ws.close();
    };
  }, [queryClient, toast]);

  useEffect(() => {
    connect();
    return () => {
      clearTimeout(reconnectTimer.current);
      wsRef.current?.close();
    };
  }, [connect]);
}

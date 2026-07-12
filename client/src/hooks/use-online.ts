import { useState, useEffect, useRef } from "react";

// Generate a random session ID for this browser tab
const sessionId = Math.random().toString(36).substring(2, 15);

export function useOnlineCount() {
  const [count, setCount] = useState(1);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    let mounted = true;

    function connect() {
      if (!mounted) return;

      // Build WebSocket URL based on current page protocol/host
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const wsUrl = `${protocol}//${window.location.host}/ws/online`;

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        // Send initial ping
        ws.send(JSON.stringify({ type: "ping", id: sessionId }));
      };

      ws.onmessage = (event) => {
        if (!mounted) return;
        try {
          const data = JSON.parse(event.data);
          if (data.type === "online_count" && typeof data.count === "number") {
            setCount(data.count);
          }
        } catch {}
      };

      ws.onclose = () => {
        if (!mounted) return;
        // Reconnect after 3 seconds
        reconnectTimer.current = setTimeout(connect, 3000);
      };

      ws.onerror = () => {
        ws.close();
      };
    }

    connect();

    // Send periodic pings to keep session alive (every 15s)
    const pingInterval = setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: "ping", id: sessionId }));
      }
    }, 15000);

    return () => {
      mounted = false;
      clearInterval(pingInterval);
      clearTimeout(reconnectTimer.current);
      wsRef.current?.close();
    };
  }, []);

  return count;
}

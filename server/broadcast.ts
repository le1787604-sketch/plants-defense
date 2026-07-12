/**
 * Real-time broadcast system via WebSocket.
 * When admin creates/updates/deletes content, all connected clients
 * receive an instant notification to refresh their data.
 */
import { WebSocketServer, WebSocket } from "ws";

let wss: WebSocketServer | null = null;

/** Set the WebSocketServer instance (called from routes.ts) */
export function setWSS(server: WebSocketServer) {
  wss = server;
}

export type BroadcastEvent =
  | { type: "content_update"; entity: "mod" | "fusion" | "video"; action: "create" | "update" | "delete"; id: number; title: string }
  | { type: "notification"; title: string; message: string; url?: string; imageUrl?: string };

/**
 * Broadcast an event to ALL connected WebSocket clients.
 */
export function broadcast(event: BroadcastEvent) {
  if (!wss) return;
  const msg = JSON.stringify(event);
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(msg);
    }
  });
}

/**
 * Broadcast a content update + notification when admin creates new content.
 */
export function broadcastNewContent(
  entity: "mod" | "fusion" | "video",
  id: number,
  title: string,
  imageUrl?: string,
) {
  // 1. Content update event (triggers data refetch on clients)
  broadcast({ type: "content_update", entity, action: "create", id, title });

  // 2. Notification event (shows toast on client)
  const entityName = entity === "mod" ? "Bản Mod" : entity === "fusion" ? "Fusion" : "Video";
  const url = entity === "mod" ? `/mods/${id}` : entity === "fusion" ? `/dex/${id}` : `/videos`;
  broadcast({
    type: "notification",
    title: `${entityName} mới!`,
    message: title,
    url,
    imageUrl,
  });
}

/**
 * Broadcast a content update event (update/delete).
 */
export function broadcastContentChange(
  entity: "mod" | "fusion" | "video",
  action: "update" | "delete",
  id: number,
  title: string,
) {
  broadcast({ type: "content_update", entity, action, id, title });
}

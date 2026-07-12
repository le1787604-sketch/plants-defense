export interface BotLog {
  id: number;
  timestamp: string;
  message: string;
  type: "info" | "success" | "error" | "warning";
  details?: string;
  taskId?: number;
}

const botLogs: BotLog[] = [];
let logIdCounter = 1;

export function addBotLog(
  message: string,
  type: BotLog["type"] = "info",
  details?: string,
  taskId?: number
) {
  botLogs.unshift({
    id: logIdCounter++,
    timestamp: new Date().toISOString(),
    message,
    type,
    details,
    taskId,
  });

  // Keep only the last 100 logs to prevent memory leaks
  if (botLogs.length > 100) {
    botLogs.pop();
  }
}

export function getBotLogs() {
  return botLogs;
}

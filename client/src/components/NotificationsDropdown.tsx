import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Bell, Gamepad2, Sparkles, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { cn, getImageUrl } from "@/lib/utils";

type NotificationItem = {
  id: number;
  type: string;
  entityId: number;
  title: string;
  description: string;
  imageUrl: string;
  url: string;
  createdAt: string;
};

export function NotificationsDropdown() {
  const [open, setOpen] = React.useState(false);
  const [lastRead, setLastRead] = React.useState<number>(() => {
    const saved = localStorage.getItem("pvz_last_read_alerts");
    return saved ? parseInt(saved, 10) : 0;
  });

  const { data: notifications = [] } = useQuery<NotificationItem[]>({
    queryKey: ["/api/notifications"],
    staleTime: 30000,
  });

  const unreadCount = React.useMemo(() => {
    return notifications.filter((n) => new Date(n.createdAt).getTime() > lastRead).length;
  }, [notifications, lastRead]);

  const handleOpenChange = (isOpen: boolean) => {
    setOpen(isOpen);
    if (isOpen && unreadCount > 0) {
      const now = Date.now();
      setLastRead(now);
      localStorage.setItem("pvz_last_read_alerts", now.toString());
    }
  };

  const markAllRead = (e: React.MouseEvent) => {
    e.stopPropagation();
    const now = Date.now();
    setLastRead(now);
    localStorage.setItem("pvz_last_read_alerts", now.toString());
  };

  return (
    <DropdownMenu open={open} onOpenChange={handleOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative h-8 w-8 rounded-lg hover:bg-white/5 transition-all duration-200"
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span className="absolute top-1 right-1 flex h-2.5 w-2.5 items-center justify-center rounded-full bg-destructive ring-2 ring-background glow-breathe">
              <span className="sr-only">New notifications</span>
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      
      <DropdownMenuContent
        align="end"
        className="w-[320px] sm:w-[380px] bg-card/98 backdrop-blur-xl border-white/10 rounded-2xl shadow-[0_12px_40px_-12px_rgba(0,0,0,0.6)] p-0"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/5">
          <h3 className="font-semibold text-sm">Thông báo mới</h3>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={markAllRead}
              className="h-6 px-2 text-[10px] text-muted-foreground hover:text-primary transition-colors"
            >
              <CheckCheck className="h-3 w-3 mr-1" /> Đánh dấu đã đọc
            </Button>
          )}
        </div>

        <div className="max-h-[60vh] overflow-y-auto custom-scrollbar">
          {notifications.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-muted-foreground">
              Chưa có thông báo nào.
            </div>
          ) : (
            notifications.map((n) => {
              const isUnread = new Date(n.createdAt).getTime() > lastRead;
              const Icon = n.type === "MOD" ? Gamepad2 : Sparkles;
              return (
                <Link key={`${n.type}-${n.id}`} href={n.url} onClick={() => setOpen(false)}>
                  <div
                    className={cn(
                      "flex items-start gap-3.5 px-4 py-3.5 hover:bg-white/5 border-b border-white/5 transition-colors cursor-pointer",
                      isUnread ? "bg-white/[0.03]" : ""
                    )}
                  >
                    <div className="relative shrink-0">
                      <div className="h-11 w-11 overflow-hidden rounded-xl bg-black/40 border border-white/10 shadow-inner">
                        <img
                          src={getImageUrl(n.imageUrl)}
                          alt={n.title}
                          className="h-full w-full object-cover"
                          onError={(e) => {
                            (e.target as HTMLImageElement).src = "https://placehold.co/100x100/1a1a1a/ffffff?text=No+Img";
                          }}
                        />
                      </div>
                      <div className={cn(
                        "absolute -bottom-1.5 -right-1.5 h-6 w-6 rounded-full border-2 border-background flex items-center justify-center shadow-md",
                        n.type === "MOD" ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"
                      )}>
                        <Icon className="h-3 w-3" />
                      </div>
                    </div>
                    <div className="flex-1 space-y-1 min-w-0 pt-0.5">
                      <p className={cn("text-sm font-bold leading-tight truncate", isUnread ? "text-primary text-shadow" : "text-foreground/80")}>
                        {n.title}
                      </p>
                      <p className={cn("text-xs line-clamp-2 leading-relaxed tracking-wide", isUnread ? "text-foreground/90" : "text-muted-foreground/75")}>
                        {n.description}
                      </p>
                      <p className="text-[10px] text-muted-foreground/50 font-medium tracking-wide mt-1">
                        {new Date(n.createdAt).toLocaleDateString("vi-VN", {
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric"
                        })}
                      </p>
                    </div>
                    {isUnread && (
                      <div className="h-2.5 w-2.5 shrink-0 rounded-full bg-primary mt-1.5 shadow-[0_0_10px_hsl(var(--primary)/0.8)] glow-breathe" />
                    )}
                  </div>
                </Link>
              );
            })
          )}
        </div>
        <div className="p-2 border-t border-white/5 text-center">
          <span className="text-[10px] text-muted-foreground/50">Chỉ hiển thị 10 cập nhật gần nhất</span>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

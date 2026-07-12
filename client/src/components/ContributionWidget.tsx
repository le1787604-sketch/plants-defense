import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { type InsertContribution, type Contribution } from "@shared/schema";
import { MessageSquarePlus, X, Send, Trash2 } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useMe } from "@/hooks/use-auth";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";

export function ContributionWidget() {
  const { data: user } = useMe();
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Form state
  const [type, setType] = useState<"MOD" | "FUSION" | "BUG" | "OTHER">("BUG");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");

  const { data: contributions, isLoading } = useQuery<Contribution[]>({
    queryKey: ["/api/contributions"],
    enabled: !!user && isOpen,
  });

  // Tự động kéo lên đầu khi có tin nhắn mới (vì đã sắp xếp mới nhất lên trên)
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [contributions, isOpen]);

  const submitMutation = useMutation({
    mutationFn: async (data: { title: string; type: string; content: string }) => {
      const res = await apiRequest("POST", "/api/contributions", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/contributions"] });
      setTitle("");
      setContent("");
    },
    onError: (e: any) => {
      toast({ title: "Lỗi", description: e.message, variant: "destructive" });
    },
  });

  const handleSend = () => {
    if (!content.trim()) return;
    
    // Auto-generate title if empty
    const finalTitle = title.trim() || (content.length > 30 ? content.slice(0, 30) + "..." : content);
    
    submitMutation.mutate({
      title: finalTitle,
      type,
      content,
    });
  };

  const getTypeLabel = (t: string) => {
    const map: Record<string, string> = { MOD: "📦 Mod", FUSION: "🧬 Fusion", BUG: "🐛 Lỗi", OTHER: "💡 Khác" };
    return map[t] || t;
  };

  if (!user) return null; // Chỉ hiển thị cho user đã đăng nhập

  return (
    <>
      {/* Nút FAB góc dưới phải */}
      <AnimatePresence>
        {!isOpen && (
          <motion.div
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            className="fixed bottom-6 right-6 z-50"
          >
            <Button
              onClick={() => setIsOpen(true)}
              className="h-14 w-14 rounded-full shadow-lg shadow-primary/20 bg-primary hover:bg-primary/90 transition-transform hover:scale-105 active:scale-95"
            >
              <MessageSquarePlus className="h-6 w-6 text-primary-foreground" />
            </Button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Cửa sổ Chat */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95, transition: { duration: 0.2 } }}
            className="fixed bottom-6 right-6 z-50 w-[350px] max-w-[calc(100vw-32px)] md:w-[400px] flex flex-col bg-background/80 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl overflow-hidden"
            style={{ maxHeight: "calc(100vh - 100px)", height: "600px" }}
          >
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b border-white/5 bg-white/5">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-primary/20 flex items-center justify-center">
                  <MessageSquarePlus className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <h3 className="font-bold text-sm">Góp ý & Báo lỗi</h3>
                  <p className="text-[11px] text-muted-foreground">Admin sẽ tiếp nhận tin nhắn của bạn</p>
                </div>
              </div>
              <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full hover:bg-white/10" onClick={() => setIsOpen(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            {/* Chat History */}
            <ScrollArea className="flex-1 p-4 bg-black/20" viewportRef={scrollRef}>
              {isLoading ? (
                <div className="flex justify-center items-center h-full text-muted-foreground text-xs">Đang tải...</div>
              ) : contributions?.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center space-y-3 opacity-60 my-12">
                  <MessageSquarePlus className="h-12 w-12 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground px-4">Hãy gửi báo cáo hoặc đề xuất cho ban quản trị. Lịch sử của bạn sẽ hiển thị ở đây.</p>
                </div>
              ) : (
              <div className="space-y-4 pb-4">
                  {(contributions || []).map((c, idx, arr) => {
                    const msgDate = new Date(c.createdAt || "");
                    const isValidDate = !isNaN(msgDate.getTime());
                    const now = new Date();
                    const isToday = isValidDate && msgDate.toDateString() === now.toDateString();

                    // Show date separator if this message is on a different day than the previous one
                    const prevDate = idx > 0 ? new Date(arr[idx - 1].createdAt || "") : null;
                    const showDateSep = isValidDate && (!prevDate || !(!isNaN(prevDate.getTime()) && prevDate.toDateString() === msgDate.toDateString()));

                    const timeStr = isValidDate
                      ? msgDate.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })
                      : "";
                    const dateStr = isValidDate
                      ? (isToday ? "Hôm nay" : msgDate.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }))
                      : "";

                    return (
                      <div key={c.id}>
                        {showDateSep && (
                          <div className="flex items-center gap-3 my-3">
                            <div className="flex-1 h-px bg-white/10" />
                            <span className="text-[10px] text-muted-foreground/60 font-gaming tracking-widest">{dateStr}</span>
                            <div className="flex-1 h-px bg-white/10" />
                          </div>
                        )}
                        <div className="flex flex-col items-end gap-1">
                          <div className="max-w-[85%] bg-primary/20 text-primary-foreground border border-primary/30 p-3 rounded-2xl rounded-tr-sm">
                            {c.title !== c.content && c.title !== c.content.slice(0, 30) + "..." && (
                              <div className="font-bold text-xs mb-1 opacity-90">{c.title}</div>
                            )}
                            <div className="text-sm whitespace-pre-wrap leading-relaxed">{c.content}</div>
                          </div>
                          <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                            <span className="opacity-70">{timeStr}</span>
                            <span className="font-gaming uppercase tracking-widest text-[#00ffcc]/60">{getTypeLabel(c.type)}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </ScrollArea>

            {/* Input Form */}
            <div className="p-3 border-t border-white/5 bg-background/50">
              <div className="flex flex-col gap-2">
                {/* Type Selection Chips */}
                <div className="flex gap-1.5 overflow-x-auto pb-1 hide-scrollbar">
                  {(["BUG", "MOD", "FUSION", "OTHER"] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => setType(t)}
                      className={cn(
                        "text-[10px] uppercase font-bold px-3 py-1.5 rounded-full whitespace-nowrap transition-colors",
                        type === t 
                          ? "bg-primary text-primary-foreground" 
                          : "bg-white/5 text-muted-foreground hover:bg-white/10 hover:text-foreground"
                      )}
                    >
                      {getTypeLabel(t)}
                    </button>
                  ))}
                </div>

                <div className="flex gap-2 items-end">
                  <div className="flex flex-col gap-2 flex-1">
                    {/* Optional Title Input (Revealed if typing) */}
                    {content.length > 0 && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}>
                        <Input 
                          placeholder="Chủ đề (tuỳ chọn)..." 
                          value={title} 
                          onChange={(e) => setTitle(e.target.value)}
                          className="h-8 text-xs bg-black/40 border-white/10 rounded-lg px-3 focus-visible:ring-1 focus-visible:ring-primary/50"
                        />
                      </motion.div>
                    )}
                    
                    <Textarea 
                      placeholder="Nhập nội dung đóng góp..." 
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          handleSend();
                        }
                      }}
                      className="min-h-[50px] max-h-[120px] text-sm resize-none bg-black/40 border-white/10 rounded-xl px-3 py-3 focus-visible:ring-1 focus-visible:ring-primary/50"
                    />
                  </div>
                  <Button 
                    onClick={handleSend}
                    disabled={!content.trim() || submitMutation.isPending}
                    className="h-10 w-10 shrink-0 rounded-xl bg-primary hover:bg-primary/90"
                  >
                    <Send className="h-4 w-4 shrink-0" />
                  </Button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

import * as React from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Star, MessageSquare, User, Loader2 } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface CommentsProps {
  entityType: "MOD" | "FUSION";
  entityId: number;
}

export function Comments({ entityType, entityId }: CommentsProps) {
  const [username, setUsername] = React.useState("");
  const [content, setContent] = React.useState("");
  const [rating, setRating] = React.useState<number>(0);
  const [hoverRating, setHoverRating] = React.useState<number>(0);

  const { data: comments, isLoading } = useQuery<any[]>({
    queryKey: [`/api/comments/${entityType}/${entityId}`],
  });

  const postComment = useMutation({
    mutationFn: async (data: any) => {
      const res = await apiRequest("POST", "/api/comments", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/comments/${entityType}/${entityId}`] });
      setContent("");
      setRating(0);
      setHoverRating(0);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !content.trim()) return;
    
    postComment.mutate({
      entityType,
      entityId,
      username: username.trim(),
      content: content.trim(),
      ...(rating > 0 ? { rating } : {}),
    });
  };

  return (
    <div className="mt-8 pt-8 border-t border-white/10 space-y-6">
      <h3 className="text-xl font-bold flex items-center gap-2 text-foreground">
        <MessageSquare className="h-5 w-5 text-secondary" />
        Bình luận & Đánh giá
      </h3>

      {/* Form viết bình luận */}
      <form onSubmit={handleSubmit} className="bg-card/30 border border-white/5 rounded-2xl p-5 space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <Input 
            placeholder="Tên của bạn..." 
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="bg-black/20 border-white/10"
            required
            maxLength={50}
          />
          <div 
            className="flex items-center gap-2 px-3 py-2 bg-black/20 rounded-xl border border-white/10 w-fit"
            onMouseLeave={() => setHoverRating(0)}
          >
            <span className="text-sm font-medium text-muted-foreground mr-1">Đánh giá:</span>
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                className="transition-transform hover:scale-110 p-1 -m-1"
                onClick={() => setRating(star)}
                onMouseEnter={() => setHoverRating(star)}
              >
                <Star 
                  className={cn(
                    "h-5 w-5 transition-colors", 
                    (hoverRating || rating) >= star ? "fill-yellow-400 text-yellow-400" : "text-white/20"
                  )} 
                />
              </button>
            ))}
          </div>
        </div>

        <Textarea 
          placeholder="Chia sẻ kinh nghiệm hoặc báo lỗi về nội dung này..." 
          value={content}
          onChange={(e) => setContent(e.target.value)}
          className="bg-black/20 border-white/10 min-h-[100px] max-h-[300px] overflow-y-auto resize-y"
          required
        />

        <div className="flex justify-end">
          <Button 
            type="submit" 
            className="glow-green font-semibold w-full md:w-auto"
            disabled={postComment.isPending || !username.trim() || !content.trim()}
          >
            {postComment.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            Gửi bình luận
          </Button>
        </div>
      </form>

      {/* Danh sách bình luận */}
      <div className="space-y-4">
        {isLoading ? (
          <div className="flex items-center justify-center py-6 text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin mr-2" />
            Đang tải bình luận...
          </div>
        ) : comments?.length === 0 ? (
          <div className="text-center py-8 bg-card/20 rounded-2xl border border-white/5 opacity-80">
            <MessageSquare className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
            <p className="text-sm text-foreground/70">Chưa có bình luận nào. Hãy là người đầu tiên!</p>
          </div>
        ) : (
          comments?.map((comment) => (
            <div key={comment.id} className="bg-black/10 rounded-2xl p-4 border border-white/5 transition-all hover:bg-black/20">
              <div className="flex items-start justify-between gap-4 mb-2">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 flex items-center justify-center rounded-full bg-primary/20 text-primary border border-primary/20 shrink-0">
                    <User className="h-5 w-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-base text-foreground/90">{comment.username}</h4>
                    <span className="text-xs text-muted-foreground">
                      {new Date(comment.createdAt).toLocaleDateString("vi-VN", {
                        year: 'numeric', month: 'long', day: 'numeric',
                        hour: '2-digit', minute: '2-digit'
                      })}
                    </span>
                  </div>
                </div>
                {comment.rating ? (
                  <div className="flex items-center bg-card/40 px-2 py-1 rounded-lg border border-white/10">
                    {[...Array(5)].map((_, i) => (
                      <Star 
                        key={i} 
                        className={cn(
                          "h-3 w-3 sm:h-3.5 sm:w-3.5",
                          i < comment.rating ? "fill-yellow-400 text-yellow-400" : "text-white/10"
                        )} 
                      />
                    ))}
                  </div>
                ) : null}
              </div>
              <p className="text-sm leading-relaxed text-foreground/80 pl-[52px]">{comment.content}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

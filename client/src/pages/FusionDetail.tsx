import { useState, useEffect, useRef } from "react";
import { useParams, useLocation } from "wouter";
import { useFusions } from "@/hooks/use-fusions";
import { useLanguage, AutoTranslate, useTranslateText } from "@/hooks/use-language";
import { GradientShell } from "@/components/GradientShell";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import { Search, Leaf, Skull, FileDown, PlayCircle, ArrowLeft, Share2, ChevronLeft, ChevronRight, Images, Loader2, RefreshCw, Sparkles, Heart, Swords, Target } from "lucide-react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import { Comments } from "@/components/Comments";
import { getImageUrl } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { parseRecipe } from "@/lib/plant-images";

/** Build ordered image list: thumbnail first, then gallery images */
function buildImageList(thumbnailUrl: string, galleryImages?: string | null): string[] {
  const images: string[] = [];
  if (thumbnailUrl) {
    const thumb = thumbnailUrl.split("|")[0].trim();
    if (thumb) images.push(thumb);
  }
  if (galleryImages) {
    const gallery = galleryImages.split("|").map(s => s.trim()).filter(Boolean);
    images.push(...gallery);
  }
  // Legacy pipe-separated support
  if (thumbnailUrl && thumbnailUrl.includes("|")) {
    const legacyExtra = thumbnailUrl.split("|").slice(1).map(s => s.trim()).filter(Boolean);
    for (const url of legacyExtra) {
      if (!images.includes(url)) images.push(url);
    }
  }
  return images;
}

export default function FusionDetail() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { t } = useLanguage();
  const { data: fusionsList, isLoading } = useFusions();
  const { toast } = useToast();
  const [currentImageIdx, setCurrentImageIdx] = useState(0);

  const selected = fusionsList?.find((f: any) => f.id === parseInt(id));

  const translatedRecipe = useTranslateText(selected?.recipe || "");
  const translatedAbility = useTranslateText(selected?.ability || "");
  const parsedRecipe = parseRecipe(selected, fusionsList);

  // Extract Drive file ID from fileUrl if using Drive storage
  const driveFileId = (() => {
    if (!selected || !selected.fileUrl) return null;
    const match = selected.fileUrl.match(/\/api\/drive\/download\/(\d+)/);
    return match ? parseInt(match[1]) : null;
  })();

  // Poll drive file status when applicable
  const { data: driveFile, refetch: refetchDriveFile } = useQuery<any>({
    queryKey: [`/api/drive/file/${driveFileId}`],
    queryFn: async () => {
      const res = await fetch(`/api/drive/file/${driveFileId}`);
      if (!res.ok) throw new Error("Failed to fetch drive file status");
      return res.json();
    },
    enabled: driveFileId !== null,
    refetchInterval: (query) => {
      const state = query.state.data;
      if (state && (state.status === "restoring" || state.status === "uploading")) {
        return 3000;
      }
      return false;
    },
  });

  // Show success toast when file transitions from restoring → ready
  const lastStatus = useRef<string | null>(null);
  useEffect(() => {
    if (driveFile?.status) {
      if (
        (lastStatus.current === "restoring" || lastStatus.current === "uploading") &&
        driveFile.status === "ready"
      ) {
        toast({
          title: "Khôi phục thành công! 🎉",
          description: "File đã tải lên Google Drive thành công. Bạn có thể tải xuống ngay bây giờ!",
        });
      }
      lastStatus.current = driveFile.status;
    }
  }, [driveFile?.status]);

  // Mutation to trigger file restoration from Telegram
  const restoreMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/drive/restore/${driveFileId}`, { method: "POST" });
      if (!res.ok) throw new Error("Khôi phục thất bại");
      return res.json();
    },
    onSuccess: () => {
      refetchDriveFile();
      toast({
        title: "Yêu cầu khôi phục thành công",
        description: "Hệ thống đang tải file từ Telegram lên Drive. Xin đợi trong giây lát...",
      });
    },
    onError: (err: any) => {
      toast({
        title: "Lỗi khôi phục",
        description: err.message,
        variant: "destructive",
      });
    },
  });

  if (isLoading || !fusionsList) {
    return (
      <GradientShell>
        <div className="h-[600px] animate-pulse rounded-3xl bg-card/30" />
      </GradientShell>
    );
  }

  if (!selected) {
    return (
      <GradientShell>
        <EmptyState
          icon={<Search className="h-6 w-6 text-accent" />}
          title="Không tìm thấy Dữ liệu"
          description="Plant hoặc Zombie này không tồn tại trong từ điển hoặc đã bị xóa."
          action={<Button onClick={() => setLocation("/dex")}>Quay lại từ điển</Button>}
        />
      </GradientShell>
    );
  }

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    toast({
      title: "Đã chép liên kết",
      description: "Bạn có thể gửi liên kết Fusions này cho bạn bè.",
    });
  };

  const images = buildImageList(selected.imageUrl, (selected as any).galleryImages);
  const safeIdx = images.length > 0 ? Math.min(Math.max(currentImageIdx, 0), images.length - 1) : 0;

  return (
    <GradientShell>
      <div className="mb-6 flex items-center justify-between">
        <Button variant="ghost" className="rounded-xl" onClick={() => setLocation("/dex")}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Quay lại
        </Button>
        <Button variant="outline" className="rounded-xl bg-card/40 border-white/10" onClick={handleCopyLink}>
          <Share2 className="mr-2 h-4 w-4" /> Chia sẻ
        </Button>
      </div>

      <div className="animate-enter bg-card/40 rounded-3xl border border-white/10 p-6 sm:p-8 backdrop-blur-xl">
        <h1 className="text-3xl font-bold text-shadow mb-8"><AutoTranslate text={selected.name} /></h1>

        <div className="grid gap-8 md:grid-cols-[1fr_0.8fr] lg:grid-cols-[1fr_0.9fr]">
          <div className="space-y-6">
            {/* Image Carousel */}
            <div className="relative group overflow-hidden rounded-2xl border border-white/10 bg-black/20 shadow-xl flex items-center justify-center" style={{ height: '420px' }}>
              {images.length > 0 ? (
                <>
                  <img
                    key={images[safeIdx]}
                    src={getImageUrl(images[safeIdx])}
                    alt={`${selected.name} - ${safeIdx === 0 ? 'Thumbnail' : `Ảnh ${safeIdx}`}`}
                    className="w-full h-full object-contain transition-opacity duration-300"
                    onError={(e) => {
                      const target = e.target as HTMLImageElement;
                      if (!target.src.includes("placehold.co")) {
                        target.src = "https://placehold.co/800x500/1a1a1a/ffffff?text=No+Image";
                      }
                    }}
                  />
                  {images.length > 1 && (
                    <>
                      {/* Left Arrow */}
                      <button 
                        onClick={() => setCurrentImageIdx((prev) => (prev > 0 ? prev - 1 : images.length - 1))}
                        className="absolute left-3 top-1/2 -translate-y-1/2 p-2.5 bg-black/60 text-white rounded-full opacity-0 group-hover:opacity-100 transition-all duration-300 hover:bg-black/80 hover:scale-110 backdrop-blur-sm border border-white/10"
                        aria-label="Ảnh trước"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      {/* Right Arrow */}
                      <button 
                        onClick={() => setCurrentImageIdx((prev) => (prev < images.length - 1 ? prev + 1 : 0))}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-2.5 bg-black/60 text-white rounded-full opacity-0 group-hover:opacity-100 transition-all duration-300 hover:bg-black/80 hover:scale-110 backdrop-blur-sm border border-white/10"
                        aria-label="Ảnh sau"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                      
                      {/* Image counter + dots */}
                      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3 py-1.5 bg-black/60 backdrop-blur-md rounded-full border border-white/10">
                        <Images className="h-3 w-3 text-white/60" />
                        <span className="text-[11px] text-white/80 font-medium">{safeIdx + 1}/{images.length}</span>
                        <div className="w-px h-3 bg-white/20" />
                        <div className="flex items-center gap-1">
                          {images.map((_, i) => (
                            <button
                              key={i}
                              onClick={() => setCurrentImageIdx(i)}
                              className={`rounded-full transition-all duration-300 ${i === safeIdx ? 'w-4 h-1.5 bg-primary shadow-[0_0_6px_hsl(var(--primary)/0.8)]' : 'w-1.5 h-1.5 bg-white/40 hover:bg-white/70'}`}
                              aria-label={`Xem ảnh ${i + 1}`}
                            />
                          ))}
                        </div>
                      </div>
                    </>
                  )}
                </>
              ) : (
                <div className="text-muted-foreground text-sm py-20">Chưa có ảnh</div>
              )}
            </div>
            
            <div className="flex flex-col gap-3 sm:flex-row">
              {driveFileId !== null ? (
                (() => {
                  const status = driveFile?.status;

                  if (status === "restoring" || status === "uploading") {
                    return (
                      <button
                        type="button"
                        disabled
                        className="inline-flex flex-1 items-center justify-center rounded-2xl bg-amber-500/20 border border-amber-500/30 px-6 py-4 font-bold text-amber-300 shadow-md cursor-not-allowed animate-pulse"
                      >
                        <Loader2 className="h-5 w-5 mr-3 animate-spin" />
                        Xin đợi trong giây lát...
                      </button>
                    );
                  }

                  if (status === "expired" || status === "failed") {
                    return (
                      <button
                        type="button"
                        disabled={restoreMutation.isPending}
                        onClick={() => restoreMutation.mutate()}
                        className="inline-flex flex-1 items-center justify-center rounded-2xl bg-gradient-to-r from-orange-500 to-amber-600 hover:from-orange-600 hover:to-amber-700 px-6 py-4 font-bold text-white shadow-lg shadow-orange-500/20 transition-all duration-300 ring-focus hover:scale-[1.03] transform-gpu backface-hidden"
                      >
                        {restoreMutation.isPending ? (
                          <Loader2 className="h-5 w-5 mr-3 animate-spin" />
                        ) : (
                          <RefreshCw className="h-5 w-5 mr-3" />
                        )}
                        Yêu cầu tải lại từ Telegram (File tạm ẩn)
                      </button>
                    );
                  }

                  // Default: ready or loading state
                  const isFileMissing = !selected.fileUrl || selected.fileUrl === "#";
                  return (
                    <button
                      type="button"
                      disabled={isFileMissing}
                      onClick={() => !isFileMissing && window.open(selected.fileUrl, "_blank", "noopener,noreferrer")}
                      className={`inline-flex flex-1 items-center justify-center rounded-2xl px-6 py-4 font-bold transition-all duration-300 ring-focus transform-gpu backface-hidden ${isFileMissing ? "bg-card/40 text-muted-foreground border border-white/10 cursor-not-allowed" : "bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white shadow-lg shadow-emerald-500/20 hover:scale-[1.03]"}`}
                    >
                      <FileDown className="h-5 w-5 mr-3" />
                      {isFileMissing ? t("dex.no_file") : t("dex.download_file")}
                    </button>
                  );
                })()
              ) : (
                // Non-Drive fallback
                <button
                  type="button"
                  disabled={!selected.fileUrl || selected.fileUrl === "#"}
                  onClick={() => selected.fileUrl && selected.fileUrl !== "#" && window.open(selected.fileUrl, "_blank", "noopener,noreferrer")}
                  className={cn(
                    "inline-flex flex-1 items-center justify-center rounded-2xl px-6 py-4 font-bold transition-all duration-300 ring-focus shadow-[0_24px_70px_-45px_hsl(var(--secondary)/0.9)] hover:scale-[1.03] transform-gpu backface-hidden",
                    (selected.fileUrl && selected.fileUrl !== "#")
                      ? "bg-primary text-primary-foreground"
                      : "bg-card/30 text-muted-foreground cursor-not-allowed",
                  )}
                >
                  <FileDown className="h-5 w-5 mr-3" />
                  {(selected.fileUrl && selected.fileUrl !== "#") ? t("dex.download_file") : t("dex.no_file")}
                </button>
              )}

              <button
                type="button"
                disabled={!selected.videoUrl}
                onClick={() => selected.videoUrl && window.open(selected.videoUrl, "_blank", "noopener,noreferrer")}
                className={cn(
                  "inline-flex flex-1 items-center justify-center rounded-2xl border border-white/10 px-6 py-4 font-semibold transition-all duration-300 ring-focus hover:scale-[1.03] transform-gpu backface-hidden",
                  selected.videoUrl
                    ? "bg-card/60 text-foreground hover:bg-card/90"
                    : "bg-card/30 text-muted-foreground cursor-not-allowed",
                )}
              >
                <PlayCircle className="h-5 w-5 text-secondary mr-3" />
                {selected.videoUrl ? t("dex.watch_video") : t("dex.no_video")}
              </button>
            </div>
          </div>

          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-3">
              <Badge
                className={cn(
                  "px-3 py-1.5 text-base font-bold shadow-md backdrop-blur-md border",
                  selected.type === "Plant"
                    ? "bg-primary text-primary-foreground border-transparent shadow-lg"
                    : "bg-purple-900/90 text-purple-100 border-purple-400/50",
                )}
              >
                {selected.type === "Plant" ? <Leaf className="mr-2 h-4 w-4" /> : <Skull className="mr-2 h-4 w-4" />}
                {selected.type === "Plant" ? t("dex.type.plant") : t("dex.type.zombie")}
              </Badge>
              {images.length > 1 && (
                <Badge className="bg-accent/10 px-3 py-1.5 text-base text-accent border border-accent/20">
                  <Images className="mr-2 h-4 w-4" />
                  {images.length} ảnh
                </Badge>
              )}
            </div>

            <div className="bg-black/20 p-5 rounded-2xl border border-white/5 space-y-4">
              <div className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{t("common.recipe")}</div>
              <div className="text-base text-foreground/90 leading-relaxed prose prose-invert max-w-none">
                <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]}>{translatedRecipe}</ReactMarkdown>
              </div>

              {/* Visual Fusion Recipe / Hình Ảnh Lai Tạo */}
              {parsedRecipe && (
                <div className="mt-5 pt-4 border-t border-white/10">
                  <div className="text-xs font-bold uppercase tracking-wider text-primary mb-3 flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-primary animate-pulse" />
                    <AutoTranslate text="Hình Ảnh Lai Tạo" />
                  </div>
                  
                  {/* Horizontal scroll on small screens */}
                  <div className="overflow-x-auto pb-2">
                    <div className="flex items-center gap-3 py-4 px-3 bg-black/40 rounded-2xl border border-white/10 min-w-fit">
                      {/* Ingredient 1 */}
                      <div className="flex flex-col items-center gap-2 shrink-0">
                        <div className="w-24 h-24 rounded-xl border-2 border-white/20 bg-card/70 p-2 shadow-lg flex items-center justify-center overflow-hidden hover:scale-105 hover:border-primary/50 transition-all duration-300">
                          <img
                            src={parsedRecipe.ingredient1.imageUrl}
                            alt={parsedRecipe.ingredient1.name}
                            className="w-full h-full object-contain filter drop-shadow-md"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = "https://placehold.co/100x100/1e293b/ffffff?text=" + encodeURIComponent(parsedRecipe.ingredient1.name.slice(0, 8));
                            }}
                          />
                        </div>
                        <span className="text-xs font-semibold text-center text-foreground w-24 leading-tight line-clamp-2">
                          <AutoTranslate text={parsedRecipe.ingredient1.name} />
                        </span>
                      </div>

                      {/* Plus */}
                      <div className="flex items-center justify-center w-8 h-8 rounded-full bg-primary/20 text-primary border border-primary/40 font-black text-xl shrink-0">+</div>

                      {/* Ingredient 2 */}
                      <div className="flex flex-col items-center gap-2 shrink-0">
                        <div className="w-24 h-24 rounded-xl border-2 border-white/20 bg-card/70 p-2 shadow-lg flex items-center justify-center overflow-hidden hover:scale-105 hover:border-primary/50 transition-all duration-300">
                          <img
                            src={parsedRecipe.ingredient2.imageUrl}
                            alt={parsedRecipe.ingredient2.name}
                            className="w-full h-full object-contain filter drop-shadow-md"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = "https://placehold.co/100x100/1e293b/ffffff?text=" + encodeURIComponent(parsedRecipe.ingredient2.name.slice(0, 8));
                            }}
                          />
                        </div>
                        <span className="text-xs font-semibold text-center text-foreground w-24 leading-tight line-clamp-2">
                          <AutoTranslate text={parsedRecipe.ingredient2.name} />
                        </span>
                      </div>

                      {/* Equals */}
                      <div className="flex items-center justify-center w-8 h-8 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/40 font-black text-xl shrink-0">=</div>

                      {/* Result */}
                      <div className="flex flex-col items-center gap-2 shrink-0">
                        <div className="w-28 h-28 rounded-xl border-2 border-primary/70 bg-primary/10 p-2 shadow-[0_0_20px_hsl(var(--primary)/0.4)] flex items-center justify-center overflow-hidden hover:scale-105 transition-all duration-300">
                          <img
                            src={getImageUrl(selected.imageUrl)}
                            alt={selected.name}
                            className="w-full h-full object-contain filter drop-shadow-lg"
                          />
                        </div>
                        <span className="text-xs font-bold text-center text-primary w-28 leading-tight line-clamp-2">
                          <AutoTranslate text={selected.name} />
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

            </div>

            {/* Stats Cards */}
            {(selected.hp || selected.damage || selected.range) && (
              <div className="grid grid-cols-3 gap-3 mb-6">
                {selected.hp && (
                  <div className="bg-red-500/10 border border-red-500/20 rounded-2xl p-4 flex flex-col items-center justify-center text-center hover:bg-red-500/20 transition-colors">
                    <Heart className="h-6 w-6 text-red-500 mb-2 drop-shadow-[0_0_8px_rgba(239,68,68,0.5)]" />
                    <span className="text-[10px] sm:text-xs text-muted-foreground uppercase font-black tracking-widest mb-1"><AutoTranslate text="Máu" /></span>
                    <span className="text-base sm:text-lg font-bold text-red-400 leading-tight">{selected.hp}</span>
                  </div>
                )}
                {selected.damage && (
                  <div className="bg-orange-500/10 border border-orange-500/20 rounded-2xl p-4 flex flex-col items-center justify-center text-center hover:bg-orange-500/20 transition-colors">
                    <Swords className="h-6 w-6 text-orange-500 mb-2 drop-shadow-[0_0_8px_rgba(249,115,22,0.5)]" />
                    <span className="text-[10px] sm:text-xs text-muted-foreground uppercase font-black tracking-widest mb-1"><AutoTranslate text="Sát thương" /></span>
                    <span className="text-base sm:text-lg font-bold text-orange-400 leading-tight">{selected.damage}</span>
                  </div>
                )}
                {selected.range && (
                  <div className="bg-blue-500/10 border border-blue-500/20 rounded-2xl p-4 flex flex-col items-center justify-center text-center hover:bg-blue-500/20 transition-colors">
                    <Target className="h-6 w-6 text-blue-500 mb-2 drop-shadow-[0_0_8px_rgba(59,130,246,0.5)]" />
                    <span className="text-[10px] sm:text-xs text-muted-foreground uppercase font-black tracking-widest mb-1"><AutoTranslate text="Tầm bắn" /></span>
                    <span className="text-base sm:text-lg font-bold text-blue-400 leading-tight"><AutoTranslate text={selected.range} /></span>
                  </div>
                )}
              </div>
            )}

            <div className="bg-black/20 p-5 rounded-2xl border border-white/5">
              <div className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-3">{t("common.ability")}</div>
              <div className="text-base text-foreground/90 leading-relaxed prose prose-invert max-w-none">
                <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]}>{translatedAbility}</ReactMarkdown>
              </div>
            </div>
          </div>
        </div>
        
        <div className="mt-8">
          <Comments entityType="FUSION" entityId={selected.id} />
        </div>
      </div>
    </GradientShell>
  );
}

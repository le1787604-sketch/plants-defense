import { useState, useEffect, useRef } from "react";
import { useParams, useLocation } from "wouter";
import { useMods } from "@/hooks/use-mods";
import { useLanguage, AutoTranslate, useTranslateText } from "@/hooks/use-language";
import { GradientShell } from "@/components/GradientShell";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import { Download, ExternalLink, Calendar, Gamepad2, ArrowLeft, Share2, ChevronLeft, ChevronRight, Images, Loader2, RefreshCw } from "lucide-react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import { Comments } from "@/components/Comments";
import { getImageUrl } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

/** Build ordered image list: thumbnail first, then gallery images */
function buildImageList(thumbnailUrl: string, galleryImages?: string | null): string[] {
  const images: string[] = [];
  // Thumbnail always first
  if (thumbnailUrl) {
    // Support legacy pipe-separated thumbnailUrl (take first part only)
    const thumb = thumbnailUrl.split("|")[0].trim();
    if (thumb) images.push(thumb);
  }
  // Append gallery images
  if (galleryImages) {
    const gallery = galleryImages.split("|").map(s => s.trim()).filter(Boolean);
    images.push(...gallery);
  }
  // Legacy: if thumbnail had multiple pipe-separated values, append the rest
  if (thumbnailUrl && thumbnailUrl.includes("|")) {
    const legacyExtra = thumbnailUrl.split("|").slice(1).map(s => s.trim()).filter(Boolean);
    for (const url of legacyExtra) {
      if (!images.includes(url)) images.push(url);
    }
  }
  return images;
}


export default function ModDetail() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { t } = useLanguage();
  const { data: modsList, isLoading } = useMods();
  const { toast } = useToast();
  const [currentImageIdx, setCurrentImageIdx] = useState(0);
  
  const selected = modsList.find((m: any) => m.id === parseInt(id));

  const driveFileId = (() => {
    if (!selected || !selected.fileUrl) return null;
    const match = selected.fileUrl.match(/\/api\/drive\/download\/(\d+)/);
    return match ? parseInt(match[1]) : null;
  })();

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

  const lastStatus = useRef<string | null>(null);
  useEffect(() => {
    if (driveFile?.status) {
      if ((lastStatus.current === "restoring" || lastStatus.current === "uploading") && driveFile.status === "ready") {
        toast({
          title: "Khôi phục thành công! 🎉",
          description: "File đã tải lên Google Drive thành công. Bạn có thể tải xuống ngay bây giờ!",
        });
      }
      lastStatus.current = driveFile.status;
    }
  }, [driveFile?.status]);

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

  if (isLoading || !modsList) {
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
          icon={<Gamepad2 className="h-6 w-6 text-accent" />}
          title="Không tìm thấy Mod"
          description="Bản mod này không tồn tại hoặc đã bị xóa."
          action={<Button onClick={() => setLocation("/mods")}>Quay lại thư viện</Button>}
        />
      </GradientShell>
    );
  }

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    toast({
      title: "Đã chép liên kết",
      description: "Bạn có thể gửi liên kết này cho bạn bè.",
    });
  };

  const images = buildImageList(selected.imageUrl, (selected as any).galleryImages);
  const safeIdx = images.length > 0 ? Math.min(Math.max(currentImageIdx, 0), images.length - 1) : 0;

  const translatedDesc = useTranslateText(selected?.description || "");
  const rawChangelog = useTranslateText(selected?.changelog || "");
  // Convert • bullet points to proper markdown list items for ReactMarkdown
  const translatedChangelog = rawChangelog
    .split("\n")
    .map(line => line.startsWith("• ") ? `- ${line.slice(2)}` : line)
    .join("\n");

  return (
    <GradientShell>
      <div className="mb-6 flex items-center justify-between">
        <Button variant="ghost" className="rounded-xl" onClick={() => setLocation("/mods")}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Quay lại
        </Button>
        <Button variant="outline" className="rounded-xl bg-card/40 border-white/10" onClick={handleCopyLink}>
          <Share2 className="mr-2 h-4 w-4" /> Chia sẻ
        </Button>
      </div>

      <div className="animate-enter bg-card/40 rounded-3xl border border-white/10 p-6 sm:p-8 backdrop-blur-xl">
        <h1 className="text-3xl font-bold text-shadow mb-8"><AutoTranslate text={selected.title} /></h1>

        <div className="grid gap-8 md:grid-cols-[1fr_0.8fr] lg:grid-cols-[1fr_0.9fr]">
          <div className="space-y-6">
            {/* Image Carousel */}
            <div className="relative group overflow-hidden rounded-2xl border border-white/10 bg-black/20 shadow-xl flex items-center justify-center" style={{ height: '420px' }}>
              {images.length > 0 ? (
                <>
                  <img
                    key={images[safeIdx]}
                    src={getImageUrl(images[safeIdx])}
                    alt={`${selected.title} - ${safeIdx === 0 ? 'Thumbnail' : `Ảnh ${safeIdx}`}`}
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

                  // Default ready status
                  return (
                    <button
                      type="button"
                      onClick={() => window.open(selected.fileUrl, "_blank", "noopener,noreferrer")}
                      className="inline-flex flex-1 items-center justify-center rounded-2xl bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 px-6 py-4 font-bold text-white shadow-lg shadow-emerald-500/20 transition-all duration-300 ring-focus hover:scale-[1.03] transform-gpu backface-hidden"
                    >
                      <Download className="h-5 w-5 mr-3" />
                      {t("common.download")}
                    </button>
                  );
                })()
              ) : (
                <button
                  type="button"
                  disabled={!selected.fileUrl || selected.fileUrl === "#"}
                  onClick={() => selected.fileUrl && selected.fileUrl !== "#" && window.open(selected.fileUrl, "_blank", "noopener,noreferrer")}
                  className={`inline-flex flex-1 items-center justify-center rounded-2xl px-6 py-4 font-bold transition-all duration-300 ring-focus transform-gpu backface-hidden ${(!selected.fileUrl || selected.fileUrl === "#") ? "bg-card/40 text-muted-foreground border border-white/10 cursor-not-allowed" : "bg-secondary text-secondary-foreground shadow-[0_24px_70px_-45px_hsl(var(--secondary)/0.9)] hover:scale-[1.03]"}`}
                >
                  <Download className="h-5 w-5 mr-3" />
                  {(!selected.fileUrl || selected.fileUrl === "#") ? "Chưa có file" : t("common.download")}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (images.length > 0) {
                    window.open(resolveImgSrc(images[safeIdx]), "_blank", "noopener,noreferrer");
                  }
                }}
                className="inline-flex items-center justify-center rounded-2xl border border-white/10 bg-card/60 px-6 py-4 font-semibold text-foreground hover:bg-card/90 transition-all duration-300 ring-focus hover:scale-[1.03] transform-gpu backface-hidden"
              >
                <ExternalLink className="h-5 w-5 text-accent mr-3" />
                Mở ảnh lớn
              </button>
            </div>
          </div>

          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-3">
              <Badge className="bg-primary/15 px-3 py-1.5 text-base text-primary border border-primary/25">
                v{selected.version}
              </Badge>
              <Badge className="bg-card/40 px-3 py-1.5 text-base text-muted-foreground border border-white/10">
                <Calendar className="mr-2 h-4 w-4" />
                {selected.createdAt ? new Date(selected.createdAt as any).toLocaleDateString("vi-VN") : "N/A"}
              </Badge>
              {images.length > 1 && (
                <Badge className="bg-accent/10 px-3 py-1.5 text-base text-accent border border-accent/20">
                  <Images className="mr-2 h-4 w-4" />
                  {images.length} ảnh
                </Badge>
              )}
            </div>

            <div className="bg-black/20 p-5 rounded-2xl border border-white/5">
              <div className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-3">{t("common.description")}</div>
              <div className="text-base text-foreground/90 leading-relaxed prose prose-invert max-w-none">
                <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]}>{translatedDesc}</ReactMarkdown>
              </div>
            </div>

            {selected.changelog ? (
              <div className="bg-black/20 p-5 rounded-2xl border border-white/5">
                <div className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-3">{t("common.changelog")}</div>
                <div className="text-sm text-foreground/80 leading-relaxed prose prose-invert max-w-none">
                  <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]}>{translatedChangelog}</ReactMarkdown>
                </div>
              </div>
            ) : null}
          </div>
        </div>
        
        <div className="mt-8">
          <Comments entityType="MOD" entityId={selected.id} />
        </div>
      </div>
    </GradientShell>
  );
}

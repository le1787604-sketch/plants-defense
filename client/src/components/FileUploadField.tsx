import * as React from "react";
import { UploadCloud, X, Images, ImagePlus } from "lucide-react";
import { cn } from "@/lib/utils";
import { useUploadFile } from "@/hooks/use-upload";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getImageUrl } from "@/lib/utils";

function resolveImgSrc(url: string): string {
  if (!url) return "";
  if (url.startsWith("http") || url.startsWith("data:") || url.startsWith("/api/")) return url;
  return getImageUrl(url);
}

export function FileUploadField({
  label,
  description,
  value,
  onChange,
  accept,
  multiple,
  "data-testid": testId,
}: {
  label: string;
  description?: string;
  value?: string | null;
  onChange: (url: string) => void;
  accept?: string;
  multiple?: boolean;
  "data-testid"?: string;
}) {
  const { toast } = useToast();
  const upload = useUploadFile();
  const inputRef = React.useRef<HTMLInputElement | null>(null);

  // Parse pipe-separated URLs for gallery mode
  const galleryUrls = React.useMemo(() => {
    if (!multiple || !value) return [];
    return value.split("|").map(s => s.trim()).filter(Boolean);
  }, [multiple, value]);

  async function handleFile(files: FileList) {
    try {
      const fileArray = Array.from(files);

      if (multiple) {
        // Check total count won't exceed 10
        const currentCount = galleryUrls.length;
        if (currentCount + fileArray.length > 10) {
          toast({ title: "Quá nhiều ảnh", description: `Tối đa 10 ảnh. Hiện có ${currentCount}, bạn chọn thêm ${fileArray.length}.`, variant: "destructive" });
          return;
        }
      }

      // Upload each file individually to avoid batch upload issues
      // (multer batch can silently drop files)
      const newUrls: string[] = [];
      let failCount = 0;
      let lastError = "";

      for (const file of fileArray) {
        try {
          const res = await upload.mutateAsync(file);
          if (res.url) {
            newUrls.push(res.url);
          } else if (res.urls && res.urls.length > 0) {
            newUrls.push(...res.urls);
          }
        } catch (err: any) {
          failCount++;
          lastError = err?.message || "Lỗi không xác định";
        }
      }

      if (newUrls.length === 0) {
        toast({ title: "Upload thất bại", description: lastError || "Không thể tải file nào lên.", variant: "destructive" });
        return;
      }

      // Append to existing gallery URLs or replace for single mode
      if (multiple && value) {
        onChange(`${value}|${newUrls.join("|")}`);
      } else {
        onChange(newUrls.join("|"));
      }
      
      if (failCount > 0) {
        toast({ title: "Tải lên một phần", description: `${newUrls.length} ảnh thành công, ${failCount} ảnh thất bại. Lỗi: ${lastError}`, variant: "destructive" });
      } else {
        toast({ title: "Đã tải lên!", description: multiple ? `${newUrls.length} ảnh đã được thêm vào gallery.` : "File đã được tải lên." });
      }
    } catch (e: any) {
      toast({
        title: "Upload thất bại",
        description: e?.message ?? "Không thể tải file lên.",
        variant: "destructive",
      });
    }
  }

  function removeGalleryImage(index: number) {
    const urls = galleryUrls.filter((_, i) => i !== index);
    onChange(urls.join("|"));
  }

  // Gallery mode: show thumbnail grid
  if (multiple) {
    return (
      <div className="space-y-2" data-testid={testId}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-foreground">{label}</div>
            {description ? <div className="text-xs text-muted-foreground/70">{description}</div> : null}
          </div>
          <div className="text-xs text-muted-foreground/50 font-gaming">
            {galleryUrls.length}/10
          </div>
        </div>

        <input
          ref={inputRef}
          type="file"
          multiple={true}
          accept={accept ?? "image/*"}
          className="hidden"
          onChange={(e) => {
            const files = e.target.files;
            if (!files || files.length === 0) return;
            void handleFile(files);
            e.currentTarget.value = "";
          }}
          data-testid={testId ? `${testId}-input` : undefined}
        />

        {/* Gallery preview grid */}
        <div className="rounded-2xl border border-white/10 bg-card/35 p-3 shadow-[0_18px_60px_-50px_rgba(0,0,0,0.9)]">
          <div className="grid grid-cols-5 gap-2">
            {galleryUrls.map((url, i) => (
              <div key={`${url}-${i}`} className="relative group/thumb aspect-square rounded-lg overflow-hidden border border-white/10 bg-black/20">
                <img
                  src={resolveImgSrc(url)}
                  alt={`Gallery ${i + 1}`}
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = "https://placehold.co/100x100/1a1a1a/ffffff?text=?";
                  }}
                />
                <button
                  type="button"
                  onClick={() => removeGalleryImage(i)}
                  className="absolute top-0.5 right-0.5 p-0.5 bg-black/70 text-white rounded-full opacity-0 group-hover/thumb:opacity-100 transition-opacity hover:bg-destructive"
                  aria-label={`Xóa ảnh ${i + 1}`}
                >
                  <X className="h-3 w-3" />
                </button>
                <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/60 to-transparent px-1 py-0.5">
                  <span className="text-[9px] text-white/80 font-gaming">{i + 1}</span>
                </div>
              </div>
            ))}

            {/* Add button */}
            {galleryUrls.length < 10 && (
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={upload.isPending}
                className={cn(
                  "aspect-square rounded-lg border-2 border-dashed border-white/15 bg-white/3 flex flex-col items-center justify-center gap-1 cursor-pointer transition-all duration-200 hover:border-primary/40 hover:bg-primary/5",
                  upload.isPending && "opacity-50 cursor-wait",
                )}
              >
                {upload.isPending ? (
                  <div className="flex flex-col items-center justify-center gap-0.5">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent mb-1" />
                    <span className="text-[10px] text-primary font-bold">{upload.progress}%</span>
                  </div>
                ) : (
                  <>
                    <ImagePlus className="h-4 w-4 text-muted-foreground/60" />
                    <span className="text-[9px] text-muted-foreground/50 font-medium">Thêm</span>
                  </>
                )}
              </button>
            )}
          </div>

          {galleryUrls.length === 0 && (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={upload.isPending}
              className="w-full py-6 flex flex-col items-center gap-2 cursor-pointer text-muted-foreground/50 hover:text-muted-foreground/70 transition-colors"
            >
              {upload.isPending ? (
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              ) : (
                <>
                  <Images className="h-6 w-6" />
                  <span className="text-xs font-medium">Nhấn để chọn ảnh (tối đa 10)</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    );
  }

  // Single file mode (original UI)
  return (
    <div className="space-y-2" data-testid={testId}>
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-foreground">{label}</div>
          {description ? <div className="text-xs text-muted-foreground/70">{description}</div> : null}
        </div>
        <input
          ref={inputRef}
          type="file"
          multiple={false}
          accept={accept}
          className="hidden"
          onChange={(e) => {
            const files = e.target.files;
            if (!files || files.length === 0) return;
            void handleFile(files);
            e.currentTarget.value = "";
          }}
          data-testid={testId ? `${testId}-input` : undefined}
        />
      </div>

      <div
        className={cn(
          "relative overflow-hidden rounded-2xl border border-white/10 bg-card/35 p-2 transition-all duration-300 focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/10",
          "shadow-[0_18px_60px_-50px_rgba(0,0,0,0.9)]",
        )}
      >
        <div className="flex gap-2">
          <div className="relative flex-1 group">
            <Input
              value={value || ""}
              onChange={(e) => onChange(e.target.value)}
              className="h-10 border-none bg-transparent shadow-none focus-visible:ring-0"
              placeholder="Paste URL or upload..."
            />
          </div>
          
          <div className="flex items-center gap-1">
            {value && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-10 w-10 rounded-xl hover:bg-destructive/10 hover:text-destructive"
                onClick={() => onChange("")}
              >
                <X className="h-4 w-4" />
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              className="h-10 rounded-xl px-4 glass-card"
              disabled={upload.isPending}
              onClick={() => inputRef.current?.click()}
            >
              {upload.isPending ? (
                <span className="flex items-center gap-2 text-sm font-semibold text-primary">
                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
                  {upload.progress}%
                </span>
              ) : (
                <UploadCloud className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* Thumbnail preview for single mode */}
      {value && (
        <div className="mt-1 rounded-lg overflow-hidden border border-white/10 bg-black/20 max-w-[120px]">
          <img
            src={resolveImgSrc(value)}
            alt="Preview"
            className="h-auto w-full object-cover max-h-[80px]"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = "none";
            }}
          />
        </div>
      )}
    </div>
  );
}

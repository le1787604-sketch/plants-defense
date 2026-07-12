import { useParams } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Download, ExternalLink, Layers } from "lucide-react";
import { SectionHeader } from "@/components/SectionHeader";
import { GradientShell } from "@/components/GradientShell";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/ui/button";

export default function CategoryPage() {
  const { slug } = useParams<{ slug: string }>();

  const { data: categories } = useQuery<any[]>({
    queryKey: ["/api/categories"],
  });

  const cat = categories?.find((c) => c.slug === slug);

  const { data: items, isLoading } = useQuery<any[]>({
    queryKey: ["/api/categories", cat?.id, "items"],
    queryFn: async () => {
      if (!cat) return [];
      const res = await fetch(`/api/categories/${cat.id}/items`);
      return res.json();
    },
    enabled: !!cat,
  });

  if (!categories) {
    return (
      <GradientShell>
        <div className="h-96 animate-pulse rounded-3xl bg-card/30" />
      </GradientShell>
    );
  }

  if (!cat) {
    return (
      <GradientShell>
        <EmptyState
          icon={<Layers className="h-6 w-6 text-accent" />}
          title="Không tìm thấy danh mục"
          description="Danh mục này không tồn tại hoặc đã bị xóa."
          action={<Button onClick={() => window.history.back()}>Quay lại</Button>}
        />
      </GradientShell>
    );
  }

  return (
    <GradientShell>
      <SectionHeader
        eyebrow="DANH MỤC"
        title={
          <span>
            {cat.name}
          </span>
        }
        description={cat.linkUrl ? (
          <a href={cat.linkUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
            {cat.linkUrl}
          </a>
        ) : undefined}
        right={
          cat.imageUrl ? (
            <img src={cat.imageUrl} alt={cat.name} className="h-16 w-16 rounded-2xl object-cover border border-white/10" />
          ) : undefined
        }
      />

      <div className="mt-10">
        {isLoading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-56 animate-pulse rounded-2xl bg-card/30" />
            ))}
          </div>
        ) : !items || items.length === 0 ? (
          <EmptyState
            icon={<Layers className="h-6 w-6 text-accent" />}
            title="Chưa có nội dung"
            description="Danh mục này chưa có bài đăng nào."
          />
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item: any) => (
              <div key={item.id} className="group overflow-hidden rounded-2xl border border-white/5 bg-card/30 hover:border-primary/30 transition-all hover:shadow-lg hover:shadow-primary/5">
                {item.imageUrl && (
                  <div className="aspect-video overflow-hidden">
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                )}
                <div className="p-5 space-y-3">
                  <h3 className="font-semibold text-lg leading-tight">{item.title}</h3>
                  {item.description && (
                    <p className="text-sm text-muted-foreground line-clamp-2">{item.description}</p>
                  )}
                  {item.fileUrl && (
                    <a href={item.fileUrl} target="_blank" rel="noopener noreferrer">
                      <Button size="sm" className="rounded-xl gap-2 glow-green w-full mt-2">
                        <Download className="h-4 w-4" /> Tải xuống
                      </Button>
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </GradientShell>
  );
}

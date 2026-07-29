import * as React from "react";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import {
  Shield,
  LogIn,
  Plus,
  Pencil,
  Trash2,
  UploadCloud,
  Gamepad2,
  Sparkles,
  Video,
  Crown,
  Server,
  Link2,
  MessageSquare,
  CheckCircle,
  XCircle,
  Clock,
  Bot,
  Wifi,
  WifiOff,
  RefreshCw,
  Search,
  Eye,
  EyeOff,
  Send,
  Key,
  Settings2,
  Zap,
  AlertTriangle,
  Terminal,
  Cloud,
  Radio,
  Image as ImageIcon,
} from "lucide-react";

import { insertModSchema, insertFusionSchema, insertVideoSchema } from "@shared/schema";
import type { CreateModRequest, CreateFusionRequest, CreateVideoRequest } from "@shared/schema";
import { SectionHeader } from "@/components/SectionHeader";
import { GradientShell } from "@/components/GradientShell";
import { EmptyState } from "@/components/EmptyState";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { FileUploadField } from "@/components/FileUploadField";
import { AdminDriveDashboard } from "@/components/AdminDriveDashboard";

import { useToast } from "@/hooks/use-toast";
import { useLogin, useLogout, useMe } from "@/hooks/use-auth";
import { useMods, useCreateMod, useUpdateMod, useDeleteMod } from "@/hooks/use-mods";
import { useFusions, useCreateFusion, useUpdateFusion, useDeleteFusion } from "@/hooks/use-fusions";
import { useVideos, useCreateVideo, useUpdateVideo, useDeleteVideo } from "@/hooks/use-videos";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Link } from "wouter";
import { cn } from "@/lib/utils";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";

const loginSchema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

type LoginForm = z.infer<typeof loginSchema>;

const modFormSchema = insertModSchema.extend({
  title: z.string().min(2, "Title is too short"),
  version: z.string().min(1, "Version is required"),
  description: z.string().min(10, "Description should be more detailed"),
  imageUrl: z.string().min(1, "Image is required"),
  galleryImages: z.string().optional(),
  fileUrl: z.string().min(1, "File is required"),
  changelog: z.string().optional(),
});

type ModForm = z.infer<typeof modFormSchema>;

const fusionFormSchema = insertFusionSchema.extend({
  name: z.string().min(2, "Name is too short"),
  type: z.enum(["Plant", "Zombie"]),
  recipe: z.string().min(3, "Recipe is required"),
  ability: z.string().min(10, "Ability should be more detailed"),
  imageUrl: z.string().min(1, "Image is required"),
  galleryImages: z.string().optional(),
  fileUrl: z.string().optional(),
  videoUrl: z.string().optional(),
  ingredient1Image: z.string().optional(),
  ingredient2Image: z.string().optional(),
});

type FusionForm = z.infer<typeof fusionFormSchema>;

const videoFormSchema = insertVideoSchema.extend({
  title: z.string().min(2, "Title is too short"),
  thumbnailUrl: z.string().min(1, "Thumbnail is required"),
  youtubeUrl: z.string().url("Must be a valid YouTube URL"),
  downloadUrl: z.string().optional(),
  description: z.string().optional(),
});

type VideoForm = z.infer<typeof videoFormSchema>;

import { useLanguage } from "@/hooks/use-language";

export default function Admin() {
  const { t } = useLanguage();
  const { toast } = useToast();
  const me = useMe();
  const logout = useLogout();
  const login = useLogin();

  const isAdmin = !!me.data && (me.data as any).role === "ADMIN";

  const { data: maintenance } = useQuery<{ enabled: boolean }>({
    queryKey: ["/api/settings/maintenance"],
  });

  const { data: categories } = useQuery<any[]>({
    queryKey: ["/api/categories"],
  });

  const [categoryDialogOpen, setCategoryDialogOpen] = React.useState(false);
  const [editingCategoryId, setEditingCategoryId] = React.useState<number | null>(null);

  const categoryForm = useForm({
    defaultValues: {
      name: "",
      imageUrl: "",
      linkUrl: "",
    }
  });

  const toggleMaintenance = useMutation({
    mutationFn: async (enabled: boolean) => {
      await apiRequest("POST", "/api/settings/maintenance", { enabled });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/settings/maintenance"] });
      toast({ title: "Thành công", description: "Đã cập nhật chế độ bảo trì." });
    },
  });

  // Security state
  const { data: secretData } = useQuery<{ secret: string | null }>({
    queryKey: ["/api/2fa/secret"],
  });
  const { data: bannedIps, refetch: refetchBannedIps } = useQuery<{ id: number, ip: string, reason: string, violationCount: number, expiresAt: string | null, createdAt: string }[]>({
    queryKey: ["/api/admin/banned-ips"],
    refetchInterval: 10000,
  });
  const [ipSearchQuery, setIpSearchQuery] = React.useState("");
  const [adminSecretStr, setAdminSecretStr] = React.useState("");

  React.useEffect(() => {
    if (secretData?.secret && !adminSecretStr) {
      setAdminSecretStr(secretData.secret);
    }
  }, [secretData, adminSecretStr]);

  const updateSecret = useMutation({
    mutationFn: async (secret: string) => {
      await apiRequest("POST", "/api/2fa/secret", { secret });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/2fa/secret"] });
      toast({ title: "Thành công", description: "Đã cập nhật mã bí mật 2FA." });
    },
    onError: (err: any) => {
      toast({ title: "Lỗi", description: err.message, variant: "destructive" });
    }
  });

  const unbanIpMutation = useMutation({
    mutationFn: async (ip: string) => {
      await apiRequest("POST", "/api/admin/unban-ip", { ip });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/banned-ips"] });
      toast({ title: "Thành công", description: "Đã gỡ ban IP." });
    },
    onError: (err: any) => {
      toast({ title: "Lỗi", description: err.message, variant: "destructive" });
    },
  });

  const unbanAllMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/admin/unban-all");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/banned-ips"] });
      toast({ title: "Đã xóa tất cả", description: "Đã gỡ ban toàn bộ IP trong danh sách." });
    },
    onError: (err: any) => {
      toast({ title: "Lỗi", description: err.message, variant: "destructive" });
    },
  });

  // Ban Contact Info
  const { data: banContactInfoData } = useQuery<{ value: string }>({
    queryKey: ["/api/settings/ban_contact_info"],
    queryFn: async () => {
      try {
        const res = await apiRequest("GET", "/api/settings/ban_contact_info");
        return res.json();
      } catch { return { value: "" }; }
    },
  });
  const [banContactInfo, setBanContactInfo] = React.useState("");
  React.useEffect(() => {
    if (banContactInfoData?.value !== undefined && !banContactInfo) {
      setBanContactInfo(banContactInfoData.value);
    }
  }, [banContactInfoData]);
  const saveBanContactInfo = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/settings/ban_contact_info", { value: banContactInfo });
    },
    onSuccess: () => toast({ title: "Đã lưu", description: "Thông tin liên hệ ban đã được cập nhật." }),
    onError: (e: any) => toast({ title: "Lỗi", description: e.message, variant: "destructive" }),
  });

  // Servers state
  const { data: servers } = useQuery<{ id: string; name: string; url: string }[]>({
    queryKey: ["/api/settings/servers"],
  });
  const [serverName, setServerName] = React.useState("");
  const [serverUrl, setServerUrl] = React.useState("");

  const addServer = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/settings/servers", { name: serverName, url: serverUrl });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/settings/servers"] });
      setServerName("");
      setServerUrl("");
      toast({ title: "\u0110\u00e3 th\u00eam server" });
    },
  });

  const deleteServer = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/settings/servers/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/settings/servers"] });
      toast({ title: "\u0110\u00e3 x\u00f3a server" });
    },
  });

  const saveCategory = useMutation({
    mutationFn: async (values: any) => {
      if (editingCategoryId) {
        await apiRequest("PATCH", `/api/categories/${editingCategoryId}`, values);
      } else {
        await apiRequest("POST", "/api/categories", {
          ...values,
          slug: values.name.toLowerCase().replace(/\s+/g, "-")
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/categories"] });
      toast({ title: "Thành công", description: "Đã lưu mục." });
      setCategoryDialogOpen(false);
      setEditingCategoryId(null);
      categoryForm.reset();
    },
  });

  const deleteCategory = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/categories/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/categories"] });
      toast({ title: "Thành công", description: "Đã xóa mục." });
    },
  });

  const openEditCategory = (cat: any) => {
    setEditingCategoryId(cat.id);
    categoryForm.reset({
      name: cat.name,
      imageUrl: cat.imageUrl || "",
      linkUrl: cat.linkUrl || "",
    });
    setCategoryDialogOpen(true);
  };

  const loginForm = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  // Redirect to separate login if not logged in
  React.useEffect(() => {
    if (!me.isLoading && !me.data) {
      window.location.href = "/login";
    }
  }, [me.data, me.isLoading]);

  // Data
  const mods = useMods();
  const fusions = useFusions();
  const videos = useVideos();

  // Mutations
  const createMod = useCreateMod();
  const updateMod = useUpdateMod();
  const deleteMod = useDeleteMod();

  const createFusion = useCreateFusion();
  const updateFusion = useUpdateFusion();
  const deleteFusion = useDeleteFusion();

  const createVideo = useCreateVideo();
  const updateVideo = useUpdateVideo();
  const deleteVideo = useDeleteVideo();

  // Dialog states
  const [modDialogOpen, setModDialogOpen] = React.useState(false);
  const [editingModId, setEditingModId] = React.useState<number | null>(null);
  const [deleteModId, setDeleteModId] = React.useState<number | null>(null);

  const [fusionDialogOpen, setFusionDialogOpen] = React.useState(false);
  const [editingFusionId, setEditingFusionId] = React.useState<number | null>(null);
  const [deleteFusionId, setDeleteFusionId] = React.useState<number | null>(null);

  const [videoDialogOpen, setVideoDialogOpen] = React.useState(false);
  const [editingVideoId, setEditingVideoId] = React.useState<number | null>(null);
  const [deleteVideoId, setDeleteVideoId] = React.useState<number | null>(null);

  // Forms
  const modForm = useForm<ModForm>({
    resolver: zodResolver(modFormSchema),
    defaultValues: {
      title: "",
      version: "",
      description: "",
      changelog: "",
      imageUrl: "",
      galleryImages: "",
      fileUrl: "",
    },
  });

  const fusionForm = useForm<FusionForm>({
    resolver: zodResolver(fusionFormSchema),
    defaultValues: {
      name: "",
      type: "Plant",
      recipe: "",
      ability: "",
      imageUrl: "",
      galleryImages: "",
      fileUrl: "",
      videoUrl: "",
      ingredient1Image: "",
      ingredient2Image: "",
    },
  });

  const videoForm = useForm<VideoForm>({
    resolver: zodResolver(videoFormSchema),
    defaultValues: {
      title: "",
      thumbnailUrl: "",
      youtubeUrl: "",
      downloadUrl: "",
      description: "",
    },
  });

  // Prefill on edit
  React.useEffect(() => {
    if (!editingModId) return;
    const found = mods.data?.find((m) => m.id === editingModId);
    if (!found) return;
    modForm.reset({
      title: found.title,
      version: found.version,
      description: found.description,
      changelog: found.changelog ?? "",
      imageUrl: found.imageUrl,
      galleryImages: (found as any).galleryImages ?? "",
      fileUrl: found.fileUrl,
    });
  }, [editingModId, mods.data, modForm]);

  React.useEffect(() => {
    if (!editingFusionId) return;
    const found = fusions.data?.find((m) => m.id === editingFusionId);
    if (!found) return;
    fusionForm.reset({
      name: found.name,
      type: found.type as "Plant" | "Zombie",
      recipe: found.recipe,
      ability: found.ability,
      imageUrl: found.imageUrl,
      galleryImages: (found as any).galleryImages ?? "",
      fileUrl: found.fileUrl ?? "",
      videoUrl: found.videoUrl ?? "",
      ingredient1Image: found.ingredient1Image ?? "",
      ingredient2Image: found.ingredient2Image ?? "",
    });
  }, [editingFusionId, fusions.data, fusionForm]);

  React.useEffect(() => {
    if (!editingVideoId) return;
    const found = videos.data?.find((m) => m.id === editingVideoId);
    if (!found) return;
    videoForm.reset({
      title: found.title,
      thumbnailUrl: found.thumbnailUrl,
      youtubeUrl: found.youtubeUrl,
      downloadUrl: found.downloadUrl ?? "",
      description: found.description ?? "",
    });
  }, [editingVideoId, videos.data, videoForm]);

  function openCreateMod() {
    setEditingModId(null);
    modForm.reset({
      title: "",
      version: "",
      description: "",
      changelog: "",
      imageUrl: "",
      galleryImages: "",
      fileUrl: "",
    });
    setModDialogOpen(true);
  }

  function openEditMod(id: number) {
    setEditingModId(id);
    setModDialogOpen(true);
  }

  function openCreateFusion() {
    setEditingFusionId(null);
    fusionForm.reset({
      name: "",
      type: "Plant",
      recipe: "",
      ability: "",
      imageUrl: "",
      galleryImages: "",
      fileUrl: "",
      videoUrl: "",
      ingredient1Image: "",
      ingredient2Image: "",
    });
    setFusionDialogOpen(true);
  }

  function openEditFusion(id: number) {
    setEditingFusionId(id);
    setFusionDialogOpen(true);
  }

  function openCreateVideo() {
    setEditingVideoId(null);
    videoForm.reset({
      title: "",
      thumbnailUrl: "",
      youtubeUrl: "",
      downloadUrl: "",
      description: "",
    });
    setVideoDialogOpen(true);
  }

  function openEditVideo(id: number) {
    setEditingVideoId(id);
    setVideoDialogOpen(true);
  }

  async function onSubmitLogin(values: LoginForm) {
    try {
      await login.mutateAsync(values);
      toast({ title: "Welcome back", description: "You are now signed in." });
    } catch (e: any) {
      toast({
        title: "Login failed",
        description: e?.message ?? "Invalid credentials.",
        variant: "destructive",
      });
    }
  }

  async function onSubmitMod(values: ModForm) {
    try {
      const payload: CreateModRequest = values;
      if (editingModId) {
        await updateMod.mutateAsync({ id: editingModId, updates: payload });
        toast({ title: t("admin.save"), description: "Mod updated successfully." });
      } else {
        await createMod.mutateAsync(payload);
        toast({ title: t("admin.save"), description: "Mod created successfully." });
      }
      setModDialogOpen(false);
    } catch (e: any) {
      console.error("Mod save error:", e);
      toast({ title: "Save failed", description: e?.message ?? "Could not save mod.", variant: "destructive" });
    }
  }

  async function onSubmitFusion(values: FusionForm) {
    try {
      const payload: CreateFusionRequest = values;
      if (editingFusionId) {
        await updateFusion.mutateAsync({ id: editingFusionId, updates: payload });
        toast({ title: t("admin.save"), description: "Fusion updated successfully." });
      } else {
        await createFusion.mutateAsync(payload);
        toast({ title: t("admin.save"), description: "Fusion created successfully." });
      }
      setFusionDialogOpen(false);
    } catch (e: any) {
      console.error("Fusion save error:", e);
      toast({ title: "Save failed", description: e?.message ?? "Could not save fusion.", variant: "destructive" });
    }
  }

  async function onSubmitVideo(values: VideoForm) {
    try {
      const payload: CreateVideoRequest = values;
      if (editingVideoId) {
        await updateVideo.mutateAsync({ id: editingVideoId, updates: payload });
        toast({ title: t("admin.save"), description: "Video updated successfully." });
      } else {
        await createVideo.mutateAsync(payload);
        toast({ title: t("admin.save"), description: "Video created successfully." });
      }
      setVideoDialogOpen(false);
    } catch (e: any) {
      console.error("Video save error:", e);
      toast({ title: "Save failed", description: e?.message ?? "Could not save video.", variant: "destructive" });
    }
  }

  const gatedLoading = me.isLoading;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 md:py-12">
      <SectionHeader
        eyebrow={t("nav.admin").toUpperCase()}
        title={
          <span>
            {t("admin.title")} <span className="text-accent">Console</span>
          </span>
        }
        description={t("admin.subtitle")}
        right={
          <div className="flex items-center gap-2">
            {me.data ? (
              <>
                <Badge className="bg-card/40 text-muted-foreground border border-white/10" data-testid="admin-user-badge">
                  {isAdmin ? <Crown className="mr-1 h-3.5 w-3.5 text-secondary" /> : <Shield className="mr-1 h-3.5 w-3.5 text-muted-foreground" />}
                  {(me.data as any).email}
                </Badge>
                <Button
                  variant="secondary"
                  onClick={() => logout.mutate()}
                  disabled={logout.isPending}
                  data-testid="admin-logout"
                >
                  {logout.isPending ? t("common.loading") : t("nav.logout")}
                </Button>
              </>
            ) : null}
          </div>
        }
        data-testid="admin-header"
      />

      <div className="mt-8">
        {gatedLoading ? (
          <div className="h-[420px] rounded-3xl border border-white/10 bg-card/35 animate-pulse" data-testid="admin-loading" />
        ) : !me.data ? (
          <div className="flex flex-col items-center justify-center py-20 bg-card/20 rounded-3xl border border-white/5">
            <Shield className="h-12 w-12 text-muted-foreground mb-4" />
            <h2 className="text-2xl font-bold mb-2">{t("admin.login_required")}</h2>
            <p className="text-muted-foreground mb-6">{t("admin.first_login")}</p>
            <Link href="/login">
              <Button size="lg" className="glow-green rounded-xl px-8">
                {t("nav.login")}
              </Button>
            </Link>
          </div>
        ) : !isAdmin ? (
          <EmptyState
            icon={<Shield className="h-6 w-6 text-accent" />}
            title="Access denied"
            description="You are logged in, but your role is USER. Ask the first account (ADMIN) to manage content."
            action={
              <Button variant="secondary" onClick={() => logout.mutate()} data-testid="admin-user-logout">
                {t("nav.logout")}
              </Button>
            }
            data-testid="admin-not-admin"
          />
        ) : (
          <div className="space-y-6" data-testid="admin-console">
            {/* Maintenance and Category Management Section */}
            <div className="grid gap-6 md:grid-cols-2">
              <div className="p-6 bg-card rounded-2xl border border-white/10 flex items-center justify-between shadow-xl">
                <div className="space-y-1">
                  <Label className="text-lg font-bold flex items-center gap-2">
                    <Shield className="h-5 w-5 text-primary" />
                    Maintenance Mode
                  </Label>
                  <p className="text-sm text-muted-foreground">Khi bật, chỉ Admin mới có thể truy cập web.</p>
                </div>
                <Switch
                  checked={maintenance?.enabled}
                  onCheckedChange={(checked) => toggleMaintenance.mutate(checked)}
                />
              </div>

              <div className="p-6 bg-card rounded-2xl border border-white/10 space-y-4 shadow-xl">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-bold flex items-center gap-2">
                    <Plus className="h-5 w-5 text-secondary" />
                    Manage Categories
                  </h2>
                  <Button
                    className="rounded-xl px-6 glow-green"
                    onClick={() => {
                      setEditingCategoryId(null);
                      categoryForm.reset({ name: "", imageUrl: "", linkUrl: "" });
                      setCategoryDialogOpen(true);
                    }}
                  >
                    Thêm
                  </Button>
                </div>

                <div className="space-y-2 max-h-[150px] overflow-y-auto pr-2 custom-scrollbar">
                  {categories?.map(cat => (
                    <div key={cat.id} className="flex items-center justify-between p-2 bg-white/5 rounded-xl border border-white/5">
                      <span className="font-medium text-sm">{cat.name}</span>
                      <div className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-primary"
                          onClick={() => openEditCategory(cat)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:bg-destructive/10"
                          onClick={() => deleteCategory.mutate(cat.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <Dialog open={categoryDialogOpen} onOpenChange={setCategoryDialogOpen}>
              <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto custom-scrollbar border-white/10 bg-card/75 backdrop-blur-xl">
                <DialogHeader>
                  <DialogTitle className="text-xl text-shadow">
                    {editingCategoryId ? "Sửa danh mục" : "Thêm danh mục mới"}
                  </DialogTitle>
                </DialogHeader>
                <form onSubmit={categoryForm.handleSubmit((vals) => saveCategory.mutate(vals))} className="space-y-4 mt-4">
                  <div className="space-y-2">
                    <Label>Tên danh mục</Label>
                    <Input {...categoryForm.register("name")} placeholder="Ví dụ: Mods mới" className="bg-white/5 border-white/10" />
                  </div>
                  <div className="flex gap-3 pt-2">
                    <Button type="submit" className="flex-1 glow-green" disabled={saveCategory.isPending}>
                      {editingCategoryId ? "Cập nhật" : "Tạo mới"}
                    </Button>
                    <Button type="button" variant="outline" onClick={() => setCategoryDialogOpen(false)}>
                      Hủy
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>

            <Tabs defaultValue="mods">
              <TabsList className="rounded-2xl border border-white/10 bg-card/40 p-1 flex-wrap h-auto gap-1" data-testid="admin-tabs">
                <TabsTrigger value="mods" className="rounded-xl" data-testid="admin-tab-mods">
                  <Gamepad2 className="mr-2 h-4 w-4" /> {t("admin.tabs.mods")}
                </TabsTrigger>
                <TabsTrigger value="fusions" className="rounded-xl" data-testid="admin-tab-fusions">
                  <Sparkles className="mr-2 h-4 w-4" /> {t("admin.tabs.fusions")}
                </TabsTrigger>
                <TabsTrigger value="videos" className="rounded-xl" data-testid="admin-tab-videos">
                  <Video className="mr-2 h-4 w-4" /> {t("admin.tabs.videos")}
                </TabsTrigger>
                <TabsTrigger value="servers" className="rounded-xl bg-primary/10 text-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                  <Server className="mr-2 h-4 w-4" /> Servers
                </TabsTrigger>
                <TabsTrigger value="drive" className="rounded-xl" data-testid="admin-tab-drive">
                  <Cloud className="mr-2 h-4 w-4 text-accent" /> Drive
                </TabsTrigger>
                <TabsTrigger value="security" className="rounded-xl" data-testid="admin-tab-security">
                  <Shield className="mr-2 h-4 w-4" /> Bảo Mật
                </TabsTrigger>
                <TabsTrigger value="contributions" className="rounded-xl" data-testid="admin-tab-contributions">
                  <MessageSquare className="mr-2 h-4 w-4" /> Đóng góp
                </TabsTrigger>
                <TabsTrigger value="autobot" className="rounded-xl bg-gradient-to-r from-emerald-500/10 to-cyan-500/10 text-emerald-400 data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-500 data-[state=active]:to-cyan-500 data-[state=active]:text-white" data-testid="admin-tab-autobot">
                  <Bot className="mr-2 h-4 w-4" /> Tự Động
                </TabsTrigger>
                <TabsTrigger value="channel-monitor" className="rounded-xl bg-gradient-to-r from-purple-500/10 to-pink-500/10 text-purple-400 data-[state=active]:bg-gradient-to-r data-[state=active]:from-purple-500 data-[state=active]:to-pink-500 data-[state=active]:text-white" data-testid="admin-tab-channel-monitor">
                  <Radio className="mr-2 h-4 w-4" /> Theo Dõi Kênh
                </TabsTrigger>
                {categories?.map(cat => (
                  <TabsTrigger key={cat.id} value={`cat-${cat.id}`} className="rounded-xl" data-testid={`admin-tab-cat-${cat.id}`}>
                    {cat.imageUrl && (
                      <img src={cat.imageUrl} alt={cat.name} className="mr-2 h-4 w-4 rounded object-cover" />
                    )}
                    {cat.name}
                  </TabsTrigger>
                ))}
              </TabsList>

              <TabsContent value="mods" className="mt-6">
                <AdminResourceHeader
                  title={t("admin.tabs.mods")}
                  subtitle="Manage mod releases."
                  onCreate={openCreateMod}
                  createTestId="admin-create-mod"
                />
                <AdminModsTable
                  items={mods.data ?? []}
                  loading={mods.isLoading}
                  error={mods.error as any}
                  onRetry={() => mods.refetch()}
                  onEdit={(id: number) => openEditMod(id)}
                  onDelete={(id: number) => setDeleteModId(id)}
                />
              </TabsContent>

              <TabsContent value="fusions" className="mt-6">
                <AdminResourceHeader
                  title={t("admin.tabs.fusions")}
                  subtitle="Manage FusionDex entries."
                  onCreate={openCreateFusion}
                  createTestId="admin-create-fusion"
                />
                <AdminFusionsTable
                  items={fusions.data ?? []}
                  loading={fusions.isLoading}
                  error={fusions.error as any}
                  onRetry={() => fusions.refetch()}
                  onEdit={(id: number) => openEditFusion(id)}
                  onDelete={(id: number) => setDeleteFusionId(id)}
                />
              </TabsContent>

              <TabsContent value="videos" className="mt-6">
                <AdminResourceHeader
                  title={t("admin.tabs.videos")}
                  subtitle="Curate the video feed."
                  onCreate={openCreateVideo}
                  createTestId="admin-create-video"
                />
                <AdminVideosTable
                  items={videos.data ?? []}
                  loading={videos.isLoading}
                  error={videos.error as any}
                  onRetry={() => videos.refetch()}
                  onEdit={(id: number) => openEditVideo(id)}
                  onDelete={(id: number) => setDeleteVideoId(id)}
                />
              </TabsContent>

              <TabsContent value="servers" className="mt-6">
                <div className="space-y-6">
                  {/* Add server form */}
                  <div className="p-6 bg-card rounded-2xl border border-white/10 shadow-xl space-y-4">
                    <div>
                      <h3 className="text-lg font-bold flex items-center gap-2 mb-1">
                        <Server className="h-5 w-5 text-primary" /> Thêm server mới
                      </h3>
                      <p className="text-sm text-muted-foreground">Các server này sẽ hiện trên trang bảo trì để người dùng chuyển sang.</p>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="space-y-1">
                        <Label className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">Tên Server</Label>
                        <Input
                          value={serverName}
                          onChange={e => setServerName(e.target.value)}
                          placeholder="Server Dự Phòng 1"
                          className="bg-white/5 border-white/10 h-11 rounded-xl"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">Link (URL)</Label>
                        <Input
                          value={serverUrl}
                          onChange={e => setServerUrl(e.target.value)}
                          placeholder="https://pvz-backup.com"
                          className="bg-white/5 border-white/10 h-11 rounded-xl"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <Button
                        className="glow-green rounded-xl gap-2"
                        disabled={!serverName.trim() || !serverUrl.trim() || addServer.isPending}
                        onClick={() => addServer.mutate()}
                      >
                        <Server className="h-4 w-4" /> Thêm server
                      </Button>
                    </div>
                  </div>

                  {/* Server list */}
                  <div className="rounded-2xl border border-white/10 overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="bg-card/60 border-b border-white/10">
                        <tr>
                          <th className="text-left px-5 py-3 font-semibold text-muted-foreground">Tên</th>
                          <th className="text-left px-5 py-3 font-semibold text-muted-foreground">URL</th>
                          <th className="text-right px-5 py-3 font-semibold text-muted-foreground">Xóa</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(servers ?? []).length === 0 && (
                          <tr><td colSpan={3} className="text-center py-10 text-muted-foreground">Chưa có server nào</td></tr>
                        )}
                        {(servers ?? []).map(s => (
                          <tr key={s.id} className="border-b border-white/5 last:border-0">
                            <td className="px-5 py-3 font-semibold">{s.name}</td>
                            <td className="px-5 py-3">
                              <a href={s.url} target="_blank" rel="noreferrer" className="text-primary hover:underline flex items-center gap-1 max-w-xs truncate">
                                <Link2 className="h-3.5 w-3.5 shrink-0" />{s.url}
                              </a>
                            </td>
                            <td className="px-5 py-3 text-right">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-destructive hover:bg-destructive/10"
                                onClick={() => deleteServer.mutate(s.id)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Ban Contact Info */}
                  <div className="p-6 bg-card rounded-2xl border border-white/10 shadow-xl space-y-4">
                    <div>
                      <h3 className="text-lg font-bold flex items-center gap-2 mb-1">
                        <Shield className="h-5 w-5 text-destructive" /> Thông tin liên hệ khi bị Ban
                      </h3>
                      <p className="text-sm text-muted-foreground">Nội dung này sẽ hiển thị trên tất cả trang ban (xanh/vàng/đỏ) để người dùng biết cách kháng cáo. Hỗ trợ HTML đơn giản (link, chữ in đậm...).</p>
                    </div>
                    <div className="space-y-2">
                      <Label className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">Nội dung liên hệ</Label>
                      <textarea
                        value={banContactInfo}
                        onChange={e => setBanContactInfo(e.target.value)}
                        placeholder={`Ví dụ: Liên hệ Admin qua email: <a href="mailto:admin@example.com">admin@example.com</a> hoặc <a href="https://fb.com/yourprofile" target="_blank">Facebook cá nhân</a>`}
                        rows={4}
                        className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm resize-none focus:outline-none focus:border-primary/50"
                      />
                    </div>
                    <div className="flex justify-end">
                      <Button
                        className="glow-green rounded-xl"
                        disabled={saveBanContactInfo.isPending}
                        onClick={() => saveBanContactInfo.mutate()}
                      >
                        Lưu thông tin liên hệ
                      </Button>
                    </div>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="drive" className="mt-6">
                <AdminDriveDashboard />
              </TabsContent>

              <TabsContent value="contributions" className="mt-6">
                <div className="flex flex-col gap-2 mb-6 p-6 rounded-3xl bg-white/5 border border-white/5">
                  <h3 className="text-xl font-bold text-shadow">Đóng góp Cộng Đồng</h3>
                  <p className="text-sm text-muted-foreground/70">Xem các báo cáo hàng hóc và đề xuất từ người dùng.</p>
                </div>
                <AdminContributionsTable />
              </TabsContent>

              <TabsContent value="autobot" className="mt-6">
                <AutoBotPanel />
              </TabsContent>

              <TabsContent value="channel-monitor" className="mt-6">
                <ChannelMonitorPanel />
              </TabsContent>

              <TabsContent value="security" className="mt-6">
                <div className="space-y-6">
                  {/* Secret 2FA */}
                  <div className="p-6 bg-card rounded-2xl border border-white/10 shadow-xl space-y-4">
                    <div>
                      <h3 className="text-lg font-bold flex items-center gap-2 mb-1">
                        <Shield className="h-5 w-5 text-primary" /> Bảo mật 2 lớp (2FA Admin)
                      </h3>
                      <p className="text-sm text-muted-foreground">Mã bí mật dành riêng cho Admin để đăng nhập.</p>
                    </div>
                    <div className="space-y-2">
                      <Label className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">Mã bí mật hiện tại</Label>
                      <Input
                        value={adminSecretStr}
                        onChange={e => setAdminSecretStr(e.target.value)}
                        placeholder="Nhập mã bí mật mới..."
                        className="bg-white/5 border-white/10 h-11 rounded-xl max-w-sm"
                      />
                    </div>
                    <div className="flex justify-start">
                      <Button
                        className="glow-green rounded-xl"
                        disabled={!adminSecretStr.trim() || adminSecretStr.length < 5 || updateSecret.isPending}
                        onClick={() => updateSecret.mutate(adminSecretStr)}
                      >
                        Lưu Thay Đổi
                      </Button>
                    </div>
                  </div>

                  {/* Banned IPs */}
                  <div className="p-6 bg-card rounded-2xl border border-white/10 shadow-xl space-y-4">
                    <div className="flex items-start justify-between gap-4 flex-wrap">
                      <div>
                        <h3 className="text-lg font-bold flex items-center gap-2 mb-1 text-destructive">
                          <XCircle className="h-5 w-5 text-destructive" /> Theo Dõi IP Bị Ban
                        </h3>
                        <p className="text-sm text-muted-foreground">Xem lý do bị ban, thời gian hết hạn và gỡ ban cho người dùng.</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm" className="rounded-xl" onClick={() => refetchBannedIps()}>
                          <RefreshCw className="h-3.5 w-3.5 mr-1" /> Làm mới
                        </Button>
                        {(bannedIps ?? []).length > 0 && (
                          <Button
                            variant="destructive"
                            size="sm"
                            className="shrink-0"
                            disabled={unbanAllMutation.isPending}
                            onClick={() => {
                              if (confirm(`Bạn có chắc muốn gỡ ban tất cả ${bannedIps?.length} IP không?`)) {
                                unbanAllMutation.mutate();
                              }
                            }}
                          >
                            🗑️ Gỡ tất cả ({bannedIps?.length})
                          </Button>
                        )}
                      </div>
                    </div>

                    {/* Search */}
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                      <Input
                        value={ipSearchQuery}
                        onChange={e => setIpSearchQuery(e.target.value)}
                        placeholder="Tìm kiếm theo IP hoặc lý do..."
                        className="pl-9 bg-white/5 border-white/10 h-10 rounded-xl"
                      />
                    </div>

                    <div className="rounded-2xl border border-white/10 overflow-hidden">
                      <table className="w-full text-sm">
                        <thead className="bg-card/60 border-b border-white/10">
                          <tr>
                            <th className="text-left px-4 py-3 font-semibold text-muted-foreground">IP</th>
                            <th className="text-left px-4 py-3 font-semibold text-muted-foreground">Lý do</th>
                            <th className="text-left px-4 py-3 font-semibold text-muted-foreground">Vi phạm</th>
                            <th className="text-left px-4 py-3 font-semibold text-muted-foreground">Hết hạn</th>
                            <th className="text-left px-4 py-3 font-semibold text-muted-foreground">Ngày ban</th>
                            <th className="text-right px-4 py-3 font-semibold text-muted-foreground">Hành động</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(() => {
                            const filtered = (bannedIps ?? []).filter(b =>
                              b.ip.includes(ipSearchQuery) ||
                              (b.reason ?? "").toLowerCase().includes(ipSearchQuery.toLowerCase())
                            );
                            if (filtered.length === 0) return (
                              <tr><td colSpan={6} className="text-center py-10 text-muted-foreground">
                                {ipSearchQuery ? `Không tìm thấy IP khớp với "${ipSearchQuery}"` : "Không có IP nào bị ban ✅"}
                              </td></tr>
                            );
                            return filtered.map(b => {
                              const isPermanent = !b.expiresAt;
                              const isExpired = b.expiresAt && Date.now() > parseInt(b.expiresAt);
                              const expiresLabel = isPermanent
                                ? <span className="text-destructive font-bold">Vĩnh viễn</span>
                                : isExpired
                                  ? <span className="text-muted-foreground italic">Đã hết hạn</span>
                                  : <span className="text-yellow-400">{new Date(parseInt(b.expiresAt!)).toLocaleString('vi-VN')}</span>;
                              const levelBadge = b.violationCount >= 3
                                ? <span className="px-2 py-0.5 rounded-full text-xs bg-red-500/20 text-red-400 font-bold">🔴 L{b.violationCount}</span>
                                : b.violationCount === 2
                                  ? <span className="px-2 py-0.5 rounded-full text-xs bg-yellow-500/20 text-yellow-400 font-bold">🟡 L{b.violationCount}</span>
                                  : <span className="px-2 py-0.5 rounded-full text-xs bg-blue-500/20 text-blue-400 font-bold">🔵 L{b.violationCount}</span>;
                              return (
                                <tr key={b.id} className="border-b border-white/5 last:border-0 hover:bg-white/[0.02]">
                                  <td className="px-4 py-3 font-mono text-xs font-semibold">{b.ip}</td>
                                  <td className="px-4 py-3 text-muted-foreground max-w-[180px] truncate" title={b.reason}>{b.reason || "—"}</td>
                                  <td className="px-4 py-3">{levelBadge}</td>
                                  <td className="px-4 py-3 text-xs">{expiresLabel}</td>
                                  <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(b.createdAt).toLocaleString('vi-VN')}</td>
                                  <td className="px-4 py-3 text-right">
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="text-primary hover:text-primary hover:bg-primary/10 rounded-xl"
                                      onClick={() => unbanIpMutation.mutate(b.ip)}
                                      disabled={unbanIpMutation.isPending}
                                    >
                                      Gỡ Ban
                                    </Button>
                                  </td>
                                </tr>
                              );
                            });
                          })()}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </TabsContent>

              {categories?.map(cat => (
                <TabsContent key={cat.id} value={`cat-${cat.id}`} className="mt-6">
                  <CategoryItemsManager cat={cat} onEditCat={openEditCategory} onDeleteCat={(id) => deleteCategory.mutate(id)} />
                </TabsContent>
              ))}
            </Tabs>
          </div>
        )}
      </div>

      {/* Mod dialog */}
      <Dialog open={modDialogOpen} onOpenChange={setModDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto custom-scrollbar border-white/10 bg-card/75 backdrop-blur-xl" data-testid="admin-mod-dialog">
          <DialogHeader>
            <DialogTitle className="text-xl text-shadow">
              {editingModId ? t("admin.mod.edit") : t("admin.mod.create")}
            </DialogTitle>
          </DialogHeader>

          <form 
            onSubmit={modForm.handleSubmit(onSubmitMod, (errors) => {
              const firstError = Object.values(errors)[0]?.message;
              if (firstError) toast({ title: "Lỗi điền form", description: firstError as string, variant: "destructive" });
            })} 
            className="mt-4 space-y-4" 
            data-testid="admin-mod-form"
          >
            <div className="grid gap-4 md:grid-cols-2">
              <Field label={t("admin.fields.title")} error={modForm.formState.errors.title?.message} testId="admin-mod-title">
                <Input
                  {...modForm.register("title")}
                  className="h-12 rounded-2xl border border-white/5 bg-card/35 focus:border-primary focus:ring-4 focus:ring-primary/10"
                />
              </Field>

              <Field label={t("admin.fields.version")} error={modForm.formState.errors.version?.message} testId="admin-mod-version">
                <Input
                  {...modForm.register("version")}
                  className="h-12 rounded-2xl border border-white/5 bg-card/35 focus:border-primary focus:ring-4 focus:ring-primary/10"
                  placeholder="1.0.0"
                />
              </Field>
            </div>

            <Field
              label={t("admin.fields.description")}
              error={modForm.formState.errors.description?.message}
              testId="admin-mod-description"
            >
              <Textarea
                {...modForm.register("description")}
                className="min-h-28 rounded-2xl border border-white/5 bg-card/35 focus:border-primary focus:ring-4 focus:ring-primary/10"
              />
            </Field>

            <Field label={t("admin.fields.changelog")} error={modForm.formState.errors.changelog?.message} testId="admin-mod-changelog">
              <Textarea
                {...modForm.register("changelog")}
                className="min-h-28 rounded-2xl border border-white/5 bg-card/35 focus:border-primary focus:ring-4 focus:ring-primary/10"
                placeholder="Optional"
              />
            </Field>

            <FileUploadField
              label="Ảnh Thumbnail"
              description="Ảnh đại diện hiển thị ở danh sách và trang chủ."
              value={modForm.watch("imageUrl")}
              onChange={(url) => modForm.setValue("imageUrl", url, { shouldValidate: true })}
            />
            {modForm.formState.errors.imageUrl && (
              <p className="text-xs text-destructive mt-1">{modForm.formState.errors.imageUrl.message}</p>
            )}
            {isAdmin && (
              <FileUploadField
                label="Ảnh Gallery (Tối đa 10 ảnh)"
                description="Ảnh chi tiết hiển thị trong carousel khi xem chi tiết. Thumbnail sẽ luôn hiện đầu tiên."
                value={modForm.watch("galleryImages") ?? ""}
                onChange={(urls) => modForm.setValue("galleryImages", urls, { shouldValidate: true })}
                multiple={true}
              />
            )}

            <FileUploadField
              label={t("admin.upload.file")}
              description={t("admin.upload.description")}
              value={modForm.watch("fileUrl")}
              onChange={(url) => modForm.setValue("fileUrl", url, { shouldValidate: true })}
            />
            {modForm.formState.errors.fileUrl && (
              <p className="text-xs text-destructive mt-1">{modForm.formState.errors.fileUrl.message}</p>
            )}

            <div className="flex gap-3 pt-4">
              <Button
                type="submit"
                className="flex-1 h-12 rounded-2xl glow-green"
                disabled={createMod.isPending || updateMod.isPending}
                data-testid="admin-mod-save"
              >
                {(createMod.isPending || updateMod.isPending) ? t("admin.status.saving") : t("admin.save")}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-12 rounded-2xl px-6"
                onClick={() => setModDialogOpen(false)}
              >
                {t("admin.cancel")}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Fusion dialog */}
      <Dialog open={fusionDialogOpen} onOpenChange={setFusionDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto custom-scrollbar border-white/10 bg-card/75 backdrop-blur-xl" data-testid="admin-fusion-dialog">
          <DialogHeader>
            <DialogTitle className="text-xl text-shadow">
              {editingFusionId ? t("admin.fusion.edit") : t("admin.fusion.create")}
            </DialogTitle>
          </DialogHeader>

          <form 
            onSubmit={fusionForm.handleSubmit(onSubmitFusion, (errors) => {
              const firstError = Object.values(errors)[0]?.message;
              if (firstError) toast({ title: "Lỗi điền form", description: firstError as string, variant: "destructive" });
            })} 
            className="mt-4 space-y-4" 
            data-testid="admin-fusion-form"
          >
            <div className="grid gap-4 md:grid-cols-2">
              <Field label={t("admin.fields.name")} error={fusionForm.formState.errors.name?.message} testId="admin-fusion-name">
                <Input
                  {...fusionForm.register("name")}
                  className="h-12 rounded-2xl border border-white/5 bg-card/35 focus:border-secondary focus:ring-4 focus:ring-secondary/10"
                />
              </Field>

              <Field label={t("admin.fields.type")} error={fusionForm.formState.errors.type?.message} testId="admin-fusion-type">
                <select
                  {...fusionForm.register("type")}
                  className="h-12 w-full rounded-2xl border border-white/5 bg-card/35 px-3 focus:outline-none focus:border-secondary focus:ring-4 focus:ring-secondary/10"
                >
                  <option value="Plant">Plant</option>
                  <option value="Zombie">Zombie</option>
                </select>
              </Field>
            </div>

            <Field label={t("admin.fields.recipe")} error={fusionForm.formState.errors.recipe?.message} testId="admin-fusion-recipe">
              <Textarea
                {...fusionForm.register("recipe")}
                className="min-h-[80px] rounded-2xl border border-white/5 bg-card/35 focus:border-secondary focus:ring-4 focus:ring-secondary/10"
              />
            </Field>

            <Field label={t("admin.fields.ability")} error={fusionForm.formState.errors.ability?.message} testId="admin-fusion-ability">
              <Textarea
                {...fusionForm.register("ability")}
                className="min-h-28 rounded-2xl border border-white/5 bg-card/35 focus:border-secondary focus:ring-4 focus:ring-secondary/10"
              />
            </Field>

            <FileUploadField
              label="Ảnh Thumbnail"
              description="Ảnh đại diện hiển thị ở danh sách."
              value={fusionForm.watch("imageUrl")}
              onChange={(url) => fusionForm.setValue("imageUrl", url, { shouldValidate: true })}
            />
            {fusionForm.formState.errors.imageUrl && (
              <p className="text-xs text-destructive mt-1">{fusionForm.formState.errors.imageUrl.message}</p>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <FileUploadField
                  label="Ảnh Nguyên Liệu 1"
                  description="Ảnh cây/nhân vật gốc 1"
                  value={fusionForm.watch("ingredient1Image") ?? ""}
                  onChange={(url) => fusionForm.setValue("ingredient1Image", url, { shouldValidate: true })}
                />
                {fusionForm.formState.errors.ingredient1Image && (
                  <p className="text-xs text-destructive mt-1">{fusionForm.formState.errors.ingredient1Image.message}</p>
                )}
              </div>
              <div>
                <FileUploadField
                  label="Ảnh Nguyên Liệu 2"
                  description="Ảnh cây/nhân vật gốc 2"
                  value={fusionForm.watch("ingredient2Image") ?? ""}
                  onChange={(url) => fusionForm.setValue("ingredient2Image", url, { shouldValidate: true })}
                />
                {fusionForm.formState.errors.ingredient2Image && (
                  <p className="text-xs text-destructive mt-1">{fusionForm.formState.errors.ingredient2Image.message}</p>
                )}
              </div>
            </div>
            {isAdmin && (
              <FileUploadField
                label="Ảnh Gallery (Tối đa 10 ảnh)"
                description="Ảnh chi tiết hiển thị trong carousel khi xem chi tiết. Thumbnail sẽ luôn hiện đầu tiên."
                value={fusionForm.watch("galleryImages") ?? ""}
                onChange={(urls) => fusionForm.setValue("galleryImages", urls, { shouldValidate: true })}
                multiple={true}
              />
            )}

            <FileUploadField
              label={t("admin.upload.file")}
              description={t("admin.upload.description")}
              value={fusionForm.watch("fileUrl")}
              onChange={(url) => fusionForm.setValue("fileUrl", url, { shouldValidate: true })}
            />
            {fusionForm.formState.errors.fileUrl && (
              <p className="text-xs text-destructive mt-1">{fusionForm.formState.errors.fileUrl.message}</p>
            )}

            <Field label={t("admin.fields.videoUrl")} error={fusionForm.formState.errors.videoUrl?.message} testId="admin-fusion-videoUrl">
              <Input
                {...fusionForm.register("videoUrl")}
                placeholder="Optional"
                className="h-12 rounded-2xl border border-white/5 bg-card/35 focus:border-secondary focus:ring-4 focus:ring-secondary/10"
              />
            </Field>

            <div className="flex gap-3 pt-4">
              <Button
                type="submit"
                className="flex-1 h-12 rounded-2xl bg-secondary text-secondary-foreground shadow-[0_20px_60px_-40px_hsl(var(--secondary)/0.8)] hover:-translate-y-0.5"
                disabled={createFusion.isPending || updateFusion.isPending}
                data-testid="admin-fusion-save"
              >
                {(createFusion.isPending || updateFusion.isPending) ? t("admin.status.saving") : t("admin.save")}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-12 rounded-2xl px-6"
                onClick={() => setFusionDialogOpen(false)}
              >
                {t("admin.cancel")}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Video dialog */}
      <Dialog open={videoDialogOpen} onOpenChange={setVideoDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto custom-scrollbar border-white/10 bg-card/75 backdrop-blur-xl" data-testid="admin-video-dialog">
          <DialogHeader>
            <DialogTitle className="text-xl text-shadow">
              {editingVideoId ? t("admin.video.edit") : t("admin.video.create")}
            </DialogTitle>
          </DialogHeader>

          <form 
            onSubmit={videoForm.handleSubmit(onSubmitVideo, (errors) => {
              const firstError = Object.values(errors)[0]?.message;
              if (firstError) toast({ title: "Lỗi điền form", description: firstError as string, variant: "destructive" });
            })} 
            className="mt-4 space-y-4" 
            data-testid="admin-video-form"
          >
            <Field label={t("admin.fields.title")} error={videoForm.formState.errors.title?.message} testId="admin-video-title">
              <Input
                {...videoForm.register("title")}
                className="h-12 rounded-2xl border border-white/5 bg-card/35 focus:border-accent focus:ring-4 focus:ring-accent/10"
              />
            </Field>

            <FileUploadField
              label={t("admin.upload.image")}
              description={t("admin.upload.description")}
              value={videoForm.watch("thumbnailUrl")}
              onChange={(url) => videoForm.setValue("thumbnailUrl", url, { shouldValidate: true })}
            />
            {videoForm.formState.errors.thumbnailUrl && (
              <p className="text-xs text-destructive mt-1">{videoForm.formState.errors.thumbnailUrl.message}</p>
            )}

            <Field label={t("admin.fields.youtubeUrl")} error={videoForm.formState.errors.youtubeUrl?.message} testId="admin-video-youtube">
              <Input
                {...videoForm.register("youtubeUrl")}
                placeholder="https://www.youtube.com/watch?v=..."
                className="h-12 rounded-2xl border border-white/5 bg-card/35 focus:border-accent focus:ring-4 focus:ring-accent/10 transition-all duration-300"
              />
            </Field>

            <Field label={t("admin.fields.downloadUrl")} error={videoForm.formState.errors.downloadUrl?.message} testId="admin-video-download">
              <Input
                {...videoForm.register("downloadUrl")}
                placeholder="https://..."
                className="h-12 rounded-2xl border border-white/5 bg-card/35 focus:border-accent focus:ring-4 focus:ring-accent/10 transition-all duration-300"
              />
            </Field>

            <Field label={t("admin.fields.description")} error={videoForm.formState.errors.description?.message} testId="admin-video-description">
              <Textarea
                {...videoForm.register("description")}
                className="min-h-28 rounded-2xl border border-white/5 bg-card/35 focus:border-accent focus:ring-4 focus:ring-accent/10"
                placeholder="Optional"
              />
            </Field>

            <div className="flex gap-3 pt-4">
              <Button
                type="submit"
                className="flex-1 h-12 rounded-2xl bg-accent text-accent-foreground shadow-[0_20px_60px_-40px_hsl(var(--accent)/0.8)] hover:-translate-y-0.5"
                disabled={createVideo.isPending || updateVideo.isPending}
                data-testid="admin-video-save"
              >
                {(createVideo.isPending || updateVideo.isPending) ? t("admin.status.saving") : t("admin.save")}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-12 rounded-2xl px-6"
                onClick={() => setVideoDialogOpen(false)}
              >
                {t("admin.cancel")}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirm deletion modals */}
      <ConfirmDialog
        open={!!deleteModId}
        onOpenChange={(open) => !open && setDeleteModId(null)}
        onConfirm={async () => {
          if (deleteModId) await deleteMod.mutateAsync(deleteModId);
          setDeleteModId(null);
        }}
        title={t("admin.delete.confirm")}
        description={t("admin.delete.message")}
        pending={deleteMod.isPending}
        data-testid="admin-mod-delete-confirm"
      />

      <ConfirmDialog
        open={!!deleteFusionId}
        onOpenChange={(open) => !open && setDeleteFusionId(null)}
        onConfirm={async () => {
          if (deleteFusionId) await deleteFusion.mutateAsync(deleteFusionId);
          setDeleteFusionId(null);
        }}
        title={t("admin.delete.confirm")}
        description={t("admin.delete.message")}
        pending={deleteFusion.isPending}
        data-testid="admin-fusion-delete-confirm"
      />

      <ConfirmDialog
        open={!!deleteVideoId}
        onOpenChange={(open) => !open && setDeleteVideoId(null)}
        onConfirm={async () => {
          if (deleteVideoId) await deleteVideo.mutateAsync(deleteVideoId);
          setDeleteVideoId(null);
        }}
        title={t("admin.delete.confirm")}
        description={t("admin.delete.message")}
        pending={deleteVideo.isPending}
        data-testid="admin-video-delete-confirm"
      />
    </div>
  );
}

function AdminResourceHeader({
  title,
  subtitle,
  onCreate,
  createTestId,
}: {
  title: string;
  subtitle: string;
  onCreate: () => void;
  createTestId?: string;
}) {
  const { t } = useLanguage();
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between p-4 rounded-3xl bg-white/5 border border-white/5 backdrop-blur-sm">
      <div>
        <h3 className="text-xl font-bold text-shadow">{title}</h3>
        <p className="text-sm text-muted-foreground/70">{subtitle}</p>
      </div>
      <Button onClick={onCreate} className="glow-green rounded-2xl px-6 h-11" data-testid={createTestId}>
        <Plus className="mr-2 h-5 w-5" /> {t("admin.mod.create")}
      </Button>
    </div>
  );
}

function Field({ label, error, children, testId }: { label: string; error?: string; children: React.ReactNode; testId?: string }) {
  return (
    <div className="space-y-2 group" data-testid={testId}>
      <label className="text-sm font-semibold text-muted-foreground/80 group-focus-within:text-primary transition-colors">{label}</label>
      {children}
      {error && <p className="text-xs text-destructive animate-in fade-in slide-in-from-top-1">{error}</p>}
    </div>
  );
}

function AdminModsTable({ items, loading, error, onRetry, onEdit, onDelete }: any) {
  if (loading) return <div className="h-40 animate-pulse bg-card/30 rounded-2xl" />;
  if (error) return <Button onClick={onRetry}>Retry</Button>;

  const onEditMod = (id: number) => onEdit(id);
  const onDeleteMod = (id: number) => onDelete(id);

  return (
    <div className="mt-4 overflow-hidden rounded-2xl border border-white/5 bg-card/20">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-white/5 bg-white/5">
            <th className="px-4 py-3 font-semibold">Mod</th>
            <th className="px-4 py-3 font-semibold">Version</th>
            <th className="px-4 py-3 font-semibold">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5">
          {items.map((m: any) => (
            <tr key={m.id} className="hover:bg-white/5 transition-colors">
              <td className="px-4 py-3 font-medium">{m.title}</td>
              <td className="px-4 py-3 text-muted-foreground">{m.version}</td>
              <td className="px-4 py-3">
                <div className="flex gap-2">
                  <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" onClick={() => onEditMod(m.id)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg text-destructive" onClick={() => onDeleteMod(m.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </td>
            </tr>
          ))}
          {items.length === 0 && (
            <tr>
              <td colSpan={3} className="px-4 py-8 text-center text-muted-foreground">No mods found.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function AdminFusionsTable({ items, loading, error, onRetry, onEdit, onDelete }: any) {
  if (loading) return <div className="h-40 animate-pulse bg-card/30 rounded-2xl" />;
  if (error) return <Button onClick={onRetry}>Retry</Button>;

  const onEditFusion = (id: number) => onEdit(id);
  const onDeleteFusion = (id: number) => onDelete(id);

  return (
    <div className="mt-4 overflow-hidden rounded-2xl border border-white/5 bg-card/20">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-white/5 bg-white/5">
            <th className="px-4 py-3 font-semibold">Name</th>
            <th className="px-4 py-3 font-semibold">Type</th>
            <th className="px-4 py-3 font-semibold">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5">
          {items.map((m: any) => (
            <tr key={m.id} className="hover:bg-white/5 transition-colors">
              <td className="px-4 py-3 font-medium">{m.name}</td>
              <td className="px-4 py-3">
                <Badge variant="outline" className={cn("rounded-lg", m.type === "Plant" ? "text-primary border-primary/20 bg-primary/5" : "text-accent border-accent/20 bg-accent/5")}>
                  {m.type}
                </Badge>
              </td>
              <td className="px-4 py-3">
                <div className="flex gap-2">
                  <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" onClick={() => onEditFusion(m.id)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg text-destructive" onClick={() => onDeleteFusion(m.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </td>
            </tr>
          ))}
          {items.length === 0 && (
            <tr>
              <td colSpan={3} className="px-4 py-8 text-center text-muted-foreground">No fusions found.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function AdminVideosTable({ items, loading, error, onRetry, onEdit, onDelete }: any) {
  if (loading) return <div className="h-40 animate-pulse bg-card/30 rounded-2xl" />;
  if (error) return <Button onClick={onRetry}>Retry</Button>;

  const onEditVideo = (id: number) => onEdit(id);
  const onDeleteVideo = (id: number) => onDelete(id);

  return (
    <div className="mt-4 overflow-hidden rounded-2xl border border-white/5 bg-card/20">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-white/5 bg-white/5">
            <th className="px-4 py-3 font-semibold">Title</th>
            <th className="px-4 py-3 font-semibold">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5">
          {items.map((m: any) => (
            <tr key={m.id} className="hover:bg-white/5 transition-colors">
              <td className="px-4 py-3 font-medium truncate max-w-[300px]">{m.title}</td>
              <td className="px-4 py-3">
                <div className="flex gap-2">
                  <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" onClick={() => onEditVideo(m.id)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg text-destructive" onClick={() => onDeleteVideo(m.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </td>
            </tr>
          ))}
          {items.length === 0 && (
            <tr>
              <td colSpan={2} className="px-4 py-8 text-center text-muted-foreground">No videos found.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function CategoryItemsManager({ cat, onEditCat, onDeleteCat }: { cat: any; onEditCat: (cat: any) => void; onDeleteCat: (id: number) => void }) {
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingItemId, setEditingItemId] = React.useState<number | null>(null);

  const form = useForm({
    defaultValues: { title: "", description: "", imageUrl: "", fileUrl: "" }
  });

  const { data: items, isLoading, refetch } = useQuery<any[]>({
    queryKey: ["/api/categories", cat.id, "items"],
    queryFn: async () => {
      const res = await fetch(`/api/categories/${cat.id}/items`);
      return res.json();
    }
  });

  const saveItem = useMutation({
    mutationFn: async (vals: any) => {
      if (editingItemId) {
        await apiRequest("PATCH", `/api/categories/${cat.id}/items/${editingItemId}`, vals);
      } else {
        await apiRequest("POST", `/api/categories/${cat.id}/items`, vals);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/categories", cat.id, "items"] });
      toast({ title: "Thành công", description: "Đã lưu." });
      setDialogOpen(false);
      setEditingItemId(null);
      form.reset();
    },
    onError: () => toast({ title: "Lỗi", description: "Không thể lưu.", variant: "destructive" })
  });

  const deleteItem = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/categories/${cat.id}/items/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/categories", cat.id, "items"] });
      toast({ title: "Đã xóa" });
    }
  });

  const openCreate = () => {
    setEditingItemId(null);
    form.reset({ title: "", description: "", imageUrl: "", fileUrl: "" });
    setDialogOpen(true);
  };

  const openEdit = (item: any) => {
    setEditingItemId(item.id);
    form.reset({ title: item.title, description: item.description || "", imageUrl: item.imageUrl || "", fileUrl: item.fileUrl || "" });
    setDialogOpen(true);
  };

  return (
    <div>
      <AdminResourceHeader
        title={cat.name}
        subtitle={`Quản lý nội dung của "${cat.name}".`}
        onCreate={openCreate}
        createTestId={`admin-create-item-${cat.id}`}
      />

      {isLoading ? (
        <div className="h-40 animate-pulse bg-card/30 rounded-2xl mt-4" />
      ) : (
        <div className="mt-4 overflow-hidden rounded-2xl border border-white/5 bg-card/20">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/5 bg-white/5">
                <th className="px-4 py-3 font-semibold">Tiêu đề</th>
                <th className="px-4 py-3 font-semibold">Mô tả</th>
                <th className="px-4 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {(items ?? []).map((item: any) => (
                <tr key={item.id} className="hover:bg-white/5 transition-colors">
                  <td className="px-4 py-3 font-medium truncate max-w-[200px]">
                    <div className="flex items-center gap-2">
                      {item.imageUrl && <img src={item.imageUrl} alt={item.title} className="h-8 w-8 rounded object-cover" />}
                      {item.title}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground truncate max-w-[250px]">{item.description || "—"}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" onClick={() => openEdit(item)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg text-destructive" onClick={() => deleteItem.mutate(item.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {(items ?? []).length === 0 && (
                <tr>
                  <td colSpan={3} className="px-4 py-8 text-center text-muted-foreground">Chưa có nội dung nào.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg border-white/10 bg-card/75 backdrop-blur-xl">
          <DialogHeader>
            <DialogTitle>{editingItemId ? "Sửa bài đăng" : `Thêm vào ${cat.name}`}</DialogTitle>
          </DialogHeader>
          <form onSubmit={form.handleSubmit((v) => saveItem.mutate(v))} className="space-y-4 mt-4">
            <div className="space-y-2">
              <Label>Tiêu đề</Label>
              <Input {...form.register("title")} placeholder="Tiêu đề bài..." className="bg-white/5 border-white/10" />
            </div>
            <div className="space-y-2">
              <Label>Mô tả</Label>
              <Textarea {...form.register("description")} placeholder="Mô tả..." className="bg-white/5 border-white/10 min-h-20" />
            </div>
            <FileUploadField
              label="Hình ảnh"
              value={form.watch("imageUrl")}
              onChange={(url) => form.setValue("imageUrl", url)}
            />
            <div className="space-y-2">
              <Label>Link tải xuống (tùy chọn)</Label>
              <Input {...form.register("fileUrl")} placeholder="https://..." className="bg-white/5 border-white/10" />
            </div>
            <div className="flex gap-3 pt-2">
              <Button type="submit" className="flex-1 glow-green" disabled={saveItem.isPending}>
                {editingItemId ? "Cập nhật" : "Tạo mới"}
              </Button>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Hủy</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AdminContributionsTable() {
  const { data: contributions, isLoading } = useQuery<any[]>({
    queryKey: ["/api/contributions"],
  });
  const [dateFilter, setDateFilter] = React.useState("");

  const filtered = React.useMemo(() => {
    if (!contributions) return [];
    if (!dateFilter) return contributions;
    return contributions.filter(c => {
      const d = new Date(c.createdAt);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      const ymd = `${y}-${m}-${day}`;
      return ymd === dateFilter;
    });
  }, [contributions, dateFilter]);

  if (isLoading) return <div className="h-40 animate-pulse bg-card/30 rounded-2xl mt-4" />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end">
        <div className="flex items-center gap-2">
          <Label htmlFor="date-filter" className="text-sm font-semibold text-muted-foreground whitespace-nowrap">Lọc theo ngày:</Label>
          <Input
            id="date-filter"
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="bg-white/5 border-white/10 w-auto rounded-xl h-10"
          />
          {dateFilter && (
            <Button variant="ghost" size="icon" onClick={() => setDateFilter("")} className="h-10 w-10 text-muted-foreground hover:text-foreground">
              <XCircle className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
      <div className="overflow-hidden rounded-2xl border border-white/5 bg-card/20">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-white/5 bg-white/5">
              <th className="px-4 py-3 font-semibold">Ngày ghi nhận</th>
              <th className="px-4 py-3 font-semibold">Thông tin báo cáo / Đóng góp</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {filtered.map((c: any) => (
              <tr key={c.id} className="hover:bg-white/5 transition-colors">
                <td className="px-4 py-3 text-muted-foreground whitespace-nowrap align-top w-40">
                  {new Date(c.createdAt).toLocaleDateString("vi-VN", {
                    year: 'numeric', month: 'long', day: 'numeric',
                    hour: '2-digit', minute: '2-digit'
                  })}
                </td>
                <td className="px-4 py-3 align-top">
                  <div className="font-semibold text-[15px] text-foreground/90">{c.title}</div>
                  <div className="text-[10px] font-bold text-primary tracking-widest uppercase mb-1">{c.type}</div>
                  <div className="text-sm text-foreground/80 mt-2 bg-black/20 p-3 rounded-lg leading-relaxed">{c.content}</div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={2} className="px-4 py-12 text-center text-muted-foreground">
                  {dateFilter ? "Không có đóng góp nào trong ngày này." : "Ch??đa có đãng g??─p hoặc báo c??đo nào."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Auto Bot Panel ──────────────────────────────ố?─?để????─?để????─?để????─?để????─?để????─?để????─?để????─?để????─?để????─?để????─?để????─?để????─?để????─?để????ố???
interface WatchedGroupUI {
  link: string;
  usernames: string[];
}

function AutoBotPanel() {
  const { toast } = useToast();

  const { data: botConfig, isLoading: configLoading } = useQuery<any>({
    queryKey: ["/api/bot/config"],
  });

  const [geminiKey, setGeminiKey] = React.useState("");
  const [openaiKey, setOpenaiKey] = React.useState("");
  const [aiModel, setAiModel] = React.useState("");
  const [showGeminiKey, setShowGeminiKey] = React.useState(false);
  const [showOpenaiKey, setShowOpenaiKey] = React.useState(false);
  const [tgApiId, setTgApiId] = React.useState("");
  const [tgApiHash, setTgApiHash] = React.useState("");
  const [showApiHash, setShowApiHash] = React.useState(false);
  const [videoScrapeUrl, setVideoScrapeUrl] = React.useState("");
  const [videoScrapeUrl2, setVideoScrapeUrl2] = React.useState("");

  const verifySource = useMutation({
    mutationFn: async (url: string) => {
      const res = await apiRequest("POST", "/api/bot/verify-source", { url });
      return res.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Kênh hợp lệ",
        description: `Tìm thấy ${data.videos.length} video. Ví dụ: ${data.videos[0]?.title || "Khớp thành công"}`,
      });
    },
    onError: (err: any) => {
      toast({ title: "Lỗi kiểm tra kênh", description: err.message, variant: "destructive" });
    }
  });

  // Google Drive state
  const [driveJson, setDriveJson] = React.useState("");
  const [showDriveJson, setShowDriveJson] = React.useState(false);

  const { data: driveStatus, isLoading: driveLoading } = useQuery<any>({
    queryKey: ["/api/drive/status"],
    refetchInterval: 15000,
  });

  // Telegram auth
  const [phone, setPhone] = React.useState("");
  const [code, setCode] = React.useState("");
  const [tg2fa, setTg2fa] = React.useState("");
  const [codeSent, setCodeSent] = React.useState(false);
  const [needs2FA, setNeeds2FA] = React.useState(false);

  // Multi-group listener
  const [groups, setGroups] = React.useState<WatchedGroupUI[]>([{ link: "", usernames: [] }]);

  // Tasks
  const { data: tasks, isLoading: tasksLoading } = useQuery<any[]>({
    queryKey: ["/api/bot/tasks"],
    refetchInterval: 5000,
  });
  const [taskSearch, setTaskSearch] = React.useState("");
  const [taskDateFilter, setTaskDateFilter] = React.useState("");

  // Sync config from server config (only once)
  const configSynced = React.useRef(false);
  React.useEffect(() => {
    if (botConfig) {
      if (botConfig.sourceGroups && botConfig.sourceGroups.length > 0 && !configSynced.current) {
        setGroups(botConfig.sourceGroups);
        configSynced.current = true;
      }
      if (botConfig.aiModel && !aiModel) {
        setAiModel(botConfig.aiModel);
      }
      if (botConfig.videoScrapeUrl && !videoScrapeUrl) {
        setVideoScrapeUrl(botConfig.videoScrapeUrl);
      }
      if (botConfig.videoScrapeUrl2 && !videoScrapeUrl2) {
        setVideoScrapeUrl2(botConfig.videoScrapeUrl2);
      }
    }
  }, [botConfig]);

  // ─── Group management helpers ──────────────────ể????ố???
  const addGroup = () => {
    setGroups(prev => [...prev, { link: "", usernames: [] }]);
  };

  const removeGroup = (index: number) => {
    setGroups(prev => prev.filter((_, i) => i !== index));
  };

  const updateGroupLink = (index: number, link: string) => {
    setGroups(prev => prev.map((g, i) => i === index ? { ...g, link } : g));
  };

  const addUsername = (groupIndex: number) => {
    setGroups(prev => prev.map((g, i) =>
      i === groupIndex ? { ...g, usernames: [...g.usernames, ""] } : g
    ));
  };

  const removeUsername = (groupIndex: number, usernameIndex: number) => {
    setGroups(prev => prev.map((g, i) =>
      i === groupIndex ? { ...g, usernames: g.usernames.filter((_, ui) => ui !== usernameIndex) } : g
    ));
  };

  const updateUsername = (groupIndex: number, usernameIndex: number, value: string) => {
    setGroups(prev => prev.map((g, i) =>
      i === groupIndex ? {
        ...g,
        usernames: g.usernames.map((u, ui) => ui === usernameIndex ? value : u)
      } : g
    ));
  };

  // ─── Mutations ──────────────ố???
  const saveConfig = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/bot/config", {
        aiModel: aiModel || undefined,
        geminiApiKey: geminiKey || undefined,
        openaiApiKey: openaiKey || undefined,
        telegramApiId: tgApiId ? parseInt(tgApiId) : undefined,
        telegramApiHash: tgApiHash || undefined,
        googleDriveCredentials: driveJson || undefined,
        videoScrapeUrl: videoScrapeUrl || undefined,
        videoScrapeUrl2: videoScrapeUrl2 || undefined,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/bot/config"] });
      queryClient.invalidateQueries({ queryKey: ["/api/drive/status"] });
      toast({ title: "Đã lưu", description: "Cấu hình API và Drive đã được cập nhật." });
      setGeminiKey(""); setOpenaiKey(""); setTgApiId(""); setTgApiHash(""); setDriveJson("");
    },
    onError: (e: any) => toast({ title: "Lỗi", description: e.message, variant: "destructive" }),
  });

  const verifyGemini = useMutation({
    mutationFn: async (key: string) => {
      const res = await apiRequest("POST", "/api/bot/verify-gemini", { apiKey: key });
      return res.json();
    },
    onSuccess: (data) => {
      if (data.model) {
        setAiModel(data.model);
        toast({ title: "Nhận diện Model", description: `Đã tự động chọn model: ${data.model}`, variant: "default" });
      }
    },
    onError: (e: any) => toast({ title: "Lỗi API Gemini", description: e.message, variant: "destructive" }),
  });

  const sendCode = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/bot/telegram/send-code", { phoneNumber: phone });
    },
    onSuccess: () => { setCodeSent(true); toast({ title: "Đã gửi m??─ xđc nhận!" }); },
    onError: (e: any) => toast({ title: "Lỗi", description: e.message, variant: "destructive" }),
  });

  const loginTg = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/bot/telegram/login", {
        phoneNumber: phone, code, password: tg2fa || undefined,
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/bot/config"] });
      setCodeSent(false); setCode(""); setTg2fa(""); setNeeds2FA(false);
      toast({ title: "Đăng nhập Telegram thành công! ✅" });
    },
    onError: (e: any) => {
      if (e.message === "2FA_REQUIRED") { setNeeds2FA(true); return; }
      toast({ title: "Lỗi", description: e.message, variant: "destructive" });
    },
  });

  const disconnectTg = useMutation({
    mutationFn: async () => { await apiRequest("POST", "/api/bot/telegram/disconnect"); },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/bot/config"] });
      // Reset ALL local state
      setPhone(""); setCode(""); setTg2fa("");
      setCodeSent(false); setNeeds2FA(false);
      setGroups([{ link: "", usernames: [] }]);
      configSynced.current = false;
      toast({ title: "Đã ngắt kết nối Telegram" });
    },
  });

  const toggleListen = useMutation({
    mutationFn: async (action: "start" | "stop") => {
      await apiRequest("POST", "/api/bot/telegram/listen", {
        groups: groups.filter(g => g.link.trim()),
        action,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/bot/config"] });
      toast({ title: "Đã cập nhật trạng thái lắng nghe" });
    },
    onError: (e: any) => toast({ title: "Lỗi", description: e.message, variant: "destructive" }),
  });

  const retryTask = useMutation({
    mutationFn: async (id: number) => { await apiRequest("POST", `/api/bot/tasks/${id}/retry`); },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/bot/tasks"] });
      toast({ title: "Đã gửi lại yêu cầu xử lý" });
    },
  });

  const deleteTask = useMutation({
    mutationFn: async (id: number) => { await apiRequest("DELETE", `/api/bot/tasks/${id}`); },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/bot/tasks"] });
      toast({ title: "Đã xóa task" });
    },
  });

  const filteredTasks = React.useMemo(() => {
    if (!tasks) return [];
    let result = tasks;
    if (taskSearch) {
      const q = taskSearch.toLowerCase();
      result = result.filter(t => t.filename?.toLowerCase().includes(q) || t.sourceGroup?.toLowerCase().includes(q));
    }
    if (taskDateFilter) {
      result = result.filter(t => t.createdAt?.substring(0, 10) === taskDateFilter);
    }
    return result;
  }, [tasks, taskSearch, taskDateFilter]);

  const statusBadge = (status: string) => {
    const map: Record<string, { color: string; label: string }> = {
      pending: { color: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30", label: "⏳ Chờ" },
      downloading: { color: "bg-blue-500/20 text-blue-400 border-blue-500/30", label: "⬇️ Tải" },
      parsing: { color: "bg-purple-500/20 text-purple-400 border-purple-500/30", label: "🧠 AI" },
      publishing: { color: "bg-cyan-500/20 text-cyan-400 border-cyan-500/30", label: "📤 Đăng" },
      done: { color: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30", label: "✅ Xong" },
      error: { color: "bg-red-500/20 text-red-400 border-red-500/30", label: "❌ Lỗi" },
    };
    const s = map[status] || map.pending;
    return <Badge className={cn("text-xs border", s.color)}>{s.label}</Badge>;
  };

  const isConnected = botConfig?.status?.connected;
  const isListening = botConfig?.status?.listening;
  const hasValidGroups = groups.some(g => g.link.trim());

  return (
    <div className="space-y-6">
      {/* Section 1: API Configuration */}
      <div className="p-6 bg-card rounded-2xl border border-white/10 shadow-xl space-y-5">
        <div>
          <h3 className="text-lg font-bold flex items-center gap-2 mb-1">
            <Key className="h-5 w-5 text-emerald-400" /> Cấu hình API
          </h3>
          <p className="text-sm text-muted-foreground">
            Nhập API Key của Gemini và Telegram để kích hoạt tính năng tự động.
          </p>
        </div>

        {botConfig && (
          <div className="flex flex-wrap gap-2 text-xs mb-2">
            <Badge variant="outline" className="border-blue-500/40 text-blue-400">
              Model: {botConfig.aiModel || "gemini-1.5-flash"}
            </Badge>
            <Badge variant="outline" className={botConfig.geminiApiKey ? "border-emerald-500/40 text-emerald-400" : "border-red-500/40 text-red-400"}>
              Gemini: {botConfig.geminiApiKey || "Chưa cấu hình"}
            </Badge>
            <Badge variant="outline" className={botConfig.openaiApiKey ? "border-emerald-500/40 text-emerald-400" : "border-red-500/40 text-red-400"}>
              OpenAI: {botConfig.openaiApiKey || "Chưa cấu hình"}
            </Badge>
            <Badge variant="outline" className={botConfig.telegramApiId ? "border-emerald-500/40 text-emerald-400" : "border-red-500/40 text-red-400"}>
              Telegram ID: {botConfig.telegramApiId || "Chưa cấu hình"}
            </Badge>
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1">
            <Label className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">AI Model</Label>
            <Input value={aiModel} onChange={e => setAiModel(e.target.value)} placeholder="Tự động nhận diện..." className="bg-white/5 border-white/10 h-11 rounded-xl" />
          </div>
          <div className="space-y-1 lg:col-span-2">
            <Label className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">Gemini API Key</Label>
            <div className="relative">
              <Input
                value={geminiKey}
                onChange={e => setGeminiKey(e.target.value)}
                onBlur={() => { if (geminiKey.trim()) verifyGemini.mutate(geminiKey); }}
                type={showGeminiKey ? "text" : "password"}
                placeholder="AIza... (Nhập vào sẽ tự nhận diện Model)"
                className="bg-white/5 border-white/10 h-11 rounded-xl pr-10"
              />
              <button type="button" onClick={() => setShowGeminiKey(!showGeminiKey)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                {showGeminiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {verifyGemini.isPending && <p className="text-xs text-blue-400 mt-1">Đang kiểm tra API Key...</p>}
          </div>
          <div className="space-y-1 lg:col-span-2">
            <Label className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">OpenAI API Key</Label>
            <div className="relative">
              <Input value={openaiKey} onChange={e => setOpenaiKey(e.target.value)} type={showOpenaiKey ? "text" : "password"} placeholder="sk-..." className="bg-white/5 border-white/10 h-11 rounded-xl pr-10" />
              <button type="button" onClick={() => setShowOpenaiKey(!showOpenaiKey)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                {showOpenaiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div className="space-y-1 lg:col-span-2">
            <Label className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">Telegram API ID</Label>
            <Input value={tgApiId} onChange={e => setTgApiId(e.target.value)} placeholder="12345678" className="bg-white/5 border-white/10 h-11 rounded-xl" />
          </div>
          <div className="space-y-1 lg:col-span-3">
            <Label className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">Telegram API Hash</Label>
            <div className="relative">
              <Input value={tgApiHash} onChange={e => setTgApiHash(e.target.value)} type={showApiHash ? "text" : "password"} placeholder="abc123def..." className="bg-white/5 border-white/10 h-11 rounded-xl pr-10" />
              <button type="button" onClick={() => setShowApiHash(!showApiHash)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                {showApiHash ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div className="space-y-1 lg:col-span-5">
            <Label className="text-xs font-semibold tracking-widest text-muted-foreground uppercase flex justify-between items-end">
              <span>Link Website chứa Video Phân tích (Youtube/Bilibili)</span>
            </Label>
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <Input value={videoScrapeUrl} onChange={e => setVideoScrapeUrl(e.target.value)} placeholder="VD: https://www.youtube.com/@KenhCuaChuMod" className="bg-white/5 border-white/10 h-11 rounded-xl flex-1" />
                <Button
                  type="button"
                  variant="secondary"
                  className="h-11 rounded-xl whitespace-nowrap"
                  onClick={() => verifySource.mutate(videoScrapeUrl)}
                  disabled={!videoScrapeUrl || verifySource.isPending}
                >
                  {verifySource.isPending ? <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> : <Link2 className="h-4 w-4 mr-2" />}
                  Kiểm tra kênh
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <Input value={videoScrapeUrl2} onChange={e => setVideoScrapeUrl2(e.target.value)} placeholder="Link bổ sung (tùy chọn)" className="bg-white/5 border-white/10 h-11 rounded-xl flex-1" />
                <Button
                  type="button"
                  variant="secondary"
                  className="h-11 rounded-xl whitespace-nowrap"
                  onClick={() => verifySource.mutate(videoScrapeUrl2)}
                  disabled={!videoScrapeUrl2 || verifySource.isPending}
                >
                  {verifySource.isPending ? <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> : <Link2 className="h-4 w-4 mr-2" />}
                  Kiểm tra kênh
                </Button>
              </div>
            </div>
            <p className="text-xs text-muted-foreground mt-1">Hệ thống sẽ dùng yt-dlp để lấy các video mới nhất trên kênh này (nếu có).</p>
          </div>
        </div>
        <div className="flex justify-end">
          <Button className="glow-green rounded-xl gap-2" disabled={(!geminiKey && !openaiKey && !aiModel && !tgApiId && !tgApiHash && !driveJson) || saveConfig.isPending} onClick={() => saveConfig.mutate()}>
            <Settings2 className="h-4 w-4" /> Lưu API Keys
          </Button>
        </div>
      </div>

      {/* Section 1.5: Google Drive Storage */}
      <div className="p-6 bg-card rounded-2xl border border-white/10 shadow-xl space-y-5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 className="text-lg font-bold flex items-center gap-2 mb-1">
              <Cloud className="h-5 w-5 text-emerald-400" /> Lưu trữ Google Drive
            </h3>
            <p className="text-sm text-muted-foreground">
              Cấu hình Google Service Account để tự động lưu trữ và quản lý vòng đời file mod.
            </p>
          </div>
          <Badge className={cn("text-sm px-3 py-1", driveStatus?.ready ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30" : "bg-red-500/20 text-red-400 border border-red-500/30")}>
            {driveStatus?.ready ? <><Wifi className="h-3.5 w-3.5 mr-1.5" /> Đã kết nối Drive</> : <><WifiOff className="h-3.5 w-3.5 mr-1.5" /> Chưa cấu hình</>}
          </Badge>
        </div>

        {botConfig && (
          <div className="flex flex-wrap gap-2 text-xs mb-2">
            <Badge variant="outline" className={botConfig.googleDriveCredentials ? "border-emerald-500/40 text-emerald-400" : "border-red-500/40 text-red-400"}>
              Service Account Key: {botConfig.googleDriveCredentials ? "Đã cấu hình" : "Chưa cấu hình"}
            </Badge>
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-1">
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">Google Service Account Credentials JSON</Label>
              <button type="button" onClick={() => setShowDriveJson(!showDriveJson)} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1">
                {showDriveJson ? <><EyeOff className="h-3.5 w-3.5" /> Ẩn Key</> : <><Eye className="h-3.5 w-3.5" /> Hiện Key</>}
              </button>
            </div>
            <Textarea
              value={driveJson}
              onChange={e => setDriveJson(e.target.value)}
              rows={4}
              placeholder='{ "type": "service_account", "project_id": "...", "private_key": "..." }'
              className={cn(
                "bg-white/5 border-white/10 rounded-xl font-mono text-xs leading-relaxed transition-all",
                !showDriveJson && driveJson && "filter blur-sm select-none"
              )}
            />
          </div>
        </div>

        {driveStatus?.ready && driveStatus?.storage && (() => {
          const used = driveStatus.storage.usedBytes ? Number(driveStatus.storage.usedBytes) : 0;
          const limit = driveStatus.storage.limitBytes ? Number(driveStatus.storage.limitBytes) : 15 * 1024 * 1024 * 1024; // fallback 15GB
          const usedGB = (used / (1024 * 1024 * 1024)).toFixed(2);
          const limitGB = (limit / (1024 * 1024 * 1024)).toFixed(2);
          const percent = Math.min(100, Math.max(0, (used / limit) * 100));

          return (
            <div className="p-4 bg-white/[0.02] border border-white/5 rounded-xl space-y-3">
              <div className="flex items-center justify-between text-sm flex-wrap gap-2">
                <span className="font-semibold text-muted-foreground flex items-center gap-1.5">
                  <Cloud className="h-4 w-4 text-emerald-400" /> Dung lượng lưu trữ (Google Drive miễn phí)
                </span>
                <span className="font-mono text-foreground font-semibold">{usedGB} GB / {limitGB} GB ({percent.toFixed(1)}%)</span>
              </div>
              <div className="w-full bg-white/5 rounded-full h-2.5 overflow-hidden border border-white/5">
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-500",
                    percent > 90 ? "bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.5)]" :
                      percent > 70 ? "bg-yellow-500 shadow-[0_0_8px_rgba(234,179,8,0.5)]" :
                        "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]"
                  )}
                  style={{ width: `${percent}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
                <span>Trạng thái: Dung lượng đang được tối ưu hóa bằng cơ chế Tự động xóa sau 30 ngày.</span>
              </div>
            </div>
          );
        })()}

        <div className="flex justify-end">
          <Button className="glow-green rounded-xl gap-2" disabled={!driveJson.trim() || saveConfig.isPending} onClick={() => saveConfig.mutate()}>
            <Settings2 className="h-4 w-4" /> Lưu cấu hình Drive
          </Button>
        </div>
      </div>

      {/* Section 2: Telegram Login */}
      <div className="p-6 bg-card rounded-2xl border border-white/10 shadow-xl space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold flex items-center gap-2 mb-1">
              <Send className="h-5 w-5 text-blue-400" /> Liên kết Telegram
            </h3>
            <p className="text-sm text-muted-foreground">Đăng nhập tài khoản Telegram để lắng nghe tin nhắn từ nh??─m.</p>
          </div>
          <Badge className={cn("text-sm px-3 py-1", isConnected ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30" : "bg-red-500/20 text-red-400 border border-red-500/30")}>
            {isConnected ? <><Wifi className="h-3.5 w-3.5 mr-1.5" /> Đã kết nối</> : <><WifiOff className="h-3.5 w-3.5 mr-1.5" /> Ch??đa kết nối</>}
          </Badge>
        </div>

        {!isConnected ? (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">Số điện thoại</Label>
                <Input value={phone} onChange={e => setPhone(e.target.value)} placeholder="+84912345678" className="bg-white/5 border-white/10 h-11 rounded-xl" />
              </div>
              {codeSent && (
                <div className="space-y-1">
                  <Label className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">Mã xác nhận</Label>
                  <Input value={code} onChange={e => setCode(e.target.value)} placeholder="12345" className="bg-white/5 border-white/10 h-11 rounded-xl" />
                </div>
              )}
            </div>
            {needs2FA && (
              <div className="space-y-1 max-w-sm">
                <Label className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">Mật khẩu 2FA Telegram</Label>
                <Input value={tg2fa} onChange={e => setTg2fa(e.target.value)} type="password" placeholder="Mật khẩu 2 lớp..." className="bg-white/5 border-white/10 h-11 rounded-xl" />
              </div>
            )}
            <div className="flex gap-3">
              {!codeSent ? (
                <Button className="rounded-xl gap-2 bg-blue-600 hover:bg-blue-700" disabled={!phone.trim() || sendCode.isPending} onClick={() => sendCode.mutate()}>
                  <Send className="h-4 w-4" /> Gửi mã xác nhận
                </Button>
              ) : (
                <Button className="glow-green rounded-xl gap-2" disabled={!code.trim() || loginTg.isPending} onClick={() => loginTg.mutate()}>
                  <LogIn className="h-4 w-4" /> Đăng nhập
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Multi-Group List */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">Danh sách nhó?─m theo d??đi</Label>
                <Button variant="outline" size="sm" className="rounded-lg gap-1 h-8 text-xs" onClick={addGroup}>
                  <Plus className="h-3.5 w-3.5" /> Thêm nhóm
                </Button>
              </div>

              <div className="space-y-3">
                {groups.map((group, gi) => (
                  <div key={gi} className="p-4 rounded-xl border border-white/10 bg-white/[0.02] space-y-3">
                    <div className="flex items-center gap-2">
                      <div className="flex-1">
                        <Input
                          value={group.link}
                          onChange={e => updateGroupLink(gi, e.target.value)}
                          placeholder="t.me/pvz_fusion_group"
                          className="bg-white/5 border-white/10 h-10 rounded-lg font-mono text-sm"
                        />
                      </div>
                      {groups.length > 1 && (
                        <Button variant="ghost" size="icon" className="h-10 w-10 text-red-400 hover:bg-red-500/10 shrink-0" onClick={() => removeGroup(gi)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>

                    {/* Username filters */}
                    <div className="pl-4 border-l-2 border-white/10 space-y-2">
                      {group.usernames.map((uname, ui) => (
                        <div key={ui} className="flex items-center gap-2">
                          <span className="text-muted-foreground text-xs">@</span>
                          <Input
                            value={uname}
                            onChange={e => updateUsername(gi, ui, e.target.value)}
                            placeholder="username"
                            className="bg-white/5 border-white/10 h-8 rounded-lg text-sm flex-1 max-w-[200px]"
                          />
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-red-400" onClick={() => removeUsername(gi, ui)}>
                            <XCircle className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => addUsername(gi)}
                        className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-emerald-400 transition-colors py-1"
                      >
                        <Plus className="h-3.5 w-3.5" /> Lọc theo @username
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex flex-wrap gap-2">
              {!isListening ? (
                <Button className="rounded-xl gap-2 bg-emerald-600 hover:bg-emerald-700" disabled={!hasValidGroups || toggleListen.isPending} onClick={() => toggleListen.mutate("start")}>
                  <Zap className="h-4 w-4" /> Connect
                </Button>
              ) : (
                <Button variant="destructive" className="rounded-xl gap-2" onClick={() => toggleListen.mutate("stop")}>
                  <WifiOff className="h-4 w-4" /> Disconnect
                </Button>
              )}
              <Button variant="outline" className="rounded-xl gap-2" onClick={() => disconnectTg.mutate()}>
                Đăng xuất
              </Button>
            </div>

            {isListening && (
              <div className="flex items-center gap-2 text-sm text-emerald-400 animate-pulse">
                <Wifi className="h-4 w-4" /> Đang kết nối {groups.filter(g => g.link.trim()).length} nhóm...
              </div>
            )}
          </div>
        )}
      </div>

      {/* Section 3: Auto Tasks Table */}
      <div className="p-6 bg-card rounded-2xl border border-white/10 shadow-xl space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h3 className="text-lg font-bold flex items-center gap-2 mb-1">
              <Zap className="h-5 w-5 text-yellow-400" /> Lịch sử Tự động
            </h3>
            <p className="text-sm text-muted-foreground">Các file đã quét và tự động đăng bài từ Telegram.</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input value={taskSearch} onChange={e => setTaskSearch(e.target.value)} placeholder="Tìm kiếm..." className="bg-white/5 border-white/10 h-10 rounded-xl pl-9 w-48" />
            </div>
            <Input type="date" value={taskDateFilter} onChange={e => setTaskDateFilter(e.target.value)} className="bg-white/5 border-white/10 h-10 rounded-xl w-auto" />
            {taskDateFilter && (
              <Button variant="ghost" size="icon" onClick={() => setTaskDateFilter("")} className="h-10 w-10">
                <XCircle className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-card/60 border-b border-white/10">
              <tr>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground">File</th>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground">Trạng thái</th>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground hidden md:table-cell">Loại</th>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground hidden md:table-cell">Thời gian</th>
                <th className="text-right px-4 py-3 font-semibold text-muted-foreground">Hành động</th>
              </tr>
            </thead>
            <tbody>
              {filteredTasks.length === 0 && (
                <tr><td colSpan={5} className="text-center py-12 text-muted-foreground">
                  {tasksLoading ? "Đang tải..." : "Chưa có task nào. Đăng nhập Telegram và Connect để tự động quét."}
                </td></tr>
              )}
              {filteredTasks.map((t: any) => (
                <tr key={t.id} className="border-b border-white/5 last:border-0 hover:bg-white/5 transition-colors">
                  <td className="px-4 py-3">
                    <div className="font-medium truncate max-w-[200px]">{t.filename}</div>
                    {t.fileSize && <div className="text-xs text-muted-foreground">{(t.fileSize / 1024 / 1024).toFixed(1)} MB</div>}
                  </td>
                  <td className="px-4 py-3">
                    {statusBadge(t.status)}
                    {t.errorMessage && (
                      <div className="text-xs text-red-400 mt-1 flex items-center gap-1 max-w-[200px] truncate" title={t.errorMessage}>
                        <AlertTriangle className="h-3 w-3 shrink-0" /> {t.errorMessage}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell">
                    {t.resultType ? <Badge variant="outline" className="text-xs">{t.resultType}</Badge> : <span className="text-muted-foreground">—</span>}
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell text-muted-foreground text-xs">
                    {t.createdAt ? new Date(t.createdAt).toLocaleString("vi-VN") : "—"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10" onClick={() => deleteTask.mutate(t.id)} title="Xóa">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 4: AI Workflow Logs */}
      <AdminBotLogs />
    </div>
  );
}

function AdminBotLogs() {
  const { data: logs, isLoading } = useQuery<any[]>({
    queryKey: ["/api/bot/logs"],
    queryFn: async () => {
      const res = await fetch("/api/bot/logs", { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    refetchInterval: 3000,
    staleTime: 0,
    placeholderData: (prev) => prev, // keep previous data while refetching — prevents flicker
  });

  const [expandedLogId, setExpandedLogId] = React.useState<number | null>(null);

  if (isLoading && !logs) return <div className="h-40 animate-pulse bg-card/30 rounded-2xl" />;

  return (
    <div className="p-6 bg-card rounded-2xl border border-white/10 shadow-xl space-y-4">
      <div>
        <h3 className="text-lg font-bold flex items-center gap-2 mb-1">
          <Terminal className="h-5 w-5 text-blue-400" /> Console: Quy trình hoạt động của AI
        </h3>
        <p className="text-sm text-muted-foreground">Theo dõi trực tiếp (real-time) quá trình AI xử lý tin nhắn Telegram.</p>
      </div>

      <div className="bg-[#0D1117] border border-white/10 rounded-xl overflow-hidden text-sm font-mono flex flex-col h-[400px]">
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {!logs || logs.length === 0 ? (
            <div className="text-muted-foreground text-center py-8">Chưa có hoạt động nào. Gửi ảnh lên nhóm Telegram để xem chi tiết AI xử lý...</div>
          ) : (
            logs.map(log => (
              <div key={log.id} className="border-b border-white/5 pb-2 last:border-0 last:pb-0">
                <div className="flex items-start gap-3">
                  <div className="text-muted-foreground shrink-0 mt-0.5 text-xs w-20">
                    {new Date(log.timestamp).toLocaleTimeString("vi-VN")}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center flex-wrap gap-2">
                      {log.type === "info" && <span className="text-blue-400 shrink-0">ℹ️ [INFO]</span>}
                      {log.type === "success" && <span className="text-emerald-400 shrink-0">✅ [SUCCESS]</span>}
                      {log.type === "error" && <span className="text-red-400 shrink-0">❌ [ERROR]</span>}
                      {log.type === "warning" && <span className="text-yellow-400 shrink-0">⚠️ [WARN]</span>}

                      <span className="text-foreground/90 break-words">{log.message}</span>

                      {log.taskId && (
                        <span className="text-muted-foreground text-xs shrink-0">#Task{log.taskId}</span>
                      )}
                    </div>

                    {log.details && (
                      <div className="mt-2">
                        <button
                          onClick={() => setExpandedLogId(expandedLogId === log.id ? null : log.id)}
                          className="text-xs text-emerald-400/80 hover:text-emerald-400 flex items-center gap-1"
                        >
                          {expandedLogId === log.id ? "Ẩn chi tiết" : "Xem kết quả phân tích AI"}
                        </button>
                        {expandedLogId === log.id && (() => {
                          try {
                            const parsed = JSON.parse(log.details);
                            if (typeof parsed === "object" && parsed !== null) {
                              const formatKey = (k: string) => {
                                const map: Record<string, string> = { title: "Tên Mod", version: "Phiên bản", type: "Loại", fusionType: "Loại Fusion", description: "Mô tả", recipe: "Công thức", ability: "Công dụng", changelog: "Cập nhật", author: "Tác giả" };
                                return map[k] || k.replace(/([A-Z])/g, ' $1').trim().replace(/^./, str => str.toUpperCase());
                              };
                              return (
                                <div className="mt-2 p-3 bg-black/40 rounded-lg text-xs space-y-1.5 border border-emerald-500/10">
                                  {Object.entries(parsed).map(([k, v]) => {
                                    if (v === "" || v === null || v === undefined) return null;
                                    return (
                                      <div key={k} className="flex flex-col sm:flex-row sm:gap-2">
                                        <span className="font-semibold text-emerald-400 sm:min-w-[100px] shrink-0">{formatKey(k)}:</span>
                                        <span className="text-emerald-100/90 whitespace-pre-wrap">{typeof v === 'object' ? JSON.stringify(v) : String(v)}</span>
                                      </div>
                                    );
                                  })}
                                </div>
                              );
                            }
                          } catch (e) { }
                          return (
                            <pre className="mt-2 p-3 bg-black/40 rounded-lg overflow-x-auto text-xs text-emerald-300">
                              {log.details}
                            </pre>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Channel Monitor Panel ──────────────────────────────────────────
function ChannelMonitorPanel() {
  const { toast } = useToast();
  
  const { data: config, isLoading: configLoading } = useQuery<any>({
    queryKey: ["/api/channel-monitor/config"],
  });

  const [enabled, setEnabled] = React.useState(false);
  const [urls, setUrls] = React.useState<string[]>([]);
  const configSynced = React.useRef(false);

  React.useEffect(() => {
    if (config && !configSynced.current) {
      setEnabled(config.enabled || false);
      if (Array.isArray(config.channelUrls)) {
        setUrls(config.channelUrls.length > 0 ? config.channelUrls : [""]);
      } else {
        setUrls([""]);
      }
      configSynced.current = true;
    }
  }, [config]);

  const addUrl = () => setUrls(prev => [...prev, ""]);
  const removeUrl = (index: number) => setUrls(prev => prev.filter((_, i) => i !== index));
  const updateUrl = (index: number, val: string) => setUrls(prev => prev.map((u, i) => i === index ? val : u));

  const saveConfig = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/channel-monitor/config", {
        enabled,
        channelUrls: urls.filter(u => u.trim() !== "")
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/channel-monitor/config"] });
      toast({ title: "Đã lưu cấu hình", description: "Cập nhật danh sách kênh thành công." });
    },
    onError: (e: any) => toast({ title: "Lỗi", description: e.message, variant: "destructive" }),
  });

  const runNow = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/channel-monitor/run-now");
    },
    onSuccess: () => {
      toast({ title: "Đã gửi lệnh", description: "Hệ thống đang bắt đầu kiểm tra kênh..." });
    },
    onError: (e: any) => toast({ title: "Lỗi", description: e.message, variant: "destructive" }),
  });

  const [analyzingIndex, setAnalyzingIndex] = React.useState<number | null>(null);

  const analyzeLatest = async (url: string, index: number) => {
    if (!url.trim()) {
      toast({ title: "Lỗi", description: "Link kênh trống!", variant: "destructive" });
      return;
    }
    setAnalyzingIndex(index);
    try {
      await apiRequest("POST", "/api/channel-monitor/analyze-latest", { channelUrl: url });
      toast({ title: "Đã gửi lệnh", description: "AI đang phân tích video mới nhất của kênh... Xem Console phía dưới!" });
    } catch (e: any) {
      toast({ title: "Lỗi", description: e.message, variant: "destructive" });
    } finally {
      setAnalyzingIndex(null);
    }
  };

  const [specificVideoUrl, setSpecificVideoUrl] = React.useState("");
  const [analyzingSpecific, setAnalyzingSpecific] = React.useState(false);

  const analyzeSpecific = async () => {
    if (!specificVideoUrl.trim()) {
      toast({ title: "Lỗi", description: "Link video trống!", variant: "destructive" });
      return;
    }
    setAnalyzingSpecific(true);
    try {
      await apiRequest("POST", "/api/channel-monitor/analyze-specific", { videoUrl: specificVideoUrl });
      toast({ title: "Đã gửi lệnh", description: "AI đang phân tích video này... Xem Console phía dưới!" });
      setSpecificVideoUrl(""); // clear after sending
    } catch (e: any) {
      toast({ title: "Lỗi", description: e.message, variant: "destructive" });
    } finally {
      setAnalyzingSpecific(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="p-6 bg-card rounded-2xl border border-white/10 shadow-xl space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold flex items-center gap-2 mb-1">
              <Radio className="h-5 w-5 text-purple-400" /> Cấu hình Theo Dõi Kênh (Đa kênh)
            </h3>
            <p className="text-sm text-muted-foreground">Tự động lấy video mới từ danh sách kênh YouTube/Bilibili, tránh trùng lặp và đăng bài.</p>
          </div>
          <div className="flex items-center gap-2">
            <Label className="font-semibold text-sm">Trạng thái:</Label>
            <Switch checked={enabled} onCheckedChange={setEnabled} />
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <Label className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">Danh sách kênh theo dõi</Label>
            <Button variant="outline" size="sm" onClick={addUrl} className="h-8 gap-1 rounded-lg">
              <Plus className="h-3.5 w-3.5" /> Thêm kênh
            </Button>
          </div>
          {urls.map((u, i) => (
            <div key={i} className="space-y-2">
              <div className="flex items-center gap-2">
                <Input 
                  value={u} 
                  onChange={e => updateUrl(i, e.target.value)} 
                  placeholder="https://youtube.com/@... hoặc https://space.bilibili.com/..." 
                  className="bg-white/5 border-white/10 h-11 rounded-xl font-mono text-sm"
                />
                <Button 
                  variant="outline" 
                  size="sm"
                  className="h-11 px-3 rounded-xl gap-1.5 border-purple-500/30 text-purple-400 hover:bg-purple-500/10 shrink-0 text-xs whitespace-nowrap"
                  disabled={analyzingIndex === i || !u.trim()}
                  onClick={() => analyzeLatest(u, i)}
                  title="Phân tích video mới nhất của kênh này"
                >
                  <Zap className={cn("h-3.5 w-3.5", analyzingIndex === i && "animate-pulse")} />
                  {analyzingIndex === i ? "Đang phân tích..." : "Phân tích ngay"}
                </Button>
                {urls.length > 1 && (
                  <Button variant="ghost" size="icon" className="h-11 w-11 text-red-400 hover:bg-red-500/10 shrink-0" onClick={() => removeUrl(i)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="pt-4 mt-4 border-t border-white/5 space-y-3">
          <Label className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">Phân tích một video cụ thể</Label>
          <div className="flex items-center gap-2">
            <Input 
              value={specificVideoUrl} 
              onChange={e => setSpecificVideoUrl(e.target.value)} 
              placeholder="Dán link video YouTube hoặc Bilibili vào đây..." 
              className="bg-white/5 border-white/10 h-11 rounded-xl font-mono text-sm"
            />
            <Button 
              variant="outline" 
              size="sm"
              className="h-11 px-4 rounded-xl gap-1.5 border-blue-500/30 text-blue-400 hover:bg-blue-500/10 shrink-0 text-sm whitespace-nowrap"
              disabled={analyzingSpecific || !specificVideoUrl.trim()}
              onClick={analyzeSpecific}
              title="Phân tích và thêm video này ngay lập tức"
            >
              <Sparkles className={cn("h-4 w-4", analyzingSpecific && "animate-pulse")} />
              {analyzingSpecific ? "Đang phân tích..." : "Phân tích ngay"}
            </Button>
          </div>
        </div>

        {config?.lastCheckedAt && (
          <p className="text-xs text-muted-foreground">Lần kiểm tra cuối: {new Date(config.lastCheckedAt).toLocaleString("vi-VN")}</p>
        )}

        <div className="flex gap-3 justify-end pt-2">
          <Button variant="secondary" className="rounded-xl gap-2 h-11" disabled={runNow.isPending || !urls.some(u => u.trim())} onClick={() => runNow.mutate()}>
            <RefreshCw className={cn("h-4 w-4", runNow.isPending && "animate-spin")} /> Kiểm tra ngay
          </Button>
          <Button className="glow-green rounded-xl gap-2 h-11" disabled={saveConfig.isPending} onClick={() => saveConfig.mutate()}>
            <Settings2 className="h-4 w-4" /> Lưu cấu hình
          </Button>
        </div>
      </div>

      <ChannelMonitorLogs />
    </div>
  );
}

function ChannelMonitorLogs() {
  const { data: logs, isLoading } = useQuery<any[]>({
    queryKey: ["/api/channel-monitor/logs"],
    queryFn: async () => {
      const res = await fetch("/api/channel-monitor/logs", { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    refetchInterval: 3000,
    staleTime: 0,
    placeholderData: (prev) => prev,
  });

  return (
    <div className="p-6 bg-card rounded-2xl border border-white/10 shadow-xl space-y-4">
      <div>
        <h3 className="text-lg font-bold flex items-center gap-2 mb-1">
          <Terminal className="h-5 w-5 text-purple-400" /> Console: Tiến trình phân tích Kênh
        </h3>
        <p className="text-sm text-muted-foreground">Theo dõi log hoạt động chi tiết mỗi khi hệ thống chạy.</p>
      </div>

      <div className="bg-[#0D1117] border border-white/10 rounded-xl overflow-hidden text-sm font-mono flex flex-col h-[400px]">
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {isLoading && !logs ? (
            <div className="text-muted-foreground text-center py-8 animate-pulse">Đang tải dữ liệu...</div>
          ) : !logs || logs.length === 0 ? (
            <div className="text-muted-foreground text-center py-8">Chưa có hoạt động nào...</div>
          ) : (
            logs.map(log => (
              <div key={log.id} className="border-b border-white/5 pb-2 last:border-0 last:pb-0">
                <div className="flex items-start gap-3">
                  <div className="text-muted-foreground shrink-0 mt-0.5 text-xs w-20">
                    {new Date(log.timestamp).toLocaleTimeString("vi-VN")}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center flex-wrap gap-2">
                      {log.type === "info" && <span className="text-blue-400 shrink-0">ℹ️ [INFO]</span>}
                      {log.type === "success" && <span className="text-emerald-400 shrink-0">✅ [SUCCESS]</span>}
                      {log.type === "error" && <span className="text-red-400 shrink-0">❌ [ERROR]</span>}
                      {log.type === "warning" && <span className="text-yellow-400 shrink-0">⚠️ [WARN]</span>}
                      <span className="text-foreground/90 break-words">{log.message}</span>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

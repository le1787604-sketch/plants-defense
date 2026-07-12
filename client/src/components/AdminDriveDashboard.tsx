import * as React from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Cloud, Key, Trash2, CheckCircle, XCircle, RefreshCw, AlertTriangle, Database, ExternalLink, Shield, Unlink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

function formatBytes(bytes: number) {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

interface DriveCredsStatus {
  isConfigured: boolean;
  hasClientId: boolean;
  hasClientSecret: boolean;
  hasRefreshToken: boolean;
  folderId: string;
  clientId: string;
}

export function AdminDriveDashboard() {
  const { toast } = useToast();
  const [clientId, setClientId] = React.useState("");
  const [clientSecret, setClientSecret] = React.useState("");
  const [folderId, setFolderId] = React.useState("");
  const [showSetup, setShowSetup] = React.useState(false);

  // Fetch status
  const { data: statusData, isLoading: loadingStatus } = useQuery<{ ready: boolean; storage?: { usedBytes: number; totalBytes: number; percentage: number; fileCount: number } }>({
    queryKey: ["/api/drive/status"],
    refetchInterval: 10000,
  });

  // Fetch credentials config status
  const { data: credsData } = useQuery<DriveCredsStatus>({
    queryKey: ["/api/settings/drive-credentials"],
  });

  React.useEffect(() => {
    if (credsData?.folderId) {
      setFolderId(credsData.folderId);
    }
    if (credsData?.clientId) {
      setClientId(credsData.clientId);
    }
  }, [credsData?.folderId, credsData?.clientId]);

  // Fetch files
  const { data: files, isLoading: loadingFiles } = useQuery<any[]>({
    queryKey: ["/api/drive/files"],
  });

  // Save OAuth2 client credentials
  const saveCredsMutation = useMutation({
    mutationFn: async ({ clientIdStr, clientSecretStr, folderIdStr }: { clientIdStr: string; clientSecretStr: string; folderIdStr: string }) => {
      await apiRequest("POST", "/api/settings/drive-credentials", {
        clientId: clientIdStr,
        clientSecret: clientSecretStr,
        folderId: folderIdStr,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/settings/drive-credentials"] });
      queryClient.invalidateQueries({ queryKey: ["/api/drive/status"] });
      setClientSecret("");
      toast({ title: "Thành công", description: "Đã lưu thông tin OAuth2. Tiếp tục xác thực Google." });
    },
    onError: (err: any) => {
      toast({ title: "Lỗi", description: err.message, variant: "destructive" });
    },
  });

  // Generate auth URL and redirect
  const authUrlMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/drive/auth-url");
      return res.json();
    },
    onSuccess: (data: { url: string }) => {
      window.open(data.url, "_blank");
      toast({ title: "Đang mở Google", description: "Vui lòng đăng nhập và cấp quyền trong tab mới." });
    },
    onError: (err: any) => {
      toast({ title: "Lỗi", description: err.message, variant: "destructive" });
    },
  });

  // Disconnect
  const disconnectMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/drive/disconnect");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/settings/drive-credentials"] });
      queryClient.invalidateQueries({ queryKey: ["/api/drive/status"] });
      setClientId("");
      setClientSecret("");
      setFolderId("");
      setShowSetup(false);
      toast({ title: "Đã ngắt kết nối", description: "Google Drive đã được ngắt kết nối." });
    },
    onError: (err: any) => {
      toast({ title: "Lỗi", description: err.message, variant: "destructive" });
    },
  });

  const cleanupMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/drive/cleanup-now");
      return res.json();
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/drive/files"] });
      queryClient.invalidateQueries({ queryKey: ["/api/drive/status"] });
      toast({ title: "Dọn dẹp hoàn tất", description: `Đã dọn dẹp ${data.expiredCount} file hết hạn.` });
    },
    onError: (err: any) => {
      toast({ title: "Lỗi", description: err.message, variant: "destructive" });
    },
  });

  const isFullyConfigured = credsData?.isConfigured;
  const needsAuth = credsData?.hasClientId && credsData?.hasClientSecret && !credsData?.hasRefreshToken;

  return (
    <div className="space-y-6">
      <div className="grid gap-6 md:grid-cols-2">
        {/* OAuth2 Setup Card */}
        <div className="p-6 bg-card rounded-2xl border border-white/10 shadow-xl flex flex-col">
          <h2 className="text-xl font-bold flex items-center gap-2 mb-4">
            <Shield className="h-5 w-5 text-primary" />
            Google Drive OAuth2
          </h2>

          {/* Status badges */}
          <div className="flex flex-wrap gap-2 mb-4">
            <Badge className={isFullyConfigured
              ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
              : "bg-amber-500/10 text-amber-500 border-amber-500/20"
            }>
              {isFullyConfigured
                ? <><CheckCircle className="w-3 h-3 mr-1" /> Đã kết nối</>
                : <><AlertTriangle className="w-3 h-3 mr-1" /> Chưa kết nối</>
              }
            </Badge>
            {credsData?.hasClientId && (
              <Badge className="bg-blue-500/10 text-blue-400 border-blue-500/20 text-xs">
                <CheckCircle className="w-3 h-3 mr-1" /> Client ID
              </Badge>
            )}
            {credsData?.hasClientSecret && (
              <Badge className="bg-blue-500/10 text-blue-400 border-blue-500/20 text-xs">
                <CheckCircle className="w-3 h-3 mr-1" /> Client Secret
              </Badge>
            )}
            {credsData?.hasRefreshToken && (
              <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 text-xs">
                <CheckCircle className="w-3 h-3 mr-1" /> Token
              </Badge>
            )}
          </div>

          {isFullyConfigured && !showSetup ? (
            // Already configured - show compact status
            <div className="flex-1 flex flex-col">
              <div className="flex-1 bg-emerald-500/5 rounded-xl border border-emerald-500/10 p-4 mb-4">
                <p className="text-sm text-muted-foreground mb-2">
                  Google Drive đã được kết nối qua OAuth2. File từ Telegram sẽ tự động upload lên Drive cá nhân của bạn.
                </p>
                {credsData?.folderId && (
                  <p className="text-xs text-muted-foreground font-mono bg-white/5 px-2 py-1 rounded">
                    📁 Folder: {credsData.folderId}
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="border-white/10"
                  onClick={() => setShowSetup(true)}
                >
                  <Key className="h-4 w-4 mr-2" /> Cấu hình lại
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="border-destructive/30 text-destructive hover:bg-destructive/10"
                  disabled={disconnectMutation.isPending}
                  onClick={() => {
                    if (window.confirm("Bạn có chắc muốn ngắt kết nối Google Drive?")) {
                      disconnectMutation.mutate();
                    }
                  }}
                >
                  <Unlink className="h-4 w-4 mr-2" />
                  Ngắt kết nối
                </Button>
              </div>
            </div>
          ) : (
            // Setup form
            <div className="flex-1 flex flex-col">
              <p className="text-sm text-muted-foreground mb-4">
                Sử dụng OAuth2 để kết nối Google Drive cá nhân. File sẽ được upload bằng tài khoản Google của bạn.
              </p>

              {/* Step 1: Instructions */}
              <div className="bg-blue-500/5 rounded-xl border border-blue-500/10 p-4 mb-4">
                <h3 className="text-sm font-semibold text-blue-400 mb-2">📋 Hướng dẫn tạo OAuth2 Credentials</h3>
                <ol className="text-xs text-muted-foreground space-y-1.5 list-decimal pl-4">
                  <li>Vào <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:text-blue-300 underline">Google Cloud Console → Credentials</a></li>
                  <li>Tạo <strong>OAuth 2.0 Client ID</strong> (loại "Web application")</li>
                  <li>Thêm <strong>Authorized redirect URI</strong>: <code className="bg-white/10 px-1 rounded text-xs">{window.location.origin}/api/drive/auth-callback</code></li>
                  <li>Sao chép <strong>Client ID</strong> và <strong>Client Secret</strong> vào form dưới</li>
                  <li>Tạo thư mục trên Google Drive, sao chép <strong>ID thư mục</strong> từ URL</li>
                </ol>
              </div>

              {/* Client ID */}
              <label className="text-xs font-semibold text-muted-foreground mb-1">Client ID</label>
              <input
                type="text"
                placeholder="Ví dụ: 123456789.apps.googleusercontent.com"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-white/10 bg-white/5 px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring mb-3"
              />

              {/* Client Secret */}
              <label className="text-xs font-semibold text-muted-foreground mb-1">Client Secret</label>
              <input
                type="password"
                placeholder={credsData?.hasClientSecret ? "••••••••••••• (đã lưu)" : "GOCSPX-..."}
                value={clientSecret}
                onChange={(e) => setClientSecret(e.target.value)}
                className="flex h-9 w-full rounded-md border border-white/10 bg-white/5 px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring mb-3"
              />

              {/* Folder ID */}
              <label className="text-xs font-semibold text-muted-foreground mb-1">ID Thư mục Google Drive</label>
              <p className="text-[11px] text-muted-foreground mb-1">
                Lấy từ URL khi mở thư mục: drive.google.com/drive/folders/<strong className="text-foreground">ID_ở_đây</strong>
              </p>
              <input
                type="text"
                placeholder="Ví dụ: 1A2b3C4d5E6f7G8h9I0j..."
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-white/10 bg-white/5 px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring mb-4"
              />

              {/* Actions */}
              <div className="flex gap-2 flex-wrap">
                {/* Save credentials */}
                <Button
                  className="glow-green"
                  disabled={!clientId.trim() || (!clientSecret.trim() && !credsData?.hasClientSecret) || !folderId.trim() || saveCredsMutation.isPending}
                  onClick={() => saveCredsMutation.mutate({
                    clientIdStr: clientId,
                    clientSecretStr: clientSecret || "KEEP_EXISTING",
                    folderIdStr: folderId,
                  })}
                >
                  {saveCredsMutation.isPending ? <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> : <Key className="h-4 w-4 mr-2" />}
                  {saveCredsMutation.isPending ? "Đang lưu..." : "Lưu cấu hình"}
                </Button>

                {/* Authorize with Google */}
                {(credsData?.hasClientId && credsData?.hasClientSecret) && (
                  <Button
                    variant="outline"
                    className="border-blue-500/30 text-blue-400 hover:bg-blue-500/10"
                    disabled={authUrlMutation.isPending}
                    onClick={() => authUrlMutation.mutate()}
                  >
                    <ExternalLink className="h-4 w-4 mr-2" />
                    {authUrlMutation.isPending ? "Đang tạo..." : needsAuth ? "Xác thực Google" : "Xác thực lại"}
                  </Button>
                )}

                {isFullyConfigured && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground"
                    onClick={() => setShowSetup(false)}
                  >
                    Ẩn
                  </Button>
                )}
              </div>

              {needsAuth && (
                <p className="text-xs text-amber-400 mt-3 flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3" /> Bước cuối: nhấn "Xác thực Google" để cấp quyền Drive.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Quota Card */}
        <div className="p-6 bg-card rounded-2xl border border-white/10 shadow-xl">
          <h2 className="text-xl font-bold flex items-center gap-2 mb-4">
            <Database className="h-5 w-5 text-secondary" />
            Dung lượng Google Drive
          </h2>

          {loadingStatus ? (
            <div className="h-32 animate-pulse bg-white/5 rounded-xl"></div>
          ) : statusData?.storage ? (
            <div className="space-y-6">
              <div className="flex justify-between items-end">
                <div>
                  <div className="text-4xl font-display font-bold text-foreground">
                    {formatBytes(statusData.storage.usedBytes)}
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">
                    đã sử dụng / {formatBytes(statusData.storage.totalBytes)} (Tổng)
                  </div>
                </div>
                <div className="text-2xl font-bold text-secondary">
                  {statusData.storage.percentage.toFixed(1)}%
                </div>
              </div>

              <div className="h-4 w-full bg-white/10 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-1000 ${statusData.storage.percentage > 90 ? "bg-destructive" : statusData.storage.percentage > 75 ? "bg-orange-500" : "bg-secondary"}`}
                  style={{ width: `${Math.min(100, Math.max(0, statusData.storage.percentage))}%` }}
                />
              </div>

              <div className="pt-4 border-t border-white/10 flex justify-between items-center">
                <div className="text-sm text-muted-foreground flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-orange-400" />
                  File &gt;30 ngày sẽ bị xóa
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="border-orange-500/30 text-orange-400 hover:bg-orange-500/10"
                  disabled={cleanupMutation.isPending}
                  onClick={() => cleanupMutation.mutate()}
                >
                  {cleanupMutation.isPending ? <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> : <Trash2 className="h-4 w-4 mr-2" />}
                  Dọn dẹp ngay
                </Button>
              </div>
            </div>
          ) : (
            <div className="text-center py-10 text-muted-foreground">
              <Cloud className="h-10 w-10 mx-auto mb-2 opacity-50" />
              Drive chưa sẵn sàng. Hãy cấu hình OAuth2 và xác thực Google.
            </div>
          )}
        </div>
      </div>

      {/* Files Table */}
      <div className="p-6 bg-card rounded-2xl border border-white/10 shadow-xl">
        <h2 className="text-xl font-bold flex items-center gap-2 mb-4">
          <Cloud className="h-5 w-5 text-accent" />
          Lịch sử lưu trữ File
        </h2>

        <div className="rounded-xl border border-white/10 overflow-hidden">
          <div className="overflow-x-auto max-h-[400px] custom-scrollbar">
            <table className="w-full text-sm">
              <thead className="bg-card/60 border-b border-white/10 sticky top-0 backdrop-blur-sm">
                <tr>
                  <th className="text-left px-5 py-3 font-semibold text-muted-foreground whitespace-nowrap">File Name</th>
                  <th className="text-left px-5 py-3 font-semibold text-muted-foreground whitespace-nowrap">Trạng thái</th>
                  <th className="text-left px-5 py-3 font-semibold text-muted-foreground whitespace-nowrap">Kích thước</th>
                  <th className="text-left px-5 py-3 font-semibold text-muted-foreground whitespace-nowrap">Lượt tải</th>
                  <th className="text-left px-5 py-3 font-semibold text-muted-foreground whitespace-nowrap">Tải gần nhất</th>
                </tr>
              </thead>
              <tbody>
                {loadingFiles ? (
                  <tr><td colSpan={5} className="text-center py-10"><RefreshCw className="h-5 w-5 animate-spin mx-auto text-muted-foreground" /></td></tr>
                ) : !files || files.length === 0 ? (
                  <tr><td colSpan={5} className="text-center py-10 text-muted-foreground">Chưa có file nào</td></tr>
                ) : (
                  files.map((f: any) => (
                    <tr key={f.id} className="border-b border-white/5 last:border-0 hover:bg-white/5 transition-colors">
                      <td className="px-5 py-3 font-medium max-w-[200px] truncate" title={f.fileName}>{f.fileName}</td>
                      <td className="px-5 py-3">
                        <Badge variant="outline" className={
                          f.status === "ready" ? "border-emerald-500/30 text-emerald-400 bg-emerald-500/10" :
                          f.status === "expired" ? "border-orange-500/30 text-orange-400 bg-orange-500/10" :
                          f.status === "restoring" ? "border-blue-500/30 text-blue-400 bg-blue-500/10" :
                          f.status === "uploading" ? "border-purple-500/30 text-purple-400 bg-purple-500/10" :
                          "border-destructive/30 text-destructive bg-destructive/10"
                        }>
                          {f.status === "ready" ? "Trên Drive" :
                           f.status === "expired" ? "Hết hạn" :
                           f.status === "restoring" ? "Đang khôi phục" :
                           f.status === "uploading" ? "Đang upload" : "Lỗi"}
                        </Badge>
                      </td>
                      <td className="px-5 py-3 text-muted-foreground">{formatBytes(f.fileSize)}</td>
                      <td className="px-5 py-3">{f.downloadCount}</td>
                      <td className="px-5 py-3 text-muted-foreground text-xs">
                        {f.lastDownloadedAt ? new Date(f.lastDownloadedAt).toLocaleDateString("vi-VN") : "Chưa tải"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

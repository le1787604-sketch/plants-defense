import { useState } from "react";
import { Link, useLocation } from "wouter";
import { GoogleLogin, GoogleOAuthProvider } from "@react-oauth/google";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Lock, Mail, Loader2, LogIn, Eye, EyeOff, KeyRound, ArrowLeft, CheckCircle2 } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";

const loginSchema = z.object({
  email: z.string().email("Email không hợp lệ"),
  password: z.string().min(6, "Mật khẩu phải từ 6 ký tự"),
});

type LoginValues = z.infer<typeof loginSchema>;

export default function Login() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [requires2FA, setRequires2FA] = useState(false);
  const [secret2FA, setSecret2FA] = useState("");

  // Forgot Password flow
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotStep, setForgotStep] = useState<"email" | "otp" | "newpass" | "done">("email");
  const [forgotEmail, setForgotEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPass, setShowNewPass] = useState(false);

  const { t } = useLanguage();

  // Fetch google client id at runtime (not baked in at build time)
  const { data: config } = useQuery<{ googleClientId: string }>({
    queryKey: ["/api/config"],
  });

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: LoginValues) {
    setIsLoading(true);
    try {
      const res = await apiRequest("POST", "/api/login", values);
      const data = await res.json();
      if (data.requires2FA) {
        setRequires2FA(true);
        toast({ title: "Bảo mật 2 lớp", description: "Vui lòng nhập mã bí mật." });
        return;
      }
      queryClient.setQueryData(["/api/user"], data);
      toast({ title: t("login.success"), description: t("login.welcome") });
      setLocation("/admin");
    } catch (error: any) {
      toast({ variant: "destructive", title: "Lỗi Đăng Nhập", description: error.message || "Email hoặc mật khẩu không đúng" });
    } finally {
      setIsLoading(false);
    }
  }

  async function onVerify2FA(e: React.FormEvent) {
    e.preventDefault();
    if (!secret2FA) return;
    setIsLoading(true);
    try {
      const res = await apiRequest("POST", "/api/2fa/verify", { secret: secret2FA });
      const user = await res.json();
      queryClient.setQueryData(["/api/user"], user);
      toast({ title: "Xác minh thành công", description: "Chào mừng trở lại!" });
      setLocation("/admin");
    } catch (error: any) {
      toast({ variant: "destructive", title: "Lỗi", description: error.message || "Mã không hợp lệ" });
    } finally {
      setIsLoading(false);
    }
  }

  async function handleGoogleSuccess(credentialResponse: any) {
    try {
      const res = await apiRequest("POST", "/api/auth/google", { credential: credentialResponse.credential });
      const user = await res.json();
      queryClient.setQueryData(["/api/user"], user);
      toast({ title: t("login.success"), description: t("login.welcome") });
      setLocation("/admin");
    } catch (err: any) {
      toast({ variant: "destructive", title: "Lỗi", description: err.message || "Đăng nhập Google thất bại" });
    }
  }

  // ─── Forgot Password Steps ──────────────────────────
  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!forgotEmail) return;
    setIsLoading(true);
    try {
      await apiRequest("POST", "/api/auth/forgot-password", { email: forgotEmail });
      toast({ title: "Đã gửi mã!", description: "Kiểm tra hộp thư Gmail của bạn." });
      setForgotStep("otp");
    } catch (err: any) {
      toast({ variant: "destructive", title: "Lỗi", description: err.message });
    } finally {
      setIsLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (otp.length !== 6) {
      toast({ variant: "destructive", title: "Lỗi", description: "Mã OTP phải đủ 6 số." });
      return;
    }
    setForgotStep("newpass");
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast({ variant: "destructive", title: "Lỗi", description: "Mật khẩu xác nhận không khớp." });
      return;
    }
    if (newPassword.length < 6) {
      toast({ variant: "destructive", title: "Lỗi", description: "Mật khẩu phải từ 6 ký tự." });
      return;
    }
    setIsLoading(true);
    try {
      const res = await apiRequest("POST", "/api/auth/reset-password", { email: forgotEmail, otp, newPassword });
      const data = await res.json();
      toast({ title: "Thành công!", description: data.message });
      setForgotStep("done");
    } catch (err: any) {
      toast({ variant: "destructive", title: "Lỗi", description: err.message });
    } finally {
      setIsLoading(false);
    }
  }

  function resetForgot() {
    setForgotMode(false);
    setForgotStep("email");
    setForgotEmail("");
    setOtp("");
    setNewPassword("");
    setConfirmPassword("");
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4">
      <Card className="w-full max-w-md border-white/5 bg-card/30 backdrop-blur-xl rounded-2xl">
        <CardHeader className="text-center space-y-2">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/15 ring-1 ring-primary/25">
            {forgotMode ? <KeyRound className="h-6 w-6 text-primary" /> : <Lock className="h-6 w-6 text-primary" />}
          </div>
          <CardTitle className="text-3xl font-display font-bold text-shadow">
            {forgotMode ? "Quên Mật Khẩu" : t("login.title")}
          </CardTitle>
          <CardDescription className="text-muted-foreground">
            {forgotMode
              ? forgotStep === "email" ? "Nhập email để nhận mã OTP"
              : forgotStep === "otp" ? "Nhập mã 6 số được gửi về Gmail"
              : forgotStep === "newpass" ? "Tạo mật khẩu mới"
              : "Đặt lại mật khẩu thành công"
              : t("login.subtitle")}
          </CardDescription>
        </CardHeader>

        <CardContent>
          {/* ── 2FA ── */}
          {requires2FA ? (
            <form onSubmit={onVerify2FA} className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Mã bí mật (2FA)</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    type="password"
                    placeholder="Nhập chuỗi ký tự bí mật..."
                    className="pl-10 bg-background/50 rounded-xl border-white/5"
                    value={secret2FA}
                    onChange={(e) => setSecret2FA(e.target.value)}
                    autoFocus
                  />
                </div>
              </div>
              <Button type="submit" className="w-full h-11 text-lg font-bold glow-green rounded-xl" disabled={isLoading || !secret2FA}>
                {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Xác minh"}
              </Button>
              <Button type="button" variant="ghost" className="w-full" onClick={() => setRequires2FA(false)}>Quay lại</Button>
            </form>

          /* ── Forgot: Done ── */
          ) : forgotMode && forgotStep === "done" ? (
            <div className="flex flex-col items-center gap-4 py-4">
              <div className="h-16 w-16 rounded-full bg-primary/15 flex items-center justify-center ring-1 ring-primary/30">
                <CheckCircle2 className="h-8 w-8 text-primary" />
              </div>
              <p className="text-center text-sm text-muted-foreground">Mật khẩu đã được cập nhật. Bạn có thể đăng nhập ngay!</p>
              <Button className="w-full glow-green rounded-xl" onClick={resetForgot}>Về trang đăng nhập</Button>
            </div>

          /* ── Forgot: Email step ── */
          ) : forgotMode && forgotStep === "email" ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Email tài khoản</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    type="email" required placeholder="example@gmail.com"
                    className="pl-10 bg-background/50 rounded-xl border-white/5"
                    value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} autoFocus
                  />
                </div>
              </div>
              <Button type="submit" className="w-full h-11 font-bold glow-green rounded-xl" disabled={isLoading}>
                {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Gửi mã OTP"}
              </Button>
              <Button type="button" variant="ghost" className="w-full gap-2" onClick={resetForgot}>
                <ArrowLeft className="h-4 w-4" /> Quay lại đăng nhập
              </Button>
            </form>

          /* ── Forgot: OTP step ── */
          ) : forgotMode && forgotStep === "otp" ? (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="text-sm text-center text-muted-foreground bg-white/5 rounded-xl p-3 border border-white/10">
                Mã đã gửi tới <span className="text-primary font-semibold">{forgotEmail}</span>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Mã OTP (6 chữ số)</label>
                <Input
                  type="text" inputMode="numeric" pattern="[0-9]*" maxLength={6} required
                  placeholder="_ _ _ _ _ _"
                  className="text-center text-2xl font-bold tracking-[1rem] bg-background/50 rounded-xl border-white/5 h-14"
                  value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} autoFocus
                />
              </div>
              <Button type="submit" className="w-full h-11 font-bold glow-green rounded-xl" disabled={otp.length !== 6}>
                Xác nhận mã OTP
              </Button>
              <Button type="button" variant="ghost" className="w-full text-xs" onClick={() => setForgotStep("email")}>
                Gửi lại mã
              </Button>
            </form>

          /* ── Forgot: New Password step ── */
          ) : forgotMode && forgotStep === "newpass" ? (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Mật khẩu mới</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    type={showNewPass ? "text" : "password"} required minLength={6}
                    placeholder="••••••••"
                    className="pl-10 pr-10 bg-background/50 rounded-xl border-white/5"
                    value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoFocus
                  />
                  <button type="button" onClick={() => setShowNewPass(!showNewPass)}
                    className="absolute right-3 top-3 h-4 w-4 text-muted-foreground hover:text-foreground">
                    {showNewPass ? <EyeOff className="h-full w-full" /> : <Eye className="h-full w-full" />}
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Xác nhận mật khẩu</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    type="password" required minLength={6} placeholder="••••••••"
                    className="pl-10 bg-background/50 rounded-xl border-white/5"
                    value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </div>
              </div>
              <Button type="submit" className="w-full h-11 font-bold glow-green rounded-xl" disabled={isLoading}>
                {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Lưu mật khẩu mới"}
              </Button>
            </form>

          /* ── Normal Login ── */
          ) : (
            <>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <FormField control={form.control} name="email" render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("login.email")}</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                          <Input placeholder="admin@example.com" className="pl-10 bg-background/50 rounded-xl border-white/5" data-testid="input-email" {...field} />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />

                  <FormField control={form.control} name="password" render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("login.password")}</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                          <Input
                            type={showPassword ? "text" : "password"} placeholder="••••••••"
                            className="pl-10 pr-10 bg-background/50 rounded-xl border-white/5"
                            data-testid="input-password" {...field}
                          />
                          <button type="button" onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-3 top-3 h-4 w-4 text-muted-foreground hover:text-foreground transition-colors">
                            {showPassword ? <EyeOff className="h-full w-full" /> : <Eye className="h-full w-full" />}
                          </button>
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />

                  <Button type="submit" className="w-full h-11 text-lg font-bold glow-green rounded-xl mt-2" disabled={isLoading} data-testid="button-login">
                    {isLoading ? (
                      <><Loader2 className="mr-2 h-4 w-4 animate-spin" />{t("common.loading")}</>
                    ) : (
                      <><LogIn className="mr-2 h-4 w-4" />{t("login.submit")}</>
                    )}
                  </Button>
                </form>
              </Form>

              <div className="mt-4 flex flex-col items-center gap-3">
                <button
                  type="button"
                  onClick={() => { setForgotMode(true); setForgotStep("email"); }}
                  className="text-sm text-primary hover:text-primary/80 transition-colors"
                >
                  Quên mật khẩu?
                </button>

                <div className="w-full relative py-2">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t border-white/10" />
                  </div>
                  <div className="relative flex justify-center text-xs uppercase">
                    <span className="bg-card/30 px-2 text-muted-foreground">Hoặc</span>
                  </div>
                </div>

                {config?.googleClientId ? (
                  <GoogleOAuthProvider clientId={config.googleClientId}>
                    <div className="w-full">
                      <GoogleLogin
                        onSuccess={handleGoogleSuccess}
                        onError={() => toast({ variant: "destructive", title: "Lỗi", description: "Không thể kết nối Google" })}
                        theme="filled_black"
                        shape="rectangular"
                        width="100%"
                        text="continue_with"
                      />
                    </div>
                  </GoogleOAuthProvider>
                ) : (
                  <div className="w-full text-center text-xs text-muted-foreground/50 italic">
                    (Đăng nhập Google chưa được cấu hình)
                  </div>
                )}
              </div>
            </>
          )}

          {!forgotMode && !requires2FA && (
            <div className="mt-5 text-center text-sm text-muted-foreground border-t border-white/5 pt-5">
              Chưa có tài khoản?{" "}
              <Link href="/register" className="text-primary hover:text-primary/80 font-semibold transition-colors">
                Đăng ký ngay
              </Link>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

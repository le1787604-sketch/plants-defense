import { useState } from "react";
import { Link, useLocation } from "wouter";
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
import { Lock, Mail, Loader2, LogIn, AlertCircle, Eye, EyeOff } from "lucide-react";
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

  const { t } = useLanguage();

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  async function onSubmit(values: LoginValues) {
    setIsLoading(true);
    try {
      const res = await apiRequest("POST", "/api/login", values);
      const data = await res.json();
      
      if (data.requires2FA) {
        setRequires2FA(true);
        toast({
          title: "Bảo mật 2 lớp",
          description: "Vui lòng nhập mã bí mật để tiếp tục.",
        });
        return;
      }
      
      queryClient.setQueryData(["/api/user"], data);
      
      toast({
        title: t("login.success"),
        description: t("login.welcome"),
      });
      
      setLocation("/admin");
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Lỗi Đăng Nhập",
        description: error.message || "Email hoặc mật khẩu không đúng",
      });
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
      toast({
        title: "Xác minh thành công",
        description: "Chào mừng trở lại!",
      });
      setLocation("/admin");
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Lỗi",
        description: error.message || "Mã không hợp lệ",
      });
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4">
      <Card className="w-full max-w-md border-white/5 bg-card/30 backdrop-blur-xl rounded-2xl">
        <CardHeader className="text-center space-y-2">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/15 ring-1 ring-primary/25">
            <Lock className="h-6 w-6 text-primary" />
          </div>
          <CardTitle className="text-3xl font-display font-bold text-shadow">
            {t("login.title")}
          </CardTitle>
          <CardDescription className="text-muted-foreground">
            {t("login.subtitle")}
          </CardDescription>
        </CardHeader>
        <CardContent>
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
              <Button
                type="submit"
                className="w-full h-11 text-lg font-bold glow-green rounded-xl mt-2"
                disabled={isLoading || !secret2FA}
              >
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  "Xác minh"
                )}
              </Button>
              <Button type="button" variant="ghost" className="w-full" onClick={() => setRequires2FA(false)}>Quay lại</Button>
            </form>
          ) : (
          <>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("login.email")}</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                          <Input
                            placeholder="admin@example.com"
                            className="pl-10 bg-background/50 rounded-xl border-white/5"
                            data-testid="input-email"
                            {...field}
                          />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("login.password")}</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                          <Input
                            type={showPassword ? "text" : "password"}
                            placeholder="••••••••"
                            className="pl-10 pr-10 bg-background/50 rounded-xl border-white/5"
                            data-testid="input-password"
                            {...field}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-3 top-3 h-4 w-4 text-muted-foreground hover:text-foreground transition-colors"
                          >
                            {showPassword ? <EyeOff className="h-full w-full" /> : <Eye className="h-full w-full" />}
                          </button>
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <Button
                  type="submit"
                  className="w-full h-11 text-lg font-bold glow-green rounded-xl mt-2"
                  disabled={isLoading}
                  data-testid="button-login"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      {t("common.loading")}
                    </>
                  ) : (
                    <>
                      <LogIn className="mr-2 h-4 w-4" />
                      {t("login.submit")}
                    </>
                  )}
                </Button>
              </form>
            </Form>
            <div className="mt-5 text-center text-sm text-muted-foreground border-t border-white/5 pt-5">
              Chưa có tài khoản?{" "}
              <Link href="/register" className="text-primary hover:text-primary/80 font-semibold transition-colors">
                Đăng ký ngay
              </Link>
            </div>
          </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

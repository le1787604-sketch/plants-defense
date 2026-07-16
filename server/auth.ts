import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import type { Express } from "express";
import session from "express-session";
import { storage } from "./storage";
import type { User as UserType } from "@shared/schema";
import bcrypt from "bcryptjs";
import { bruteForce, authLimiter, forgotPasswordLimiter } from "./rate-limiter";
import { logger } from "./logger";
import { OAuth2Client } from "google-auth-library";
import nodemailer from "nodemailer";

declare global {
  namespace Express {
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface User extends UserType {}
  }
}

declare module "express-session" {
  interface SessionData {
    is2FAVerified?: boolean;
  }
}

function getClientIp(req: any): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string") return forwarded.split(",")[0].trim();
  return req.ip || req.socket?.remoteAddress || "unknown";
}

export function setupAuth(app: Express) {
  let sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret || sessionSecret.includes("change_me")) {
    logger.error("CRITICAL: SESSION_SECRET is not set! Generating a random temporary secret. Users will be logged out on server restart.");
    sessionSecret = require("crypto").randomBytes(32).toString("hex");
  }

  const sessionSettings: session.SessionOptions = {
    secret: sessionSecret as string,
    resave: false,
    saveUninitialized: false,
    store: storage.sessionStore,
    name: "pvz.sid",
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: 24 * 60 * 60 * 1000,
    },
  };

  if (process.env.NODE_ENV === "production") {
    app.set("trust proxy", 1);
  }

  app.use(session(sessionSettings));
  app.use(passport.initialize());
  app.use(passport.session());

  // Passport strategy — login only, no auto-register
  passport.use(
    new LocalStrategy(
      { usernameField: "email" },
      async (email, password, done) => {
        try {
          const user = await storage.getUserByEmail(email);
          if (!user) return done(null, false, { message: "Email hoặc mật khẩu không đúng" });
          const isValid = await bcrypt.compare(password, user.password);
          if (!isValid) return done(null, false, { message: "Email hoặc mật khẩu không đúng" });
          return done(null, user);
        } catch (err) {
          return done(err);
        }
      },
    ),
  );

  passport.serializeUser((user: any, done) => done(null, user.id));
  passport.deserializeUser(async (id: number, done) => {
    try {
      const user = await storage.getUser(id);
      done(null, user);
    } catch (err) {
      done(err);
    }
  });

  // ─── Register ─────────────────────────────────────────────
  app.post("/api/register", authLimiter, async (req, res, next) => {
    try {
      const { email, password } = req.body;
      const ip = getClientIp(req);

      // Check if IP is locked (blocked from registering too)
      const ipLock = bruteForce.isLocked(`ip:${ip}`);
      if (ipLock > 0) {
        const minutes = Math.ceil(ipLock / 60000);
        return res.status(429).json({
          message: `IP bị khóa tạm thời. Thử lại sau ${minutes} phút.`,
          locked: true,
          lockMinutes: minutes,
        });
      }

      // Validation
      if (!email || !password) return res.status(400).json({ message: "Email và mật khẩu là bắt buộc" });
      if (typeof email !== "string" || typeof password !== "string") return res.status(400).json({ message: "Dữ liệu không hợp lệ" });

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email) || email.length > 254) return res.status(400).json({ message: "Email không hợp lệ" });
      if (password.length < 8) return res.status(400).json({ message: "Mật khẩu phải có ít nhất 8 ký tự" });
      if (password.length > 128) return res.status(400).json({ message: "Mật khẩu quá dài" });

      const existing = await storage.getUserByEmail(email.toLowerCase().trim());
      if (existing) return res.status(409).json({ message: "Email này đã được sử dụng" });

      const count = await storage.countUsers();
      const role = count === 0 ? "ADMIN" : "USER";
      const hashedPassword = await bcrypt.hash(password, 12);
      const user = await storage.createUser({
        email: email.toLowerCase().trim(),
        password: hashedPassword,
        role,
      });

      req.session.regenerate((err) => {
        if (err) return next(err);
        req.login(user, (loginErr) => {
          if (loginErr) return next(loginErr);
          logger.info(`New user registered: ${email}`, { userId: user.id, role });
          const { password: _, ...safeUser } = user;
          res.status(201).json(safeUser);
        });
      });
    } catch (err) {
      next(err);
    }
  });

  // ─── Login ── 5 lần sai → khóa 10 phút ──
  app.post("/api/login", authLimiter, async (req, res, next) => {
    const ip = getClientIp(req);
    const email = req.body?.email || "";

    // Check if IP is locked
    const ipLock = bruteForce.isLocked(`ip:${ip}`);
    if (ipLock > 0) {
      const minutes = Math.ceil(ipLock / 60000);
      logger.security(`Blocked login attempt from locked IP: ${ip}`);
      return res.status(429).json({
        message: `Tài khoản bị khóa tạm thời. Thử lại sau ${minutes} phút.`,
        locked: true,
        lockMinutes: minutes,
      });
    }

    // Check email lock
    const emailLock = bruteForce.isLocked(`email:${email}`);
    if (emailLock > 0) {
      const minutes = Math.ceil(emailLock / 60000);
      return res.status(429).json({
        message: `Tài khoản bị khóa tạm thời. Thử lại sau ${minutes} phút.`,
        locked: true,
        lockMinutes: minutes,
      });
    }

    passport.authenticate("local", (err: any, user: any, _info: any) => {
      if (err) return next(err);

      if (!user) {
        const lockResult = bruteForce.recordFailure(`ip:${ip}`);
        if (email) bruteForce.recordFailure(`email:${email}`);

        logger.security(`Failed login attempt`, { ip, email: email?.slice(0, 50) });

        // Locked after 5 attempts
        if (lockResult.locked) {
          const minutes = Math.ceil(lockResult.lockDuration / 60000);
          return res.status(429).json({
            message: `Sai quá ${lockResult.count} lần. Tài khoản bị khóa ${minutes} phút.`,
            locked: true,
            lockMinutes: minutes,
          });
        }

        return res.status(401).json({
          message: "Email hoặc mật khẩu không đúng",
          failCount: lockResult.count,
        });
      }

      req.session.regenerate((err) => {
        if (err) return next(err);
        req.login(user, (loginErr) => {
          if (loginErr) return next(loginErr);
          bruteForce.clearAttempts(`ip:${ip}`);
          bruteForce.clearAttempts(`email:${email}`);
          logger.info(`User logged in: ${user.email}`, { userId: user.id, ip });
          let requires2FA = false;
          if (user.role === "ADMIN" && user.adminSecret) {
            if (req.signedCookies.pvz_trusted_device === "true") {
              req.session.is2FAVerified = true;
            } else {
              req.session.is2FAVerified = false;
              requires2FA = true;
            }
          }

          if (requires2FA) {
            return res.status(200).json({ requires2FA: true, email: user.email });
          }

          if (user.role === "ADMIN") {
            res.cookie("admin_bypass", "true", { signed: true, maxAge: 30 * 24 * 60 * 60 * 1000, httpOnly: true });
          }

          const { password: _, ...safeUser } = user;
          res.status(200).json(safeUser);
        });
      });
    })(req, res, next);
  });

  // ─── 2FA Endpoints ─────────────────────────────────────────
  app.post("/api/2fa/verify", authLimiter, async (req, res, next) => {
    if (!req.isAuthenticated() || !req.user) return res.status(401).json({ message: "Chưa đăng nhập" });
    const user = req.user as any;
    if (user.role !== "ADMIN" || !user.adminSecret) return res.status(400).json({ message: "Không yêu cầu 2FA" });

    const ip = getClientIp(req);
    const ipLock = bruteForce.isLocked(`ip:${ip}`);
    if (ipLock > 0) {
      return res.status(429).json({ message: "Bị khóa do thử quá nhiều lần." });
    }

    const { secret } = req.body;
    if (secret !== user.adminSecret) {
      const lockResult = bruteForce.recordFailure(`ip:${ip}`);
      if (lockResult.count >= 5) {
        // Ban IP vĩnh viễn
        await storage.banIp(ip, "Dò mã 2FA Admin");
        logger.security(`IP BANNED permanently for 2FA brute force: ${ip}`);
        req.logout((err) => {
          if (err) return next(err);
          req.session.destroy(() => {
            res.clearCookie("pvz.sid");
            return res.status(403).json({ message: "IP của bạn đã bị cấm vĩnh viễn." });
          });
        });
        return;
      }
      return res.status(401).json({ message: "Mã bí mật không đúng", failCount: lockResult.count });
    }

    // Success
    req.session.is2FAVerified = true;
    bruteForce.clearAttempts(`ip:${ip}`);
    res.cookie("pvz_trusted_device", "true", {
      maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
      signed: true,
      httpOnly: true,
      sameSite: "strict",
    });
    res.cookie("admin_bypass", "true", { signed: true, maxAge: 30 * 24 * 60 * 60 * 1000, httpOnly: true });

    const { password: _, ...safeUser } = user;
    res.status(200).json(safeUser);
  });

  // Admin update secret
  app.post("/api/2fa/secret", authLimiter, async (req, res) => {
    if (!req.isAuthenticated() || req.user?.role !== "ADMIN" || req.session.is2FAVerified === false) {
      return res.status(403).json({ message: "Forbidden" });
    }
    const { secret } = req.body;
    if (typeof secret !== "string" || secret.length < 5) return res.status(400).json({ message: "Mã bí mật quá ngắn" });
    await storage.updateAdminSecret(req.user.id, secret);
    res.json({ success: true });
  });

  app.get("/api/2fa/secret", async (req, res) => {
    if (!req.isAuthenticated() || req.user?.role !== "ADMIN" || req.session.is2FAVerified === false) {
      return res.status(403).json({ message: "Forbidden" });
    }
    const user = await storage.getUser(req.user.id);
    res.json({ secret: user?.adminSecret || null });
  });

  // ─── Logout ───────────────────────────────────────────────
  app.post("/api/logout", (req, res, next) => {
    req.logout((err) => {
      if (err) return next(err);
      req.session.destroy(() => {
        res.clearCookie("pvz.sid");
        res.clearCookie("admin_bypass");
        res.sendStatus(200);
      });
    });
  });

  // ─── Get current user ─────────────────────────────────────
  app.get("/api/user", (req, res) => {
    if (req.isAuthenticated() && req.user) {
      const user = req.user as any;
      if (user.role === "ADMIN" && user.adminSecret && !req.session.is2FAVerified) {
        return res.status(401).json({ message: "Requires 2FA", requires2FA: true });
      }
      const { password: _, ...safeUser } = user;
      return res.json(safeUser);
    }
    res.status(401).json({ message: "Chưa đăng nhập" });
  });

  // ─── Google Auth ──────────────────────────────────────────
  app.post("/api/auth/google", authLimiter, async (req, res, next) => {
    try {
      const { credential } = req.body;
      const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
      const ticket = await client.verifyIdToken({
        idToken: credential,
        audience: process.env.GOOGLE_CLIENT_ID,
      });
      const payload = ticket.getPayload();
      if (!payload || !payload.email) return res.status(400).json({ message: "Google token invalid" });

      const email = payload.email.toLowerCase();
      let user = await storage.getUserByEmail(email);

      if (!user) {
        // Auto register
        const randomPassword = require("crypto").randomBytes(16).toString("hex");
        const hashedPassword = await bcrypt.hash(randomPassword, 10);
        user = await storage.createUser({
          email,
          password: hashedPassword,
          googleId: payload.sub,
          role: "USER"
        });
        logger.info(`New user registered via Google: ${email}`);
      } else if (!user.googleId) {
        // Link Google ID if email exists
        user = await storage.updateUser(user.id, { googleId: payload.sub });
      }

      req.login(user, (err) => {
        if (err) return next(err);
        const { password: _, ...safeUser } = user!;
        res.json(safeUser);
      });
    } catch (error) {
      logger.error(`Google auth error: ${error}`);
      res.status(500).json({ message: "Google Auth Failed" });
    }
  });

  // ─── Forgot Password ──────────────────────────────────────
  app.post("/api/auth/forgot-password", forgotPasswordLimiter, async (req, res) => {
    try {
      const { email } = req.body;
      const user = await storage.getUserByEmail(email.toLowerCase());
      
      // Always return 200 to prevent email enumeration
      if (!user) return res.json({ message: "Nếu email tồn tại, một mã OTP sẽ được gửi." });

      // Generate 6-digit OTP
      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      const hashedOtp = await bcrypt.hash(otp, 10);
      
      // Expire in 15 mins
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      
      await storage.updateUser(user.id, { 
        resetCode: hashedOtp, 
        resetExpires: expiresAt,
        resetAttempts: 0
      });

      // Send email
      if (!process.env.SMTP_EMAIL || !process.env.SMTP_PASSWORD) {
        logger.warn("SMTP credentials not configured. OTP generated but not sent.");
        // We log the OTP for testing if SMTP is missing
        logger.info(`Dev OTP for ${email}: ${otp}`);
      } else {
        const transporter = nodemailer.createTransport({
          service: "gmail",
          auth: {
            user: process.env.SMTP_EMAIL,
            pass: process.env.SMTP_PASSWORD,
          },
        });

        try {
          await transporter.sendMail({
            from: `"Plants Defense" <${process.env.SMTP_EMAIL}>`,
            to: email,
            subject: "Mã Khôi Phục Mật Khẩu - Plants Defense",
            html: `<p>Xin chào,</p><p>Mã khôi phục mật khẩu (OTP) của bạn là: <strong>${otp}</strong></p><p>Mã này sẽ hết hạn sau 15 phút. Vui lòng không chia sẻ cho bất kỳ ai.</p>`,
          });
        } catch (mailError) {
          logger.error(`Failed to send OTP email to ${email}: ${mailError}`);
          return res.status(500).json({ message: "Máy chủ gửi mail đang bị lỗi cấu hình (Lỗi kết nối Gmail). Vui lòng liên hệ Admin để sửa cấu hình SMTP." });
        }
      }

      res.json({ message: "Nếu email tồn tại, một mã OTP sẽ được gửi." });
    } catch (error) {
      logger.error(`Forgot password error: ${error}`);
      res.status(500).json({ message: "Đã có lỗi xảy ra. Vui lòng thử lại sau." });
    }
  });

  // ─── Reset Password ───────────────────────────────────────
  app.post("/api/auth/reset-password", async (req, res) => {
    try {
      const { email, otp, newPassword } = req.body;
      const user = await storage.getUserByEmail(email.toLowerCase());
      
      if (!user || !user.resetCode || !user.resetExpires) {
        return res.status(400).json({ message: "Yêu cầu khôi phục mật khẩu không hợp lệ." });
      }

      // Check if locked out (5 attempts)
      if (user.resetAttempts >= 5) {
        await storage.updateUser(user.id, { resetCode: null, resetExpires: null, resetAttempts: 0 });
        return res.status(429).json({ message: "Bạn đã nhập sai quá nhiều lần. Vui lòng gửi lại yêu cầu mới." });
      }

      // Check expiration
      if (new Date() > new Date(user.resetExpires)) {
        await storage.updateUser(user.id, { resetCode: null, resetExpires: null, resetAttempts: 0 });
        return res.status(400).json({ message: "Mã OTP đã hết hạn." });
      }

      // Verify OTP hash
      const isValidOtp = await bcrypt.compare(otp, user.resetCode);
      if (!isValidOtp) {
        const newAttempts = user.resetAttempts + 1;
        await storage.updateUser(user.id, { resetAttempts: newAttempts });
        return res.status(400).json({ message: `Mã OTP không chính xác. Bạn còn ${5 - newAttempts} lần thử.` });
      }

      // Hash new password
      const hashedPassword = await bcrypt.hash(newPassword, 10);
      await storage.updateUser(user.id, {
        password: hashedPassword,
        resetCode: null,
        resetExpires: null,
        resetAttempts: 0
      });

      res.json({ message: "Đổi mật khẩu thành công!" });
    } catch (error) {
      logger.error(`Reset password error: ${error}`);
      res.status(500).json({ message: "Đã có lỗi xảy ra. Vui lòng thử lại sau." });
    }
  });
}

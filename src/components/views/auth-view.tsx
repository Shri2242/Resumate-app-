"use client";

import * as React from "react";
import { useState } from "react";
import {
  FileText,
  ScanLine,
  Sparkles,
  FileDown,
  Mail,
  Lock,
  User as UserIcon,
  Eye,
  EyeOff,
  Loader2,
  CheckCircle2,
  ShieldCheck,
  Github,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { useApp } from "@/lib/store";
import { api, ApiError } from "@/lib/api-client";

type TabKey = "signin" | "signup" | "reset";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* ---------- Password strength ---------- */
function scorePassword(pw: string): { score: 0 | 1 | 2 | 3; label: string } {
  if (!pw) return { score: 0, label: "—" };
  let s = 0;
  if (pw.length >= 8) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  if (pw.length >= 12) s++;
  if (s <= 1) return { score: 1, label: "Weak" };
  if (s <= 3) return { score: 2, label: "Fair" };
  return { score: 3, label: "Strong" };
}

const STRENGTH_COLORS: Record<number, string> = {
  0: "bg-muted",
  1: "bg-destructive",
  2: "bg-warning",
  3: "bg-success",
};
const STRENGTH_TEXT: Record<number, string> = {
  0: "text-muted-foreground",
  1: "text-destructive",
  2: "text-warning",
  3: "text-success",
};

/* ---------- Brand panel (left side on desktop) ---------- */
function BrandPanel() {
  const features = [
    {
      icon: FileText,
      title: "One structured master resume",
      desc: "Capture every experience, skill, and project in a clean structured format.",
    },
    {
      icon: ScanLine,
      title: "Instant ATS match analysis",
      desc: "See exactly how well your resume matches any job description in seconds.",
    },
    {
      icon: Sparkles,
      title: "AI tailoring with full transparency",
      desc: "AI rewrites your resume per job — every change explained, nothing hidden.",
    },
    {
      icon: FileDown,
      title: "ATS-friendly PDF & DOCX export",
      desc: "Export clean, parseable resumes ready for any applicant tracking system.",
    },
  ];

  return (
    <div className="animate-gradient relative isolate hidden h-full overflow-hidden bg-gradient-to-br from-primary via-blue-600 to-blue-800 text-primary-foreground lg:flex lg:flex-col lg:justify-between lg:p-10 xl:p-14">
      {/* Decorative gradient blobs */}
      <div
        aria-hidden
        className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-white/15 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-32 -right-24 h-[28rem] w-[28rem] rounded-full bg-blue-300/25 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute right-1/3 top-1/4 h-48 w-48 rounded-full bg-cyan-300/10 blur-3xl"
      />
      {/* Dot grid pattern */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.18]"
        style={{
          backgroundImage:
            "radial-gradient(circle, rgba(255,255,255,0.6) 1px, transparent 1px)",
          backgroundSize: "22px 22px",
        }}
      />

      {/* Logo + tagline */}
      <div className="relative flex items-center gap-3">
        <div className="flex size-11 items-center justify-center rounded-xl bg-white/15 backdrop-blur ring-1 ring-white/30">
          <FileText className="size-6" />
        </div>
        <div>
          <div className="text-xl font-semibold tracking-tight">Resumate</div>
          <div className="text-xs text-primary-foreground/70">
            AI Resume & Job Application Assistant
          </div>
        </div>
      </div>

      {/* Hero copy */}
      <div className="relative max-w-md space-y-6">
        <h1 className="text-balance text-3xl font-bold leading-tight xl:text-4xl">
          Land your dream job with AI-tailored resumes.
        </h1>
        <p className="text-pretty text-sm text-primary-foreground/80 xl:text-base">
          Upload once, tailor instantly. Resumate parses your resume, scores it
          against any job, and rewrites it for maximum ATS impact — with full
          transparency.
        </p>

        <ul className="space-y-4">
          {features.map((f) => (
            <li key={f.title} className="flex gap-3">
              <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/15 ring-1 ring-white/20 backdrop-blur">
                <f.icon className="size-5" />
              </div>
              <div>
                <div className="text-sm font-semibold">{f.title}</div>
                <div className="text-xs text-primary-foreground/70">
                  {f.desc}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* Footer */}
      <div className="relative flex items-center gap-2 text-xs text-primary-foreground/70">
        <ShieldCheck className="size-4" />
        <span>Your data stays private — never sold, never shared.</span>
      </div>
    </div>
  );
}

/* ---------- Forgot Password panel ---------- */
function ForgotPasswordPanel({ onBack }: { onBack: () => void }) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSend(ev: React.FormEvent) {
    ev.preventDefault();
    if (!EMAIL_RE.test(email)) {
      return;
    }
    setLoading(true);
    try {
      const { auth } = await import("@/lib/firebase-client");
      if (!auth) throw new Error("Firebase Auth is not initialized.");
      const { sendPasswordResetEmail } = await import("firebase/auth");
      await sendPasswordResetEmail(auth, email);
      setSent(true);
    } catch (err: any) {
      toast.error(err.message || "Failed to send reset email.");
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <div className="space-y-4 text-center py-4">
        <div className="flex justify-center">
          <div className="flex size-14 items-center justify-center rounded-full bg-emerald-100">
            <CheckCircle2 className="size-7 text-emerald-600" />
          </div>
        </div>
        <div>
          <p className="font-semibold">Check your inbox</p>
          <p className="text-sm text-muted-foreground mt-1">
            We sent a password reset link to <span className="font-medium text-foreground">{email}</span>.
          </p>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="text-sm text-primary hover:underline font-medium"
        >
          ← Back to sign in
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSend} className="space-y-4">
      <div className="space-y-1">
        <p className="text-sm text-muted-foreground">
          Enter your email and we'll send you a link to reset your password.
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="reset-email">Email</Label>
        <div className="relative">
          <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="reset-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            className="pl-9"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
      </div>
      <Button type="submit" className="w-full" disabled={loading || !EMAIL_RE.test(email)}>
        {loading && <Loader2 className="size-4 animate-spin" />}
        {loading ? "Sending…" : "Send reset link"}
      </Button>
      <button
        type="button"
        onClick={onBack}
        className="block w-full text-center text-sm text-muted-foreground hover:text-foreground"
      >
        ← Back to sign in
      </button>
    </form>
  );
}

/* ---------- Sign In form ---------- */
function SignInForm({
  onSwitch,
  onForgotPassword,
  isFirebaseEnabled,
}: {
  onSwitch: () => void;
  onForgotPassword: () => void;
  isFirebaseEnabled: boolean;
}) {
  const { setAuthed, setView } = useApp();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>(
    {}
  );
  const [loading, setLoading] = useState(false);
  const [sendLinkLoading, setSendLinkLoading] = useState(false);

  function validate() {
    const e: { email?: string; password?: string } = {};
    if (!EMAIL_RE.test(email)) e.email = "Please enter a valid email address.";
    if (password.length < 8)
      e.password = "Password must be at least 8 characters.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function onSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    if (!validate()) return;
    setLoading(true);
    try {
      if (isFirebaseEnabled) {
        const { auth } = await import("@/lib/firebase-client");
        if (!auth) throw new Error("Firebase Auth is not initialized");
        const { signInWithEmailAndPassword } = await import("firebase/auth");
        const userCredential = await signInWithEmailAndPassword(auth, email, password);
        const idToken = await userCredential.user.getIdToken();

        const res = await api<{
          id: string;
          email: string;
          name: string | null;
          onboardingComplete: boolean;
          onboardingStep: number;
        }>("/api/auth/firebase", {
          method: "POST",
          body: JSON.stringify({ idToken }),
        });
        setAuthed(true);
        toast.success(`Welcome back${res.name ? `, ${res.name}` : ""}!`);
        setView(res.onboardingComplete ? "overview" : "onboarding");
      } else {
        const res = await api<{
          id: string;
          email: string;
          name: string | null;
          onboardingComplete: boolean;
          onboardingStep: number;
        }>("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password }),
        });
        setAuthed(true);
        toast.success(`Welcome back${res.name ? `, ${res.name}` : ""}!`);
        setView(res.onboardingComplete ? "overview" : "onboarding");
      }
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
          ? err.message
          : "Unable to sign in. Please try again.";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  async function handleSendEmailLink(ev: React.MouseEvent) {
    ev.preventDefault();
    if (!EMAIL_RE.test(email)) {
      toast.error("Please enter a valid email address first.");
      return;
    }
    setSendLinkLoading(true);
    try {
      const { auth } = await import("@/lib/firebase-client");
      if (!auth) throw new Error("Firebase Auth is not initialized.");
      const { sendSignInLinkToEmail } = await import("firebase/auth");

      const actionCodeSettings = {
        url: window.location.origin + window.location.pathname,
        handleCodeInApp: true,
      };

      await sendSignInLinkToEmail(auth, email, actionCodeSettings);
      window.localStorage.setItem("emailForSignIn", email);
      toast.success("Sign-in link sent! Please check your email inbox.");
    } catch (err: any) {
      toast.error(err.message || "Failed to send sign-in link.");
    } finally {
      setSendLinkLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor="signin-email">Email</Label>
        <div className="relative">
          <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="signin-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            className="pl-9"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={!!errors.email}
          />
        </div>
        {errors.email && (
          <p className="text-xs text-destructive">{errors.email}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="signin-password">Password</Label>
          <div className="flex items-center gap-3">
            {isFirebaseEnabled && (
              <button
                type="button"
                onClick={handleSendEmailLink}
                disabled={sendLinkLoading}
                className="text-xs text-muted-foreground hover:text-primary hover:underline"
              >
                {sendLinkLoading ? "Sending link…" : "Passwordless link"}
              </button>
            )}
            {isFirebaseEnabled && (
              <button
                type="button"
                onClick={onForgotPassword}
                className="text-xs text-primary hover:underline font-medium"
              >
                Forgot password?
              </button>
            )}
          </div>
        </div>
        <div className="relative">
          <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="signin-password"
            type={showPw ? "text" : "password"}
            autoComplete="current-password"
            placeholder="••••••••"
            className="pl-9 pr-9"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={!!errors.password}
          />
          <button
            type="button"
            onClick={() => setShowPw((v) => !v)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            aria-label={showPw ? "Hide password" : "Show password"}
          >
            {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
        {errors.password && (
          <p className="text-xs text-destructive">{errors.password}</p>
        )}
      </div>

      <Button type="submit" className="w-full" disabled={loading}>
        {loading && <Loader2 className="size-4 animate-spin" />}
        {loading ? "Signing in…" : "Sign in"}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        Don&apos;t have an account?{" "}
        <button
          type="button"
          onClick={onSwitch}
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Sign up
        </button>
      </p>
    </form>
  );
}

/* ---------- Sign Up form ---------- */
function SignUpForm({
  onSwitch,
  isFirebaseEnabled,
}: {
  onSwitch: () => void;
  isFirebaseEnabled: boolean;
}) {
  const { setAuthed, setView } = useApp();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [errors, setErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
  }>({});
  const [loading, setLoading] = useState(false);

  const strength = scorePassword(password);

  function validate() {
    const e: typeof errors = {};
    if (name.trim().length < 1) e.name = "Please enter your name.";
    if (!EMAIL_RE.test(email)) e.email = "Please enter a valid email address.";
    if (password.length < 8)
      e.password = "Password must be at least 8 characters.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function onSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    if (!validate()) return;
    setLoading(true);
    try {
      if (isFirebaseEnabled) {
        const { auth } = await import("@/lib/firebase-client");
        if (!auth) throw new Error("Firebase Auth is not initialized");

        const { createUserWithEmailAndPassword, updateProfile } = await import("firebase/auth");
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);

        await updateProfile(userCredential.user, {
          displayName: name.trim(),
        });

        const idToken = await userCredential.user.getIdToken();

        const res = await api<{
          id: string;
          email: string;
          name: string | null;
          onboardingComplete: boolean;
          onboardingStep: number;
        }>("/api/auth/firebase", {
          method: "POST",
          body: JSON.stringify({ idToken, name: name.trim() }),
        });

        setAuthed(true);
        toast.success(`Account created. Welcome${res.name ? `, ${res.name}` : ""}!`);
        setView("onboarding");
      } else {
        const res = await api<{
          id: string;
          email: string;
          name: string | null;
          onboardingComplete: boolean;
          onboardingStep: number;
        }>("/api/auth/register", {
          method: "POST",
          body: JSON.stringify({ name: name.trim(), email, password }),
        });
        setAuthed(true);
        toast.success(`Account created. Welcome${res.name ? `, ${res.name}` : ""}!`);
        setView("onboarding");
      }
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
          ? err.message
          : "Unable to create account. Please try again.";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor="signup-name">Full name</Label>
        <div className="relative">
          <UserIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="signup-name"
            type="text"
            autoComplete="name"
            placeholder="Jane Doe"
            className="pl-9"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={!!errors.name}
          />
        </div>
        {errors.name && <p className="text-xs text-destructive">{errors.name}</p>}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="signup-email">Email</Label>
        <div className="relative">
          <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="signup-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            className="pl-9"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={!!errors.email}
          />
        </div>
        {errors.email && (
          <p className="text-xs text-destructive">{errors.email}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="signup-password">Password</Label>
        <div className="relative">
          <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="signup-password"
            type={showPw ? "text" : "password"}
            autoComplete="new-password"
            placeholder="At least 8 characters"
            className="pl-9 pr-9"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={!!errors.password}
          />
          <button
            type="button"
            onClick={() => setShowPw((v) => !v)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            aria-label={showPw ? "Hide password" : "Show password"}
          >
            {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>

        {/* Strength meter */}
        <div className="flex items-center gap-2 pt-0.5">
          <div className="flex h-1.5 flex-1 gap-1">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className={`h-full flex-1 rounded-full transition-colors ${
                  i < strength.score
                    ? STRENGTH_COLORS[strength.score]
                    : "bg-muted"
                }`}
              />
            ))}
          </div>
          <span
            className={`w-12 text-right text-xs font-medium ${
              STRENGTH_TEXT[strength.score]
            }`}
          >
            {strength.label}
          </span>
        </div>

        {errors.password && (
          <p className="text-xs text-destructive">{errors.password}</p>
        )}
      </div>

      <Button type="submit" className="w-full" disabled={loading}>
        {loading && <Loader2 className="size-4 animate-spin" />}
        {loading ? "Creating account…" : "Create account"}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <button
          type="button"
          onClick={onSwitch}
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Sign in
        </button>
      </p>
    </form>
  );
}

/* ---------- Main view ---------- */
export function AuthView() {
  const { setAuthed, setView } = useApp();
  const [tab, setTab] = useState<TabKey>("signin");
  const [showReset, setShowReset] = useState(false);
  const [isFirebaseEnabled, setIsFirebaseEnabled] = useState(false);

  React.useEffect(() => {
    fetch("/api/auth/providers")
      .then((r) => r.json())
      .then((data) => {
        setIsFirebaseEnabled(!!data.firebase);
      })
      .catch((e) => console.error("Error fetching providers:", e));
  }, []);

  React.useEffect(() => {
    const checkEmailLink = async () => {
      try {
        const { auth } = await import("@/lib/firebase-client");
        if (!auth) return;
        const { isSignInWithEmailLink, signInWithEmailLink } = await import("firebase/auth");
        if (isSignInWithEmailLink(auth, window.location.href)) {
          let email = window.localStorage.getItem("emailForSignIn");
          if (!email) {
            email = window.prompt("Please provide your email for confirmation");
          }
          if (email) {
            toast.loading("Completing passwordless sign-in...");
            const result = await signInWithEmailLink(auth, email, window.location.href);
            window.localStorage.removeItem("emailForSignIn");
            const idToken = await result.user.getIdToken();

            const res = await api<{
              id: string;
              email: string;
              name: string | null;
              onboardingComplete: boolean;
              onboardingStep: number;
            }>("/api/auth/firebase", {
              method: "POST",
              body: JSON.stringify({ idToken }),
            });

            setAuthed(true);
            toast.dismiss();
            toast.success(`Welcome back ${res.name || res.email}!`);
            setView(res.onboardingComplete ? "overview" : "onboarding");
          }
        }
      } catch (err: any) {
        console.error("Email link sign in error:", err);
        toast.dismiss();
        toast.error(err.message || "Failed to sign in with email link.");
      }
    };
    checkEmailLink();
  }, [setAuthed, setView]);

  async function handleOAuthSignIn(providerName: "google" | "github") {
    try {
      const { auth } = await import("@/lib/firebase-client");
      if (!auth) {
        toast.error("Firebase Auth not initialized.");
        return;
      }
      const { GoogleAuthProvider, GithubAuthProvider, signInWithPopup } = await import("firebase/auth");
      
      const provider = providerName === "google" 
        ? new GoogleAuthProvider() 
        : new GithubAuthProvider();
        
      if (providerName === "github") {
        (provider as any).addScope("user:email");
      }

      const userCredential = await signInWithPopup(auth, provider);
      const idToken = await userCredential.user.getIdToken();

      const res = await api<{
        id: string;
        email: string;
        name: string | null;
        onboardingComplete: boolean;
        onboardingStep: number;
      }>("/api/auth/firebase", {
        method: "POST",
        body: JSON.stringify({ idToken }),
      });

      setAuthed(true);
      toast.success(`Signed in successfully as ${res.name || res.email}!`);
      setView(res.onboardingComplete ? "overview" : "onboarding");
    } catch (err: any) {
      console.error("OAuth sign-in error:", err);
      if (err.code === "auth/account-exists-with-different-credential" || err.message?.includes("account-exists-with-different-credential")) {
        toast.error("An account with this email already exists using a different sign-in method (Google or Email/Password). Please sign in using your original method.");
      } else {
        toast.error(err.message || "Failed to sign in with OAuth provider.");
      }
    }
  }

  const GoogleIcon = () => (
    <svg className="mr-2 h-4 w-4 shrink-0" aria-hidden="true" focusable="false" role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 488 512">
      <path fill="currentColor" d="M488 261.8C488 403.3 391.1 504 248 504 110.8 504 0 393.2 0 256S110.8 8 248 8c66.8 0 123 24.5 166.3 64.9l-67.5 64.9C258.5 52.6 94.3 116.6 94.3 256c0 86.5 69.1 156.6 153.7 156.6 98.2 0 135-70.4 140.8-106.9H248v-85.3h236.1c2.3 12.7 3.9 24.9 3.9 41.4z"></path>
    </svg>
  );

  return (
    <div className="grid min-h-screen w-full grid-cols-1 bg-background lg:grid-cols-2">
      <BrandPanel />

      {/* Right side: auth card */}
      <div className="flex flex-col items-center justify-center px-4 py-10 sm:px-6 lg:px-10">
        {/* Compact brand header (mobile only) */}
        <div className="mb-6 flex w-full max-w-md items-center gap-3 lg:hidden">
          <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <FileText className="size-5" />
          </div>
          <div>
            <div className="text-lg font-semibold tracking-tight">Resumate</div>
            <div className="text-xs text-muted-foreground">
              AI Resume & Job Application Assistant
            </div>
          </div>
        </div>

        <Card className="w-full max-w-md shadow-sm">
          <CardHeader className="gap-1.5">
            <CardTitle className="text-2xl">
              {showReset ? "Reset password" : tab === "signin" ? "Welcome back" : "Create your account"}
            </CardTitle>
            <CardDescription>
              {showReset
                ? "We'll send a reset link to your inbox."
                : tab === "signin"
                ? "Sign in to continue building your tailored resumes."
                : "Start tailoring smarter resumes in just a minute."}
            </CardDescription>
          </CardHeader>

          <CardContent>
            {showReset ? (
              <ForgotPasswordPanel onBack={() => setShowReset(false)} />
            ) : (
            <Tabs
              value={tab}
              onValueChange={(v) => setTab(v as TabKey)}
              className="w-full"
            >
              <TabsList className="w-full">
                <TabsTrigger value="signin" className="flex-1">
                  Sign In
                </TabsTrigger>
                <TabsTrigger value="signup" className="flex-1">
                  Create Account
                </TabsTrigger>
              </TabsList>

              <TabsContent value="signin" className="pt-6">
                <SignInForm onSwitch={() => setTab("signup")} onForgotPassword={() => setShowReset(true)} isFirebaseEnabled={isFirebaseEnabled} />
              </TabsContent>
              <TabsContent value="signup" className="pt-6">
                <SignUpForm onSwitch={() => setTab("signin")} isFirebaseEnabled={isFirebaseEnabled} />
              </TabsContent>
            </Tabs>
            )}

            {!showReset && isFirebaseEnabled && (
              <>
                <div className="relative my-4 flex items-center justify-center">
                  <div className="absolute inset-0 flex items-center">
                    <Separator />
                  </div>
                  <span className="relative bg-background px-3 text-xs uppercase text-muted-foreground">
                    Or continue with
                  </span>
                </div>
                <div className="flex flex-col gap-2">
                  <Button
                    variant="outline"
                    type="button"
                    onClick={() => handleOAuthSignIn("google")}
                    className="w-full"
                  >
                    <GoogleIcon />
                    Google
                  </Button>
                  <Button
                    variant="outline"
                    type="button"
                    onClick={() => handleOAuthSignIn("github")}
                    className="w-full"
                  >
                    <Github className="mr-2 h-4 w-4" />
                    GitHub
                  </Button>
                </div>
              </>
            )}

            {!showReset && (
              <>
                <Separator className="my-6" />
                <div className="flex items-start gap-2 text-center">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    By continuing you agree to our{" "}
                    <span className="font-medium text-foreground">Terms</span> &{" "}
                    <span className="font-medium text-foreground">Privacy Policy</span>.
                    Your resume data is encrypted and never shared.
                  </p>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} Resumate. All rights reserved.
        </p>
      </div>
    </div>
  );
}

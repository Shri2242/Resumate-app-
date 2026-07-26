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

type TabKey = "signin" | "signup";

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

/* ---------- Sign In form ---------- */
function SignInForm({ onSwitch }: { onSwitch: () => void }) {
  const { setAuthed, setView } = useApp();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>(
    {}
  );
  const [loading, setLoading] = useState(false);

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
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : "Unable to sign in. Please try again.";
      toast.error(msg);
    } finally {
      setLoading(false);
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
        <Label htmlFor="signin-password">Password</Label>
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
function SignUpForm({ onSwitch }: { onSwitch: () => void }) {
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
    } catch (err) {
      const msg =
        err instanceof ApiError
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
  const [tab, setTab] = useState<TabKey>("signin");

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
              {tab === "signin" ? "Welcome back" : "Create your account"}
            </CardTitle>
            <CardDescription>
              {tab === "signin"
                ? "Sign in to continue building your tailored resumes."
                : "Start tailoring smarter resumes in just a minute."}
            </CardDescription>
          </CardHeader>

          <CardContent>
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
                <SignInForm onSwitch={() => setTab("signup")} />
              </TabsContent>
              <TabsContent value="signup" className="pt-6">
                <SignUpForm onSwitch={() => setTab("signin")} />
              </TabsContent>
            </Tabs>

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
          </CardContent>
        </Card>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} Resumate. All rights reserved.
        </p>
      </div>
    </div>
  );
}

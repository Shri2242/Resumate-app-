"use client";

import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  FileText,
  LayoutTemplate,
  Target,
  Sparkles,
  Mail,
  History,
  Briefcase,
  Settings,
  LogOut,
  Menu,
  X,
  Moon,
  Sun,
  Monitor,
  FileSignature,
  ChevronRight,
  Search,
  Download,
  Layers,
  HelpCircle,
  Send,
} from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetTrigger,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { api } from "@/lib/api-client";
import { useApp, type View } from "@/lib/store";
import { AuthView } from "@/components/views/auth-view";
import { OnboardingView } from "@/components/views/onboarding-view";
import { OverviewView } from "@/components/views/overview-view";
import { ResumeView } from "@/components/views/resume-view";
import { TemplatesView } from "@/components/views/templates-view";
import { AnalyzeView } from "@/components/views/analyze-view";
import { TailorView } from "@/components/views/tailor-view";
import { BulkTailorView } from "@/components/views/bulk-tailor-view";
import { CoverLetterView } from "@/components/views/cover-letter-view";
import { CoverLetterHistoryView } from "@/components/views/cover-letter-history-view";
import { HistoryView } from "@/components/views/history-view";
import { ApplicationsView } from "@/components/views/applications-view";
import { SettingsView } from "@/components/views/settings-view";
import { ExportHistoryView } from "@/components/views/export-history-view";
import { InterviewPrepView } from "@/components/views/interview-prep-view";
import { OutreachView } from "@/components/views/outreach-view";
import { CommandPalette } from "@/components/command-palette";
import { CompletionMeter } from "@/components/completion-meter";
import { OnboardingTour } from "@/components/onboarding-tour";
import { ShortcutHelp } from "@/components/shortcut-help";
import type { SessionUser } from "@/types";

interface NavItem {
  id: View;
  label: string;
  icon: React.ReactNode;
  group: "main" | "tools" | "account";
}

const NAV: NavItem[] = [
  { id: "overview", label: "Dashboard", icon: <LayoutDashboard className="h-4 w-4" />, group: "main" },
  { id: "resume", label: "Master Resume", icon: <FileText className="h-4 w-4" />, group: "main" },
  { id: "templates", label: "Templates", icon: <LayoutTemplate className="h-4 w-4" />, group: "main" },
  { id: "analyze", label: "New Analysis", icon: <Target className="h-4 w-4" />, group: "tools" },
  { id: "tailor", label: "Tailor Resume", icon: <Sparkles className="h-4 w-4" />, group: "tools" },
  { id: "bulk-tailor", label: "Bulk Tailoring", icon: <Layers className="h-4 w-4" />, group: "tools" },
  { id: "cover-letter", label: "Cover Letter", icon: <FileSignature className="h-4 w-4" />, group: "tools" },
  { id: "cover-letters", label: "Letter History", icon: <Mail className="h-4 w-4" />, group: "tools" },
  { id: "applications", label: "Applications", icon: <Briefcase className="h-4 w-4" />, group: "tools" },
  { id: "interview-prep", label: "Interview Prep", icon: <HelpCircle className="h-4 w-4" />, group: "tools" },
  { id: "outreach", label: "Outreach Generator", icon: <Send className="h-4 w-4" />, group: "tools" },
  { id: "history", label: "Version History", icon: <History className="h-4 w-4" />, group: "tools" },
  { id: "exports", label: "Export History", icon: <Download className="h-4 w-4" />, group: "tools" },
  { id: "settings", label: "Settings", icon: <Settings className="h-4 w-4" />, group: "account" },
];

export default function Home() {
  const {
    view,
    setView,
    authed,
    setAuthed,
    user,
    setUser,
    sidebarOpen,
    setSidebarOpen,
  } = useApp();
  const { theme, setTheme } = useTheme();
  const [booting, setBooting] = useState(true);

  // Initial session check
  useEffect(() => {
    api<{ user: SessionUser | null }>("/api/auth/me")
      .then(({ user: u }) => {
        if (u) {
          setUser(u);
          setAuthed(true);
          const params = new URLSearchParams(window.location.search);
          const urlView = params.get("view") as View | null;
          const urlJobId = params.get("jobId");
          if (urlJobId) {
            useApp.getState().setActiveJobId(urlJobId);
          }
          if (urlView) {
            setView(urlView);
          } else {
            setView(u.onboardingComplete ? "overview" : "onboarding");
          }
        } else {
          setAuthed(false);
          setView("auth");
        }
      })
      .catch(() => {
        setAuthed(false);
        setView("auth");
      })
      .finally(() => setBooting(false));
  }, [setAuthed, setUser, setView]);

  // Listen for 401 Unauthorized events from the API client
  // (session expired) and redirect to login.
  useEffect(() => {
    const handleUnauthorized = async () => {
      setUser(null);
      setAuthed(false);
      setView("auth");
      try {
        const { signOutFirebase } = await import("@/lib/firebase-client");
        await signOutFirebase();
      } catch (err) {
        console.error("Firebase signout error on unauthorized:", err);
      }
      // Show a toast (lazy import to avoid circular deps)
      import("sonner").then(({ toast }) => {
        toast.error("Your session has expired. Please sign in again.");
      });
    };
    window.addEventListener("auth:unauthorized", handleUnauthorized);
    return () =>
      window.removeEventListener("auth:unauthorized", handleUnauthorized);
  }, [setAuthed, setUser, setView]);

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground">Loading Resumate…</p>
        </div>
      </div>
    );
  }

  // Not authenticated → show auth view full screen
  if (!authed || view === "auth") {
    return <AuthView />;
  }

  // Onboarding flow (full screen, no app shell)
  if (view === "onboarding") {
    return <OnboardingView />;
  }

  // Authenticated app shell with sidebar + content + sticky footer
  const currentNav = NAV.find((n) => n.id === view);
  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <div className="flex flex-1">
        {/* Desktop sidebar */}
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r bg-sidebar lg:flex">
          <SidebarContent
            view={view}
            setView={setView}
            user={user}
            onLogout={async () => {
              try {
                await api("/api/auth/logout", { method: "POST" });
                const { signOutFirebase } = await import("@/lib/firebase-client");
                await signOutFirebase();
              } catch (err) {
                console.error("Logout error:", err);
              }
              setUser(null);
              setAuthed(false);
              setView("auth");
            }}
          />
        </aside>

        {/* Mobile sidebar (Sheet) */}
        <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
          <SheetContent side="left" className="w-72 p-0">
            <SheetHeader className="sr-only">
              <SheetTitle>Navigation</SheetTitle>
            </SheetHeader>
            <SidebarContent
              view={view}
              setView={(v) => {
                setView(v);
                setSidebarOpen(false);
              }}
              user={user}
              onLogout={async () => {
                try {
                  await api("/api/auth/logout", { method: "POST" });
                  const { signOutFirebase } = await import("@/lib/firebase-client");
                  await signOutFirebase();
                } catch (err) {
                  console.error("Logout error:", err);
                }
                setUser(null);
                setAuthed(false);
                setView("auth");
                setSidebarOpen(false);
              }}
            />
          </SheetContent>
        </Sheet>

        {/* Main content */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Topbar */}
          <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/60 sm:px-6">
            <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="lg:hidden"
                  aria-label="Open menu"
                >
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
            </Sheet>

            {/* Breadcrumb */}
            <div className="flex items-center gap-1.5 text-sm">
              <span className="text-muted-foreground">Resumate</span>
              <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50" />
              <span className="font-medium">{currentNav?.label ?? "Dashboard"}</span>
            </div>

            <div className="ml-auto flex items-center gap-2">
              {/* Command palette trigger */}
              <button
                onClick={() => {
                  // Toggle via simulated hotkey
                  const ev = new KeyboardEvent("keydown", {
                    key: "k",
                    metaKey: true,
                    bubbles: true,
                  });
                  window.dispatchEvent(ev);
                }}
                className="hidden items-center gap-2 rounded-lg border bg-muted/50 px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:flex"
                aria-label="Open command palette"
              >
                <Search className="h-3.5 w-3.5" />
                <span>Search…</span>
                <kbd className="inline-flex h-4 items-center gap-0.5 rounded border bg-background px-1 font-mono text-[10px] font-medium">
                  ⌘K
                </kbd>
              </button>

              {/* Theme toggle */}
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9"
                onClick={() =>
                  setTheme(theme === "dark" ? "light" : "dark")
                }
                aria-label="Toggle theme"
              >
                <Sun className="h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
                <Moon className="absolute h-4 w-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
              </Button>

              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9"
                onClick={() => setTheme("system")}
                aria-label="System theme"
              >
                <Monitor className="h-4 w-4" />
              </Button>

              <Separator orientation="vertical" className="h-6" />

              {/* User chip */}
              <button
                onClick={() => setView("settings")}
                className="flex items-center gap-2 rounded-full border bg-background px-2 py-1 transition-colors hover:bg-muted"
              >
                <Avatar className="h-7 w-7">
                  <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
                    {user?.name?.[0]?.toUpperCase() ??
                      user?.email?.[0]?.toUpperCase() ??
                      "U"}
                  </AvatarFallback>
                </Avatar>
                <span className="hidden max-w-[120px] truncate text-sm font-medium sm:inline">
                  {user?.name ?? user?.email}
                </span>
              </button>
            </div>
          </header>

          {/* View content */}
          <main className="flex-1 p-4 sm:p-6 lg:p-8">
            <div className="mx-auto max-w-7xl">
              {view === "overview" && <OverviewView />}
              {view === "resume" && <ResumeView />}
              {view === "templates" && <TemplatesView />}
              {view === "analyze" && <AnalyzeView />}
              {view === "tailor" && <TailorView />}
              {view === "bulk-tailor" && <BulkTailorView />}
              {view === "cover-letter" && <CoverLetterView />}
              {view === "cover-letters" && <CoverLetterHistoryView />}
              {view === "applications" && <ApplicationsView />}
              {view === "interview-prep" && <InterviewPrepView />}
              {view === "outreach" && <OutreachView />}
              {view === "history" && <HistoryView />}
              {view === "exports" && <ExportHistoryView />}
              {view === "settings" && <SettingsView />}
            </div>
          </main>
        </div>
      </div>

      {/* Sticky footer */}
      <footer className="mt-auto border-t bg-background">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-4 text-xs text-muted-foreground sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <div className="flex h-5 w-5 items-center justify-center rounded bg-primary text-[10px] font-bold text-primary-foreground">
              R
            </div>
            <span>
              <strong className="font-semibold text-foreground">Resumate</strong> —
              AI Resume &amp; Job Application Assistant
            </span>
          </div>
          <div className="flex items-center gap-4">
            <span>One structured profile. Every application.</span>
            <Badge variant="outline" className="gap-1 text-[10px]">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              ATS-friendly
            </Badge>
          </div>
        </div>
      </footer>

      {/* Command palette (Cmd/Ctrl+K) */}
      <CommandPalette />

      {/* Onboarding tour (first-time users) */}
      <OnboardingTour />

      {/* Keyboard shortcut help (?) */}
      <ShortcutHelp />
    </div>
  );
}

function SidebarContent({
  view,
  setView,
  user,
  onLogout,
}: {
  view: View;
  setView: (v: View) => void;
  user: SessionUser | null;
  onLogout: () => void;
}) {
  const groups: { key: NavItem["group"]; label: string }[] = [
    { key: "main", label: "Workspace" },
    { key: "tools", label: "Tools" },
    { key: "account", label: "Account" },
  ];
  return (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className="flex h-16 items-center gap-2 border-b px-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground shadow-sm">
          R
        </div>
        <div className="leading-none">
          <p className="text-sm font-bold tracking-tight">Resumate</p>
          <p className="text-[10px] text-muted-foreground">AI Career Companion</p>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 space-y-5 overflow-y-auto p-3 scroll-thin">
        {groups.map((g) => (
          <div key={g.key}>
            <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
              {g.label}
            </p>
            <div className="space-y-0.5">
              {NAV.filter((n) => n.group === g.key).map((item) => {
                const active = view === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setView(item.id)}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      active
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                    }`}
                  >
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Profile completion meter */}
      <CompletionMeter />

      {/* Onboarding banner (only if onboarding incomplete) */}
      {user && !user.onboardingComplete && (
        <div className="mx-3 mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-900/50 dark:bg-amber-950/30">
          <p className="text-xs font-medium text-amber-800 dark:text-amber-200">
            Finish setup
          </p>
          <p className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-300/80">
            Complete onboarding to unlock the full workflow.
          </p>
          <Button
            size="sm"
            variant="outline"
            className="mt-2 h-7 w-full text-xs"
            onClick={() => setView("onboarding")}
          >
            Continue
          </Button>
        </div>
      )}

      {/* User footer */}
      <div className="border-t p-3">
        <div className="flex items-center gap-2 rounded-lg px-2 py-1.5">
          <Avatar className="h-8 w-8">
            <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
              {user?.name?.[0]?.toUpperCase() ??
                user?.email?.[0]?.toUpperCase() ??
                "U"}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-xs font-medium">
              {user?.name ?? "User"}
            </p>
            <p className="truncate text-[10px] text-muted-foreground">
              {user?.email}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
            onClick={onLogout}
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

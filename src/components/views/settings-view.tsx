"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import {
  Check,
  Download,
  Info,
  Loader2,
  LogOut,
  Monitor,
  Moon,
  Palette,
  ShieldCheck,
  Sun,
  Trash2,
  TriangleAlert,
  User,
  Upload,
  FileJson,
  PlayCircle,
  Keyboard,
} from "lucide-react";
import { toast } from "sonner";

import { api } from "@/lib/api-client";
import { useApp } from "@/lib/store";
import type {
  CoverLetterLength,
  CoverLetterTone,
  Profile,
  TemplateId,
  UserSettings,
} from "@/types";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface SessionUser {
  id: string;
  email: string;
  name: string | null;
  onboardingComplete: boolean;
  onboardingStep: number;
}

const DEFAULT_SETTINGS: UserSettings = {
  defaultTemplate: "modern",
  defaultFormat: "pdf",
  coverLetterTone: "professional",
  coverLetterLength: "medium",
  autoDetect: true,
  aiAggressiveness: "balanced",
  theme: "system",
};

export function SettingsView() {
  const { setAuthed, setView } = useApp();
  const { setTheme } = useTheme();

  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Account actions
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, uRes] = await Promise.all([
        api<{ settings: UserSettings }>("/api/settings"),
        api<{ user: SessionUser | null }>("/api/auth/me"),
      ]);
      setSettings(sRes.settings);
      if (uRes.user) setUser(uRes.user);
      // Sync next-themes with stored preference on mount
      if (sRes.settings.theme) setTheme(sRes.settings.theme);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load settings");
    } finally {
      setLoading(false);
    }
  }, [setTheme]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const showSaved = useCallback(() => {
    setSavedAt(Date.now());
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    savedTimerRef.current = setTimeout(() => setSavedAt(null), 1800);
  }, []);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    };
  }, []);

  // Generic debounced save for a single field.
  const saveField = useCallback(
    async <K extends keyof UserSettings>(
      key: K,
      value: UserSettings[K],
      opts?: { skipToast?: boolean }
    ) => {
      setSavingKey(key as string);
      try {
        const res = await api<{ settings: UserSettings }>("/api/settings", {
          method: "PUT",
          body: JSON.stringify({ [key]: value } as Partial<UserSettings>),
        });
        setSettings(res.settings);
        if (!opts?.skipToast) {
          showSaved();
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to save");
        // revert optimistically to last known settings
      } finally {
        setSavingKey(null);
      }
    },
    [showSaved]
  );

  // Helpers to update local state immediately + save.
  function update<K extends keyof UserSettings>(key: K, value: UserSettings[K]) {
    setSettings((prev) => ({ ...prev, [key]: value }));
    saveField(key, value);
  }

  function updateTheme(value: "light" | "dark" | "system") {
    setSettings((prev) => ({ ...prev, theme: value }));
    setTheme(value);
    saveField("theme", value);
  }

  async function handleExportAllData() {
    setExporting(true);
    try {
      const [resumeRes, versionsRes, appsRes] = await Promise.all([
        api<{ profile: Profile | null }>("/api/resume"),
        api<{ items: unknown[] }>("/api/history/versions"),
        api<{ items: unknown[] }>("/api/history/applications"),
      ]);
      const bundle = {
        exportedAt: new Date().toISOString(),
        user: user
          ? { id: user.id, email: user.email, name: user.name }
          : null,
        profile: resumeRes.profile,
        resumeVersions: versionsRes.items,
        applications: appsRes.items,
      };
      const blob = new Blob([JSON.stringify(bundle, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `resume-assistant-data-${new Date()
        .toISOString()
        .slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("All data exported");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Export failed");
    } finally {
      setExporting(false);
    }
  }

  async function handleExportProfile() {
    setExporting(true);
    try {
      const res = await fetch("/api/resume/export");
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = (res.headers.get("Content-Disposition") || "").match(
        /filename="?([^"]+)"?/
      )?.[1] || "profile.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Profile exported as JSON");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Export failed");
    } finally {
      setExporting(false);
    }
  }

  async function handleImportProfile(file: File) {
    setImporting(true);
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data.profile) {
        throw new Error("Invalid profile JSON — missing 'profile' field");
      }
      await api("/api/resume/import", {
        method: "POST",
        body: JSON.stringify(data),
      });
      toast.success("Profile imported successfully", {
        description: "Your master resume has been updated.",
      });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Import failed — invalid JSON"
      );
    } finally {
      setImporting(false);
      if (importInputRef.current) importInputRef.current.value = "";
    }
  }

  async function handleDeleteAccount() {
    // No delete API — clear session instead.
    setDeleteOpen(false);
    try {
      await api("/api/auth/logout", { method: "POST" });
      const { signOutFirebase } = await import("@/lib/firebase-client");
      await signOutFirebase();
    } catch {
      /* ignore */
    }
    toast.message("Account deletion is not available in this demo", {
      description: "You have been signed out instead.",
    });
    setAuthed(false);
    setView("auth");
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await api("/api/auth/logout", { method: "POST" });
      const { signOutFirebase } = await import("@/lib/firebase-client");
      await signOutFirebase();
      toast.success("Signed out");
      setAuthed(false);
      setView("auth");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sign out failed");
    } finally {
      setSigningOut(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-8 text-muted-foreground">
        <Loader2 className="size-8 animate-spin text-primary" />
        <p className="text-sm">Loading settings…</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage your preferences, appearance, and account.
          </p>
        </div>
        {savedAt && (
          <Badge
            variant="outline"
            className="self-start gap-1.5 border-green-500/30 bg-green-500/10 px-3 py-1 text-xs text-green-700 dark:text-green-400"
          >
            <Check className="size-3.5" /> Saved
          </Badge>
        )}
      </div>

      <div className="grid gap-6">
        {/* Preferences */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Palette className="size-4 text-primary" /> Preferences
            </CardTitle>
            <CardDescription>
              Defaults applied across resume tailoring, exports, and cover
              letters.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6">
            {/* Default template */}
            <div className="grid gap-2 sm:grid-cols-[200px_1fr] sm:items-center">
              <Label htmlFor="default-template" className="text-sm">
                Default template
              </Label>
              <Select
                value={settings.defaultTemplate}
                onValueChange={(v) =>
                  update("defaultTemplate", v as TemplateId)
                }
              >
                <SelectTrigger id="default-template" className="w-full sm:max-w-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="classic">Classic</SelectItem>
                  <SelectItem value="modern">Modern</SelectItem>
                  <SelectItem value="minimal">Minimal</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Default export format */}
            <div className="grid gap-2 sm:grid-cols-[200px_1fr] sm:items-start">
              <Label className="text-sm">Default export format</Label>
              <RadioGroup
                value={settings.defaultFormat}
                onValueChange={(v) =>
                  update("defaultFormat", v as "pdf" | "docx")
                }
                className="flex flex-wrap gap-4"
              >
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="pdf" id="fmt-pdf" />
                  <Label htmlFor="fmt-pdf" className="text-sm font-normal">
                    PDF (print-ready)
                  </Label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="docx" id="fmt-docx" />
                  <Label htmlFor="fmt-docx" className="text-sm font-normal">
                    DOCX (editable)
                  </Label>
                </div>
              </RadioGroup>
            </div>

            <Separator />

            {/* Cover letter tone */}
            <div className="grid gap-2 sm:grid-cols-[200px_1fr] sm:items-center">
              <Label htmlFor="cl-tone" className="text-sm">
                Cover letter tone
              </Label>
              <Select
                value={settings.coverLetterTone}
                onValueChange={(v) =>
                  update("coverLetterTone", v as CoverLetterTone)
                }
              >
                <SelectTrigger id="cl-tone" className="w-full sm:max-w-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="professional">Professional</SelectItem>
                  <SelectItem value="conversational">Conversational</SelectItem>
                  <SelectItem value="enthusiastic">Enthusiastic</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Cover letter length */}
            <div className="grid gap-2 sm:grid-cols-[200px_1fr] sm:items-center">
              <Label htmlFor="cl-length" className="text-sm">
                Cover letter length
              </Label>
              <Select
                value={settings.coverLetterLength}
                onValueChange={(v) =>
                  update("coverLetterLength", v as CoverLetterLength)
                }
              >
                <SelectTrigger id="cl-length" className="w-full sm:max-w-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="short">Short (1 paragraph)</SelectItem>
                  <SelectItem value="medium">Medium (3 paragraphs)</SelectItem>
                  <SelectItem value="long">Long (full page)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Separator />

            {/* Auto-detect */}
            <div className="grid gap-2 sm:grid-cols-[200px_1fr] sm:items-center">
              <Label htmlFor="auto-detect" className="text-sm">
                Auto-detect jobs
              </Label>
              <div className="flex items-center gap-3">
                <Switch
                  id="auto-detect"
                  checked={settings.autoDetect}
                  onCheckedChange={(v) => update("autoDetect", v)}
                />
                <span className="text-xs text-muted-foreground">
                  {settings.autoDetect
                    ? "On — auto-extract job details when you paste a description."
                    : "Off — manual entry only."}
                </span>
              </div>
            </div>

            {/* AI aggressiveness */}
            <div className="grid gap-2 sm:grid-cols-[200px_1fr] sm:items-center">
              <Label htmlFor="ai-aggr" className="text-sm">
                AI suggestion aggressiveness
              </Label>
              <Select
                value={settings.aiAggressiveness}
                onValueChange={(v) =>
                  update(
                    "aiAggressiveness",
                    v as "conservative" | "balanced" | "aggressive"
                  )
                }
              >
                <SelectTrigger id="ai-aggr" className="w-full sm:max-w-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="conservative">
                    Conservative — minimal edits
                  </SelectItem>
                  <SelectItem value="balanced">
                    Balanced — recommended
                  </SelectItem>
                  <SelectItem value="aggressive">
                    Aggressive — maximum rewrite
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {savingKey && (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 className="size-3 animate-spin" /> Saving…
              </p>
            )}
          </CardContent>
        </Card>

        {/* Appearance */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Monitor className="size-4 text-primary" /> Appearance
            </CardTitle>
            <CardDescription>
              Choose how the dashboard looks. System follows your OS setting.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-3">
              {(
                [
                  {
                    value: "light" as const,
                    label: "Light",
                    icon: <Sun className="size-4" />,
                  },
                  {
                    value: "dark" as const,
                    label: "Dark",
                    icon: <Moon className="size-4" />,
                  },
                  {
                    value: "system" as const,
                    label: "System",
                    icon: <Monitor className="size-4" />,
                  },
                ]
              ).map((opt) => {
                const selected = settings.theme === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updateTheme(opt.value)}
                    className={`flex items-center gap-3 rounded-lg border p-3 text-left transition-all hover:bg-accent ${
                      selected
                        ? "border-primary bg-primary/5 ring-1 ring-primary"
                        : "border-border"
                    }`}
                  >
                    <div
                      className={`flex size-9 items-center justify-center rounded-md ${
                        selected
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {opt.icon}
                    </div>
                    <div className="flex-1">
                      <div className="text-sm font-medium">{opt.label}</div>
                    </div>
                    {selected && (
                      <Check className="size-4 text-primary" />
                    )}
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Account */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <User className="size-4 text-primary" /> Account
            </CardTitle>
            <CardDescription>
              Your account details and data controls.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="acc-email" className="text-xs text-muted-foreground">
                  Email
                </Label>
                <Input
                  id="acc-email"
                  value={user?.email ?? ""}
                  readOnly
                  disabled
                  className="bg-muted/40"
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="acc-name" className="text-xs text-muted-foreground">
                  Name
                </Label>
                <Input
                  id="acc-name"
                  value={user?.name ?? ""}
                  readOnly
                  disabled
                  className="bg-muted/40"
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Account profile management (name, email, password) is read-only in
              this demo.
            </p>

            <Separator />

            {/* Profile import/export */}
            <div className="rounded-lg border bg-gradient-card p-4">
              <div className="mb-3 flex items-center gap-2">
                <FileJson className="h-4 w-4 text-primary" />
                <p className="text-sm font-semibold">Profile Transfer</p>
              </div>
              <p className="mb-3 text-xs text-muted-foreground">
                Export your master resume as a JSON file to back it up or
                transfer it. Import a previously exported profile to restore or
                migrate your data.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExportProfile}
                  disabled={exporting}
                  className="gap-1.5"
                >
                  {exporting ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Download className="size-3.5" />
                  )}
                  Export profile
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => importInputRef.current?.click()}
                  disabled={importing}
                  className="gap-1.5"
                >
                  {importing ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Upload className="size-3.5" />
                  )}
                  Import profile
                </Button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImportProfile(f);
                  }}
                />
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">
                Importing replaces your current profile data.
              </p>
            </div>

            <Separator />

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-medium">Export all my data</p>
                <p className="text-xs text-muted-foreground">
                  Download a JSON bundle of your profile, resume versions, and
                  tracked applications.
                </p>
              </div>
              <Button
                variant="outline"
                onClick={handleExportAllData}
                disabled={exporting}
              >
                {exporting ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Download className="size-4" />
                )}
                Export data
              </Button>
            </div>

            <Separator />

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="flex items-center gap-1.5 text-sm font-medium text-destructive">
                  <TriangleAlert className="size-4" /> Delete account
                </p>
                <p className="text-xs text-muted-foreground">
                  Permanently remove your account and all associated data.
                </p>
              </div>
              <Button
                variant="destructive"
                onClick={() => setDeleteOpen(true)}
              >
                <Trash2 className="size-4" /> Delete account
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* About / Help */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Info className="size-4 text-primary" /> About &amp; Help
            </CardTitle>
            <CardDescription>
              Quick reference and session controls.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="rounded-lg bg-muted/40 p-4 text-sm leading-relaxed text-muted-foreground">
              <p className="mb-2 font-medium text-foreground">
                AI Resume &amp; Job Application Assistant
              </p>
              <p>
                Analyze any job description for ATS fit, generate a tailored
                resume and cover letter, export ATS-friendly PDF or DOCX, and
                track every application — all in one place.
              </p>
              <ul className="mt-3 space-y-1 text-xs">
                <li className="flex items-center gap-2">
                  <ShieldCheck className="size-3.5 text-green-600" /> Your data
                  is stored locally and only used to power your personal
                  assistant.
                </li>
                <li className="flex items-center gap-2">
                  <Info className="size-3.5 text-primary" /> Tip: paste the full
                  job description (including requirements) for best match
                  analysis.
                </li>
              </ul>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  try {
                    localStorage.removeItem("resumate-tour-completed");
                  } catch {
                    /* ignore */
                  }
                  toast.success("Tour will replay on next page load", {
                    description: "Reloading…",
                  });
                  setTimeout(() => window.location.reload(), 800);
                }}
                className="gap-1.5"
              >
                <PlayCircle className="size-3.5" />
                Replay tour
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  // Dispatch the "?" keydown to open the shortcut help
                  window.dispatchEvent(
                    new KeyboardEvent("keydown", { key: "?", bubbles: true })
                  );
                }}
                className="gap-1.5"
              >
                <Keyboard className="size-3.5" />
                Shortcuts
              </Button>
              <Button
                variant="outline"
                onClick={handleSignOut}
                disabled={signingOut}
              >
                {signingOut ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <LogOut className="size-4" />
                )}
                Sign out
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Delete account dialog */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete account?</AlertDialogTitle>
            <AlertDialogDescription>
              This demo does not include a permanent account-deletion API. On
              confirm, we&apos;ll sign you out of this session. Your data may
              still be present in the local demo database.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDeleteAccount();
              }}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              <Trash2 className="size-4" /> Continue
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

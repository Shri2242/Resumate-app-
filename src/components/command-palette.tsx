"use client";

import { useEffect, useState, useCallback } from "react";
import {
  LayoutDashboard,
  FileText,
  LayoutTemplate,
  Target,
  Sparkles,
  FileSignature,
  Briefcase,
  History,
  Settings,
  Search,
  Plus,
  Sun,
  Moon,
  Monitor,
  Command as CommandIcon,
  ArrowUp,
  Download,
  Mail,
  Layers,
  type LucideIcon,
} from "lucide-react";
import { useTheme } from "next-themes";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { useApp, type View } from "@/lib/store";
import { api } from "@/lib/api-client";

interface Action {
  id: string;
  label: string;
  hint?: string;
  icon: LucideIcon;
  shortcut?: string;
  group: "navigation" | "actions" | "recent" | "appearance";
  run: () => void;
  keywords?: string;
}

export function CommandPalette() {
  const { setView, setActiveJobId } = useApp();
  const { setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [recentJobs, setRecentJobs] = useState<
    Array<{ id: string; jobTitle: string; company: string; matchScore: number }>
  >([]);

  // Global Cmd/Ctrl+K listener
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
      // g + key shortcuts (vim-style nav) when not typing
      const tag = (e.target as HTMLElement)?.tagName;
      const typing = tag === "INPUT" || tag === "TEXTAREA" || (e.target as HTMLElement)?.isContentEditable;
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      const go = (v: View) => {
        e.preventDefault();
        setView(v);
      };
      if (e.key === "g") {
        // wait for next key — simple approach: set a flag
        const once = (ev: KeyboardEvent) => {
          const map: Record<string, View> = {
            d: "overview",
            r: "resume",
            t: "templates",
            a: "analyze",
            l: "tailor",
            c: "cover-letter",
            p: "applications",
            h: "history",
            s: "settings",
          };
          const v = map[ev.key.toLowerCase()];
          if (v) {
            ev.preventDefault();
            setView(v);
          }
          window.removeEventListener("keydown", once);
        };
        window.addEventListener("keydown", once, { once: true });
        setTimeout(() => window.removeEventListener("keydown", once), 1200);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [setView]);

  // Fetch recent jobs when palette opens
  useEffect(() => {
    if (!open) return;
    api<{ items: Array<{ id: string; jobTitle: string; company: string; matchScore: number }> }>(
      "/api/jobs"
    )
      .then((res) => setRecentJobs(res.items.slice(0, 5)))
      .catch(() => {});
  }, [open]);

  const nav = useCallback(
    (v: View) => {
      setView(v);
      setOpen(false);
    },
    [setView]
  );

  const actions: Action[] = [
    // Navigation
    { id: "nav-overview", label: "Dashboard", icon: LayoutDashboard, group: "navigation", shortcut: "G D", run: () => nav("overview"), keywords: "home overview" },
    { id: "nav-resume", label: "Master Resume", icon: FileText, group: "navigation", shortcut: "G R", run: () => nav("resume"), keywords: "editor profile cv" },
    { id: "nav-templates", label: "Templates", icon: LayoutTemplate, group: "navigation", shortcut: "G T", run: () => nav("templates"), keywords: "design layout" },
    { id: "nav-analyze", label: "New Job Analysis", icon: Target, group: "navigation", shortcut: "G A", run: () => nav("analyze"), keywords: "ats match job description" },
    { id: "nav-tailor", label: "Tailor Resume", icon: Sparkles, group: "navigation", shortcut: "G L", run: () => nav("tailor"), keywords: "ai customize optimize" },
    { id: "nav-bulk-tailor", label: "Bulk Tailoring", icon: Layers, group: "navigation", run: () => nav("bulk-tailor"), keywords: "batch multiple jobs" },
    { id: "nav-cover-letter", label: "Cover Letter", icon: FileSignature, group: "navigation", shortcut: "G C", run: () => nav("cover-letter"), keywords: "letter application" },
    { id: "nav-cover-letters", label: "Letter History", icon: Mail, group: "navigation", shortcut: "G L", run: () => nav("cover-letters"), keywords: "letters history past" },
    { id: "nav-applications", label: "Applications", icon: Briefcase, group: "navigation", shortcut: "G P", run: () => nav("applications"), keywords: "tracker jobs applied" },
    { id: "nav-history", label: "Version History", icon: History, group: "navigation", shortcut: "G H", run: () => nav("history"), keywords: "past versions resumes" },
    { id: "nav-exports", label: "Export History", icon: Download, group: "navigation", shortcut: "G E", run: () => nav("exports"), keywords: "downloads documents pdf docx" },
    { id: "nav-settings", label: "Settings", icon: Settings, group: "navigation", shortcut: "G S", run: () => nav("settings"), keywords: "preferences account" },
    // Actions
    { id: "act-new-analysis", label: "Analyze a new job", icon: Plus, group: "actions", run: () => nav("analyze"), keywords: "create paste jd" },
    // Appearance
    { id: "theme-light", label: "Theme: Light", icon: Sun, group: "appearance", run: () => { setTheme("light"); setOpen(false); }, keywords: "mode bright" },
    { id: "theme-dark", label: "Theme: Dark", icon: Moon, group: "appearance", run: () => { setTheme("dark"); setOpen(false); }, keywords: "mode night" },
    { id: "theme-system", label: "Theme: System", icon: Monitor, group: "appearance", run: () => { setTheme("system"); setOpen(false); }, keywords: "mode auto" },
  ];

  // Recent jobs as actions
  const jobActions: Action[] = recentJobs.map((j) => ({
    id: `job-${j.id}`,
    label: `${j.jobTitle || "Untitled"} — ${j.company || "Unknown"}`,
    hint: `${Math.round(j.matchScore)}% match`,
    icon: Briefcase,
    group: "recent",
    run: () => {
      setActiveJobId(j.id);
      nav("tailor");
    },
    keywords: j.company,
  }));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="overflow-hidden p-0 shadow-lifted" showCloseButton={false}>
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        <Command className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group]]:px-2 [&_[cmdk-input-wrapper]_svg]:h-5 [&_[cmdk-input-wrapper]_svg]:w-5 [&_[cmdk-input]]:h-12 [&_[cmdk-item]]:px-2 [&_[cmdk-item]]:py-2.5 [&_[cmdk-item]_svg]:h-4 [&_[cmdk-item]_svg]:w-4">
          <div className="flex items-center border-b px-3">
            <Search className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
            <CommandInput placeholder="Search commands, views, recent jobs…" />
            <kbd className="ml-auto inline-flex h-5 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground">
              <span className="text-xs">ESC</span>
            </kbd>
          </div>
          <CommandList className="max-h-[400px]">
            <CommandEmpty className="py-6 text-center text-sm text-muted-foreground">
              No results found.
            </CommandEmpty>

            {jobActions.length > 0 && (
              <>
                <CommandGroup heading="Recent Jobs">
                  {jobActions.map((a) => (
                    <CommandItem
                      key={a.id}
                      value={`${a.label} ${a.keywords ?? ""} ${a.hint ?? ""}`}
                      onSelect={a.run}
                      className="gap-2"
                    >
                      <a.icon className="text-muted-foreground" />
                      <span className="flex-1 truncate">{a.label}</span>
                      {a.hint && (
                        <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                          {a.hint}
                        </span>
                      )}
                    </CommandItem>
                  ))}
                </CommandGroup>
                <CommandSeparator />
              </>
            )}

            <CommandGroup heading="Navigation">
              {actions
                .filter((a) => a.group === "navigation")
                .map((a) => (
                  <CommandItem
                    key={a.id}
                    value={`${a.label} ${a.keywords ?? ""}`}
                    onSelect={a.run}
                    className="gap-2"
                  >
                    <a.icon className="text-muted-foreground" />
                    <span className="flex-1">{a.label}</span>
                    {a.shortcut && (
                      <CommandShortcut>{a.shortcut}</CommandShortcut>
                    )}
                  </CommandItem>
                ))}
            </CommandGroup>

            <CommandSeparator />

            <CommandGroup heading="Actions">
              {actions
                .filter((a) => a.group === "actions")
                .map((a) => (
                  <CommandItem
                    key={a.id}
                    value={`${a.label} ${a.keywords ?? ""}`}
                    onSelect={a.run}
                    className="gap-2"
                  >
                    <a.icon className="text-muted-foreground" />
                    <span className="flex-1">{a.label}</span>
                  </CommandItem>
                ))}
            </CommandGroup>

            <CommandSeparator />

            <CommandGroup heading="Appearance">
              {actions
                .filter((a) => a.group === "appearance")
                .map((a) => (
                  <CommandItem
                    key={a.id}
                    value={`${a.label} ${a.keywords ?? ""}`}
                    onSelect={a.run}
                    className="gap-2"
                  >
                    <a.icon className="text-muted-foreground" />
                    <span className="flex-1">{a.label}</span>
                  </CommandItem>
                ))}
            </CommandGroup>
          </CommandList>
          <div className="flex items-center justify-between border-t bg-muted/30 px-3 py-2 text-[10px] text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <CommandIcon className="h-3 w-3" />
              <span>Command Palette</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1">
                <kbd className="rounded border bg-background px-1 font-mono">↑↓</kbd>
                navigate
              </span>
              <span className="flex items-center gap-1">
                <kbd className="rounded border bg-background px-1 font-mono">↵</kbd>
                select
              </span>
            </div>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

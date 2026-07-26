"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Command as CommandIcon,
  Search,
  LayoutDashboard,
  FileText,
  LayoutTemplate,
  Target,
  Sparkles,
  Mail,
  Briefcase,
  History,
  Download,
  Settings,
  Keyboard,
} from "lucide-react";

interface ShortcutGroup {
  label: string;
  shortcuts: { keys: string; description: string; icon?: React.ReactNode }[];
}

const GROUPS: ShortcutGroup[] = [
  {
    label: "Global",
    shortcuts: [
      {
        keys: "⌘K",
        description: "Open command palette",
        icon: <Search className="h-3.5 w-3.5" />,
      },
      {
        keys: "?",
        description: "Show this help overlay",
        icon: <Keyboard className="h-3.5 w-3.5" />,
      },
      {
        keys: "Esc",
        description: "Close dialog / overlay",
      },
    ],
  },
  {
    label: "Navigation (press g then key)",
    shortcuts: [
      { keys: "g d", description: "Dashboard", icon: <LayoutDashboard className="h-3.5 w-3.5" /> },
      { keys: "g r", description: "Master Resume", icon: <FileText className="h-3.5 w-3.5" /> },
      { keys: "g t", description: "Templates", icon: <LayoutTemplate className="h-3.5 w-3.5" /> },
      { keys: "g a", description: "New Analysis", icon: <Target className="h-3.5 w-3.5" /> },
      { keys: "g l", description: "Tailor Resume", icon: <Sparkles className="h-3.5 w-3.5" /> },
      { keys: "g c", description: "Cover Letter", icon: <Mail className="h-3.5 w-3.5" /> },
      { keys: "g p", description: "Applications", icon: <Briefcase className="h-3.5 w-3.5" /> },
      { keys: "g h", description: "Version History", icon: <History className="h-3.5 w-3.5" /> },
      { keys: "g e", description: "Export History", icon: <Download className="h-3.5 w-3.5" /> },
      { keys: "g s", description: "Settings", icon: <Settings className="h-3.5 w-3.5" /> },
    ],
  },
];

export function ShortcutHelp() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Don't trigger when typing in inputs
      const tag = (e.target as HTMLElement)?.tagName;
      const typing =
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        (e.target as HTMLElement)?.isContentEditable;
      if (typing) return;

      // "?" key (Shift+/)
      if (e.key === "?" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setOpen((o) => !o);
      }
      // Escape closes
      if (e.key === "Escape" && open) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-lg p-0 sm:max-w-lg animate-fade-in">
        <DialogTitle className="flex items-center gap-2 border-b px-6 py-4">
          <Keyboard className="h-5 w-5 text-primary" />
          Keyboard Shortcuts
        </DialogTitle>
        <DialogDescription className="sr-only">
          List of all keyboard shortcuts
        </DialogDescription>
        <div className="scroll-thin max-h-[60vh] overflow-y-auto px-6 py-4">
          {GROUPS.map((group, gi) => (
            <div key={group.label} className={gi > 0 ? "mt-6" : ""}>
              <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {group.label}
              </p>
              <div className="space-y-1.5">
                {group.shortcuts.map((s) => (
                  <div
                    key={s.keys}
                    className="flex items-center justify-between rounded-lg px-2 py-1.5 transition-colors hover:bg-muted/50"
                  >
                    <span className="flex items-center gap-2 text-sm">
                      {s.icon && (
                        <span className="text-muted-foreground">{s.icon}</span>
                      )}
                      {s.description}
                    </span>
                    <kbd className="inline-flex items-center gap-1 rounded-md border bg-muted px-2 py-0.5 font-mono text-xs font-medium text-muted-foreground">
                      {s.keys}
                    </kbd>
                  </div>
                ))}
              </div>
              {gi < GROUPS.length - 1 && <Separator className="mt-4" />}
            </div>
          ))}
        </div>
        <div className="border-t bg-muted/30 px-6 py-3">
          <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
            <CommandIcon className="h-3 w-3" />
            Tip: Press <kbd className="rounded border bg-background px-1 font-mono text-[10px]">?</kbd> anytime to open this help
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

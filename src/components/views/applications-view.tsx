"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Briefcase,
  Calendar,
  Download,
  LayoutGrid,
  List,
  Loader2,
  Save,
  Search,
  StickyNote,
  Trash2,
  TrendingUp,
  Trophy,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { api } from "@/lib/api-client";
import { useApp } from "@/lib/store";
import type { ApplicationStatus } from "@/types";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";

interface Application {
  id: string;
  userId: string;
  jobAnalysisId: string | null;
  jobTitle: string;
  company: string;
  location: string;
  status: ApplicationStatus;
  matchScore: number;
  notes: string;
  appliedAt: string | null;
  deadline: string | null;
  createdAt: string;
  updatedAt: string;
}

type SortKey = "date-desc" | "date-asc" | "score-desc" | "score-asc";

const STATUS_OPTIONS: {
  value: ApplicationStatus | "all";
  label: string;
}[] = [
  { value: "all", label: "All statuses" },
  { value: "processed", label: "📌 Saved" },
  { value: "applied", label: "📝 Applied" },
  { value: "screen", label: "📞 HR Screen" },
  { value: "interviewing", label: "💻 Technical Interview" },
  { value: "final", label: "🎯 Final Round" },
  { value: "offer", label: "🎉 Offer" },
  { value: "rejected", label: "❌ Rejected" },
  { value: "exported", label: "Exported" },
];

const STATUS_EDITABLE: { value: ApplicationStatus; label: string }[] = [
  { value: "processed", label: "📌 Saved" },
  { value: "applied", label: "📝 Applied" },
  { value: "screen", label: "📞 HR Screen" },
  { value: "interviewing", label: "💻 Technical Interview" },
  { value: "final", label: "🎯 Final Round" },
  { value: "offer", label: "🎉 Offer" },
  { value: "rejected", label: "❌ Rejected" },
  { value: "exported", label: "Exported" },
];

function statusBadge(status: ApplicationStatus) {
  const map: Record<
    ApplicationStatus,
    { cls: string; label: string; dot: string }
  > = {
    processed: {
      cls: "bg-slate-500/10 text-slate-700 border-slate-500/30 dark:text-slate-300",
      label: "📌 Saved",
      dot: "bg-slate-500",
    },
    exported: {
      cls: "bg-blue-500/10 text-blue-700 border-blue-500/30 dark:text-blue-300",
      label: "Exported",
      dot: "bg-blue-500",
    },
    applied: {
      cls: "bg-cyan-500/10 text-cyan-700 border-cyan-500/30 dark:text-cyan-300",
      label: "📝 Applied",
      dot: "bg-cyan-500",
    },
    screen: {
      cls: "bg-indigo-500/10 text-indigo-700 border-indigo-500/30 dark:text-indigo-300",
      label: "📞 HR Screen",
      dot: "bg-indigo-500",
    },
    interviewing: {
      cls: "bg-amber-500/10 text-amber-700 border-amber-500/30 dark:text-amber-300",
      label: "💻 Technical Interview",
      dot: "bg-amber-500",
    },
    final: {
      cls: "bg-purple-500/10 text-purple-700 border-purple-500/30 dark:text-purple-300",
      label: "🎯 Final Round",
      dot: "bg-purple-500",
    },
    offer: {
      cls: "bg-green-500/10 text-green-700 border-green-500/30 dark:text-green-300",
      label: "🎉 Offer",
      dot: "bg-green-500",
    },
    rejected: {
      cls: "bg-red-500/10 text-red-700 border-red-500/30 dark:text-red-300",
      label: "❌ Rejected",
      dot: "bg-red-500",
    },
  };
  const s = map[status];
  if (!s) return null;
  return (
    <Badge variant="outline" className={`gap-1.5 px-2 py-0.5 ${s.cls}`}>
      <span className={`size-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </Badge>
  );
}

function DeadlineBadge({ deadline }: { deadline: string }) {
  const days = Math.max(
    0,
    Math.ceil((new Date(deadline).getTime() - Date.now()) / 86400000)
  );
  const cls =
    days <= 2
      ? "bg-rose-500/10 text-rose-700 border-rose-500/30 dark:text-rose-300"
      : days <= 7
        ? "bg-amber-500/10 text-amber-700 border-amber-500/30 dark:text-amber-300"
        : "bg-slate-500/10 text-slate-700 border-slate-500/30 dark:text-slate-300";
  return (
    <Badge variant="outline" className={`gap-1 px-1.5 py-0.5 text-[11px] ${cls}`}>
      <span className="size-1 rounded-full bg-current" />
      {days === 0 ? "Today" : days === 1 ? "1 day" : `${days} days`}
    </Badge>
  );
}

function matchScoreBadge(score: number) {
  let cls = "bg-red-500/10 text-red-700 border-red-500/30 dark:text-red-400";
  if (score >= 85)
    cls = "bg-green-500/10 text-green-700 border-green-500/30 dark:text-green-400";
  else if (score >= 70)
    cls = "bg-emerald-500/10 text-emerald-700 border-emerald-500/30 dark:text-emerald-400";
  else if (score >= 50)
    cls = "bg-amber-500/10 text-amber-700 border-amber-500/30 dark:text-amber-400";
  return (
    <Badge variant="outline" className={`px-2 py-0.5 font-mono ${cls}`}>
      {score}%
    </Badge>
  );
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return iso;
  }
}

function csvEscape(value: string): string {
  if (value == null) return "";
  const v = String(value);
  if (/[",\n\r]/.test(v)) {
    return `"${v.replace(/"/g, '""')}"`;
  }
  return v;
}

export function ApplicationsView() {
  const { setView, setActiveJobId } = useApp();

  const [items, setItems] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"table" | "board">("table");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | "all">(
    "all"
  );
  const [sort, setSort] = useState<SortKey>("date-desc");

  const [editingNotes, setEditingNotes] = useState<Application | null>(null);
  const [notesValue, setNotesValue] = useState("");
  const [deadlineValue, setDeadlineValue] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);

  const [appliedDatePrompt, setAppliedDatePrompt] = useState<Application | null>(null);
  const [appliedDateValue, setAppliedDateValue] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [savingAppliedDate, setSavingAppliedDate] = useState(false);

  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<{ items: Application[] }>(
        "/api/history/applications"
      );
      setItems(res.items ?? []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const kpis = useMemo(() => {
    return {
      total: items.length,
      applied: items.filter((a) => a.status === "applied").length,
      interviewing: items.filter((a) => a.status === "interviewing").length,
      offer: items.filter((a) => a.status === "offer").length,
      rejected: items.filter((a) => a.status === "rejected").length,
    };
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let arr = items;
    if (q) {
      arr = arr.filter(
        (a) =>
          a.jobTitle?.toLowerCase().includes(q) ||
          a.company?.toLowerCase().includes(q)
      );
    }
    if (statusFilter !== "all") {
      arr = arr.filter((a) => a.status === statusFilter);
    }
    arr = [...arr].sort((a, b) => {
      switch (sort) {
        case "date-asc":
          return (
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
          );
        case "score-desc":
          return b.matchScore - a.matchScore;
        case "score-asc":
          return a.matchScore - b.matchScore;
        case "date-desc":
        default:
          return (
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
      }
    });
    return arr;
  }, [items, search, statusFilter, sort]);

  async function patchApplication(
    id: string,
    patch: { status?: ApplicationStatus; notes?: string; appliedAt?: string | null; deadline?: string | null }
  ) {
    await api("/api/history/applications", {
      method: "PUT",
      body: JSON.stringify({ id, ...patch }),
    });
    setItems((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              ...patch,
              updatedAt: new Date().toISOString(),
            }
          : a
      )
    );
  }

  async function handleStatusChange(app: Application, next: ApplicationStatus) {
    if (next === app.status) return;
    try {
      const patch: {
        status: ApplicationStatus;
        appliedAt?: string;
      } = { status: next };
      // Auto-set appliedAt when transitioning into "applied"
      if (next === "applied" && !app.appliedAt) {
        // Use today's date at noon local
        const now = new Date();
        patch.appliedAt = now.toISOString();
      }
      await patchApplication(app.id, patch);
      toast.success(`Status updated to "${next}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    }
  }

  function openNotes(app: Application) {
    setEditingNotes(app);
    setNotesValue(app.notes ?? "");
    setDeadlineValue(app.deadline ? app.deadline.slice(0, 10) : "");
  }

  async function saveNotes() {
    if (!editingNotes) return;
    setSavingNotes(true);
    try {
      const patch: { notes?: string; deadline?: string | null } = {
        notes: notesValue,
      };
      // Only include deadline if it changed
      const currentDeadline = editingNotes.deadline
        ? editingNotes.deadline.slice(0, 10)
        : "";
      if (deadlineValue !== currentDeadline) {
        patch.deadline = deadlineValue
          ? new Date(deadlineValue + "T12:00:00").toISOString()
          : null;
      }
      await patchApplication(editingNotes.id, patch);
      toast.success("Saved");
      setEditingNotes(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSavingNotes(false);
    }
  }

  async function confirmAppliedDate() {
    if (!appliedDatePrompt) return;
    setSavingAppliedDate(true);
    try {
      const iso = appliedDateValue
        ? new Date(appliedDateValue + "T12:00:00").toISOString()
        : new Date().toISOString();
      await patchApplication(appliedDatePrompt.id, {
        status: "applied",
        appliedAt: iso,
      });
      toast.success("Marked as applied");
      setAppliedDatePrompt(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSavingAppliedDate(false);
    }
  }

  async function handleDelete() {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await api(`/api/history/applications?id=${deleteId}`, {
        method: "DELETE",
      });
      setItems((prev) => prev.filter((a) => a.id !== deleteId));
      toast.success("Application removed");
      setDeleteId(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeleting(false);
    }
  }

  function handleExportCsv() {
    const headers = [
      "Date",
      "JobTitle",
      "Company",
      "Location",
      "Status",
      "MatchScore",
      "Notes",
    ];
    const rows = filtered.map((a) => [
      a.createdAt,
      a.jobTitle,
      a.company,
      a.location,
      a.status,
      String(a.matchScore),
      a.notes ?? "",
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((c) => csvEscape(c)).join(","))
      .join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `applications-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${rows.length} applications`);
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-6">
        <div className="mb-6">
          <div className="h-8 w-48 bg-muted animate-pulse rounded mb-2" />
          <div className="h-4 w-32 bg-muted animate-pulse rounded" />
        </div>
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {[0,1,2,3,4].map(i => (
            <div key={i} className="rounded-xl border bg-card p-4">
              <div className="h-4 w-16 bg-muted animate-pulse rounded mb-2" />
              <div className="h-7 w-10 bg-muted animate-pulse rounded" />
            </div>
          ))}
        </div>
        <div className="rounded-xl border bg-card overflow-hidden">
          <div className="grid grid-cols-6 gap-4 px-4 py-3 border-b bg-muted/30">
            {["Date","Job Title","Company","Match","Status","Actions"].map(h => (
              <div key={h} className="h-4 w-full bg-muted animate-pulse rounded" />
            ))}
          </div>
          {[0,1,2,3,4].map(i => (
            <div key={i} className="grid grid-cols-6 gap-4 px-4 py-4 border-b last:border-0">
              {[1,1,1,1,1,1].map((_, j) => (
                <div key={j} className="h-4 bg-muted animate-pulse rounded" style={{ opacity: 1 - j * 0.1 }} />
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight">Applications</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track every job you process through the assistant — from first
            analysis to offer.
          </p>
        </div>
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center gap-4 py-16 text-center">
            <div className="rounded-full bg-primary/10 p-4">
              <Briefcase className="size-8 text-primary" />
            </div>
            <div>
              <p className="text-lg font-semibold">
                No applications tracked yet
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Analyze a job to start tracking it here automatically.
              </p>
            </div>
            <Button onClick={() => setView("analyze")}>Analyze a job</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      {/* Header */}
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Applications</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {filtered.length} of {items.length} applications shown
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-md border bg-muted/30 p-1">
              <button
                onClick={() => setViewMode("table")}
                className={`flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  viewMode === "table" ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <List className="size-3.5" /> Table
              </button>
              <button
                onClick={() => setViewMode("board")}
                className={`flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  viewMode === "board" ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <LayoutGrid className="size-3.5" /> Board
              </button>
            </div>
            <Button
              variant="outline"
              onClick={handleExportCsv}
              disabled={filtered.length === 0}
            >
              <Download className="size-4" /> Export CSV
            </Button>
          </div>
        </div>

      {/* KPI row */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <KpiCard
          icon={<Briefcase className="size-4" />}
          label="Total"
          value={kpis.total}
          tone="slate"
        />
        <KpiCard
          icon={<Calendar className="size-4" />}
          label="Applied"
          value={kpis.applied}
          tone="cyan"
        />
        <KpiCard
          icon={<TrendingUp className="size-4" />}
          label="Interviewing"
          value={kpis.interviewing}
          tone="amber"
        />
        <KpiCard
          icon={<Trophy className="size-4" />}
          label="Offers"
          value={kpis.offer}
          tone="green"
        />
        <KpiCard
          icon={<XCircle className="size-4" />}
          label="Rejected"
          value={kpis.rejected}
          tone="red"
        />
      </div>

      {/* Filter bar */}
      <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by job title or company…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as ApplicationStatus | "all")}
          >
            <SelectTrigger className="w-[170px]">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
            <SelectTrigger className="w-[170px]">
              <SelectValue placeholder="Sort" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="date-desc">Newest first</SelectItem>
              <SelectItem value="date-asc">Oldest first</SelectItem>
              <SelectItem value="score-desc">Score (high → low)</SelectItem>
              <SelectItem value="score-asc">Score (low → high)</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {viewMode === "board" ? (
        <KanbanBoard items={filtered} onStatusChange={handleStatusChange} onOpenNotes={openNotes} />
      ) : filtered.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No applications match your filters.
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Desktop table */}
          <Card className="hidden md:block py-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[110px]">Date</TableHead>
                  <TableHead>Job Title</TableHead>
                  <TableHead>Company</TableHead>
                  <TableHead className="w-[120px]">Location</TableHead>
                  <TableHead className="w-[90px]">Match</TableHead>
                  <TableHead className="w-[160px]">Status</TableHead>
                  <TableHead className="w-[110px]">Applied</TableHead>
                  <TableHead className="w-[120px]">Deadline</TableHead>
                  <TableHead className="w-[110px]">Notes</TableHead>
                  <TableHead className="w-[150px] text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="text-muted-foreground">
                      {formatDate(a.createdAt)}
                    </TableCell>
                    <TableCell className="font-medium">{a.jobTitle}</TableCell>
                    <TableCell>{a.company}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {a.location || "—"}
                    </TableCell>
                    <TableCell>{matchScoreBadge(a.matchScore)}</TableCell>
                    <TableCell>
                      <Select
                        value={a.status}
                        onValueChange={(v) => {
                          const next = v as ApplicationStatus;
                          if (next === "applied" && !a.appliedAt) {
                            setAppliedDatePrompt(a);
                            setAppliedDateValue(
                              new Date().toISOString().slice(0, 10)
                            );
                          } else {
                            handleStatusChange(a, next);
                          }
                        }}
                      >
                        <SelectTrigger className="h-8 w-full text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {STATUS_EDITABLE.map((s) => (
                            <SelectItem key={s.value} value={s.value}>
                              {s.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatDate(a.appliedAt)}
                    </TableCell>
                    <TableCell>
                      {a.deadline ? (
                        <DeadlineBadge deadline={a.deadline} />
                      ) : (
                        <span className="text-xs text-muted-foreground/60">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Button
                        size="sm"
                        variant={a.notes ? "secondary" : "ghost"}
                        onClick={() => openNotes(a)}
                        className="h-8 gap-1.5 px-2 text-xs"
                      >
                        <StickyNote className="size-3.5" />
                        {a.notes ? "Edit" : "Add"}
                      </Button>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {a.jobAnalysisId && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setActiveJobId(a.jobAnalysisId);
                              setView("analyze");
                            }}
                            className="h-8 text-xs"
                          >
                            View job
                          </Button>
                        )}
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => setDeleteId(a.id)}
                          className="size-8 text-destructive hover:text-destructive"
                          aria-label="Delete application"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {/* Mobile cards */}
          <div className="grid gap-3 md:hidden">
            {filtered.map((a) => (
              <Card key={a.id} className="py-0">
                <CardHeader className="px-4 pt-4 pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <CardTitle className="truncate text-base">
                        {a.jobTitle}
                      </CardTitle>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {a.company}
                        {a.location ? ` • ${a.location}` : ""} •{" "}
                        {formatDate(a.createdAt)}
                      </p>
                    </div>
                    {matchScoreBadge(a.matchScore)}
                  </div>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <Select
                      value={a.status}
                      onValueChange={(v) => {
                        const next = v as ApplicationStatus;
                        if (next === "applied" && !a.appliedAt) {
                          setAppliedDatePrompt(a);
                          setAppliedDateValue(
                            new Date().toISOString().slice(0, 10)
                          );
                        } else {
                          handleStatusChange(a, next);
                        }
                      }}
                    >
                      <SelectTrigger className="h-8 w-[160px] text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STATUS_EDITABLE.map((s) => (
                          <SelectItem key={s.value} value={s.value}>
                            {s.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {statusBadge(a.status)}
                    {a.appliedAt && (
                      <span className="text-xs text-muted-foreground">
                        Applied {formatDate(a.appliedAt)}
                      </span>
                    )}
                  </div>
                  {a.notes && (
                    <p className="mb-3 line-clamp-3 text-xs text-muted-foreground">
                      <StickyNote className="mr-1 inline size-3.5" />
                      {a.notes}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openNotes(a)}
                      className="h-8 gap-1.5 text-xs"
                    >
                      <StickyNote className="size-3.5" />
                      {a.notes ? "Edit notes" : "Add notes"}
                    </Button>
                    {a.jobAnalysisId && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setActiveJobId(a.jobAnalysisId);
                          setView("analyze");
                        }}
                        className="h-8 text-xs"
                      >
                        View job
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDeleteId(a.id)}
                      className="ml-auto h-8 gap-1.5 text-destructive"
                    >
                      <Trash2 className="size-3.5" /> Delete
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      )}

      {/* Notes & deadline dialog */}
      <Dialog
        open={!!editingNotes}
        onOpenChange={(o) => !o && !savingNotes && setEditingNotes(null)}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit application</DialogTitle>
            <DialogDescription>
              {editingNotes?.jobTitle}
              {editingNotes?.company ? ` • ${editingNotes.company}` : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="app-deadline" className="text-xs">
                Application deadline
              </Label>
              <Input
                id="app-deadline"
                type="date"
                value={deadlineValue}
                onChange={(e) => setDeadlineValue(e.target.value)}
              />
              <p className="text-[11px] text-muted-foreground">
                Set a deadline to track it on your dashboard.
              </p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="app-notes" className="text-xs">
                Notes
              </Label>
              <Textarea
                id="app-notes"
                rows={5}
                value={notesValue}
                onChange={(e) => setNotesValue(e.target.value)}
                placeholder="Recruiter contact, interview dates, follow-up reminders…"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEditingNotes(null)}
              disabled={savingNotes}
            >
              Cancel
            </Button>
            <Button onClick={saveNotes} disabled={savingNotes}>
              {savingNotes ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Applied date prompt dialog */}
      <Dialog
        open={!!appliedDatePrompt}
        onOpenChange={(o) =>
          !o && !savingAppliedDate && setAppliedDatePrompt(null)
        }
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Mark as applied</DialogTitle>
            <DialogDescription>
              When did you submit this application? We&apos;ll record the date.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="applied-date" className="text-xs">
              Applied date
            </Label>
            <Input
              id="applied-date"
              type="date"
              value={appliedDateValue}
              onChange={(e) => setAppliedDateValue(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setAppliedDatePrompt(null)}
              disabled={savingAppliedDate}
            >
              Cancel
            </Button>
            <Button onClick={confirmAppliedDate} disabled={savingAppliedDate}>
              {savingAppliedDate ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Calendar className="size-4" />
              )}
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete dialog */}
      <AlertDialog
        open={!!deleteId}
        onOpenChange={(o) => !o && !deleting && setDeleteId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this application?</AlertDialogTitle>
            <AlertDialogDescription>
              The job analysis and any tailored resumes will remain in your
              history. This only removes the tracker entry.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDelete();
              }}
              disabled={deleting}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {deleting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Trash2 className="size-4" />
              )}
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function KpiCard({
  icon,
  label,
  value,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  tone: "slate" | "cyan" | "amber" | "green" | "red";
}) {
  const toneCls: Record<typeof tone, string> = {
    slate: "bg-slate-500/10 text-slate-600 dark:text-slate-300",
    cyan: "bg-cyan-500/10 text-cyan-600 dark:text-cyan-300",
    amber: "bg-amber-500/10 text-amber-600 dark:text-amber-300",
    green: "bg-green-500/10 text-green-600 dark:text-green-300",
    red: "bg-red-500/10 text-red-600 dark:text-red-300",
  };
  return (
    <Card className="py-0">
      <CardContent className="flex items-center gap-3 px-4 py-3">
        <div
          className={`flex size-9 shrink-0 items-center justify-center rounded-md ${toneCls[tone]}`}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <div className="text-xl font-bold leading-none">{value}</div>
          <div className="mt-1 truncate text-[11px] uppercase tracking-wide text-muted-foreground">
            {label}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Kanban Board                                                        */
/* ------------------------------------------------------------------ */

const KANBAN_COLS: { status: ApplicationStatus; label: string; color: string; dot: string }[] = [
  { status: "processed",    label: "📌 Saved",                color: "border-slate-300 dark:border-slate-700",  dot: "bg-slate-400" },
  { status: "applied",      label: "📝 Applied",              color: "border-cyan-300 dark:border-cyan-700",    dot: "bg-cyan-500" },
  { status: "screen",       label: "📞 HR Screen",            color: "border-indigo-300 dark:border-indigo-700",dot: "bg-indigo-500" },
  { status: "interviewing", label: "💻 Technical Interview",   color: "border-amber-300 dark:border-amber-700",  dot: "bg-amber-500" },
  { status: "final",        label: "🎯 Final Round",          color: "border-purple-300 dark:border-purple-700",dot: "bg-purple-500" },
  { status: "offer",        label: "🎉 Offer",                color: "border-green-300 dark:border-green-700",  dot: "bg-green-500" },
  { status: "rejected",     label: "❌ Rejected",             color: "border-red-300 dark:border-red-700",      dot: "bg-red-400" },
];

function KanbanBoard({
  items,
  onStatusChange,
  onOpenNotes,
}: {
  items: Application[];
  onStatusChange: (app: Application, next: ApplicationStatus) => Promise<void>;
  onOpenNotes: (app: Application) => void;
}) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<ApplicationStatus | null>(null);

  function handleDragStart(e: React.DragEvent, id: string) {
    setDragId(id);
    e.dataTransfer.effectAllowed = "move";
  }

  function handleDragOver(e: React.DragEvent, col: ApplicationStatus) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setOverCol(col);
  }

  function handleDrop(e: React.DragEvent, col: ApplicationStatus) {
    e.preventDefault();
    setOverCol(null);
    if (!dragId) return;
    const app = items.find(a => a.id === dragId);
    if (app && app.status !== col) {
      onStatusChange(app, col);
    }
    setDragId(null);
  }

  function handleDragEnd() {
    setDragId(null);
    setOverCol(null);
  }

  return (
    <div className="overflow-x-auto pb-4">
      <div className="flex gap-3 min-w-max">
        {KANBAN_COLS.map(col => {
          const colItems = items.filter(a => a.status === col.status);
          const isOver = overCol === col.status;
          return (
            <div
              key={col.status}
              onDragOver={e => handleDragOver(e, col.status)}
              onDrop={e => handleDrop(e, col.status)}
              onDragLeave={() => setOverCol(null)}
              className={`flex w-64 flex-col rounded-xl border-2 bg-muted/30 transition-colors ${
                isOver ? "border-primary/60 bg-primary/5" : col.color
              }`}
            >
              {/* Column header */}
              <div className="flex items-center justify-between px-3 py-2.5 border-b border-inherit">
                <div className="flex items-center gap-2">
                  <span className={`size-2 rounded-full ${col.dot}`} />
                  <span className="text-xs font-semibold uppercase tracking-wide">{col.label}</span>
                </div>
                <span className="text-xs font-medium text-muted-foreground tabular-nums">{colItems.length}</span>
              </div>

              {/* Cards */}
              <div className="flex flex-col gap-2 p-2 min-h-[200px]">
                {colItems.length === 0 && !isOver && (
                  <div className="flex flex-1 flex-col items-center justify-center py-8 text-xs text-muted-foreground/60 border border-dashed rounded-lg border-muted-foreground/20">
                    Drop here
                  </div>
                )}
                {colItems.map(app => {
                  const score = Math.round(app.matchScore || 0);
                  const scoreColor =
                    score >= 70 ? "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10"
                    : score >= 40 ? "text-amber-600 bg-amber-50 dark:bg-amber-500/10"
                    : "text-red-600 bg-red-50 dark:bg-red-500/10";

                  return (
                    <div
                      key={app.id}
                      draggable
                      onDragStart={e => handleDragStart(e, app.id)}
                      onDragEnd={handleDragEnd}
                      className={`group cursor-grab rounded-lg border bg-background p-3 shadow-sm transition-all active:cursor-grabbing hover:shadow-md hover:border-primary/30 ${
                        dragId === app.id ? "opacity-40 scale-95" : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <p className="text-xs font-semibold leading-snug line-clamp-2 flex-1">
                          {app.jobTitle || "Untitled role"}
                        </p>
                        <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${scoreColor}`}>
                          {score}%
                        </span>
                      </div>
                      {app.company && (
                        <p className="text-[11px] text-muted-foreground truncate">{app.company}</p>
                      )}
                      {app.deadline && (
                        <DeadlineBadge deadline={app.deadline} />
                      )}
                      <button
                        onClick={() => onOpenNotes(app)}
                        className="mt-2 text-[10px] text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        📝 Notes
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

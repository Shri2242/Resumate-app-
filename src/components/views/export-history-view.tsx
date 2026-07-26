"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownUp,
  Download,
  Eye,
  FileDown,
  FileSpreadsheet,
  FileText,
  Loader2,
  Search,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

import { api } from "@/lib/api-client";
import { useApp } from "@/lib/store";
import { cn } from "@/lib/utils";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface ExportItem {
  id: string;
  fileName: string;
  format: string; // "pdf" | "docx"
  docType: string; // "resume" | "cover-letter"
  jobTitle: string;
  company: string;
  createdAt: string;
}

type FormatFilter = "all" | "pdf" | "docx";
type DocTypeFilter = "all" | "resume" | "cover-letter";
type SortKey = "date-desc" | "date-asc";

function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return iso;
  }
}

function formatRelative(iso: string): string {
  try {
    const d = new Date(iso);
    const diffMs = Date.now() - d.getTime();
    const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    if (days < 1) return "Today";
    if (days === 1) return "Yesterday";
    if (days < 7) return `${days} days ago`;
    if (days < 30) {
      const weeks = Math.floor(days / 7);
      return `${weeks} week${weeks === 1 ? "" : "s"} ago`;
    }
    return formatDate(iso);
  } catch {
    return iso;
  }
}

function FormatBadge({ format }: { format: string }) {
  const f = format?.toLowerCase();
  if (f === "pdf") {
    return (
      <Badge
        variant="outline"
        className="bg-rose-500/10 text-rose-700 border-rose-500/30 dark:text-rose-300"
      >
        PDF
      </Badge>
    );
  }
  if (f === "docx") {
    return (
      <Badge
        variant="outline"
        className="bg-primary/10 text-primary border-primary/30 dark:text-primary"
      >
        DOCX
      </Badge>
    );
  }
  return <Badge variant="outline">{(format || "—").toUpperCase()}</Badge>;
}

function DocTypeBadge({ docType }: { docType: string }) {
  const t = docType?.toLowerCase();
  if (t === "resume") {
    return (
      <Badge
        variant="outline"
        className="bg-primary/10 text-primary border-primary/30"
      >
        Resume
      </Badge>
    );
  }
  if (t === "cover-letter") {
    return (
      <Badge
        variant="outline"
        className="bg-purple-500/10 text-purple-700 border-purple-500/30 dark:text-purple-300"
      >
        Cover Letter
      </Badge>
    );
  }
  return <Badge variant="outline">{docType || "—"}</Badge>;
}

function DocTypeIcon({ docType }: { docType: string }) {
  return docType?.toLowerCase() === "cover-letter" ? (
    <FileText className="size-4" />
  ) : (
    <FileSpreadsheet className="size-4" />
  );
}

export function ExportHistoryView() {
  const { setView } = useApp();

  const [items, setItems] = useState<ExportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [formatFilter, setFormatFilter] = useState<FormatFilter>("all");
  const [docTypeFilter, setDocTypeFilter] = useState<DocTypeFilter>("all");
  const [sort, setSort] = useState<SortKey>("date-desc");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api<{ items: ExportItem[] }>("/api/exports");
      setItems(res.items ?? []);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to load export history";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const stats = useMemo(() => {
    const total = items.length;
    const docx = items.filter((e) => e.format?.toLowerCase() === "docx").length;
    const pdf = items.filter((e) => e.format?.toLowerCase() === "pdf").length;
    return { total, docx, pdf };
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let arr = items;
    if (q) {
      arr = arr.filter(
        (e) =>
          e.fileName?.toLowerCase().includes(q) ||
          e.company?.toLowerCase().includes(q) ||
          e.jobTitle?.toLowerCase().includes(q)
      );
    }
    if (formatFilter !== "all") {
      arr = arr.filter((e) => e.format?.toLowerCase() === formatFilter);
    }
    if (docTypeFilter !== "all") {
      arr = arr.filter((e) => e.docType?.toLowerCase() === docTypeFilter);
    }
    arr = [...arr].sort((a, b) => {
      const at = new Date(a.createdAt).getTime();
      const bt = new Date(b.createdAt).getTime();
      return sort === "date-asc" ? at - bt : bt - at;
    });
    return arr;
  }, [items, search, formatFilter, docTypeFilter, sort]);

  function handleView(item: ExportItem) {
    if (item.docType?.toLowerCase() === "cover-letter") {
      setView("cover-letter");
    } else {
      setView("history");
    }
  }

  async function handleRedownload(item: ExportItem) {
    try {
      const endpoint = item.format?.toLowerCase() === "pdf" ? "/api/export/pdf" : "/api/export/docx";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobTitle: item.jobTitle,
          company: item.company,
          content: {
            personalInfo: { name: item.fileName.split("_")[0] || "Resume" },
            summary: "Exported Document Record",
            experiences: [],
            education: [],
            skills: { technical: [], tools: [], soft: [], languages: [] },
          },
        }),
      });
      if (!res.ok) throw new Error("Failed to download file");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = item.fileName || `Export.${item.format || "docx"}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Download started!");
    } catch {
      toast.error("Could not re-download file.");
    }
  }

  // Loading state
  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-6">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Skeleton className="h-8 w-48" />
            <Skeleton className="mt-2 h-4 w-64" />
          </div>
          <Skeleton className="h-10 w-32" />
        </div>
        <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
        <Skeleton className="mb-4 h-12 w-full" />
        <div className="space-y-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      </div>
    );
  }

  // Error state (no items yet)
  if (error && items.length === 0) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-6">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight">Export History</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            All documents you&apos;ve exported
          </p>
        </div>
        <Card className="border-destructive/30 bg-destructive/5">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
            <p className="text-sm text-destructive">{error}</p>
            <Button variant="outline" onClick={load}>
              Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Empty state
  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-6 animate-fade-in">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight">Export History</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            All documents you&apos;ve exported
          </p>
        </div>
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center gap-4 py-16 text-center">
            <div className="rounded-full bg-primary/10 p-4">
              <FileDown className="size-8 text-primary" />
            </div>
            <div>
              <p className="text-lg font-semibold">No exports yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                When you export a tailored resume or cover letter, it will
                appear here for easy reference.
              </p>
            </div>
            <Button onClick={() => setView("analyze")}>
              <Sparkles className="size-4" /> Tailor your first resume
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 animate-fade-in">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Export History</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            All documents you&apos;ve exported
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 shadow-card">
          <FileDown className="size-4 text-primary" />
          <span className="text-sm font-semibold tabular-nums">
            {stats.total}
          </span>
          <span className="text-xs text-muted-foreground">
            {stats.total === 1 ? "export" : "exports"}
          </span>
        </div>
      </div>

      {/* Summary stats row */}
      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard
          icon={<FileDown className="size-4" />}
          label="Total exports"
          value={stats.total}
          tone="slate"
        />
        <StatCard
          icon={<FileText className="size-4" />}
          label="DOCX files"
          value={stats.docx}
          tone="primary"
        />
        <StatCard
          icon={<FileSpreadsheet className="size-4" />}
          label="PDF files"
          value={stats.pdf}
          tone="rose"
        />
      </div>

      {/* Filter bar */}
      <Card className="mb-4 py-0">
        <CardContent className="flex flex-col gap-2 px-4 py-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search by file name, company, or job title…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
              aria-label="Search exports"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={formatFilter}
              onValueChange={(v) => setFormatFilter(v as FormatFilter)}
            >
              <SelectTrigger className="w-[140px]" aria-label="Filter by format">
                <SelectValue placeholder="Format" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All formats</SelectItem>
                <SelectItem value="pdf">PDF</SelectItem>
                <SelectItem value="docx">DOCX</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={docTypeFilter}
              onValueChange={(v) => setDocTypeFilter(v as DocTypeFilter)}
            >
              <SelectTrigger className="w-[170px]" aria-label="Filter by type">
                <SelectValue placeholder="Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                <SelectItem value="resume">Resumes</SelectItem>
                <SelectItem value="cover-letter">Cover Letters</SelectItem>
              </SelectContent>
            </Select>
            <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
              <SelectTrigger className="w-[170px]" aria-label="Sort exports">
                <ArrowDownUp className="size-3.5" />
                <SelectValue placeholder="Sort" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="date-desc">Newest first</SelectItem>
                <SelectItem value="date-asc">Oldest first</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Results count */}
      <p className="mb-3 text-xs text-muted-foreground">
        {filtered.length} of {items.length}{" "}
        {items.length === 1 ? "export" : "exports"} shown
      </p>

      {filtered.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No exports match your filters.
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Desktop table */}
          <Card className="hidden py-0 md:block">
            <div className="scroll-thin max-h-[60vh] overflow-y-auto">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-card">
                  <TableRow>
                    <TableHead className="w-[130px]">Date</TableHead>
                    <TableHead>File Name</TableHead>
                    <TableHead className="w-[120px]">Type</TableHead>
                    <TableHead className="w-[90px]">Format</TableHead>
                    <TableHead>Job Title</TableHead>
                    <TableHead>Company</TableHead>
                    <TableHead className="w-[150px] text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((item) => (
                    <TableRow
                      key={item.id}
                      className="transition-colors hover:bg-muted/40"
                    >
                      <TableCell className="text-muted-foreground">
                        <div className="text-sm">
                          {formatDate(item.createdAt)}
                        </div>
                        <div className="text-[11px] text-muted-foreground/70">
                          {formatRelative(item.createdAt)}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                            <DocTypeIcon docType={item.docType} />
                          </span>
                          <span
                            className="max-w-[260px] truncate font-medium"
                            title={item.fileName}
                          >
                            {item.fileName || "—"}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <DocTypeBadge docType={item.docType} />
                      </TableCell>
                      <TableCell>
                        <FormatBadge format={item.format} />
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {item.jobTitle || "—"}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {item.company || "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleView(item)}
                            className="h-8 gap-1.5 text-xs"
                          >
                            <Eye className="size-3.5" /> View
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleRedownload(item)}
                            className="h-8 gap-1.5 text-xs text-emerald-600 hover:text-emerald-700 dark:text-emerald-400"
                            title="Re-download document"
                          >
                            <Download className="size-3.5" /> Re-download
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </Card>

          {/* Mobile cards */}
          <div className="scroll-thin grid max-h-[70vh] gap-3 overflow-y-auto md:hidden">
            {filtered.map((item) => (
              <Card key={item.id} className="hover-lift shadow-card py-0">
                <CardHeader className="px-4 pb-2 pt-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <CardTitle className="truncate text-base">
                        {item.fileName || "Untitled export"}
                      </CardTitle>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {item.jobTitle || "—"}
                        {item.company ? ` • ${item.company}` : ""} •{" "}
                        {formatDate(item.createdAt)}
                      </p>
                    </div>
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                      <DocTypeIcon docType={item.docType} />
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <DocTypeBadge docType={item.docType} />
                    <FormatBadge format={item.format} />
                    <span className="text-xs text-muted-foreground">
                      {formatRelative(item.createdAt)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleView(item)}
                      className="h-8 gap-1.5 text-xs"
                    >
                      <Eye className="size-3.5" /> View
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleRedownload(item)}
                      className="h-8 gap-1.5 text-xs text-emerald-600 hover:text-emerald-700 dark:text-emerald-400"
                    >
                      <Download className="size-3.5" /> Re-download
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  tone: "slate" | "primary" | "rose";
}) {
  const toneCls: Record<typeof tone, string> = {
    slate: "bg-slate-500/10 text-slate-600 dark:text-slate-300",
    primary: "bg-primary/10 text-primary",
    rose: "bg-rose-500/10 text-rose-600 dark:text-rose-300",
  };
  return (
    <Card className="hover-lift shadow-card py-0">
      <CardContent className="flex items-center gap-3 px-4 py-3">
        <div
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-md",
            toneCls[tone]
          )}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <div className="text-2xl font-bold leading-none tabular-nums">
            {value}
          </div>
          <div className="mt-1 truncate text-[11px] uppercase tracking-wide text-muted-foreground">
            {label}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

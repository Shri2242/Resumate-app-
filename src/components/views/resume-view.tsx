"use client";

/**
 * ResumeView — Master Resume Editor (FSD F-03 + F-04)
 *
 * Combines re-upload/parse + full structured section editor with CRUD,
 * drag-reorder (scoped per section), and debounced autosave.
 *
 * Single-page app view rendered inside the app shell. Not a page route.
 */

import * as React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Progress } from "@/components/ui/progress";
import { Checkbox } from "@/components/ui/checkbox";

import {
  AlertCircle,
  Check,
  CheckCircle2,
  CloudUpload,
  FileText,
  GripVertical,
  Lightbulb,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";

import { api, ApiError } from "@/lib/api-client";
import type {
  Award,
  Certification,
  Education,
  Experience,
  PersonalInfo,
  Profile,
  Project,
  Skills,
} from "@/types";
import { EMPTY_PERSONAL_INFO, EMPTY_SKILLS } from "@/types";

// ----------------------------------------------------------------------------
// helpers
// ----------------------------------------------------------------------------

function uid(): string {
  return (
    Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
  );
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve((r.result as string).split(",")[1] ?? "");
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

function emptyExperience(): Experience {
  return {
    id: uid(),
    title: "",
    company: "",
    location: "",
    startDate: "",
    endDate: "",
    current: false,
    bulletPoints: [],
    sortOrder: 0,
  };
}

function emptyEducation(): Education {
  return {
    id: uid(),
    degree: "",
    institution: "",
    location: "",
    graduationDate: "",
    gpa: "",
    sortOrder: 0,
  };
}

function emptyProject(): Project {
  return {
    id: uid(),
    title: "",
    description: "",
    technologies: [],
    url: "",
    startDate: "",
    endDate: "",
    sortOrder: 0,
  };
}

function emptyCertification(): Certification {
  return {
    id: uid(),
    name: "",
    issuer: "",
    issueDate: "",
    credentialId: "",
    sortOrder: 0,
  };
}

function emptyAward(): Award {
  return {
    id: uid(),
    title: "",
    issuer: "",
    date: "",
    description: "",
    sortOrder: 0,
  };
}

function normalizeSkills(s: Skills | undefined | null): Skills {
  return {
    technical: s?.technical ?? [],
    soft: s?.soft ?? [],
    languages: s?.languages ?? [],
    tools: s?.tools ?? [],
  };
}

/** Strip volatile fields so JSON snapshot comparison is stable. */
function stripForCompare(p: Profile): string {
  return JSON.stringify({ ...p, updatedAt: "" });
}

function formatDateRange(start: string, end: string, current: boolean): string {
  const parts: string[] = [];
  if (start) parts.push(start);
  if (current) parts.push("Present");
  else if (end) parts.push(end);
  return parts.join(" – ");
}

const SECTION_IDS = [
  "personal",
  "summary",
  "experience",
  "education",
  "skills",
  "projects",
  "certifications",
  "awards",
] as const;

/** Default section order (also used for the "Reset order" action). */
const DEFAULT_SECTION_ORDER: string[] = [...SECTION_IDS];

/** Display titles keyed by section id. */
const SECTION_TITLES: Record<string, string> = {
  personal: "Personal Info",
  summary: "Professional Summary",
  experience: "Work Experience",
  education: "Education",
  skills: "Skills",
  projects: "Projects",
  certifications: "Certifications",
  awards: "Awards & Achievements",
};

/** localStorage key for the user's custom section order.
 * NOTE: The backend stores each section as a separate array and has no
 * section_order column, so for MVP we persist section order client-side only. */
const SECTION_ORDER_STORAGE_KEY = "resumate-section-order";

// ----------------------------------------------------------------------------
// generic sortable card
// ----------------------------------------------------------------------------

interface SortableCardProps {
  id: string;
  children: React.ReactNode;
  onDelete: () => void;
  deleteTitle: string;
  deleteDescription: string;
  /** Optional header summary shown next to drag handle (e.g. date range). */
  summary?: React.ReactNode;
}

function SortableCard({
  id,
  children,
  onDelete,
  deleteTitle,
  deleteDescription,
  summary,
}: SortableCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.65 : 1,
    zIndex: isDragging ? 20 : undefined,
  };

  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={[
        "group relative rounded-lg border bg-card p-3 sm:p-4 transition-all duration-300",
        isDragging ? "ring-2 ring-primary bg-primary/5 shadow-md border-primary/20 scale-[1.01]" : "shadow-sm border-slate-200/60 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700",
      ].join(" ")}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          aria-label="Drag to reorder"
          {...attributes}
          {...listeners}
          className="mt-1.5 inline-flex size-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground active:cursor-grabbing"
        >
          <GripVertical className="size-4" />
        </button>
        <div className="min-w-0 flex-1">{children}</div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {summary ? (
            <span className="text-[11px] font-medium text-muted-foreground">
              {summary}
            </span>
          ) : null}
          <button
            type="button"
            aria-label="Delete entry"
            onClick={() => setConfirmOpen(true)}
            className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{deleteTitle}</AlertDialogTitle>
            <AlertDialogDescription>{deleteDescription}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                setConfirmOpen(false);
                onDelete();
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// ----------------------------------------------------------------------------
// drag-and-drop list wrapper (scoped per section)
// ----------------------------------------------------------------------------

interface SortableListProps<T extends { id: string }> {
  items: T[];
  onReorder: (activeId: string, overId: string) => void;
  renderItem: (item: T) => React.ReactNode;
  emptyLabel: string;
}

function SortableList<T extends { id: string }>({
  items,
  onReorder,
  renderItem,
  emptyLabel,
}: SortableListProps<T>) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 150, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    onReorder(String(active.id), String(over.id));
  }

  if (items.length === 0) {
    return (
      <div className="rounded-lg border border-dashed bg-muted/30 px-4 py-6 text-center text-sm text-muted-foreground">
        {emptyLabel}
      </div>
    );
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
    >
      <SortableContext
        items={items.map((i) => i.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="space-y-2.5">
          {items.map((item) => (
            <React.Fragment key={item.id}>{renderItem(item)}</React.Fragment>
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}

// ----------------------------------------------------------------------------
// skill tag input
// ----------------------------------------------------------------------------

interface SkillCategoryEditorProps {
  label: string;
  values: string[];
  onAdd: (v: string) => void;
  onRemove: (v: string) => void;
  placeholder?: string;
}

function SkillCategoryEditor({
  label,
  values,
  onAdd,
  onRemove,
  placeholder,
}: SkillCategoryEditorProps) {
  const [draft, setDraft] = useState("");

  const commit = useCallback(() => {
    const v = draft.trim().replace(/,+$/, "").trim();
    if (v && !values.some((x) => x.toLowerCase() === v.toLowerCase())) {
      onAdd(v);
    }
    setDraft("");
  }, [draft, values, onAdd]);

  return (
    <div className="space-y-2">
      <Label className="text-xs uppercase tracking-wide text-muted-foreground">
        {label}
      </Label>
      <div className="flex gap-2">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              commit();
            } else if (e.key === "Backspace" && !draft && values.length > 0) {
              onRemove(values[values.length - 1]);
            }
          }}
          placeholder={placeholder ?? "Type and press Enter"}
          className="h-9"
        />
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={commit}
          disabled={!draft.trim()}
        >
          Add
        </Button>
      </div>
      {values.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {values.map((v) => (
            <Badge
              key={v}
              variant="secondary"
              className="gap-1 pr-1 text-xs"
            >
              {v}
              <button
                type="button"
                aria-label={`Remove ${v}`}
                onClick={() => onRemove(v)}
                className="inline-flex size-4 items-center justify-center rounded-full hover:bg-foreground/15"
              >
                <X className="size-3" />
              </button>
            </Badge>
          ))}
        </div>
      ) : null}
    </div>
  );
}

// ----------------------------------------------------------------------------
// section header (with optional confidence badge)
// ----------------------------------------------------------------------------

function SectionHeader({
  title,
  confidence,
}: {
  title: string;
  confidence?: "high" | "medium" | "low";
}) {
  return (
    <div className="flex items-center gap-2">
      <span>{title}</span>
      {confidence === "low" ? (
        <Badge
          variant="outline"
          className="border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
        >
          <AlertCircle className="size-3" />
          Review
        </Badge>
      ) : null}
    </div>
  );
}

// ----------------------------------------------------------------------------
// sortable section wrapper (section-level drag-and-drop reordering)
// ----------------------------------------------------------------------------

interface SortableSectionProps {
  id: string;
  title: string;
  confidence?: "high" | "medium" | "low";
  children: React.ReactNode;
}

/**
 * Wraps a single resume section (Card + AccordionItem) as a draggable unit
 * for section-level reordering. The dedicated drag-handle button sits next
 * to the section title; the AccordionTrigger remains fully clickable for
 * expand/collapse. Drag state is shown via opacity-50 + ring-2 ring-primary.
 */
function SortableSection({
  id,
  title,
  confidence,
  children,
}: SortableSectionProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={[
        "rounded-xl transition-all duration-300",
        isDragging ? "ring-2 ring-primary bg-primary/5 shadow-md border-primary/20 scale-[1.01]" : "",
      ].join(" ")}
    >
      <Card className="overflow-hidden py-0">
        <AccordionItem value={id} className="border-b-0">
          <CardHeader className="px-6 pt-6">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label={`Drag to reorder ${title} section`}
                title="Drag to reorder section"
                {...attributes}
                {...listeners}
                className="inline-flex size-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground/50 hover:bg-accent hover:text-foreground active:cursor-grabbing"
              >
                <GripVertical className="h-5 w-5" />
              </button>
              <div className="min-w-0 flex-1">
                <AccordionTrigger className="hover:no-underline">
                  <SectionHeader title={title} confidence={confidence} />
                </AccordionTrigger>
              </div>
            </div>
          </CardHeader>
          <AccordionContent className="px-6 pb-6">{children}</AccordionContent>
        </AccordionItem>
      </Card>
    </div>
  );
}

// ----------------------------------------------------------------------------
// main view
// ----------------------------------------------------------------------------

type SaveStatus = "idle" | "saved" | "saving" | "unsaved" | "error";

export function ResumeView() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [, setTick] = useState(0);
  // Section-level drag-and-drop reordering (persisted to localStorage).
  // NOTE: backend has no section_order field, so order is client-side only.
  const [sectionOrder, setSectionOrder] = useState<string[]>(
    DEFAULT_SECTION_ORDER
  );

  const lastSavedRef = useRef<string>("");
  const isInitialLoadRef = useRef(true);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const profileRef = useRef<Profile | null>(null);
  const retryUsedRef = useRef(false);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  // Tick every 30s so relative "last updated" time stays fresh.
  useEffect(() => {
    const i = setInterval(() => setTick((t) => t + 1), 30_000);
    return () => clearInterval(i);
  }, []);

  // -------- initial load --------
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api<{ profile: Profile | null }>("/api/resume");
        if (cancelled) return;
        if (res.profile) {
          setProfile(res.profile);
          setUpdatedAt(res.profile.updatedAt ?? null);
          lastSavedRef.current = stripForCompare(res.profile);
        }
      } catch (e) {
        if (!cancelled) {
          setLoadError(
            e instanceof ApiError ? e.message : "Failed to load resume"
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // -------- section order: load from localStorage on mount --------
  useEffect(() => {
    try {
      const stored = localStorage.getItem(SECTION_ORDER_STORAGE_KEY);
      if (!stored) return;
      const parsed = JSON.parse(stored);
      if (!Array.isArray(parsed)) return;
      // Only accept the stored order if it contains every default key
      // (extra/unknown keys are dropped, missing defaults are appended).
      const known = parsed.filter(
        (k): k is string =>
          typeof k === "string" && DEFAULT_SECTION_ORDER.includes(k)
      );
      const missing = DEFAULT_SECTION_ORDER.filter((k) => !known.includes(k));
      if (known.length === DEFAULT_SECTION_ORDER.length) {
        setSectionOrder([...known, ...missing]);
      }
    } catch {
      // Ignore malformed storage — fall back to default order.
    }
  }, []);

  // -------- section order: persist to localStorage on change --------
  useEffect(() => {
    try {
      localStorage.setItem(
        SECTION_ORDER_STORAGE_KEY,
        JSON.stringify(sectionOrder)
      );
    } catch {
      // Quota / private-mode errors are non-fatal.
    }
  }, [sectionOrder]);

  // -------- persist --------
  const doPersist = useCallback(
    async (next: Profile, isRetry: boolean) => {
      setSaveStatus("saving");
      try {
        const res = await api<{ profile: Profile; _uid: string }>(
          "/api/resume",
          {
            method: "PUT",
            body: JSON.stringify(next),
          }
        );
        lastSavedRef.current = stripForCompare(next);
        setUpdatedAt(res.profile.updatedAt ?? null);
        retryUsedRef.current = false;
        setSaveStatus("saved");
        window.dispatchEvent(new Event("profile:updated"));
      } catch (e) {
        if (!isRetry && !retryUsedRef.current) {
          retryUsedRef.current = true;
          setSaveStatus("error");
          setTimeout(() => void doPersist(next, true), 1500);
        } else {
          retryUsedRef.current = false;
          setSaveStatus("error");
          toast.error(
            e instanceof ApiError ? e.message : "Unable to save changes"
          );
        }
      }
    },
    []
  );

  // -------- debounced autosave on profile change --------
  useEffect(() => {
    if (!profile) return;
    if (isInitialLoadRef.current) {
      isInitialLoadRef.current = false;
      lastSavedRef.current = stripForCompare(profile);
      return;
    }
    const snapshot = stripForCompare(profile);
    if (snapshot === lastSavedRef.current) {
      // No actual change relative to last saved snapshot.
      if (saveStatus === "unsaved") setSaveStatus("saved");
      return;
    }
    setSaveStatus("unsaved");
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      void doPersist(profile, false);
    }, 2500);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [profile, doPersist]);

  const saveNow = useCallback(() => {
    const next = profileRef.current;
    if (!next) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    retryUsedRef.current = false;
    void doPersist(next, false);
  }, [doPersist]);

  // -------- refresh after parse --------
  const refetch = useCallback(async () => {
    try {
      const res = await api<{ profile: Profile | null }>("/api/resume");
      if (res.profile) {
        isInitialLoadRef.current = true;
        setProfile(res.profile);
        setUpdatedAt(res.profile.updatedAt ?? null);
        lastSavedRef.current = stripForCompare(res.profile);
        retryUsedRef.current = false;
        setSaveStatus("saved");
      }
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : "Failed to refresh resume"
      );
    }
  }, []);

  // -------- section-level drag-and-drop --------
  // Separate sensors from entry-level SortableList: a slightly larger
  // activation distance avoids accidental section drags when interacting
  // with entry-level handles inside AccordionContent.
  const sectionSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleSectionDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setSectionOrder((prev) => {
      const oldIndex = prev.indexOf(String(active.id));
      const newIndex = prev.indexOf(String(over.id));
      if (oldIndex === -1 || newIndex === -1) return prev;
      return arrayMove(prev, oldIndex, newIndex);
    });
  }, []);

  const resetSectionOrder = useCallback(() => {
    setSectionOrder(DEFAULT_SECTION_ORDER);
    toast.success("Section order reset to default");
  }, []);

  // -------- mutators --------
  const updatePersonalInfo = useCallback((patch: Partial<PersonalInfo>) => {
    setProfile((prev) =>
      prev ? { ...prev, personalInfo: { ...prev.personalInfo, ...patch } } : prev
    );
  }, []);

  const updateSummary = useCallback((summary: string) => {
    setProfile((prev) => (prev ? { ...prev, summary } : prev));
  }, []);

  const updateSkills = useCallback((patch: Partial<Skills>) => {
    setProfile((prev) =>
      prev ? { ...prev, skills: { ...prev.skills, ...patch } } : prev
    );
  }, []);

  // experiences
  const addExperience = useCallback(() => {
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            experiences: [
              ...prev.experiences,
              { ...emptyExperience(), sortOrder: prev.experiences.length },
            ],
          }
        : prev
    );
  }, []);
  const updateExperience = useCallback(
    (id: string, patch: Partial<Experience>) => {
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              experiences: prev.experiences.map((e) =>
                e.id === id ? { ...e, ...patch } : e
              ),
            }
          : prev
      );
    },
    []
  );
  const deleteExperience = useCallback((id: string) => {
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            experiences: prev.experiences
              .filter((e) => e.id !== id)
              .map((e, i) => ({ ...e, sortOrder: i })),
          }
        : prev
    );
  }, []);
  const reorderExperience = useCallback((activeId: string, overId: string) => {
    setProfile((prev) => {
      if (!prev) return prev;
      const list = prev.experiences;
      const oldIndex = list.findIndex((x) => x.id === activeId);
      const newIndex = list.findIndex((x) => x.id === overId);
      if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex)
        return prev;
      const next = arrayMove(list, oldIndex, newIndex).map((e, i) => ({
        ...e,
        sortOrder: i,
      }));
      return { ...prev, experiences: next };
    });
  }, []);

  // education
  const addEducation = useCallback(() => {
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            education: [
              ...prev.education,
              { ...emptyEducation(), sortOrder: prev.education.length },
            ],
          }
        : prev
    );
  }, []);
  const updateEducation = useCallback(
    (id: string, patch: Partial<Education>) => {
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              education: prev.education.map((e) =>
                e.id === id ? { ...e, ...patch } : e
              ),
            }
          : prev
      );
    },
    []
  );
  const deleteEducation = useCallback((id: string) => {
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            education: prev.education
              .filter((e) => e.id !== id)
              .map((e, i) => ({ ...e, sortOrder: i })),
          }
        : prev
    );
  }, []);
  const reorderEducation = useCallback((activeId: string, overId: string) => {
    setProfile((prev) => {
      if (!prev) return prev;
      const list = prev.education;
      const oldIndex = list.findIndex((x) => x.id === activeId);
      const newIndex = list.findIndex((x) => x.id === overId);
      if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex)
        return prev;
      const next = arrayMove(list, oldIndex, newIndex).map((e, i) => ({
        ...e,
        sortOrder: i,
      }));
      return { ...prev, education: next };
    });
  }, []);

  // projects
  const addProject = useCallback(() => {
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            projects: [
              ...prev.projects,
              { ...emptyProject(), sortOrder: prev.projects.length },
            ],
          }
        : prev
    );
  }, []);
  const updateProject = useCallback((id: string, patch: Partial<Project>) => {
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            projects: prev.projects.map((p) =>
              p.id === id ? { ...p, ...patch } : p
            ),
          }
        : prev
    );
  }, []);
  const deleteProject = useCallback((id: string) => {
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            projects: prev.projects
              .filter((p) => p.id !== id)
              .map((p, i) => ({ ...p, sortOrder: i })),
          }
        : prev
    );
  }, []);
  const reorderProject = useCallback((activeId: string, overId: string) => {
    setProfile((prev) => {
      if (!prev) return prev;
      const list = prev.projects;
      const oldIndex = list.findIndex((x) => x.id === activeId);
      const newIndex = list.findIndex((x) => x.id === overId);
      if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex)
        return prev;
      const next = arrayMove(list, oldIndex, newIndex).map((p, i) => ({
        ...p,
        sortOrder: i,
      }));
      return { ...prev, projects: next };
    });
  }, []);

  // certifications
  const addCertification = useCallback(() => {
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            certifications: [
              ...prev.certifications,
              {
                ...emptyCertification(),
                sortOrder: prev.certifications.length,
              },
            ],
          }
        : prev
    );
  }, []);
  const updateCertification = useCallback(
    (id: string, patch: Partial<Certification>) => {
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              certifications: prev.certifications.map((c) =>
                c.id === id ? { ...c, ...patch } : c
              ),
            }
          : prev
      );
    },
    []
  );
  const deleteCertification = useCallback((id: string) => {
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            certifications: prev.certifications
              .filter((c) => c.id !== id)
              .map((c, i) => ({ ...c, sortOrder: i })),
          }
        : prev
    );
  }, []);
  const reorderCertification = useCallback(
    (activeId: string, overId: string) => {
      setProfile((prev) => {
        if (!prev) return prev;
        const list = prev.certifications;
        const oldIndex = list.findIndex((x) => x.id === activeId);
        const newIndex = list.findIndex((x) => x.id === overId);
        if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex)
          return prev;
        const next = arrayMove(list, oldIndex, newIndex).map((c, i) => ({
          ...c,
          sortOrder: i,
        }));
        return { ...prev, certifications: next };
      });
    },
    []
  );

  // awards
  const addAward = useCallback(() => {
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            awards: [
              ...prev.awards,
              { ...emptyAward(), sortOrder: prev.awards.length },
            ],
          }
        : prev
    );
  }, []);
  const updateAward = useCallback((id: string, patch: Partial<Award>) => {
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            awards: prev.awards.map((a) =>
              a.id === id ? { ...a, ...patch } : a
            ),
          }
        : prev
    );
  }, []);
  const deleteAward = useCallback((id: string) => {
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            awards: prev.awards
              .filter((a) => a.id !== id)
              .map((a, i) => ({ ...a, sortOrder: i })),
          }
        : prev
    );
  }, []);
  const reorderAward = useCallback((activeId: string, overId: string) => {
    setProfile((prev) => {
      if (!prev) return prev;
      const list = prev.awards;
      const oldIndex = list.findIndex((x) => x.id === activeId);
      const newIndex = list.findIndex((x) => x.id === overId);
      if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex)
        return prev;
      const next = arrayMove(list, oldIndex, newIndex).map((a, i) => ({
        ...a,
        sortOrder: i,
      }));
      return { ...prev, awards: next };
    });
  }, []);

  // -------- completion checklist --------
  const completion = useMemo(() => {
    if (!profile) return { pct: 0, items: [] as { label: string; ok: boolean }[] };
    const items = [
      {
        label: "Personal info (name, email, title)",
        ok: !!(
          profile.personalInfo.name &&
          profile.personalInfo.email &&
          profile.personalInfo.title
        ),
      },
      {
        label: "Professional summary (100+ chars)",
        ok: profile.summary.trim().length >= 100,
      },
      {
        label: "At least 1 work experience",
        ok: profile.experiences.length > 0,
      },
      {
        label: "At least 1 education entry",
        ok: profile.education.length > 0,
      },
      {
        label: "At least 3 skills",
        ok:
          profile.skills.technical.length +
            profile.skills.tools.length +
            profile.skills.soft.length +
            profile.skills.languages.length >=
          3,
      },
      {
        label: "At least 1 project",
        ok: profile.projects.length > 0,
      },
    ];
    const okCount = items.filter((i) => i.ok).length;
    return { pct: Math.round((okCount / items.length) * 100), items };
  }, [profile]);

  // -------- early states --------
  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <Loader2 className="size-6 animate-spin text-primary" />
          <span className="text-sm">Loading your master resume…</span>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-destructive">
              <AlertCircle className="size-5" />
              Couldn&apos;t load your resume
            </CardTitle>
            <CardDescription>{loadError}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => window.location.reload()} variant="outline">
              <RefreshCw className="size-4" />
              Try again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <Card>
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 inline-flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
              <FileText className="size-6" />
            </div>
            <CardTitle>No master resume yet</CardTitle>
            <CardDescription>
              Upload your existing resume and we&apos;ll parse it into a
              structured profile you can edit.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center">
            <Button onClick={() => setUploadOpen(true)}>
              <Upload className="size-4" />
              Upload resume
            </Button>
          </CardContent>
        </Card>
        <UploadDialog
          open={uploadOpen}
          onOpenChange={setUploadOpen}
          onParsed={refetch}
        />
      </div>
    );
  }

  // -------- render --------
  const confidence = profile.confidence ?? {};

  // Map section key -> confidence value for the current profile.
  const sectionConfidenceMap: Record<
    string,
    "high" | "medium" | "low" | undefined
  > = {
    personal: confidence.personal,
    summary: confidence.summary,
    experience: confidence.experiences,
    education: confidence.education,
    skills: confidence.skills,
    projects: confidence.projects,
    certifications: confidence.certifications,
    awards: confidence.awards,
  };

  // Render the inner content (AccordionContent body) for a given section key.
  // Defined inline so it closes over the current profile + mutators.
  const renderSectionContent = (key: string): React.ReactNode => {
    switch (key) {
      case "personal":
        return (
          <PersonalInfoEditor
            info={profile.personalInfo}
            onChange={updatePersonalInfo}
          />
        );
      case "summary":
        return (
          <SummaryEditor
            value={profile.summary}
            onChange={updateSummary}
          />
        );
      case "experience":
        return (
          <>
            <SortableList<Experience>
              items={profile.experiences}
              onReorder={reorderExperience}
              emptyLabel="No work experience yet. Add your first role below."
              renderItem={(exp) => (
                <SortableCard
                  id={exp.id}
                  summary={
                    exp.title || exp.company
                      ? `${exp.title}${exp.company ? " · " + exp.company : ""}`
                      : undefined
                  }
                  onDelete={() => deleteExperience(exp.id)}
                  deleteTitle="Delete this experience?"
                  deleteDescription={`${
                    exp.title || "This entry"
                  } will be permanently removed from your resume.`}
                >
                  <ExperienceFields
                    exp={exp}
                    onChange={(patch) => updateExperience(exp.id, patch)}
                  />
                </SortableCard>
              )}
            />
            <Button
              variant="outline"
              size="sm"
              className="mt-3 w-full"
              onClick={addExperience}
            >
              <Plus className="size-4" />
              Add experience
            </Button>
          </>
        );
      case "education":
        return (
          <>
            <SortableList<Education>
              items={profile.education}
              onReorder={reorderEducation}
              emptyLabel="No education entries yet. Add one below."
              renderItem={(edu) => (
                <SortableCard
                  id={edu.id}
                  summary={
                    edu.degree || edu.institution
                      ? `${edu.degree}${edu.institution ? " · " + edu.institution : ""}`
                      : undefined
                  }
                  onDelete={() => deleteEducation(edu.id)}
                  deleteTitle="Delete this education entry?"
                  deleteDescription="This entry will be permanently removed."
                >
                  <EducationFields
                    edu={edu}
                    onChange={(patch) => updateEducation(edu.id, patch)}
                  />
                </SortableCard>
              )}
            />
            <Button
              variant="outline"
              size="sm"
              className="mt-3 w-full"
              onClick={addEducation}
            >
              <Plus className="size-4" />
              Add education
            </Button>
          </>
        );
      case "skills":
        return (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <SkillCategoryEditor
              label="Technical"
              values={profile.skills.technical}
              onAdd={(v) =>
                updateSkills({
                  technical: [...profile.skills.technical, v],
                })
              }
              onRemove={(v) =>
                updateSkills({
                  technical: profile.skills.technical.filter((x) => x !== v),
                })
              }
              placeholder="e.g. JavaScript, React"
            />
            <SkillCategoryEditor
              label="Tools"
              values={profile.skills.tools}
              onAdd={(v) =>
                updateSkills({ tools: [...profile.skills.tools, v] })
              }
              onRemove={(v) =>
                updateSkills({
                  tools: profile.skills.tools.filter((x) => x !== v),
                })
              }
              placeholder="e.g. Git, Figma"
            />
            <SkillCategoryEditor
              label="Soft Skills"
              values={profile.skills.soft}
              onAdd={(v) =>
                updateSkills({ soft: [...profile.skills.soft, v] })
              }
              onRemove={(v) =>
                updateSkills({
                  soft: profile.skills.soft.filter((x) => x !== v),
                })
              }
              placeholder="e.g. Leadership"
            />
            <SkillCategoryEditor
              label="Languages"
              values={profile.skills.languages}
              onAdd={(v) =>
                updateSkills({
                  languages: [...profile.skills.languages, v],
                })
              }
              onRemove={(v) =>
                updateSkills({
                  languages: profile.skills.languages.filter(
                    (x) => x !== v
                  ),
                })
              }
              placeholder="e.g. English, Spanish"
            />
          </div>
        );
      case "projects":
        return (
          <>
            <SortableList<Project>
              items={profile.projects}
              onReorder={reorderProject}
              emptyLabel="No projects yet. Add one below."
              renderItem={(proj) => (
                <SortableCard
                  id={proj.id}
                  summary={
                    proj.title
                      ? proj.technologies.length > 0
                        ? `${proj.title} · ${proj.technologies.length} tech`
                        : proj.title
                      : undefined
                  }
                  onDelete={() => deleteProject(proj.id)}
                  deleteTitle="Delete this project?"
                  deleteDescription="This entry will be permanently removed."
                >
                  <ProjectFields
                    proj={proj}
                    onChange={(patch) => updateProject(proj.id, patch)}
                  />
                </SortableCard>
              )}
            />
            <Button
              variant="outline"
              size="sm"
              className="mt-3 w-full"
              onClick={addProject}
            >
              <Plus className="size-4" />
              Add project
            </Button>
          </>
        );
      case "certifications":
        return (
          <>
            <SortableList<Certification>
              items={profile.certifications}
              onReorder={reorderCertification}
              emptyLabel="No certifications yet. Add one below."
              renderItem={(cert) => (
                <SortableCard
                  id={cert.id}
                  summary={cert.name || undefined}
                  onDelete={() => deleteCertification(cert.id)}
                  deleteTitle="Delete this certification?"
                  deleteDescription="This entry will be permanently removed."
                >
                  <CertificationFields
                    cert={cert}
                    onChange={(patch) => updateCertification(cert.id, patch)}
                  />
                </SortableCard>
              )}
            />
            <Button
              variant="outline"
              size="sm"
              className="mt-3 w-full"
              onClick={addCertification}
            >
              <Plus className="size-4" />
              Add certification
            </Button>
          </>
        );
      case "awards":
        return (
          <>
            <SortableList<Award>
              items={profile.awards}
              onReorder={reorderAward}
              emptyLabel="No awards yet. Add one below."
              renderItem={(award) => (
                <SortableCard
                  id={award.id}
                  summary={award.title || undefined}
                  onDelete={() => deleteAward(award.id)}
                  deleteTitle="Delete this award?"
                  deleteDescription="This entry will be permanently removed."
                >
                  <AwardFields
                    award={award}
                    onChange={(patch) => updateAward(award.id, patch)}
                  />
                </SortableCard>
              )}
            />
            <Button
              variant="outline"
              size="sm"
              className="mt-3 w-full"
              onClick={addAward}
            >
              <Plus className="size-4" />
              Add award
            </Button>
          </>
        );
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Master Resume
          </h1>
          <p className="text-sm text-muted-foreground">
            Your single source of truth — edit, reorder, and we&apos;ll save
            automatically.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setUploadOpen(true)}>
            <Upload className="size-4" />
            <span className="hidden sm:inline">Upload / Re-parse</span>
            <span className="sm:hidden">Upload</span>
          </Button>
          <Button onClick={saveNow} disabled={saveStatus === "saving"}>
            {saveStatus === "saving" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            Save now
          </Button>
        </div>
      </div>

      {/* Autosave status bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/30 px-3 py-2 text-sm">
        <SaveStatusIndicator status={saveStatus} />
        <Separator orientation="vertical" className="hidden h-4 sm:block" />
        <span className="text-muted-foreground">
          {updatedAt
            ? `Last updated ${formatDistanceToNow(new Date(updatedAt), {
                addSuffix: true,
              })}`
            : "Not saved yet"}
        </span>
      </div>

      {/* Two-column layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* Left: editor sections (~60%) */}
        <div className="space-y-4 lg:col-span-3">
          {/* Section-level reorder controls */}
          <div className="flex items-center justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={resetSectionOrder}
              className="h-8 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
            >
              <RotateCcw className="size-3.5" />
              Reset order
            </Button>
          </div>

          {/* Section-level DnD: wraps the Accordion so each section can be
              dragged via its grip handle. Entry-level DnD lives separately
              inside each AccordionContent (its own DndContext per section). */}
          <DndContext
            sensors={sectionSensors}
            collisionDetection={closestCenter}
            onDragEnd={handleSectionDragEnd}
          >
            <SortableContext
              items={sectionOrder}
              strategy={verticalListSortingStrategy}
            >
              <Accordion
                type="multiple"
                defaultValue={[...SECTION_IDS]}
                className="space-y-4"
              >
                {sectionOrder.map((key) => {
                  const title = SECTION_TITLES[key] ?? key;
                  return (
                    <SortableSection
                      key={key}
                      id={key}
                      title={title}
                      confidence={sectionConfidenceMap[key]}
                    >
                      {renderSectionContent(key)}
                    </SortableSection>
                  );
                })}
              </Accordion>
            </SortableContext>
          </DndContext>
        </div>

        {/* Right: tips + checklist + last updated (~40%) */}
        <div className="lg:col-span-2">
          <div className="space-y-4 lg:sticky lg:top-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <CheckCircle2 className="size-4 text-primary" />
                  Resume completion
                </CardTitle>
                <CardDescription>
                  A complete resume gets more interviews.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Progress</span>
                    <span className="font-medium">{completion.pct}%</span>
                  </div>
                  <Progress value={completion.pct} />
                </div>
                <Separator />
                <ul className="space-y-2">
                  {completion.items.map((item) => (
                    <li
                      key={item.label}
                      className="flex items-start gap-2 text-sm"
                    >
                      <span
                        className={[
                          "mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full",
                          item.ok
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400"
                            : "bg-muted text-muted-foreground",
                        ].join(" ")}
                      >
                        {item.ok ? (
                          <Check className="size-3" />
                        ) : (
                          <span className="size-1.5 rounded-full bg-current" />
                        )}
                      </span>
                      <span
                        className={
                          item.ok
                            ? "text-foreground"
                            : "text-muted-foreground"
                        }
                      >
                        {item.label}
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Lightbulb className="size-4 text-amber-500" />
                  Tips
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2.5 text-sm text-muted-foreground">
                  <li className="flex gap-2">
                    <span className="text-primary">•</span>
                    Start each bullet with a strong action verb (Led, Built,
                    Shipped).
                  </li>
                  <li className="flex gap-2">
                    <span className="text-primary">•</span>
                    Quantify impact — numbers, percentages, scale.
                  </li>
                  <li className="flex gap-2">
                    <span className="text-primary">•</span>
                    Keep summary to 300–500 characters; target the role.
                  </li>
                  <li className="flex gap-2">
                    <span className="text-primary">•</span>
                    Re-upload anytime — we merge new info into your profile.
                  </li>
                  <li className="flex gap-2">
                    <span className="text-primary">•</span>
                    Drag the grip handle to reorder entries within a section.
                  </li>
                  <li className="flex gap-2">
                    <span className="text-primary">•</span>
                    Drag the grip on a section header to reorder whole sections.
                  </li>
                </ul>
              </CardContent>
            </Card>

            {updatedAt ? (
              <p className="px-1 text-xs text-muted-foreground">
                Last saved{" "}
                {formatDistanceToNow(new Date(updatedAt), { addSuffix: true })}.
              </p>
            ) : null}
          </div>
        </div>
      </div>

      <UploadDialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        onParsed={refetch}
      />
    </div>
  );
}

// ----------------------------------------------------------------------------
// save status indicator
// ----------------------------------------------------------------------------

function SaveStatusIndicator({ status }: { status: SaveStatus }) {
  const cfg: Record<
    SaveStatus,
    { label: string; dot: string; text: string; icon?: React.ReactNode }
  > = {
    idle: {
      label: "Idle",
      dot: "bg-muted-foreground",
      text: "text-muted-foreground",
    },
    saved: {
      label: "All changes saved",
      dot: "bg-emerald-500",
      text: "text-emerald-600 dark:text-emerald-400",
      icon: <Check className="size-3.5" />,
    },
    saving: {
      label: "Saving…",
      dot: "bg-primary",
      text: "text-primary",
      icon: <Loader2 className="size-3.5 animate-spin" />,
    },
    unsaved: {
      label: "Unsaved changes",
      dot: "bg-amber-500",
      text: "text-amber-600 dark:text-amber-400",
    },
    error: {
      label: "Unable to save. Retrying…",
      dot: "bg-destructive",
      text: "text-destructive",
      icon: <AlertCircle className="size-3.5" />,
    },
  };
  const c = cfg[status];
  return (
    <span className={`inline-flex items-center gap-2 font-medium ${c.text}`}>
      {c.icon ? (
        c.icon
      ) : (
        <span className={`inline-flex size-2.5 rounded-full ${c.dot}`} />
      )}
      {c.label}
    </span>
  );
}

// ----------------------------------------------------------------------------
// personal info editor
// ----------------------------------------------------------------------------

function PersonalInfoEditor({
  info,
  onChange,
}: {
  info: PersonalInfo;
  onChange: (patch: Partial<PersonalInfo>) => void;
}) {
  const fields: {
    key: keyof PersonalInfo;
    label: string;
    type?: string;
    placeholder?: string;
    full?: boolean;
  }[] = [
    { key: "name", label: "Full Name", placeholder: "Jane Doe" },
    {
      key: "title",
      label: "Professional Title",
      placeholder: "Senior Software Engineer",
    },
    { key: "email", label: "Email", type: "email", placeholder: "jane@email.com" },
    { key: "phone", label: "Phone", placeholder: "+1 (555) 555-5555" },
    { key: "location", label: "Location", placeholder: "San Francisco, CA" },
    {
      key: "linkedin",
      label: "LinkedIn",
      placeholder: "linkedin.com/in/janedoe",
    },
    {
      key: "portfolio",
      label: "Portfolio URL",
      placeholder: "janedoe.dev",
    },
  ];
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {fields.map((f) => (
        <div key={f.key} className="space-y-1.5">
          <Label htmlFor={`pi-${f.key}`} className="text-xs text-muted-foreground">
            {f.label}
          </Label>
          <Input
            id={`pi-${f.key}`}
            type={f.type ?? "text"}
            value={(info[f.key] as string) ?? ""}
            placeholder={f.placeholder}
            onChange={(e) => onChange({ [f.key]: e.target.value } as Partial<PersonalInfo>)}
          />
        </div>
      ))}
    </div>
  );
}

// ----------------------------------------------------------------------------
// summary editor
// ----------------------------------------------------------------------------

function SummaryEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const len = value.length;
  const inRange = len >= 300 && len <= 500;
  return (
    <div className="space-y-2">
      <Textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Write a 3-4 sentence summary highlighting your role, years of experience, top skills, and what you're looking for."
        className="min-h-32"
      />
      <div className="flex items-center justify-between text-xs">
        <span
          className={
            inRange
              ? "text-emerald-600 dark:text-emerald-400"
              : len > 500
                ? "text-amber-600 dark:text-amber-400"
                : "text-muted-foreground"
          }
        >
          {len} / 300–500 characters
        </span>
        <span className="text-muted-foreground">
          {inRange ? "Great length" : len > 500 ? "Consider trimming" : "Aim for 300+"}
        </span>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------------
// field editors
// ----------------------------------------------------------------------------

function FieldGroup({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`space-y-1.5 ${className ?? ""}`}>
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

function ExperienceFields({
  exp,
  onChange,
}: {
  exp: Experience;
  onChange: (patch: Partial<Experience>) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FieldGroup label="Job Title">
          <Input
            value={exp.title}
            placeholder="Software Engineer"
            onChange={(e) => onChange({ title: e.target.value })}
          />
        </FieldGroup>
        <FieldGroup label="Company">
          <Input
            value={exp.company}
            placeholder="Acme Corp"
            onChange={(e) => onChange({ company: e.target.value })}
          />
        </FieldGroup>
        <FieldGroup label="Location">
          <Input
            value={exp.location}
            placeholder="Remote / San Francisco, CA"
            onChange={(e) => onChange({ location: e.target.value })}
          />
        </FieldGroup>
        <div className="grid grid-cols-2 gap-2">
          <FieldGroup label="Start Date">
            <Input
              type="month"
              value={exp.startDate}
              onChange={(e) => onChange({ startDate: e.target.value })}
            />
          </FieldGroup>
          <FieldGroup label="End Date">
            <Input
              type="month"
              value={exp.endDate}
              disabled={exp.current}
              onChange={(e) => onChange({ endDate: e.target.value })}
            />
          </FieldGroup>
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox
          checked={exp.current}
          onCheckedChange={(c) =>
            onChange({ current: c === true, endDate: c === true ? "" : exp.endDate })
          }
        />
        <span className="text-muted-foreground">I currently work here</span>
      </label>
      <FieldGroup label="Bullet Points (one per line)">
        <Textarea
          value={exp.bulletPoints.join("\n")}
          onChange={(e) =>
            onChange({ bulletPoints: e.target.value.split("\n") })
          }
          placeholder={"Led migration to TypeScript across 3 services, reducing bugs by 30%\nShipped customer-facing analytics dashboard used by 5k+ users"}
          className="min-h-28"
        />
      </FieldGroup>
      <div className="text-xs text-muted-foreground">
        Date range:{" "}
        <span className="font-medium text-foreground">
          {formatDateRange(exp.startDate, exp.endDate, exp.current) ||
            "— add dates —"}
        </span>
      </div>
    </div>
  );
}

function EducationFields({
  edu,
  onChange,
}: {
  edu: Education;
  onChange: (patch: Partial<Education>) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <FieldGroup label="Degree" className="sm:col-span-2">
        <Input
          value={edu.degree}
          placeholder="B.S. in Computer Science"
          onChange={(e) => onChange({ degree: e.target.value })}
        />
      </FieldGroup>
      <FieldGroup label="Institution">
        <Input
          value={edu.institution}
          placeholder="Stanford University"
          onChange={(e) => onChange({ institution: e.target.value })}
        />
      </FieldGroup>
      <FieldGroup label="Location">
        <Input
          value={edu.location}
          placeholder="Stanford, CA"
          onChange={(e) => onChange({ location: e.target.value })}
        />
      </FieldGroup>
      <FieldGroup label="Graduation Date">
        <Input
          type="month"
          value={edu.graduationDate}
          onChange={(e) => onChange({ graduationDate: e.target.value })}
        />
      </FieldGroup>
      <FieldGroup label="GPA (optional)">
        <Input
          value={edu.gpa}
          placeholder="3.8"
          onChange={(e) => onChange({ gpa: e.target.value })}
        />
      </FieldGroup>
    </div>
  );
}

function ProjectFields({
  proj,
  onChange,
}: {
  proj: Project;
  onChange: (patch: Partial<Project>) => void;
}) {
  const techDraft = proj.technologies.join(", ");
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FieldGroup label="Title">
          <Input
            value={proj.title}
            placeholder="Portfolio Website"
            onChange={(e) => onChange({ title: e.target.value })}
          />
        </FieldGroup>
        <FieldGroup label="URL">
          <Input
            value={proj.url}
            placeholder="https://example.com"
            onChange={(e) => onChange({ url: e.target.value })}
          />
        </FieldGroup>
        <FieldGroup label="Start Date">
          <Input
            type="month"
            value={proj.startDate}
            onChange={(e) => onChange({ startDate: e.target.value })}
          />
        </FieldGroup>
        <FieldGroup label="End Date">
          <Input
            type="month"
            value={proj.endDate}
            onChange={(e) => onChange({ endDate: e.target.value })}
          />
        </FieldGroup>
      </div>
      <FieldGroup label="Description">
        <Textarea
          value={proj.description}
          onChange={(e) => onChange({ description: e.target.value })}
          placeholder="Short description of what you built and the impact."
          className="min-h-20"
        />
      </FieldGroup>
      <FieldGroup label="Technologies (comma-separated)">
        <Input
          value={techDraft}
          onChange={(e) =>
            onChange({
              technologies: e.target.value
                .split(",")
                .map((t) => t.trim())
                .filter(Boolean),
            })
          }
          placeholder="React, TypeScript, Tailwind"
        />
      </FieldGroup>
    </div>
  );
}

function CertificationFields({
  cert,
  onChange,
}: {
  cert: Certification;
  onChange: (patch: Partial<Certification>) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <FieldGroup label="Name" className="sm:col-span-2">
        <Input
          value={cert.name}
          placeholder="AWS Certified Solutions Architect"
          onChange={(e) => onChange({ name: e.target.value })}
        />
      </FieldGroup>
      <FieldGroup label="Issuer">
        <Input
          value={cert.issuer}
          placeholder="Amazon Web Services"
          onChange={(e) => onChange({ issuer: e.target.value })}
        />
      </FieldGroup>
      <FieldGroup label="Issue Date">
        <Input
          type="month"
          value={cert.issueDate}
          onChange={(e) => onChange({ issueDate: e.target.value })}
        />
      </FieldGroup>
      <FieldGroup label="Credential ID" className="sm:col-span-2">
        <Input
          value={cert.credentialId}
          placeholder="ABC-12345"
          onChange={(e) => onChange({ credentialId: e.target.value })}
        />
      </FieldGroup>
    </div>
  );
}

function AwardFields({
  award,
  onChange,
}: {
  award: Award;
  onChange: (patch: Partial<Award>) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <FieldGroup label="Title">
        <Input
          value={award.title}
          placeholder="Employee of the Year"
          onChange={(e) => onChange({ title: e.target.value })}
        />
      </FieldGroup>
      <FieldGroup label="Issuer">
        <Input
          value={award.issuer}
          placeholder="Acme Corp"
          onChange={(e) => onChange({ issuer: e.target.value })}
        />
      </FieldGroup>
      <FieldGroup label="Date">
        <Input
          type="month"
          value={award.date}
          onChange={(e) => onChange({ date: e.target.value })}
        />
      </FieldGroup>
      <FieldGroup label="Description" className="sm:col-span-2">
        <Textarea
          value={award.description}
          onChange={(e) => onChange({ description: e.target.value })}
          placeholder="Brief context about the award."
          className="min-h-16"
        />
      </FieldGroup>
    </div>
  );
}

// ----------------------------------------------------------------------------
// upload / re-parse dialog
// ----------------------------------------------------------------------------

interface UploadDialogProps {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onParsed: () => Promise<void>;
}

function UploadDialog({ open, onOpenChange, onParsed }: UploadDialogProps) {
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      // reset state when closing
      setFile(null);
      setError(null);
      setParsing(false);
      setDragActive(false);
    }
  }, [open]);

  function validateFile(f: File): string | null {
    const okType =
      f.type === "application/pdf" ||
      f.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      /\.pdf$/i.test(f.name) ||
      /\.docx$/i.test(f.name);
    if (!okType) return "Please upload a PDF or DOCX file.";
    if (f.size > 5 * 1024 * 1024) return "File exceeds the 5 MB limit.";
    return null;
  }

  function handleFileSelect(f: File | null | undefined) {
    if (!f) return;
    const err = validateFile(f);
    if (err) {
      setError(err);
      setFile(null);
      return;
    }
    setError(null);
    setFile(f);
  }

  async function handleConfirm() {
    if (!file) return;
    setParsing(true);
    setError(null);
    try {
      const fileData = await fileToBase64(file);
      await api("/api/resume/parse", {
        method: "POST",
        body: JSON.stringify({
          fileName: file.name,
          fileType: file.type,
          fileData,
        }),
      });
      toast.success("Resume parsed and merged into your profile");
      onOpenChange(false);
      await onParsed();
      window.dispatchEvent(new Event("profile:updated"));
    } catch (e) {
      const msg =
        e instanceof ApiError
          ? e.message
          : "We couldn't parse this resume. Please try again or edit manually.";
      setError(msg);
      toast.error(msg);
    } finally {
      setParsing(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !parsing && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CloudUpload className="size-5 text-primary" />
            Upload / Re-parse Resume
          </DialogTitle>
          <DialogDescription>
            Upload a PDF or DOCX. We&apos;ll parse it and merge the new data
            into your profile — your existing edits are preserved where
            possible.
          </DialogDescription>
        </DialogHeader>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            handleFileSelect(e.dataTransfer.files?.[0]);
          }}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={[
            "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-8 text-center transition-colors",
            dragActive
              ? "border-primary bg-primary/5"
              : "border-muted-foreground/30 hover:border-muted-foreground/50 hover:bg-muted/30",
          ].join(" ")}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="hidden"
            onChange={(e) => handleFileSelect(e.target.files?.[0])}
          />
          <Upload className="size-6 text-muted-foreground" />
          <div className="text-sm font-medium">
            {file ? file.name : "Click to browse or drag a file here"}
          </div>
          <div className="text-xs text-muted-foreground">
            {file
              ? `${(file.size / 1024).toFixed(0)} KB`
              : "PDF or DOCX, up to 5 MB"}
          </div>
        </div>

        {error ? (
          <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {parsing ? (
          <div className="flex items-center gap-2 rounded-md bg-primary/5 px-3 py-2 text-sm text-primary">
            <Loader2 className="size-4 animate-spin" />
            Parsing your resume with AI — this can take a few seconds…
          </div>
        ) : null}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={parsing}
          >
            Cancel
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={!file || parsing}
          >
            {parsing ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Parsing…
              </>
            ) : (
              <>
                <RefreshCw className="size-4" />
                Parse &amp; merge
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Eye,
  FileText,
  Loader2,
  RefreshCw,
  Star,
  Upload,
} from "lucide-react";
import { toast } from "sonner";

import { api } from "@/lib/api-client";
import { useApp } from "@/lib/store";
import { ResumePreview } from "@/components/resume-preview";
import { ZoomablePreview } from "@/components/zoomable-preview";
import type {
  Profile,
  ResumeTemplate,
  TailoredContent,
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
import { Separator } from "@/components/ui/separator";

interface TemplateList {
  templates: ResumeTemplate[];
}

function profileToContent(p: Profile): TailoredContent {
  return {
    personalInfo: p.personalInfo,
    summary: p.summary,
    experiences: p.experiences,
    education: p.education,
    projects: p.projects,
    skills: p.skills,
    certifications: p.certifications,
    awards: p.awards,
  };
}

function isProfileEmpty(p: Profile | null): boolean {
  if (!p) return true;
  const pi = p.personalInfo;
  if (pi?.name) return false;
  if (p.summary) return false;
  if (p.experiences?.length) return false;
  if (p.education?.length) return false;
  if (p.skills && (p.skills.technical?.length || p.skills.tools?.length)) return false;
  return true;
}

export function TemplatesView() {
  const { setView } = useApp();

  const [templates, setTemplates] = useState<ResumeTemplate[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<TemplateId>("modern");
  const [hoveredId, setHoveredId] = useState<TemplateId | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const [tplRes, profRes, setRes] = await Promise.all([
          api<TemplateList>("/api/templates"),
          api<{ profile: Profile | null }>("/api/resume"),
          api<{ settings: UserSettings }>("/api/settings"),
        ]);
        if (cancelled) return;
        setTemplates(tplRes.templates ?? []);
        setProfile(profRes.profile ?? null);
        setSettings(setRes.settings);
        setSelectedId(setRes.settings?.defaultTemplate ?? "modern");
      } catch (err) {
        if (!cancelled) {
          toast.error(
            err instanceof Error ? err.message : "Failed to load templates"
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

  const content = useMemo<TailoredContent | null>(() => {
    if (isProfileEmpty(profile)) return null;
    return profileToContent(profile!);
  }, [profile]);

  const activeTemplateId: TemplateId = hoveredId ?? selectedId;
  const activeTemplate = templates.find((t) => t.id === activeTemplateId);

  async function handleSetDefault(id: TemplateId) {
    setSaving(true);
    try {
      const res = await api<{ settings: UserSettings }>("/api/settings", {
        method: "PUT",
        body: JSON.stringify({ defaultTemplate: id }),
      });
      setSettings(res.settings);
      setSelectedId(id);
      toast.success("Default template updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-8 text-muted-foreground">
        <Loader2 className="size-8 animate-spin text-primary" />
        <p className="text-sm">Loading templates…</p>
      </div>
    );
  }

  // Empty state — no resume yet.
  if (!content) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight">Resume Templates</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Browse three ATS-friendly templates and preview them with your own
            resume data.
          </p>
        </div>
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center gap-4 py-16 text-center">
            <div className="rounded-full bg-primary/10 p-4">
              <Upload className="size-8 text-primary" />
            </div>
            <div>
              <p className="text-lg font-semibold">
                Upload your resume first to preview templates
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Once you&apos;ve added your profile, you&apos;ll see how it
                looks in each template — and can pick a default.
              </p>
            </div>
            <Button onClick={() => setView("resume")}>
              <Upload className="size-4" /> Go to Resume
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Resume Templates
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Click any template to preview. Hover to peek. Save your favorite as
            the default.
          </p>
        </div>
        {settings?.defaultTemplate && (
          <Badge
            variant="secondary"
            className="self-start gap-1.5 px-3 py-1 text-xs"
          >
            <Star className="size-3.5 fill-current" />
            Default:{" "}
            {templates.find((t) => t.id === settings.defaultTemplate)?.name ??
              settings.defaultTemplate}
          </Badge>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        {/* Template gallery */}
        <div className="flex flex-col gap-3">
          <div className="grid gap-3">
            {templates.map((tpl) => {
              const isSelected = tpl.id === selectedId;
              const isPreview = tpl.id === activeTemplateId;
              return (
                <div
                  key={tpl.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedId(tpl.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedId(tpl.id);
                    }
                  }}
                  onMouseEnter={() => setHoveredId(tpl.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onFocus={() => setHoveredId(tpl.id)}
                  onBlur={() => setHoveredId(null)}
                  className="group cursor-pointer text-left"
                >
                  <Card
                    className={`relative overflow-hidden py-0 transition-all hover:shadow-md ${
                      isPreview
                        ? "ring-2 ring-primary ring-offset-2 ring-offset-background"
                        : "ring-1 ring-border"
                    }`}
                  >
                    <CardHeader className="gap-2 px-4 pt-4 pb-3">
                      <div className="flex items-center justify-between gap-2">
                        <CardTitle className="flex items-center gap-2 text-base">
                          <span
                            className="inline-block size-3 rounded-full"
                            style={{ background: tpl.accent }}
                          />
                          {tpl.name}
                        </CardTitle>
                        {isSelected && (
                          <Badge
                            variant="default"
                            className="gap-1 px-2 py-0.5 text-[10px] uppercase tracking-wide"
                          >
                            <CheckCircle2 className="size-3" /> Default
                          </Badge>
                        )}
                      </div>
                      <CardDescription className="text-xs leading-relaxed">
                        {tpl.description}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="px-4 pb-4">
                      <div className="mb-3 flex items-center gap-2">
                        <Badge
                          variant="outline"
                          className="border-green-500/30 bg-green-500/10 text-[10px] text-green-700 dark:text-green-400"
                        >
                          ATS-Friendly
                        </Badge>
                        <span className="text-[10px] text-muted-foreground">
                          {tpl.fontClass === "font-serif" ? "Serif" : "Sans-serif"}
                        </span>
                      </div>

                      {/* Mini thumbnail using scaled ResumePreview */}
                      <div className="relative h-44 overflow-hidden rounded-md border bg-white">
                        <div
                          className="pointer-events-none absolute left-1/2 top-0 origin-top -translate-x-1/2"
                          style={{
                            width: 600,
                            transform: "translateX(-50%) scale(0.46)",
                            transformOrigin: "top center",
                          }}
                        >
                          <ResumePreview
                            content={content}
                            templateId={tpl.id}
                            className="!p-6"
                          />
                        </div>
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-white to-transparent" />
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                          <Eye className="size-3" /> Preview
                        </span>
                        {isSelected ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled
                            className="h-7 text-xs"
                          >
                            <CheckCircle2 className="size-3.5" /> Current default
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant={isPreview ? "default" : "outline"}
                            disabled={saving}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSetDefault(tpl.id);
                            }}
                            className="h-7 text-xs"
                          >
                            {saving && selectedId === tpl.id ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              <Star className="size-3.5" />
                            )}
                            Set as default
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </div>
              );
            })}
          </div>
        </div>

        {/* Live preview panel */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileText className="size-4 text-primary" />
              <h2 className="text-sm font-semibold">
                Live Preview — {activeTemplate?.name ?? "Modern"}
              </h2>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setHoveredId(null);
                setSelectedId(settings?.defaultTemplate ?? selectedId);
              }}
              className="h-8 text-xs"
            >
              <RefreshCw className="size-3.5" /> Reset to default
            </Button>
          </div>

          <Separator />

          <div className="flex-1">
            <ZoomablePreview className="mx-auto max-h-[78vh] w-full max-w-[820px] rounded-lg border bg-slate-200/60 p-3 shadow-inner dark:bg-slate-900/40">
              {/* White "paper" card */}
              <div className="mx-auto aspect-[1/1.414] w-full max-w-[760px] overflow-hidden rounded-md bg-white shadow-lg">
                <ResumePreview
                  content={content}
                  templateId={activeTemplateId}
                  className="h-full"
                />
              </div>
            </ZoomablePreview>
          </div>
        </div>
      </div>
    </div>
  );
}

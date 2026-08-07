"use client";

import { useEffect, useState } from "react";
import { 
  Brain, 
  HelpCircle, 
  Sparkles, 
  CheckCircle, 
  AlertCircle, 
  BookOpen, 
  Lightbulb, 
  ChevronRight, 
  ChevronDown, 
  Clock, 
  Award,
  Search,
  MessageSquare,
  ClipboardCheck,
  ShieldCheck,
  Building
} from "lucide-react";
import { api } from "@/lib/api-client";
import { useApp } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

interface BehavioralCard {
  question: string;
  why: string;
  starApproach: string;
  suggestedDraft: string;
}

interface TechnicalCard {
  question: string;
  why: string;
  expectedAnswer: string;
}

interface CaseStudyCard {
  question: string;
  scenario: string;
  structuredApproach: string;
}

interface InterviewPrepGuide {
  behavioral: BehavioralCard[];
  technical: TechnicalCard[];
  caseStudy: CaseStudyCard[];
  generalTips: string[];
}

interface JobAnalysis {
  id: string;
  jobTitle: string;
  company: string;
  createdAt: string;
}

export function InterviewPrepView() {
  const { activeJobId } = useApp();
  const [analyses, setAnalyses] = useState<JobAnalysis[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string>("");
  const [loadingList, setLoadingList] = useState(true);
  const [loadingPrep, setLoadingPrep] = useState(false);
  const [prepGuide, setPrepGuide] = useState<InterviewPrepGuide | null>(null);
  const [activeTab, setActiveTab] = useState<"behavioral" | "technical" | "cases" | "tips">("behavioral");
  const [openCardIdx, setOpenCardIdx] = useState<number | null>(0);

  // Fetch all analyzed jobs for the dropdown
  useEffect(() => {
    setLoadingList(true);
    api<{ items: JobAnalysis[] }>("/api/jobs")
      .then((res) => {
        const list = res.items || [];
        setAnalyses(list);
        if (list.length > 0) {
          // Default to activeJobId if available, otherwise first item
          const defaultJob = list.find(j => j.id === activeJobId) || list[0];
          setSelectedJobId(defaultJob.id);
        }
      })
      .catch((err) => {
        console.error("Error loading jobs:", err);
        toast.error("Failed to load your analyzed jobs.");
      })
      .finally(() => setLoadingList(false));
  }, [activeJobId]);

  // Load or generate prep materials
  const handleGeneratePrep = async () => {
    if (!selectedJobId) {
      toast.error("Please select a job application first.");
      return;
    }
    setLoadingPrep(true);
    setPrepGuide(null);

    try {
      const res = await api<{ ok: boolean; prep: InterviewPrepGuide }>("/api/interview-prep", {
        method: "POST",
        body: JSON.stringify({ jobAnalysisId: selectedJobId }),
      });
      if (res.ok && res.prep) {
        setPrepGuide(res.prep);
        setOpenCardIdx(0); // Open first question by default
        toast.success("AI Interview Preparation guide generated successfully!");
      } else {
        toast.error("Failed to parse prep guide. Please try again.");
      }
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to generate interview guide. Verify your connection.");
    } finally {
      setLoadingPrep(false);
    }
  };

  const selectedJob = analyses.find(a => a.id === selectedJobId);

  return (
    <div className="space-y-6">
      {/* Header card */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">AI Interview Coach</h2>
          <p className="text-sm text-muted-foreground">
            Generate customized technical, behavioral, and case study interview questions tailored to your resume.
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Selector Panel */}
        <Card className="lg:col-span-1 h-fit">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Brain className="h-5 w-5 text-primary" />
              Target Position
            </CardTitle>
            <CardDescription>Select one of your analyzed applications.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {loadingList ? (
              <div className="flex items-center justify-center py-6">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              </div>
            ) : analyses.length === 0 ? (
              <div className="text-center py-6 text-sm text-muted-foreground space-y-2">
                <p>No analyzed jobs found.</p>
                <p className="text-xs">Analyze a job description first to start prep.</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Select Job</label>
                  <select
                    className="w-full p-2.5 rounded-lg border bg-background text-sm font-medium focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                    value={selectedJobId}
                    onChange={(e) => {
                      setSelectedJobId(e.target.value);
                      setPrepGuide(null);
                    }}
                  >
                    {analyses.map((job) => (
                      <option key={job.id} value={job.id}>
                        {job.jobTitle} @ {job.company}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedJob && (
                  <div className="p-3 bg-muted/40 border rounded-lg space-y-1">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Building className="h-3.5 w-3.5" />
                      <span>{selectedJob.company}</span>
                    </div>
                    <div className="text-sm font-semibold">{selectedJob.jobTitle}</div>
                    <div className="text-[10px] text-muted-foreground">
                      Analyzed on {new Date(selectedJob.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                )}

                <Button
                  onClick={handleGeneratePrep}
                  disabled={loadingPrep}
                  className="w-full flex items-center justify-center gap-2"
                >
                  {loadingPrep ? (
                    <>
                      <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
                      <span>Coaching AI...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      <span>Generate Prep Guide</span>
                    </>
                  )}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Results Panel */}
        <div className="lg:col-span-2">
          {loadingPrep ? (
            <Card className="animate-pulse">
              <CardHeader>
                <div className="h-6 w-1/3 bg-muted rounded mb-2" />
                <div className="h-4 w-2/3 bg-muted rounded" />
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex gap-2 border-b pb-3">
                  {[1, 2, 3, 4].map(i => (
                    <div key={i} className="h-8 w-20 bg-muted rounded" />
                  ))}
                </div>
                {[1, 2, 3].map(i => (
                  <div key={i} className="space-y-2 border p-3 rounded-lg">
                    <div className="h-5 w-3/4 bg-muted rounded" />
                    <div className="h-4 w-1/2 bg-muted rounded" />
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : prepGuide ? (
            <div className="space-y-4">
              {/* Navigation tabs */}
              <div className="flex border-b overflow-x-auto gap-2 py-1 scrollbar-none">
                <button
                  onClick={() => { setActiveTab("behavioral"); setOpenCardIdx(0); }}
                  className={`px-4 py-2 text-sm font-semibold border-b-2 whitespace-nowrap transition-all ${
                    activeTab === "behavioral" 
                      ? "border-primary text-primary" 
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  💬 Behavioral (STAR)
                </button>
                <button
                  onClick={() => { setActiveTab("technical"); setOpenCardIdx(0); }}
                  className={`px-4 py-2 text-sm font-semibold border-b-2 whitespace-nowrap transition-all ${
                    activeTab === "technical" 
                      ? "border-primary text-primary" 
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  💻 Technical Focus
                </button>
                <button
                  onClick={() => { setActiveTab("cases"); setOpenCardIdx(0); }}
                  className={`px-4 py-2 text-sm font-semibold border-b-2 whitespace-nowrap transition-all ${
                    activeTab === "cases" 
                      ? "border-primary text-primary" 
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  🎯 Product / Case Study
                </button>
                <button
                  onClick={() => { setActiveTab("tips"); setOpenCardIdx(null); }}
                  className={`px-4 py-2 text-sm font-semibold border-b-2 whitespace-nowrap transition-all ${
                    activeTab === "tips" 
                      ? "border-primary text-primary" 
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  💡 Strategy Tips
                </button>
              </div>

              {/* Tab Contents */}
              {activeTab === "behavioral" && (
                <div className="space-y-3">
                  {prepGuide.behavioral.map((b, idx) => {
                    const isOpen = openCardIdx === idx;
                    return (
                      <Card key={idx} className="border transition-all">
                        <button
                          onClick={() => setOpenCardIdx(isOpen ? null : idx)}
                          className="w-full text-left p-4 flex items-center justify-between gap-4 font-semibold hover:bg-muted/30"
                        >
                          <span className="text-sm md:text-base">{b.question}</span>
                          {isOpen ? <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
                        </button>

                        {isOpen && (
                          <CardContent className="border-t bg-muted/10 p-5 space-y-4 text-sm leading-relaxed">
                            <div className="space-y-1">
                              <div className="flex items-center gap-1 text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                                <HelpCircle className="h-3.5 w-3.5" />
                                Why they ask this
                              </div>
                              <p className="text-muted-foreground">{b.why}</p>
                            </div>

                            <div className="space-y-1">
                              <div className="flex items-center gap-1 text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                                <Clock className="h-3.5 w-3.5" />
                                STAR Structure Guide
                              </div>
                              <p className="text-muted-foreground">{b.starApproach}</p>
                            </div>

                            <div className="space-y-1 bg-background border p-4 rounded-lg">
                              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider mb-2">
                                <ClipboardCheck className="h-4 w-4" />
                                Recommended Response Draft (Tailored to your Resume)
                              </div>
                              <p className="text-foreground whitespace-pre-wrap leading-relaxed italic">
                                "{b.suggestedDraft}"
                              </p>
                            </div>
                          </CardContent>
                        )}
                      </Card>
                    );
                  })}
                </div>
              )}

              {activeTab === "technical" && (
                <div className="space-y-3">
                  {prepGuide.technical.map((t, idx) => {
                    const isOpen = openCardIdx === idx;
                    return (
                      <Card key={idx} className="border transition-all">
                        <button
                          onClick={() => setOpenCardIdx(isOpen ? null : idx)}
                          className="w-full text-left p-4 flex items-center justify-between gap-4 font-semibold hover:bg-muted/30"
                        >
                          <span className="text-sm md:text-base">{t.question}</span>
                          {isOpen ? <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
                        </button>

                        {isOpen && (
                          <CardContent className="border-t bg-muted/10 p-5 space-y-4 text-sm leading-relaxed">
                            <div className="space-y-1">
                              <div className="flex items-center gap-1 text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                                <HelpCircle className="h-3.5 w-3.5" />
                                Intent &amp; Scope
                              </div>
                              <p className="text-muted-foreground">{t.why}</p>
                            </div>

                            <div className="space-y-2 bg-background border p-4 rounded-lg">
                              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider mb-2">
                                <ShieldCheck className="h-4 w-4" />
                                Complete Expected Answer
                              </div>
                              <p className="text-foreground whitespace-pre-wrap leading-relaxed">
                                {t.expectedAnswer}
                              </p>
                            </div>
                          </CardContent>
                        )}
                      </Card>
                    );
                  })}
                </div>
              )}

              {activeTab === "cases" && (
                <div className="space-y-3">
                  {prepGuide.caseStudy.map((c, idx) => {
                    const isOpen = openCardIdx === idx;
                    return (
                      <Card key={idx} className="border transition-all">
                        <button
                          onClick={() => setOpenCardIdx(isOpen ? null : idx)}
                          className="w-full text-left p-4 flex items-center justify-between gap-4 font-semibold hover:bg-muted/30"
                        >
                          <span className="text-sm md:text-base">{c.question}</span>
                          {isOpen ? <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
                        </button>

                        {isOpen && (
                          <CardContent className="border-t bg-muted/10 p-5 space-y-4 text-sm leading-relaxed">
                            <div className="space-y-1">
                              <div className="flex items-center gap-1 text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                                <BookOpen className="h-3.5 w-3.5" />
                                Scenario Description
                              </div>
                              <p className="text-muted-foreground">{c.scenario}</p>
                            </div>

                            <div className="space-y-2 bg-background border p-4 rounded-lg">
                              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider mb-2">
                                <Lightbulb className="h-4 w-4" />
                                Recommended Framework Approach
                              </div>
                              <div className="text-foreground whitespace-pre-wrap leading-relaxed">
                                {c.structuredApproach}
                              </div>
                            </div>
                          </CardContent>
                        )}
                      </Card>
                    );
                  })}
                </div>
              )}

              {activeTab === "tips" && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                      <Award className="h-5 w-5 text-amber-500" />
                      Strategic Preparation Checklist
                    </CardTitle>
                    <CardDescription>Follow these customized strategy tips to impress the recruiters.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-3">
                      {prepGuide.generalTips.map((tip, idx) => (
                        <li key={idx} className="flex gap-2.5 items-start text-sm leading-relaxed text-foreground">
                          <CheckCircle className="h-5 w-5 shrink-0 text-primary mt-0.5" />
                          <span>{tip}</span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center p-12 border border-dashed rounded-lg bg-muted/20 text-center space-y-3">
              <div className="p-4 bg-muted rounded-full text-muted-foreground">
                <Brain className="h-10 w-10" />
              </div>
              <h3 className="font-semibold text-lg">No Prep Guide Generated</h3>
              <p className="text-sm text-muted-foreground max-w-sm">
                Select your target application on the left and click "Generate Prep Guide" to launch your AI coaching session.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

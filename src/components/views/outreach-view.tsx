"use client";

import { useEffect, useState } from "react";
import { 
  Send, 
  Sparkles, 
  Copy, 
  Check, 
  Mail, 
  Linkedin, 
  Users, 
  HelpCircle, 
  MessageSquare,
  Building,
  FileText
} from "lucide-react";
import { api } from "@/lib/api-client";
import { useApp } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";

interface JobAnalysis {
  id: string;
  jobTitle: string;
  company: string;
  createdAt: string;
}

export function OutreachView() {
  const { activeJobId } = useApp();
  const [analyses, setAnalyses] = useState<JobAnalysis[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string>("");
  const [outreachType, setOutreachType] = useState<string>("linkedin_connect");
  const [tone, setTone] = useState<string>("professional");
  const [loadingList, setLoadingList] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [generatedMessage, setGeneratedMessage] = useState<string>("");
  const [copied, setCopied] = useState(false);

  // Load analyzed applications
  useEffect(() => {
    setLoadingList(true);
    api<{ items: JobAnalysis[] }>("/api/jobs")
      .then((res) => {
        const list = res.items || [];
        setAnalyses(list);
        if (list.length > 0) {
          const defaultJob = list.find(j => j.id === activeJobId) || list[0];
          setSelectedJobId(defaultJob.id);
        }
      })
      .catch((err) => {
        console.error("Error loading jobs:", err);
        toast.error("Failed to load analyzed jobs.");
      })
      .finally(() => setLoadingList(false));
  }, [activeJobId]);

  const handleGenerateOutreach = async () => {
    setGenerating(true);
    setGeneratedMessage("");
    setCopied(false);

    try {
      const res = await api<{ ok: boolean; message: string }>("/api/outreach", {
        method: "POST",
        body: JSON.stringify({
          jobAnalysisId: selectedJobId || undefined,
          outreachType,
          tone
        }),
      });

      if (res.ok && res.message) {
        setGeneratedMessage(res.message);
        toast.success("Outreach message generated successfully!");
      } else {
        toast.error("Failed to generate outreach message. Try again.");
      }
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Outreach generator failed. Check connection.");
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = () => {
    if (!generatedMessage) return;
    navigator.clipboard.writeText(generatedMessage);
    setCopied(true);
    toast.success("Outreach draft copied to clipboard!");
    setTimeout(() => setCopied(false), 2000);
  };

  const selectedJob = analyses.find(a => a.id === selectedJobId);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Recruiter Outreach Generator</h2>
        <p className="text-sm text-muted-foreground">
          Create highly tailored, high-conversion cold emails, LinkedIn requests, and referral pitches.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Configuration Panel */}
        <Card className="lg:col-span-1 h-fit">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Send className="h-5 w-5 text-primary" />
              Outreach Setup
            </CardTitle>
            <CardDescription>Configure target and tone properties.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {loadingList ? (
              <div className="flex items-center justify-center py-6">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              </div>
            ) : (
              <div className="space-y-4">
                {/* Select Job */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Target Role</label>
                  <select
                    className="w-full p-2.5 rounded-lg border bg-background text-sm font-medium focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                    value={selectedJobId}
                    onChange={(e) => setSelectedJobId(e.target.value)}
                  >
                    <option value="">General (No specific job)</option>
                    {analyses.map((job) => (
                      <option key={job.id} value={job.id}>
                        {job.jobTitle} @ {job.company}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedJob && (
                  <div className="p-3 bg-muted/40 border rounded-lg space-y-0.5">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Building className="h-3.5 w-3.5" />
                      <span>{selectedJob.company}</span>
                    </div>
                    <div className="text-sm font-semibold">{selectedJob.jobTitle}</div>
                  </div>
                )}

                {/* Select Message Type */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Outreach Type</label>
                  <select
                    className="w-full p-2.5 rounded-lg border bg-background text-sm font-medium focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                    value={outreachType}
                    onChange={(e) => setOutreachType(e.target.value)}
                  >
                    <option value="linkedin_connect">LinkedIn Connect (Max 300 chars)</option>
                    <option value="cold_email">Cold Email outreach</option>
                    <option value="follow_up">Status Follow-up email</option>
                    <option value="thank_you">Post-Interview Thank You note</option>
                    <option value="referral">Internal Referral Request</option>
                  </select>
                </div>

                {/* Select Tone */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Tone Profile</label>
                  <select
                    className="w-full p-2.5 rounded-lg border bg-background text-sm font-medium focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                    value={tone}
                    onChange={(e) => setTone(e.target.value)}
                  >
                    <option value="professional">Professional &amp; Polished</option>
                    <option value="friendly">Warm &amp; Conversational</option>
                    <option value="direct">Direct &amp; Bold</option>
                  </select>
                </div>

                <Button
                  onClick={handleGenerateOutreach}
                  disabled={generating}
                  className="w-full flex items-center justify-center gap-2"
                >
                  {generating ? (
                    <>
                      <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
                      <span>Drafting...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      <span>Generate Message</span>
                    </>
                  )}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Results Panel */}
        <Card className="lg:col-span-2 min-h-[350px] flex flex-col">
          <CardHeader className="border-b">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-lg flex items-center gap-2">
                  {outreachType === "linkedin_connect" ? (
                    <Linkedin className="h-5 w-5 text-blue-600" />
                  ) : outreachType === "referral" ? (
                    <Users className="h-5 w-5 text-amber-500" />
                  ) : (
                    <Mail className="h-5 w-5 text-emerald-500" />
                  )}
                  Outreach Draft
                </CardTitle>
                <CardDescription>Copy or edit the generated template below.</CardDescription>
              </div>
              {generatedMessage && (
                <Button variant="outline" size="sm" onClick={handleCopy} className="gap-1.5">
                  {copied ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="flex-1 p-5 flex flex-col">
            {generating ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-2 animate-pulse py-12">
                <div className="h-4 w-3/4 bg-muted rounded" />
                <div className="h-4 w-1/2 bg-muted rounded" />
                <div className="h-4 w-2/3 bg-muted rounded" />
              </div>
            ) : generatedMessage ? (
              <div className="flex-1 flex flex-col space-y-4">
                <textarea
                  className="flex-1 w-full min-h-[250px] p-4 border rounded-lg bg-background font-mono text-sm leading-relaxed focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all resize-y"
                  value={generatedMessage}
                  onChange={(e) => setGeneratedMessage(e.target.value)}
                />
                
                {outreachType === "linkedin_connect" && (
                  <div className="flex justify-between items-center text-xs text-muted-foreground">
                    <span>LinkedIn note limit: 300 characters</span>
                    <span className={generatedMessage.length > 300 ? "text-rose-600 font-bold" : "text-emerald-600"}>
                      {generatedMessage.length} / 300 characters
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-12 text-center space-y-3 text-muted-foreground bg-muted/10 rounded-lg border border-dashed">
                <div className="p-3 bg-muted rounded-full">
                  <MessageSquare className="h-8 w-8" />
                </div>
                <h3 className="font-semibold text-base text-foreground">No Message Drafted</h3>
                <p className="text-sm max-w-xs">
                  Choose your outreach properties on the left and click "Generate Message" to formulate a high-converting message.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

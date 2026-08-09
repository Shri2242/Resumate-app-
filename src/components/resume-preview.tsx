"use client";

import { forwardRef } from "react";
import { toast } from "sonner";
import { playUiSound } from "@/lib/sound";
import type {
  TailoredContent,
  TailorChange,
  TemplateId,
  PersonalInfo,
  Experience,
  Education,
  Project,
  Certification,
  Award,
  Skills,
} from "@/types";

interface ResumePreviewProps {
  content: TailoredContent;
  templateId?: TemplateId;
  editable?: boolean;
  changes?: TailorChange[];
  rejectedSet?: Set<string>;
  onToggleReject?: (id: string) => void;
  onEditSectionWithAi?: (sectionName: string) => void;
  onUpdateContent?: (updated: TailoredContent) => void;
  className?: string;
}

const ACCENTS: Record<string, string> = {
  shrikant: "#1e3a8a",
  modern_blue: "#2563eb",
  sidebar: "#0f172a",
  ice: "#1e293b",
  scimics: "#000000",
};

export function normalizeTemplateId(id: string): string {
  switch (id) {
    case "custom1":
    case "classic":
      return "shrikant";
    case "custom2":
    case "finance_banking":
      return "scimics";
    case "modern_pro":
    case "compact_engineering":
      return "modern_blue";
    case "product_manager":
    case "silicon_valley":
      return "sidebar";
    case "minimal_tech":
    case "minimal":
    case "ice":
      return "ice";
    default:
      return id;
  }
}

export const ResumePreview = forwardRef<HTMLDivElement, ResumePreviewProps>(
  function ResumePreview(
    {
      content,
      templateId = "shrikant",
      editable = true,
      changes = [],
      rejectedSet = new Set(),
      onToggleReject,
      onEditSectionWithAi,
      onUpdateContent,
      className,
    },
    ref
  ) {
    const activeId = normalizeTemplateId(templateId);
    const accent = ACCENTS[activeId] || "#1e3a8a";
    const p = content.personalInfo || {} as PersonalInfo;

    const handleTextEdit = (
      section: "personalInfo" | "summary",
      field: string,
      val: string
    ) => {
      if (!onUpdateContent) return;
      if (section === "summary") {
        onUpdateContent({ ...content, summary: val });
      } else if (section === "personalInfo") {
        onUpdateContent({
          ...content,
          personalInfo: { ...(content.personalInfo || {}), [field]: val },
        });
      }
    };

    const handleBulletEdit = (expIdx: number, bulletIdx: number, val: string) => {
      if (!onUpdateContent) return;
      const newExps = [...(content.experiences || [])];
      const newBullets = [...(newExps[expIdx].bulletPoints || [])];
      newBullets[bulletIdx] = val;
      newExps[expIdx] = { ...newExps[expIdx], bulletPoints: newBullets };
      onUpdateContent({ ...content, experiences: newExps });
    };

    const handleExperienceEdit = (expIdx: number, field: keyof Experience, val: string) => {
      if (!onUpdateContent) return;
      const newExps = [...(content.experiences || [])];
      newExps[expIdx] = { ...newExps[expIdx], [field]: val };
      onUpdateContent({ ...content, experiences: newExps });
    };

    const handleEducationEdit = (eduIdx: number, field: keyof Education, val: string) => {
      if (!onUpdateContent) return;
      const newEdus = [...(content.education || [])];
      newEdus[eduIdx] = { ...newEdus[eduIdx], [field]: val };
      onUpdateContent({ ...content, education: newEdus });
    };

    const handleSkillsEdit = (field: keyof Skills, val: string) => {
      if (!onUpdateContent) return;
      const cleanArray = val.split(",").map(s => s.trim()).filter(Boolean);
      onUpdateContent({
        ...content,
        skills: {
          ...(content.skills || {}),
          [field]: cleanArray,
        },
      });
    };

    const handleProjectEdit = (projIdx: number, field: keyof Project, val: string) => {
      if (!onUpdateContent) return;
      const newProjs = [...(content.projects || [])];
      if (field === "technologies") {
        const cleanArray = val.split(",").map(s => s.trim()).filter(Boolean);
        newProjs[projIdx] = { ...newProjs[projIdx], technologies: cleanArray };
      } else {
        newProjs[projIdx] = { ...newProjs[projIdx], [field]: val };
      }
      onUpdateContent({ ...content, projects: newProjs });
    };

    const handleDeleteProject = (projIdx: number) => {
      if (!onUpdateContent) return;
      const newProjs = (content.projects || []).filter((_, i) => i !== projIdx);
      onUpdateContent({ ...content, projects: newProjs });
      playUiSound("reject");
      toast.success("Project removed");
    };

    const handleDeleteExperience = (expIdx: number) => {
      if (!onUpdateContent) return;
      const newExps = (content.experiences || []).filter((_, i) => i !== expIdx);
      onUpdateContent({ ...content, experiences: newExps });
      playUiSound("reject");
      toast.success("Experience removed");
    };

    const handleDeleteEducation = (eduIdx: number) => {
      if (!onUpdateContent) return;
      const newEdus = (content.education || []).filter((_, i) => i !== eduIdx);
      onUpdateContent({ ...content, education: newEdus });
      playUiSound("reject");
      toast.success("Education removed");
    };

    const editProps = (onBlurHandler: (val: string) => void) =>
      editable
        ? {
            contentEditable: true,
            suppressContentEditableWarning: true,
            onBlur: (e: React.FocusEvent<HTMLElement>) =>
              onBlurHandler(e.currentTarget.textContent || ""),
            style: { outline: "none", cursor: "text" },
            className:
              "hover:bg-emerald-50/80 focus:bg-emerald-100/90 rounded px-1 transition-all outline-dashed outline-1 outline-emerald-300/80",
          }
        : {};

    const renderAiHover = (sectionLabel: string) => (
      <div className="absolute right-0 top-0 flex items-center gap-1.5 z-20 select-none print:hidden">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            playUiSound("ai");
            onEditSectionWithAi?.(sectionLabel);
          }}
          className="flex items-center gap-1.5 font-bold text-[11px] bg-slate-900 text-emerald-400 hover:bg-slate-800 hover:text-emerald-300 shadow-md rounded-full px-3 py-1 border border-slate-700 transition-all transform hover:scale-105 active:scale-95 cursor-pointer"
          title={`Edit ${sectionLabel} section with AI prompt`}
        >
          <span>✨ Edit with AI</span>
          <span className="bg-emerald-600 text-white font-extrabold px-1.5 py-0.5 rounded text-[9px] uppercase">
            Prompt
          </span>
        </button>
      </div>
    );

    const handleAccept = (changeId: string, e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      playUiSound("accept");
      if (rejectedSet.has(changeId)) {
        onToggleReject?.(changeId);
      }
      toast.success("✓ Accepted AI suggestion", { duration: 1500 });
    };

    const handleReject = (changeId: string, e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      playUiSound("reject");
      if (!rejectedSet.has(changeId)) {
        onToggleReject?.(changeId);
      }
      toast.info("✕ Rejected AI suggestion", { duration: 1500 });
    };

    const renderAcceptReject = (changeId: string) => {
      const isRejected = rejectedSet.has(changeId);
      return (
        <span className="inline-flex items-center gap-1.5 ml-2 select-none print:hidden align-middle">
          <button
            type="button"
            onClick={(e) => handleAccept(changeId, e)}
            className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-all transform active:scale-90 flex items-center gap-1 cursor-pointer shadow-sm border ${
              !isRejected
                ? "bg-emerald-600 text-white border-emerald-700 ring-2 ring-emerald-400/40"
                : "bg-white text-slate-600 border-slate-300 hover:bg-emerald-500 hover:text-white hover:border-emerald-600"
            }`}
            title="Accept AI change"
          >
            ✓ Accept
          </button>
          <button
            type="button"
            onClick={(e) => handleReject(changeId, e)}
            className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-all transform active:scale-90 flex items-center gap-1 cursor-pointer shadow-sm border ${
              isRejected
                ? "bg-rose-600 text-white border-rose-700 ring-2 ring-rose-400/40"
                : "bg-white text-slate-600 border-slate-300 hover:bg-rose-500 hover:text-white hover:border-rose-600"
            }`}
            title="Reject AI change"
          >
            ✕ Reject
          </button>
        </span>
      );
    };

    // =========================================================================
    // 1. SHRIKANT TEMPLATE (Shrikant Jaiswal.pdf) — LaTeX Style
    // =========================================================================
    if (activeId === "shrikant") {
      return (
        <div
          ref={ref}
          className={`print-area bg-white text-slate-900 ${className ?? ""}`}
          style={{
            fontFamily: "Georgia, 'Times New Roman', serif",
            padding: "40px 48px",
            minHeight: "100%",
            fontSize: 13,
            lineHeight: 1.5,
          }}
        >
          {/* Header */}
          <header style={{ textAlign: "center", marginBottom: 16 }}>
            <h1
              style={{ fontSize: 24, fontWeight: 800, color: "#000", letterSpacing: "0.04em", textTransform: "uppercase", margin: 0 }}
              {...editProps((v) => handleTextEdit("personalInfo", "name", v))}
            >
              {p.name || "SHRIKANT JAISWAL"}
            </h1>
            <div style={{ fontSize: 11, color: "#334155", marginTop: 6, display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "4px 8px" }}>
              {p.phone && <span {...editProps((v) => handleTextEdit("personalInfo", "phone", v))}>{p.phone}</span>}
              {p.email && (
                <span>
                  | &nbsp;
                  <span {...editProps((v) => handleTextEdit("personalInfo", "email", v))}>{p.email}</span>
                </span>
              )}
              {p.portfolio && (
                <span>
                  | &nbsp;
                  <span {...editProps((v) => handleTextEdit("personalInfo", "portfolio", v))}>{p.portfolio}</span>
                </span>
              )}
              {p.linkedin && (
                <span>
                  | &nbsp;
                  <span {...editProps((v) => handleTextEdit("personalInfo", "linkedin", v))}>{p.linkedin}</span>
                </span>
              )}
            </div>
          </header>

          {/* Summary */}
          {content.summary && (
            <div className="relative" style={{ marginBottom: 14 }}>
              {renderAiHover("Summary")}
              <p style={{ margin: 0, color: "#1e293b", textAlign: "justify", fontSize: 12.5 }} {...editProps((v) => handleTextEdit("summary", "", v))}>
                {p.title && <strong>{p.title} | </strong>}
                {content.summary}
              </p>
            </div>
          )}

          {/* Education */}
          {content.education?.length > 0 && (
            <section className="relative" style={{ marginBottom: 14 }}>
              {renderAiHover("Education")}
              <h2 style={{ fontSize: 13, fontWeight: 700, color: "#1e3a8a", textTransform: "uppercase", borderBottom: "1px solid #1e3a8a", paddingBottom: 2, marginBottom: 8, letterSpacing: "0.03em" }}>
                EDUCATION
              </h2>
              {content.education.map((e, idx) => (
                <div key={idx} style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                  <div>
                    <strong {...editProps((v) => handleEducationEdit(idx, "institution", v))}>{e.institution}</strong>
                    ,&nbsp;
                    <em {...editProps((v) => handleEducationEdit(idx, "degree", v))}>{e.degree}</em>
                    {e.location && (
                      <span>
                        &nbsp;| &nbsp;
                        <span {...editProps((v) => handleEducationEdit(idx, "location", v))}>{e.location}</span>
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 500, color: "#334155" }}>
                    <span {...editProps((v) => handleEducationEdit(idx, "graduationDate", v))}>{e.graduationDate || "Graduation Date"}</span>
                  </div>
                </div>
              ))}
            </section>
          )}

          {/* Work Experience */}
          {content.experiences?.length > 0 && (
            <section className="relative" style={{ marginBottom: 14 }}>
              {renderAiHover("Work Experience")}
              <h2 style={{ fontSize: 13, fontWeight: 700, color: "#1e3a8a", textTransform: "uppercase", borderBottom: "1px solid #1e3a8a", paddingBottom: 2, marginBottom: 8, letterSpacing: "0.03em" }}>
                EXPERIENCE
              </h2>
              {content.experiences.map((e, expIdx) => (
                <div key={expIdx} style={{ marginBottom: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <div>
                      <strong {...editProps((v) => handleExperienceEdit(expIdx, "company", v))}>{e.company}</strong>
                      &nbsp;
                      <em {...editProps((v) => handleExperienceEdit(expIdx, "title", v))}>{e.title}</em>
                      {e.location && (
                        <span>
                          &nbsp;| (
                          <span {...editProps((v) => handleExperienceEdit(expIdx, "location", v))}>{e.location}</span>
                          )
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, fontWeight: 500, color: "#334155" }}>
                      <span {...editProps((v) => handleExperienceEdit(expIdx, "startDate", v))}>{e.startDate || "Start Date"}</span>
                      &nbsp;-&nbsp;
                      <span {...editProps((v) => handleExperienceEdit(expIdx, "endDate", v))}>{e.current ? "Present" : (e.endDate || "End Date")}</span>
                    </div>
                  </div>
                  {e.bulletPoints?.length > 0 && (
                    <ul style={{ margin: "4px 0 0 0", paddingLeft: 18, listStyleType: "disc" }}>
                      {e.bulletPoints.map((b, bulletIdx) => {
                        const changeId = `exp-${expIdx}-b-${bulletIdx}`;
                        const isRejected = rejectedSet.has(changeId);
                        return (
                          <li key={bulletIdx} style={{ marginBottom: 3, color: isRejected ? "#94a3b8" : "#1e293b", fontSize: 12.5 }} className="group/bullet">
                            <span className={`p-0.5 rounded ${isRejected ? "line-through text-rose-500 opacity-60" : "bg-emerald-50 text-emerald-950 font-medium"}`} {...editProps((v) => handleBulletEdit(expIdx, bulletIdx, v))}>
                              {b}
                            </span>
                            {renderAcceptReject(changeId)}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              ))}
            </section>
          )}

          {/* Skills */}
          {hasSkills(content.skills) && (
            <section className="relative" style={{ marginBottom: 14 }}>
              {renderAiHover("Skills")}
              <h2 style={{ fontSize: 13, fontWeight: 700, color: "#1e3a8a", textTransform: "uppercase", borderBottom: "1px solid #1e3a8a", paddingBottom: 2, marginBottom: 8, letterSpacing: "0.03em" }}>
                SKILLS &amp; CERTIFICATION
              </h2>
              <div style={{ display: "grid", gap: 4, fontSize: 12.5 }}>
                {content.skills.technical?.length > 0 && (
                  <div>
                    <strong style={{ width: 140, display: "inline-block" }}>Technical Skills</strong>
                    &nbsp;
                    <span {...editProps((v) => handleSkillsEdit("technical", v))}>
                      {content.skills.technical.join(", ")}
                    </span>
                  </div>
                )}
                {content.skills.tools?.length > 0 && (
                  <div>
                    <strong style={{ width: 140, display: "inline-block" }}>Tools &amp; Frameworks</strong>
                    &nbsp;
                    <span {...editProps((v) => handleSkillsEdit("tools", v))}>
                      {content.skills.tools.join(", ")}
                    </span>
                  </div>
                )}
                {content.skills.soft?.length > 0 && (
                  <div>
                    <strong style={{ width: 140, display: "inline-block" }}>Soft Skills</strong>
                    &nbsp;
                    <span {...editProps((v) => handleSkillsEdit("soft", v))}>
                      {content.skills.soft.join(", ")}
                    </span>
                  </div>
                )}
                {content.skills.languages?.length > 0 && (
                  <div>
                    <strong style={{ width: 140, display: "inline-block" }}>Languages</strong>
                    &nbsp;
                    <span {...editProps((v) => handleSkillsEdit("languages", v))}>
                      {content.skills.languages.join(", ")}
                    </span>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Projects */}
          {content.projects?.length > 0 && (
            <section className="relative" style={{ marginBottom: 14 }}>
              {renderAiHover("Projects")}
              <h2 style={{ fontSize: 13, fontWeight: 700, color: "#1e3a8a", textTransform: "uppercase", borderBottom: "1px solid #1e3a8a", paddingBottom: 2, marginBottom: 8, letterSpacing: "0.03em" }}>
                PROJECTS
              </h2>
              {content.projects.map((pr, idx) => (
                <div key={idx} style={{ marginBottom: 8 }} className="group/project relative">
                  {editable && (
                    <button
                      type="button"
                      onClick={() => handleDeleteProject(idx)}
                      className="opacity-0 group-hover/project:opacity-100 absolute -left-6 top-0.5 text-rose-500 hover:text-rose-700 font-bold transition-all cursor-pointer select-none print:hidden text-xs"
                      title="Delete project"
                    >
                      ✕
                    </button>
                  )}
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <strong {...editProps((v) => handleProjectEdit(idx, "title", v))}>{pr.title}</strong>
                    &nbsp;
                    {pr.technologies?.length > 0 && (
                      <span>
                        (
                        <span {...editProps((v) => handleProjectEdit(idx, "technologies", v))}>{pr.technologies.join(", ")}</span>
                        )
                      </span>
                    )}
                    <span style={{ fontSize: 12, color: "#334155" }}>
                      <span {...editProps((v) => handleProjectEdit(idx, "startDate", v))}>{pr.startDate || "Start Date"}</span>
                      &nbsp;-&nbsp;
                      <span {...editProps((v) => handleProjectEdit(idx, "endDate", v))}>{pr.endDate || "End Date"}</span>
                    </span>
                  </div>
                  {pr.description && (
                    <div style={{ fontSize: 12, color: "#334155", marginTop: 2 }} {...editProps((v) => handleProjectEdit(idx, "description", v))}>
                      {pr.description}
                    </div>
                  )}
                </div>
              ))}
            </section>
          )}
        </div>
      );
    }

    // =========================================================================
    // 2. MODERN BLUE TEMPLATE (Shrikant_Jaiswal_Resume_redBus.pdf)
    // =========================================================================
    if (activeId === "modern_blue") {
      return (
        <div
          ref={ref}
          className={`print-area bg-white text-slate-900 ${className ?? ""}`}
          style={{
            fontFamily: "'Inter', system-ui, sans-serif",
            padding: "40px 48px",
            minHeight: "100%",
            fontSize: 13,
            lineHeight: 1.5,
          }}
        >
          {/* Header */}
          <header style={{ textAlign: "center", marginBottom: 16 }}>
            <h1
              style={{ fontSize: 26, fontWeight: 800, color: "#0f172a", margin: 0 }}
              {...editProps((v) => handleTextEdit("personalInfo", "name", v))}
            >
              {p.name || "Shrikant Jaiswal"}
            </h1>
            {p.title && (
              <div
                style={{ fontSize: 14, color: "#2563eb", fontWeight: 600, marginTop: 4 }}
                {...editProps((v) => handleTextEdit("personalInfo", "title", v))}
              >
                {p.title}
              </div>
            )}
            <div style={{ fontSize: 11, color: "#64748b", marginTop: 6, display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "4px 10px" }}>
              {p.email && <span {...editProps((v) => handleTextEdit("personalInfo", "email", v))}>{p.email}</span>}
              {p.phone && <span>| &nbsp;<span {...editProps((v) => handleTextEdit("personalInfo", "phone", v))}>{p.phone}</span></span>}
              {p.linkedin && <span>| &nbsp;<span {...editProps((v) => handleTextEdit("personalInfo", "linkedin", v))}>{p.linkedin}</span></span>}
              {p.portfolio && <span>| &nbsp;<span {...editProps((v) => handleTextEdit("personalInfo", "portfolio", v))}>{p.portfolio}</span></span>}
            </div>
            <div style={{ height: 2, background: "#2563eb", marginTop: 12 }} />
          </header>

          {/* Professional Summary */}
          {content.summary && (
            <section className="relative" style={{ marginBottom: 16 }}>
              {renderAiHover("Professional Summary")}
              <h2 style={{ fontSize: 13, fontWeight: 700, color: "#2563eb", textTransform: "uppercase", borderBottom: "1px solid #93c5fd", paddingBottom: 3, marginBottom: 8, letterSpacing: "0.05em" }}>
                PROFESSIONAL SUMMARY
              </h2>
              <p style={{ margin: 0, color: "#334155", fontSize: 12.5 }} {...editProps((v) => handleTextEdit("summary", "", v))}>
                {content.summary}
              </p>
            </section>
          )}

          {/* Work Experience */}
          {content.experiences?.length > 0 && (
            <section className="relative" style={{ marginBottom: 16 }}>
              {renderAiHover("Work Experience")}
              <h2 style={{ fontSize: 13, fontWeight: 700, color: "#2563eb", textTransform: "uppercase", borderBottom: "1px solid #93c5fd", paddingBottom: 3, marginBottom: 8, letterSpacing: "0.05em" }}>
                WORK EXPERIENCE
              </h2>
              {content.experiences.map((e, expIdx) => (
                <div key={expIdx} style={{ marginBottom: 12 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                    <div>
                      <strong style={{ color: "#0f172a", fontSize: 13.5 }} {...editProps((v) => handleExperienceEdit(expIdx, "title", v))}>{e.title}</strong>
                      <span style={{ color: "#0f172a", fontSize: 13.5 }}> - </span>
                      <strong style={{ color: "#0f172a", fontSize: 13.5 }} {...editProps((v) => handleExperienceEdit(expIdx, "company", v))}>{e.company}</strong>
                    </div>
                    <span style={{ fontSize: 12, color: "#64748b", fontWeight: 500 }}>
                      <span {...editProps((v) => handleExperienceEdit(expIdx, "startDate", v))}>{e.startDate || "Start Date"}</span>
                      <span> - </span>
                      <span {...editProps((v) => handleExperienceEdit(expIdx, "endDate", v))}>{e.current ? "Present" : (e.endDate || "End Date")}</span>
                    </span>
                  </div>
                  {e.location && <div style={{ fontSize: 11, color: "#64748b", marginBottom: 4 }} {...editProps((v) => handleExperienceEdit(expIdx, "location", v))}>{e.location}</div>}
                  {e.bulletPoints?.length > 0 && (
                    <ul style={{ margin: "4px 0 0 0", paddingLeft: 16, listStyleType: "none" }}>
                      {e.bulletPoints.map((b, bulletIdx) => {
                        const changeId = `exp-${expIdx}-b-${bulletIdx}`;
                        const isRejected = rejectedSet.has(changeId);
                        return (
                          <li key={bulletIdx} style={{ marginBottom: 4, color: isRejected ? "#94a3b8" : "#334155", fontSize: 12.5 }} className="group/bullet">
                            <span style={{ color: "#2563eb", marginRight: 6 }}>-</span>
                            <span className={`p-0.5 rounded ${isRejected ? "line-through text-rose-500 opacity-60" : "bg-emerald-50 text-emerald-950 font-medium"}`} {...editProps((v) => handleBulletEdit(expIdx, bulletIdx, v))}>
                              {b}
                            </span>
                            {renderAcceptReject(changeId)}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              ))}
            </section>
          )}

          {/* Education */}
          {content.education?.length > 0 && (
            <section className="relative" style={{ marginBottom: 16 }}>
              {renderAiHover("Education")}
              <h2 style={{ fontSize: 13, fontWeight: 700, color: "#2563eb", textTransform: "uppercase", borderBottom: "1px solid #93c5fd", paddingBottom: 3, marginBottom: 8, letterSpacing: "0.05em" }}>
                EDUCATION
              </h2>
              {content.education.map((e, idx) => (
                <div key={idx} style={{ marginBottom: 6 }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <strong style={{ color: "#0f172a" }}>
                      <span {...editProps((v) => handleEducationEdit(idx, "degree", v))}>{e.degree}</span>
                      <span> - </span>
                      <span {...editProps((v) => handleEducationEdit(idx, "institution", v))}>{e.institution}</span>
                    </strong>
                    <span style={{ fontSize: 12, color: "#64748b" }} {...editProps((v) => handleEducationEdit(idx, "graduationDate", v))}>{e.graduationDate || "Graduation Date"}</span>
                  </div>
                  {e.location && <div style={{ fontSize: 11, color: "#64748b" }} {...editProps((v) => handleEducationEdit(idx, "location", v))}>{e.location}</div>}
                </div>
              ))}
            </section>
          )}

          {/* Technical Skills */}
          {hasSkills(content.skills) && (
            <section className="relative" style={{ marginBottom: 16 }}>
              {renderAiHover("Skills")}
              <div style={{ fontSize: 12.5, display: "flex", flexDirection: "column", gap: "4px" }}>
                {content.skills.technical?.length > 0 && (
                  <div>
                    <strong style={{ color: "#0f172a" }}>Technical Skills: &nbsp;</strong>
                    <span style={{ color: "#334155" }} {...editProps((v) => handleSkillsEdit("technical", v))}>
                      {content.skills.technical.join(", ")}
                    </span>
                  </div>
                )}
                {content.skills.soft?.length > 0 && (
                  <div>
                    <strong style={{ color: "#0f172a" }}>Soft Skills: &nbsp;</strong>
                    <span style={{ color: "#334155" }} {...editProps((v) => handleSkillsEdit("soft", v))}>
                      {content.skills.soft.join(", ")}
                    </span>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      );
    }

    // =========================================================================
    // 3. SIDEBAR TWO-COLUMN TEMPLATE (fanzeyi cv template.pdf)
    // =========================================================================
    if (activeId === "sidebar") {
      return (
        <div
          ref={ref}
          className={`print-area bg-white text-slate-900 ${className ?? ""}`}
          style={{
            fontFamily: "'Inter', system-ui, sans-serif",
            display: "grid",
            gridTemplateColumns: "240px 1fr",
            minHeight: "100%",
            fontSize: 12.5,
          }}
        >
          {/* Left Sidebar */}
          <div style={{ background: "#f8fafc", borderRight: "1px solid #e2e8f0", padding: "32px 20px" }}>
            <h1
              style={{ fontSize: 22, fontWeight: 800, color: "#0f172a", marginBottom: 20, lineHeight: 1.2 }}
              {...editProps((v) => handleTextEdit("personalInfo", "name", v))}
            >
              {p.name || "Zeyi Fan"}
            </h1>

            {/* About me */}
            {content.summary && (
              <div style={{ marginBottom: 20 }}>
                <h3 style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", color: "#64748b", borderBottom: "1px solid #cbd5e1", paddingBottom: 2, marginBottom: 8 }}>
                  About me
                </h3>
                <p style={{ fontSize: 11.5, color: "#475569", lineHeight: 1.4, margin: 0 }} {...editProps((v) => handleTextEdit("summary", "", v))}>
                  {content.summary}
                </p>
              </div>
            )}

            {/* Contacts */}
            <div style={{ marginBottom: 20 }}>
              <h3 style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", color: "#64748b", borderBottom: "1px solid #cbd5e1", paddingBottom: 2, marginBottom: 8 }}>
                Contacts
              </h3>
              <div style={{ fontSize: 11, color: "#334155", display: "grid", gap: 6 }}>
                {p.phone && <div><strong style={{ color: "#64748b" }}>Phone</strong><br/><span {...editProps((v) => handleTextEdit("personalInfo", "phone", v))}>{p.phone}</span></div>}
                {p.email && <div><strong style={{ color: "#64748b" }}>Email</strong><br/><span {...editProps((v) => handleTextEdit("personalInfo", "email", v))}>{p.email}</span></div>}
                {p.linkedin && <div><strong style={{ color: "#64748b" }}>LinkedIn</strong><br/><span {...editProps((v) => handleTextEdit("personalInfo", "linkedin", v))}>{p.linkedin}</span></div>}
                {p.portfolio && <div><strong style={{ color: "#64748b" }}>Website</strong><br/><span {...editProps((v) => handleTextEdit("personalInfo", "portfolio", v))}>{p.portfolio}</span></div>}
              </div>
            </div>

            {/* Skills Bars */}
            {hasSkills(content.skills) && (
              <div>
                <h3 style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", color: "#64748b", borderBottom: "1px solid #cbd5e1", paddingBottom: 2, marginBottom: 8 }}>
                  Skills
                </h3>
                <div style={{ display: "grid", gap: 8, marginBottom: 16 }}>
                  {[...(content.skills.technical || []), ...(content.skills.tools || [])].slice(0, 10).map((sk, idx) => (
                    <div key={idx}>
                      <div style={{ fontSize: 11, fontWeight: 600, color: "#334155", marginBottom: 2 }}>{sk}</div>
                      <div style={{ height: 4, background: "#e2e8f0", borderRadius: 2, overflow: "hidden" }}>
                        <div style={{ height: "100%", background: "#0f172a", width: `${85 - (idx * 5)}%`, borderRadius: 2 }} />
                      </div>
                    </div>
                  ))}
                </div>

                {content.skills.soft?.length > 0 && (
                  <div style={{ marginTop: 12 }}>
                    <h4 style={{ fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", color: "#64748b", marginBottom: 4 }}>
                      Soft Skills
                    </h4>
                    <div style={{ fontSize: 11, color: "#475569", lineHeight: 1.4 }} {...editProps((v) => handleSkillsEdit("soft", v))}>
                      {content.skills.soft.join(", ")}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Main Content */}
          <div style={{ padding: "32px 28px" }}>
            {/* Education */}
            {content.education?.length > 0 && (
              <section className="relative" style={{ marginBottom: 20 }}>
                {renderAiHover("Education")}
                <h2 style={{ fontSize: 14, fontWeight: 700, color: "#334155", borderBottom: "1.5px solid #94a3b8", paddingBottom: 3, marginBottom: 10 }}>
                  Education
                </h2>
                {content.education.map((e, idx) => (
                  <div key={idx} style={{ marginBottom: 8 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: "#0f172a" }} {...editProps((v) => handleEducationEdit(idx, "institution", v))}>{e.institution}</div>
                    <div style={{ fontSize: 11.5, color: "#64748b" }}>
                      <span {...editProps((v) => handleEducationEdit(idx, "degree", v))}>{e.degree}</span>
                      {e.graduationDate && (
                        <span> | <span {...editProps((v) => handleEducationEdit(idx, "graduationDate", v))}>{e.graduationDate}</span></span>
                      )}
                    </div>
                  </div>
                ))}
              </section>
            )}

            {/* Work Experience */}
            {content.experiences?.length > 0 && (
              <section className="relative" style={{ marginBottom: 20 }}>
                {renderAiHover("Work Experience")}
                <h2 style={{ fontSize: 14, fontWeight: 700, color: "#334155", borderBottom: "1.5px solid #94a3b8", paddingBottom: 3, marginBottom: 10 }}>
                  Work Experience
                </h2>
                {content.experiences.map((e, expIdx) => (
                  <div key={expIdx} style={{ marginBottom: 14 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: "#0f172a" }} {...editProps((v) => handleExperienceEdit(expIdx, "title", v))}>{e.title}</div>
                    <div style={{ fontSize: 11.5, color: "#64748b", marginBottom: 4 }}>
                      <span {...editProps((v) => handleExperienceEdit(expIdx, "company", v))}>{e.company}</span>
                      {e.location && (
                        <span> | <span {...editProps((v) => handleExperienceEdit(expIdx, "location", v))}>{e.location}</span></span>
                      )}
                      <span> | </span>
                      <span {...editProps((v) => handleExperienceEdit(expIdx, "startDate", v))}>{e.startDate || "Start Date"}</span>
                      <span> - </span>
                      <span {...editProps((v) => handleExperienceEdit(expIdx, "endDate", v))}>{e.current ? "Present" : (e.endDate || "End Date")}</span>
                    </div>
                    {e.bulletPoints?.length > 0 && (
                      <ul style={{ margin: 0, paddingLeft: 16, listStyleType: "none" }}>
                        {e.bulletPoints.map((b, bulletIdx) => {
                          const changeId = `exp-${expIdx}-b-${bulletIdx}`;
                          const isRejected = rejectedSet.has(changeId);
                          return (
                            <li key={bulletIdx} style={{ marginBottom: 3, color: isRejected ? "#94a3b8" : "#334155", fontSize: 12 }} className="group/bullet">
                              <span style={{ color: "#64748b", marginRight: 6 }}>-</span>
                              <span className={`p-0.5 rounded ${isRejected ? "line-through text-rose-500 opacity-60" : "bg-emerald-50 text-emerald-950 font-medium"}`} {...editProps((v) => handleBulletEdit(expIdx, bulletIdx, v))}>
                                {b}
                              </span>
                              {renderAcceptReject(changeId)}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                ))}
              </section>
            )}

            {/* Projects */}
            {content.projects?.length > 0 && (
              <section className="relative" style={{ marginBottom: 20 }}>
                {renderAiHover("Projects")}
                <h2 style={{ fontSize: 14, fontWeight: 700, color: "#334155", borderBottom: "1.5px solid #94a3b8", paddingBottom: 3, marginBottom: 10 }}>
                  Projects
                </h2>
                {content.projects.map((pr, idx) => (
                  <div key={idx} style={{ marginBottom: 10 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: "#0f172a" }} {...editProps((v) => handleProjectEdit(idx, "title", v))}>
                      {pr.title}
                    </div>
                    {pr.description && (
                      <div style={{ fontSize: 11.5, color: "#475569", marginTop: 2 }} {...editProps((v) => handleProjectEdit(idx, "description", v))}>
                        {pr.description}
                      </div>
                    )}
                  </div>
                ))}
              </section>
            )}
          </div>
        </div>
      );
    }

    // =========================================================================
    // 4. ICE MINIMAL ACADEMIC TEMPLATE (ice template 1.pdf)
    // =========================================================================
    if (activeId === "ice") {
      return (
        <div
          ref={ref}
          className={`print-area bg-white text-slate-900 ${className ?? ""}`}
          style={{
            fontFamily: "Georgia, 'Times New Roman', serif",
            padding: "36px 44px",
            minHeight: "100%",
            fontSize: 12.5,
            lineHeight: 1.45,
          }}
        >
          {/* Header */}
          <header style={{ marginBottom: 14 }}>
            <h1
              style={{ fontSize: 22, fontWeight: 700, color: "#000", margin: 0 }}
              {...editProps((v) => handleTextEdit("personalInfo", "name", v))}
            >
              {p.name || "Tesla Zhang"}
            </h1>
            <div style={{ fontSize: 11, color: "#334155", marginTop: 4, display: "flex", flexWrap: "wrap", gap: "4px 12px" }}>
              {p.email && <span {...editProps((v) => handleTextEdit("personalInfo", "email", v))}>{p.email}</span>}
              {p.portfolio && <span>• &nbsp;<span {...editProps((v) => handleTextEdit("personalInfo", "portfolio", v))}>{p.portfolio}</span></span>}
              {p.linkedin && <span>• &nbsp;<span {...editProps((v) => handleTextEdit("personalInfo", "linkedin", v))}>{p.linkedin}</span></span>}
            </div>
            <div style={{ borderBottom: "1px solid #000", marginTop: 8 }} />
          </header>

          {/* Education */}
          {content.education?.length > 0 && (
            <section className="relative" style={{ marginBottom: 14 }}>
              {renderAiHover("Education")}
              <h2 style={{ fontSize: 13, fontWeight: 700, color: "#000", borderBottom: "1px solid #000", paddingBottom: 2, marginBottom: 6 }}>
                Education
              </h2>
              {content.education.map((e, idx) => (
                <div key={idx} style={{ marginBottom: 6 }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <div>
                      <strong {...editProps((v) => handleEducationEdit(idx, "degree", v))}>{e.degree}</strong>
                      <span> at </span>
                      <strong {...editProps((v) => handleEducationEdit(idx, "institution", v))}>{e.institution}</strong>
                      {e.location && (
                        <span>, <span {...editProps((v) => handleEducationEdit(idx, "location", v))}>{e.location}</span></span>
                      )}
                    </div>
                    <div style={{ fontSize: 11.5, color: "#475569" }} {...editProps((v) => handleEducationEdit(idx, "graduationDate", v))}>{e.graduationDate || "Graduation Date"}</div>
                  </div>
                </div>
              ))}
            </section>
          )}

          {/* Work Experience */}
          {content.experiences?.length > 0 && (
            <section className="relative" style={{ marginBottom: 14 }}>
              {renderAiHover("Work Experience")}
              <h2 style={{ fontSize: 13, fontWeight: 700, color: "#000", borderBottom: "1px solid #000", paddingBottom: 2, marginBottom: 6 }}>
                Work Experience
              </h2>
              {content.experiences.map((e, expIdx) => (
                <div key={expIdx} style={{ marginBottom: 8 }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <div>
                      <strong {...editProps((v) => handleExperienceEdit(expIdx, "company", v))}>{e.company}</strong>
                      {e.location && (
                        <span>, <span {...editProps((v) => handleExperienceEdit(expIdx, "location", v))}>{e.location}</span></span>
                      )}
                    </div>
                    <div style={{ fontSize: 11.5, color: "#475569" }}>
                      <span {...editProps((v) => handleExperienceEdit(expIdx, "startDate", v))}>{e.startDate || "Start Date"}</span>
                      <span> - </span>
                      <span {...editProps((v) => handleExperienceEdit(expIdx, "endDate", v))}>{e.current ? "Present" : (e.endDate || "End Date")}</span>
                    </div>
                  </div>
                  <div style={{ fontStyle: "italic", fontSize: 11.5, color: "#334155", marginBottom: 2 }} {...editProps((v) => handleExperienceEdit(expIdx, "title", v))}>{e.title}</div>
                  {e.bulletPoints?.length > 0 && (
                    <ul style={{ margin: 0, paddingLeft: 16, listStyleType: "disc" }}>
                      {e.bulletPoints.map((b, bulletIdx) => {
                        const changeId = `exp-${expIdx}-b-${bulletIdx}`;
                        const isRejected = rejectedSet.has(changeId);
                        return (
                          <li key={bulletIdx} style={{ marginBottom: 2, color: isRejected ? "#94a3b8" : "#1e293b", fontSize: 12 }} className="group/bullet">
                            <span className={`p-0.5 rounded ${isRejected ? "line-through text-rose-500 opacity-60" : "bg-emerald-50 text-emerald-950 font-medium"}`} {...editProps((v) => handleBulletEdit(expIdx, bulletIdx, v))}>
                              {b}
                            </span>
                            {renderAcceptReject(changeId)}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              ))}
            </section>
          )}

          {/* Skills */}
          {hasSkills(content.skills) && (
            <section className="relative" style={{ marginBottom: 14 }}>
              {renderAiHover("Skills")}
              <h2 style={{ fontSize: 13, fontWeight: 700, color: "#000", borderBottom: "1px solid #000", paddingBottom: 2, marginBottom: 6 }}>
                Skills
              </h2>
              <ul style={{ margin: 0, paddingLeft: 16, listStyleType: "disc", fontSize: 12 }}>
                {content.skills.technical?.length > 0 && <li><strong>Technical Skills:</strong> <span {...editProps((v) => handleSkillsEdit("technical", v))}>{content.skills.technical.join(", ")}</span></li>}
                {content.skills.tools?.length > 0 && <li><strong>Tools &amp; Platforms:</strong> <span {...editProps((v) => handleSkillsEdit("tools", v))}>{content.skills.tools.join(", ")}</span></li>}
                {content.skills.soft?.length > 0 && <li><strong>Soft Skills:</strong> <span {...editProps((v) => handleSkillsEdit("soft", v))}>{content.skills.soft.join(", ")}</span></li>}
              </ul>
            </section>
          )}
        </div>
      );
    }

    // =========================================================================
    // 5. SCIMICS RESEARCH BOLD TEMPLATE (scimics template.pdf)
    // =========================================================================
    return (
      <div
        ref={ref}
        className={`print-area bg-white text-slate-900 ${className ?? ""}`}
        style={{
          fontFamily: "'Inter', Arial, sans-serif",
          padding: "36px 44px",
          minHeight: "100%",
          fontSize: 12.5,
          lineHeight: 1.45,
        }}
      >
        {/* Header */}
        <header style={{ textAlign: "center", marginBottom: 14 }}>
          <h1
            style={{ fontSize: 24, fontWeight: 900, color: "#000", textTransform: "uppercase", margin: 0, letterSpacing: "0.05em" }}
            {...editProps((v) => handleTextEdit("personalInfo", "name", v))}
          >
            {p.name || "NAME, PHD"}
          </h1>
          <div style={{ borderBottom: "1.5px solid #000", marginTop: 6, marginBottom: 6 }} />
          <div style={{ fontSize: 11, color: "#1e293b", display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "4px 12px" }}>
            {p.location && <span {...editProps((v) => handleTextEdit("personalInfo", "location", v))}>{p.location}</span>}
            {p.phone && <span>| &nbsp;<span {...editProps((v) => handleTextEdit("personalInfo", "phone", v))}>{p.phone}</span></span>}
            {p.email && <span>| &nbsp;<span {...editProps((v) => handleTextEdit("personalInfo", "email", v))}>{p.email}</span></span>}
            {p.linkedin && <span>| &nbsp;<span {...editProps((v) => handleTextEdit("personalInfo", "linkedin", v))}>{p.linkedin}</span></span>}
          </div>
        </header>

        {/* Summary */}
        {content.summary && (
          <section className="relative" style={{ marginBottom: 14 }}>
            {renderAiHover("Summary")}
            <h2 style={{ fontSize: 12.5, fontWeight: 900, textTransform: "uppercase", borderBottom: "1.5px solid #000", paddingBottom: 2, marginBottom: 6 }}>
              SUMMARY
            </h2>
            <ul style={{ margin: 0, paddingLeft: 16, listStyleType: "disc", fontSize: 12 }}>
              <li {...editProps((v) => handleTextEdit("summary", "", v))}>{content.summary}</li>
            </ul>
          </section>
        )}

        {/* Technical Skills */}
        {hasSkills(content.skills) && (
          <section className="relative" style={{ marginBottom: 14 }}>
            {renderAiHover("Technical Skills")}
            <h2 style={{ fontSize: 12.5, fontWeight: 900, textTransform: "uppercase", borderBottom: "1.5px solid #000", paddingBottom: 2, marginBottom: 6 }}>
              TECHNICAL SKILLS
            </h2>
            <ul style={{ margin: 0, paddingLeft: 16, listStyleType: "disc", fontSize: 12 }}>
              {content.skills.technical?.length > 0 && (
                <li><strong>Technical Skills:</strong> <span {...editProps((v) => handleSkillsEdit("technical", v))}>{content.skills.technical.join(", ")}</span></li>
              )}
              {content.skills.tools?.length > 0 && (
                <li><strong>Tools &amp; Software:</strong> <span {...editProps((v) => handleSkillsEdit("tools", v))}>{content.skills.tools.join(", ")}</span></li>
              )}
              {content.skills.soft?.length > 0 && (
                <li><strong>Soft Skills:</strong> <span {...editProps((v) => handleSkillsEdit("soft", v))}>{content.skills.soft.join(", ")}</span></li>
              )}
            </ul>
          </section>
        )}

        {/* Research / Work Experience */}
        {content.experiences?.length > 0 && (
          <section className="relative" style={{ marginBottom: 14 }}>
            {renderAiHover("Research Experience")}
            <h2 style={{ fontSize: 12.5, fontWeight: 900, textTransform: "uppercase", borderBottom: "1.5px solid #000", paddingBottom: 2, marginBottom: 6 }}>
              RESEARCH EXPERIENCE
            </h2>
            {content.experiences.map((e, expIdx) => (
              <div key={expIdx} style={{ marginBottom: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <strong style={{ fontSize: 13 }} {...editProps((v) => handleExperienceEdit(expIdx, "company", v))}>{e.company}</strong>
                  <span style={{ fontSize: 12, fontWeight: 700 }} {...editProps((v) => handleExperienceEdit(expIdx, "location", v))}>{e.location}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontStyle: "italic", fontSize: 12, color: "#334155", marginBottom: 3 }}>
                  <span {...editProps((v) => handleExperienceEdit(expIdx, "title", v))}>{e.title}</span>
                  <span>
                    <span {...editProps((v) => handleExperienceEdit(expIdx, "startDate", v))}>{e.startDate || "Start Date"}</span>
                    <span> to </span>
                    <span {...editProps((v) => handleExperienceEdit(expIdx, "endDate", v))}>{e.current ? "present" : (e.endDate || "End Date")}</span>
                  </span>
                </div>
                {e.bulletPoints?.length > 0 && (
                  <ul style={{ margin: 0, paddingLeft: 16, listStyleType: "disc" }}>
                    {e.bulletPoints.map((b, bulletIdx) => {
                      const changeId = `exp-${expIdx}-b-${bulletIdx}`;
                      const isRejected = rejectedSet.has(changeId);
                      return (
                        <li key={bulletIdx} style={{ marginBottom: 2, color: isRejected ? "#94a3b8" : "#1e293b", fontSize: 12 }} className="group/bullet">
                          <span className={`p-0.5 rounded ${isRejected ? "line-through text-rose-500 opacity-60" : "bg-emerald-50 text-emerald-950 font-medium"}`} {...editProps((v) => handleBulletEdit(expIdx, bulletIdx, v))}>
                            {b}
                          </span>
                          {renderAcceptReject(changeId)}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ))}
          </section>
        )}

        {/* Education */}
        {content.education?.length > 0 && (
          <section className="relative" style={{ marginBottom: 14 }}>
            {renderAiHover("Education")}
            <h2 style={{ fontSize: 12.5, fontWeight: 900, textTransform: "uppercase", borderBottom: "1.5px solid #000", paddingBottom: 2, marginBottom: 6 }}>
              EDUCATION
            </h2>
            <ul style={{ margin: 0, paddingLeft: 16, listStyleType: "disc", fontSize: 12 }}>
              {content.education.map((e, idx) => (
                <li key={idx}>
                  <strong {...editProps((v) => handleEducationEdit(idx, "degree", v))}>{e.degree}</strong>
                  <span>, </span>
                  <span {...editProps((v) => handleEducationEdit(idx, "institution", v))}>{e.institution}</span>
                  {e.graduationDate && (
                    <span>, <span {...editProps((v) => handleEducationEdit(idx, "graduationDate", v))}>{e.graduationDate}</span></span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    );
  }
);

function hasSkills(s: Skills | undefined): boolean {
  if (!s) return false;
  return (
    (s.technical?.length ?? 0) > 0 ||
    (s.tools?.length ?? 0) > 0 ||
    (s.soft?.length ?? 0) > 0 ||
    (s.languages?.length ?? 0) > 0
  );
}

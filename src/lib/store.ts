"use client";

import { create } from "zustand";
import type { SessionUser } from "@/types";

export type View =
  | "auth"
  | "onboarding"
  | "overview"
  | "resume"
  | "templates"
  | "analyze"
  | "tailor"
  | "bulk-tailor"
  | "cover-letter"
  | "cover-letters"
  | "applications"
  | "interview-prep"
  | "outreach"
  | "history"
  | "exports"
  | "settings";

interface AppState {
  view: View;
  setView: (v: View) => void;
  activeJobId: string | null;
  setActiveJobId: (id: string | null) => void;
  authed: boolean;
  setAuthed: (a: boolean) => void;
  user: SessionUser | null;
  setUser: (u: SessionUser | null) => void;
  sidebarOpen: boolean;
  setSidebarOpen: (o: boolean) => void;
}

export const useApp = create<AppState>((set) => ({
  view: "auth",
  setView: (view) => set({ view }),
  activeJobId: null,
  setActiveJobId: (activeJobId) => set({ activeJobId }),
  authed: false,
  setAuthed: (authed) => set({ authed }),
  user: null,
  setUser: (user) => set({ user }),
  sidebarOpen: false,
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
}));

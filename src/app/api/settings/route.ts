import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAuth } from "@/lib/auth";
import { ensureSettings } from "@/lib/profile";
import type { UserSettings } from "@/types";

export const GET = withAuth(async (user) => {
  const s = await ensureSettings(user.id);
  return NextResponse.json({
    settings: {
      defaultTemplate: s.defaultTemplate,
      defaultFormat: s.defaultFormat,
      coverLetterTone: s.coverLetterTone,
      coverLetterLength: s.coverLetterLength,
      autoDetect: s.autoDetect,
      aiAggressiveness: s.aiAggressiveness,
      theme: s.theme,
    } as UserSettings,
  });
});

export const PUT = withAuth(async (user, req) => {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const data = body as Partial<UserSettings>;
  const s = await ensureSettings(user.id);
  const updated = await db.settings.update({
    where: { userId: user.id },
    data: {
      defaultTemplate: data.defaultTemplate ?? s.defaultTemplate,
      defaultFormat: data.defaultFormat ?? s.defaultFormat,
      coverLetterTone: data.coverLetterTone ?? s.coverLetterTone,
      coverLetterLength: data.coverLetterLength ?? s.coverLetterLength,
      autoDetect: data.autoDetect ?? s.autoDetect,
      aiAggressiveness: data.aiAggressiveness ?? s.aiAggressiveness,
      theme: data.theme ?? s.theme,
    },
  });
  return NextResponse.json({
    settings: {
      defaultTemplate: updated.defaultTemplate,
      defaultFormat: updated.defaultFormat,
      coverLetterTone: updated.coverLetterTone,
      coverLetterLength: updated.coverLetterLength,
      autoDetect: updated.autoDetect,
      aiAggressiveness: updated.aiAggressiveness,
      theme: updated.theme,
    } as UserSettings,
  });
});

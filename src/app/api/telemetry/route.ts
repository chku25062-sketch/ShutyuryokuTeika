import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  AgeGroupSchema,
  ContextTagSchema,
  CURRENT_TEST_VERSION,
  StabilityLevelSchema,
  SubjectiveEnergySchema,
  SubTestScoreSchema,
  TestModeSchema,
  UserCategorySchema,
} from "@/types";

const TelemetryItemSchema = z.object({
  sessionId: z.string().uuid(),
  anonymousClientId: z.string().uuid(),
  measuredAt: z.string().datetime(),
  hourOfDay: z.number().int().min(0).max(23),
  dayOfWeek: z.number().int().min(0).max(6),
  totalScore: z.number().int().min(0).max(100),
  subScores: SubTestScoreSchema,
  userCategory: UserCategorySchema.optional(),
  ageGroup: AgeGroupSchema.optional(),
  contextTag: ContextTagSchema.default("normal"),
  subjectiveEnergy: SubjectiveEnergySchema.optional(),
  testMode: TestModeSchema,
  testVersion: z.literal(CURRENT_TEST_VERSION),
  durationSec: z.number().int().min(0).max(3600).optional(),
  stabilityLevel: StabilityLevelSchema.optional(),
});

const TelemetryRequestSchema = z.object({
  records: z.array(TelemetryItemSchema).min(1).max(50),
});

export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    return NextResponse.json(
      { ok: false, skipped: true, reason: "supabase_not_configured" },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, reason: "invalid_json" },
      { status: 400 }
    );
  }

  const parsed = TelemetryRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        reason: "validation_failed",
        issues: parsed.error.issues.map((i) => i.message),
      },
      { status: 400 }
    );
  }

  try {
    const supabase = createClient(url, anonKey, {
      auth: { persistSession: false },
    });

    const rows = parsed.data.records.map((r) => ({
      session_id: r.sessionId,
      anonymous_client_id: r.anonymousClientId,
      measured_at: r.measuredAt,
      hour_of_day: r.hourOfDay,
      day_of_week: r.dayOfWeek,
      total_score: r.totalScore,
      sub_scores: r.subScores,
      user_category: r.userCategory ?? null,
      age_group: r.ageGroup ?? null,
      context_tag: r.contextTag,
      subjective_energy: r.subjectiveEnergy ?? null,
      test_mode: r.testMode,
      test_version: r.testVersion,
      duration_sec: r.durationSec ?? null,
      stability_level: r.stabilityLevel ?? null,
    }));

    const { error } = await supabase
      .from("anonymous_stats")
      .upsert(rows, { onConflict: "session_id", ignoreDuplicates: true });

    if (error) {
      return NextResponse.json(
        { ok: false, reason: "db_error", message: error.message },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      acceptedCount: rows.length,
      acceptedIds: parsed.data.records.map((r) => r.sessionId),
    });
  } catch {
    return NextResponse.json(
      { ok: false, reason: "unexpected_error" },
      { status: 500 }
    );
  }
}

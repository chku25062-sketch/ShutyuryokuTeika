import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { CURRENT_TEST_VERSION } from "@/types";
import { CommunityStats } from "@/lib/analytics";

export async function GET(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    return NextResponse.json({
      ok: true,
      available: false,
      reason: "supabase_not_configured",
      stats: null,
    });
  }

  const { searchParams } = new URL(request.url);
  const modeParam = searchParams.get("mode");
  const targetMode =
    modeParam === "all"
      ? "all"
      : modeParam === "study"
      ? "study"
      : "comprehensive";

  try {
    const supabase = createClient(url, anonKey, {
      auth: { persistSession: false },
    });

    const { data, error } = await supabase.rpc("get_community_stats", {
      target_version: CURRENT_TEST_VERSION,
      target_mode: targetMode,
    });

    if (error) {
      return NextResponse.json({
        ok: true,
        available: false,
        reason: "rpc_unavailable",
        message: error.message,
        stats: null,
      });
    }

    const stats = data as CommunityStats;
    return NextResponse.json({
      ok: true,
      available: true,
      stats,
    });
  } catch {
    return NextResponse.json({
      ok: true,
      available: false,
      reason: "network_error",
      stats: null,
    });
  }
}

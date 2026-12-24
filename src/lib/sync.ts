import {
  AgeGroup,
  AgeGroupSchema,
  CURRENT_TEST_VERSION,
  TestSessionRecord,
  UserCategory,
  UserCategorySchema,
  ContextTag,
  SubjectiveEnergy,
  SubjectiveEnergySchema,
  FeedbackType,
  TestMode,
  SubTestScore,
  SessionMetrics,
} from "@/types";
import { getSupabaseClient } from "@/lib/supabase";
import {
  getLocalSettings,
  getOrCreateAnonymousClientId,
  getUnsyncedCurrentVersionSessions,
  getUserProfile,
  isCurrentVersionSession,
  markSessionsAsSynced,
  mergeCloudSessions,
  saveLocalSettings,
  saveUserProfile,
} from "@/lib/storage";

export interface TelemetryRecordPayload {
  sessionId: string;
  anonymousClientId: string;
  measuredAt: string;
  hourOfDay: number;
  dayOfWeek: number;
  totalScore: number;
  subScores: SubTestScore;
  userCategory?: UserCategory;
  ageGroup?: AgeGroup;
  contextTag: ContextTag;
  subjectiveEnergy?: SubjectiveEnergy;
  testMode: TestMode;
  testVersion: string;
  durationSec?: number;
  stabilityLevel?: "stable" | "moderate" | "unstable";
}

export interface SyncOutcome {
  ok: boolean;
  status: "synced" | "up_to_date" | "offline" | "skipped" | "partial_error";
  uploadedCount: number;
  downloadedCount: number;
  telemetrySentCount: number;
  message: string;
}

/**
 * 個人特定情報（表示名・メールアドレス等）を完全に除外した匿名統計ペイロードを構築する
 */
export function buildTelemetryPayload(
  sessions: TestSessionRecord[],
  anonymousClientId: string
): TelemetryRecordPayload[] {
  return sessions.filter(isCurrentVersionSession).map((s) => {
    const dt = new Date(s.createdAt);
    return {
      sessionId: s.id,
      anonymousClientId,
      measuredAt: s.createdAt,
      hourOfDay: dt.getHours(),
      dayOfWeek: dt.getDay(),
      totalScore: Math.round(s.totalScore),
      subScores: s.subScores,
      userCategory: s.userCategory,
      ageGroup: s.ageGroup,
      contextTag: s.contextTag,
      subjectiveEnergy: s.subjectiveEnergy,
      testMode:
        s.testMode === "comprehensive"
          ? "comprehensive"
          : s.testMode === "study"
          ? "study"
          : "quick",
      testVersion: CURRENT_TEST_VERSION,
      durationSec:
        typeof s.durationSec === "number"
          ? Math.max(0, Math.min(3600, Math.round(s.durationSec)))
          : undefined,
      stabilityLevel: s.metrics?.stabilityLevel,
    };
  });
}

interface CloudSessionRow {
  id: string;
  created_at: string;
  total_score: number;
  sub_scores: SubTestScore;
  context_tag: ContextTag;
  subjective_energy?: number | null;
  user_category: UserCategory | null;
  age_group?: AgeGroup | null;
  feedback_type: FeedbackType;
  test_mode: TestMode;
  test_version: string;
  duration_sec: number | null;
  metrics: SessionMetrics | null;
}

function mapCloudRowToRecord(row: CloudSessionRow): TestSessionRecord {
  const parsedEnergy = SubjectiveEnergySchema.safeParse(row.subjective_energy);
  return {
    id: row.id,
    createdAt: new Date(row.created_at).toISOString(),
    totalScore: row.total_score,
    subScores: row.sub_scores,
    contextTag: row.context_tag,
    subjectiveEnergy: parsedEnergy.success ? parsedEnergy.data : undefined,
    userCategory: row.user_category ?? undefined,
    ageGroup: row.age_group ?? undefined,
    feedbackType: row.feedback_type,
    testMode: row.test_mode,
    testVersion: row.test_version,
    synced: true,
    durationSec: row.duration_sec ?? undefined,
    metrics: row.metrics ?? undefined,
  };
}

/**
 * オフラインファーストを維持しながら、未同期データのクラウド同期・匿名統計送信を安全に実行する
 */
export async function syncPendingData(): Promise<SyncOutcome> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return {
      ok: false,
      status: "offline",
      uploadedCount: 0,
      downloadedCount: 0,
      telemetrySentCount: 0,
      message: "オフライン環境のため同期を保留しました（ローカルに安全に保存されています）。",
    };
  }

  const unsynced = getUnsyncedCurrentVersionSessions();
  const settings = getLocalSettings();
  const supabase = getSupabaseClient();

  let uploadedCount = 0;
  let downloadedCount = 0;
  let telemetrySentCount = 0;
  let hasError = false;
  const syncedIdSet = new Set<string>();

  // 1. ログイン済みユーザーの場合は個人テーブル（test_sessions / profiles）と双方向同期
  if (supabase) {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData.session?.user?.id;

      if (userId) {
        // ローカル未同期分のアップロード
        if (unsynced.length > 0) {
          const uploadRows = unsynced.map((s) => ({
            id: s.id,
            user_id: userId,
            created_at: s.createdAt,
            total_score: Math.round(s.totalScore),
            sub_scores: s.subScores,
            context_tag: s.contextTag,
            subjective_energy: s.subjectiveEnergy ?? null,
            user_category: s.userCategory ?? null,
            age_group: s.ageGroup ?? null,
            feedback_type: s.feedbackType,
            test_mode: s.testMode ?? "quick",
            test_version: s.testVersion ?? CURRENT_TEST_VERSION,
            duration_sec: s.durationSec ?? null,
            metrics: s.metrics ?? null,
          }));

          const { error: uploadErr } = await supabase
            .from("test_sessions")
            .upsert(uploadRows, { onConflict: "id", ignoreDuplicates: true });

          if (uploadErr) {
            hasError = true;
          } else {
            uploadedCount = uploadRows.length;
            for (const s of unsynced) syncedIdSet.add(s.id);
          }
        }

        // クラウド側履歴のダウンロード・ローカルマージ
        const { data: cloudRows, error: fetchErr } = await supabase
          .from("test_sessions")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(200);

        if (fetchErr) {
          hasError = true;
        } else if (Array.isArray(cloudRows)) {
          const mapped = (cloudRows as CloudSessionRow[]).map(
            mapCloudRowToRecord
          );
          downloadedCount = mergeCloudSessions(mapped);
        }

        // プロフィール双方向同期（クラウド側が新しいまたはローカル未設定なら復元、そうでなければアップロード）
        const localProfile = getUserProfile();
        const { data: cloudProfile } = await supabase
          .from("profiles")
          .select(
            "display_name, user_category, age_group, anonymous_stats_opt_in, updated_at"
          )
          .eq("id", userId)
          .maybeSingle();

        const cloudCat = cloudProfile
          ? UserCategorySchema.safeParse(cloudProfile.user_category)
          : null;
        const cloudAge = cloudProfile
          ? AgeGroupSchema.safeParse(cloudProfile.age_group)
          : null;
        const cloudUpdatedMs =
          cloudProfile && typeof cloudProfile.updated_at === "string"
            ? new Date(cloudProfile.updated_at).getTime()
            : 0;
        const localUpdatedMs = localProfile
          ? new Date(localProfile.updatedAt).getTime()
          : 0;

        if (
          cloudProfile &&
          typeof cloudProfile.display_name === "string" &&
          cloudProfile.display_name.trim().length > 0 &&
          cloudCat?.success &&
          (!localProfile || cloudUpdatedMs > localUpdatedMs)
        ) {
          saveUserProfile({
            displayName: cloudProfile.display_name,
            userCategory: cloudCat.data,
            ageGroup: cloudAge?.success ? cloudAge.data : undefined,
          });
          if (typeof cloudProfile.anonymous_stats_opt_in === "boolean") {
            saveLocalSettings({
              anonymousStatsOptIn: cloudProfile.anonymous_stats_opt_in,
            });
          }
        } else if (localProfile) {
          await supabase.from("profiles").upsert(
            {
              id: userId,
              display_name: localProfile.displayName,
              user_category: localProfile.userCategory,
              age_group: localProfile.ageGroup ?? null,
              anonymous_stats_opt_in: settings.anonymousStatsOptIn,
              updated_at: localProfile.updatedAt,
            },
            { onConflict: "id" }
          );
        }
      }
    } catch {
      hasError = true;
    }
  }

  // 2. 匿名統計オプトインがONの場合、未同期の現行バージョン記録をAPI Route経由で匿名送信
  if (settings.anonymousStatsOptIn && unsynced.length > 0) {
    try {
      const anonymousClientId = getOrCreateAnonymousClientId();
      const payload = buildTelemetryPayload(unsynced, anonymousClientId);

      if (payload.length > 0) {
        const res = await fetch("/api/telemetry", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ records: payload }),
        });

        if (res.ok) {
          const json = (await res.json()) as {
            ok?: boolean;
            acceptedIds?: string[];
          };
          if (json.ok && Array.isArray(json.acceptedIds)) {
            telemetrySentCount = json.acceptedIds.length;
            for (const id of json.acceptedIds) syncedIdSet.add(id);
          }
        } else {
          hasError = true;
        }
      }
    } catch {
      hasError = true;
    }
  }

  if (syncedIdSet.size > 0) {
    markSessionsAsSynced(Array.from(syncedIdSet));
  }

  if (
    uploadedCount === 0 &&
    downloadedCount === 0 &&
    telemetrySentCount === 0
  ) {
    if (hasError) {
      return {
        ok: false,
        status: "partial_error",
        uploadedCount,
        downloadedCount,
        telemetrySentCount,
        message:
          "クラウド同期に失敗しました（テーブル未作成または通信エラー）。ローカル記録は安全に保持されています。",
      };
    }
    return {
      ok: true,
      status: unsynced.length === 0 ? "up_to_date" : "skipped",
      uploadedCount: 0,
      downloadedCount: 0,
      telemetrySentCount: 0,
      message:
        unsynced.length === 0
          ? "すべての現行バージョン記録は同期済みです。"
          : "匿名統計協力がOFF・未ログインのため、ローカルのみで保持しています。",
    };
  }

  return {
    ok: !hasError,
    status: hasError ? "partial_error" : "synced",
    uploadedCount,
    downloadedCount,
    telemetrySentCount,
    message: `同期完了（クラウド保存: ${uploadedCount}件 / 取得: ${downloadedCount}件 / 匿名統計: ${telemetrySentCount}件）`,
  };
}

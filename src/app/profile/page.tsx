"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  User,
  Save,
  CheckCircle2,
  AlertCircle,
  Trash2,
  LogIn,
  ShieldCheck,
} from "lucide-react";
import {
  AgeGroup,
  AGE_GROUP_LABELS,
  UserCategory,
  USER_CATEGORY_LABELS,
} from "@/types";
import {
  getAllSessions,
  getUserProfile,
  saveUserProfile,
  clearUserProfile,
  getLocalSettings,
  saveLocalSettings,
  getOrCreateAnonymousClientId,
} from "@/lib/storage";
import { buildDashboardAnalytics } from "@/lib/analytics";
import { getSupabaseClient } from "@/lib/supabase";

const CATEGORY_OPTIONS: UserCategory[] = [
  "university_student",
  "graduate_student",
  "high_school_student",
  "working_adult",
  "other",
];

const AGE_GROUP_OPTIONS: AgeGroup[] = [
  "under_19",
  "20s",
  "30s",
  "40s",
  "50s_plus",
  "prefer_not_to_say",
];

export default function ProfilePage() {
  const [mounted, setMounted] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [userCategory, setUserCategory] =
    useState<UserCategory>("university_student");
  const [ageGroup, setAgeGroup] = useState<AgeGroup>("20s");
  const [hasExistingProfile, setHasExistingProfile] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [authEmail, setAuthEmail] = useState<string | null>(null);
  const [anonymousStatsOptIn, setAnonymousStatsOptIn] = useState(true);
  const [anonymousIdShort, setAnonymousIdShort] = useState("");
  const [summaryStats, setSummaryStats] = useState<{
    averageScore: number | null;
    latestDelta: number | null;
    totalCount: number;
    bestHour: number | null;
    bestHourAvg: number | null;
  }>({
    averageScore: null,
    latestDelta: null,
    totalCount: 0,
    bestHour: null,
    bestHourAvg: null,
  });
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    setMounted(true);
    const existing = getUserProfile();
    if (existing) {
      setDisplayName(existing.displayName);
      setUserCategory(existing.userCategory);
      if (existing.ageGroup) {
        setAgeGroup(existing.ageGroup);
      }
      setHasExistingProfile(true);
      setUpdatedAt(existing.updatedAt);
    }

    const settings = getLocalSettings();
    setAnonymousStatsOptIn(settings.anonymousStatsOptIn);
    const anonId = getOrCreateAnonymousClientId();
    setAnonymousIdShort(anonId.slice(-6));

    const analytics = buildDashboardAnalytics(getAllSessions(), {
      modeFilter: "all",
    });
    setSummaryStats({
      averageScore: analytics.averageScore,
      latestDelta: analytics.latestDelta,
      totalCount: analytics.totalCount,
      bestHour: analytics.bestHour?.hour ?? null,
      bestHourAvg: analytics.bestHour?.averageScore ?? null,
    });

    const supabase = getSupabaseClient();
    if (supabase) {
      supabase.auth
        .getSession()
        .then(({ data }) => {
          setAuthEmail(data.session?.user?.email ?? null);
        })
        .catch(() => {
          setAuthEmail(null);
        });
    }
  }, []);

  const handleToggleAnonymousStats = () => {
    const next = !anonymousStatsOptIn;
    setAnonymousStatsOptIn(next);
    saveLocalSettings({ anonymousStatsOptIn: next });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (trimmed.length === 0) {
      setStatusMessage({
        type: "error",
        text: "表示名を入力してください。",
      });
      return;
    }
    if (trimmed.length > 30) {
      setStatusMessage({
        type: "error",
        text: "表示名は30文字以内で入力してください。",
      });
      return;
    }

    try {
      const saved = saveUserProfile({
        displayName: trimmed,
        userCategory,
        ageGroup,
      });
      setDisplayName(saved.displayName);
      setHasExistingProfile(true);
      setUpdatedAt(saved.updatedAt);
      setStatusMessage({
        type: "success",
        text: "プロフィールを端末ローカルに保存しました。今後のテスト記録へ自動的に紐付けられます。",
      });
    } catch {
      setStatusMessage({
        type: "error",
        text: "プロフィールの保存に失敗しました。入力内容を確認してください。",
      });
    }
  };

  const handleClear = () => {
    if (confirm("端末に保存されているプロフィール設定を初期化しますか？")) {
      clearUserProfile();
      setDisplayName("");
      setUserCategory("university_student");
      setAgeGroup("20s");
      setHasExistingProfile(false);
      setUpdatedAt(null);
      setStatusMessage({
        type: "success",
        text: "プロフィール設定を初期化しました。",
      });
    }
  };

  if (!mounted) {
    return <div className="py-12 text-center text-gray-400">読み込み中...</div>;
  }

  return (
    <div className="space-y-6 max-w-lg mx-auto">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold flex items-center gap-2">
          <User className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          <span>ユーザー情報</span>
        </h1>
        {hasExistingProfile && (
          <button
            type="button"
            onClick={handleClear}
            className="text-xs text-red-500 hover:text-red-700 inline-flex items-center gap-1"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>初期化</span>
          </button>
        )}
      </div>

      {/* あなたの記録サマリー（平均スコア・計測回数・ベスト時刻） */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="p-3.5 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm">
          <div className="text-[11px] text-gray-400">平均スコア</div>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className="text-2xl font-extrabold text-blue-600 dark:text-blue-400">
              {summaryStats.averageScore ?? "-"}
            </span>
            {summaryStats.averageScore !== null && (
              <span className="text-[11px] text-gray-400">点</span>
            )}
          </div>
          {summaryStats.latestDelta !== null && (
            <div
              className={`text-[11px] font-semibold ${
                summaryStats.latestDelta >= 0
                  ? "text-green-600 dark:text-green-400"
                  : "text-red-500 dark:text-red-400"
              }`}
            >
              前回比 {summaryStats.latestDelta >= 0 ? "+" : ""}
              {summaryStats.latestDelta}
            </div>
          )}
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm">
          <div className="text-[11px] text-gray-400">計測回数</div>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className="text-2xl font-extrabold text-gray-900 dark:text-white">
              {summaryStats.totalCount}
            </span>
            <span className="text-[11px] text-gray-400">回</span>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm">
          <div className="text-[11px] text-gray-400">ベスト時刻</div>
          <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
            {summaryStats.bestHour !== null
              ? `${summaryStats.bestHour}時台`
              : "-"}
          </div>
          {summaryStats.bestHourAvg !== null && (
            <div className="text-[11px] text-gray-400">
              平均 {summaryStats.bestHourAvg}点
            </div>
          )}
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-6 shadow-sm space-y-6"
      >
        {/* 表示名 */}
        <div className="space-y-2">
          <label
            htmlFor="displayName"
            className="block text-sm font-semibold text-gray-700 dark:text-gray-200"
          >
            表示名（ニックネーム）
          </label>
          <input
            id="displayName"
            type="text"
            value={displayName}
            onChange={(e) => {
              setDisplayName(e.target.value);
              if (statusMessage) setStatusMessage(null);
            }}
            maxLength={30}
            placeholder="例：ゲスト、開発者"
            className="w-full px-4 py-3 text-base bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-600 focus:border-blue-500 focus:outline-none rounded-xl transition"
          />
          <div className="flex justify-between text-xs text-gray-400">
            <span>アプリ内の表示や将来のランキング表示に利用します</span>
            <span>{displayName.trim().length} / 30</span>
          </div>
        </div>

        {/* ユーザー分類 */}
        <div className="space-y-2">
          <div className="text-sm font-semibold text-gray-700 dark:text-gray-200">
            ユーザー分類
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {CATEGORY_OPTIONS.map((cat) => {
              const selected = userCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setUserCategory(cat);
                    if (statusMessage) setStatusMessage(null);
                  }}
                  className={`py-3 px-3 rounded-xl border text-sm font-semibold transition ${
                    selected
                      ? "bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-700 dark:text-blue-300 shadow-sm"
                      : "bg-gray-50 hover:bg-gray-100 dark:bg-gray-900/50 dark:hover:bg-gray-700/60 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300"
                  }`}
                >
                  {USER_CATEGORY_LABELS[cat]}
                </button>
              );
            })}
          </div>
        </div>

        {/* 年齢層 */}
        <div className="space-y-2">
          <div className="text-sm font-semibold text-gray-700 dark:text-gray-200">
            年齢層
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {AGE_GROUP_OPTIONS.map((ag) => {
              const selected = ageGroup === ag;
              return (
                <button
                  key={ag}
                  type="button"
                  onClick={() => {
                    setAgeGroup(ag);
                    if (statusMessage) setStatusMessage(null);
                  }}
                  className={`py-2.5 px-3 rounded-xl border text-sm font-semibold transition ${
                    selected
                      ? "bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-700 dark:text-blue-300 shadow-sm"
                      : "bg-gray-50 hover:bg-gray-100 dark:bg-gray-900/50 dark:hover:bg-gray-700/60 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300"
                  }`}
                >
                  {AGE_GROUP_LABELS[ag]}
                </button>
              );
            })}
          </div>
        </div>

        {/* ステータスメッセージ */}
        {statusMessage && (
          <div
            className={`p-3.5 rounded-xl border text-xs sm:text-sm flex items-start gap-2.5 ${
              statusMessage.type === "success"
                ? "bg-green-50 dark:bg-green-950/30 border-green-200 dark:border-green-800 text-green-800 dark:text-green-300"
                : "bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-800 dark:text-red-300"
            }`}
          >
            {statusMessage.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 mt-0.5 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
            )}
            <span>{statusMessage.text}</span>
          </div>
        )}

        <button
          type="submit"
          className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow transition flex items-center justify-center gap-2"
        >
          <Save className="w-4 h-4" />
          <span>プロフィールを保存する</span>
        </button>

        {updatedAt && (
          <p className="text-center text-xs text-gray-400">
            最終更新:{" "}
            {new Date(updatedAt).toLocaleString("ja-JP", {
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </p>
        )}
      </form>

      {/* 匿名統計データ協力設定（将来の母数拡充向け土台） */}
      <div className="p-5 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="text-sm font-bold text-gray-800 dark:text-gray-100 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>全体統計への匿名データ協力</span>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
              スコア・属性・計測時刻のみを匿名集計に利用します（表示名やメールは送信されません）。
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={anonymousStatsOptIn}
            onClick={handleToggleAnonymousStats}
            className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
              anonymousStatsOptIn
                ? "bg-blue-600"
                : "bg-gray-300 dark:bg-gray-600"
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                anonymousStatsOptIn ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>
        <div className="text-[11px] text-gray-400 flex items-center justify-between border-t border-gray-100 dark:border-gray-700/60 pt-2">
          <span>
            現在の設定：{anonymousStatsOptIn ? "協力する（ON）" : "協力しない（OFF）"}
          </span>
          {anonymousIdShort && (
            <span className="font-mono">匿名ID: ...{anonymousIdShort}</span>
          )}
        </div>
      </div>

      {/* アカウント・ログイン状態セクション */}
      <div className="p-4 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm flex items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="text-xs font-semibold text-gray-500 dark:text-gray-400">
            アカウント連携状態
          </div>
          <div className="text-sm font-bold text-gray-800 dark:text-gray-100 truncate">
            {authEmail ? authEmail : "未ログイン（ローカル利用中）"}
          </div>
        </div>
        <Link
          href="/login"
          className="px-3.5 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-100 text-xs font-semibold transition inline-flex items-center gap-1.5 flex-shrink-0"
        >
          <LogIn className="w-3.5 h-3.5" />
          <span>{authEmail ? "アカウント管理" : "ログイン"}</span>
        </Link>
      </div>
    </div>
  );
}

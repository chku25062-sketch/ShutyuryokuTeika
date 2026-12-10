"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  LogIn,
  UserPlus,
  LogOut,
  Mail,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  User,
  Info,
} from "lucide-react";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";
import { validateAuthCredentials, formatAuthErrorMessage } from "@/lib/auth";
import { syncPendingData } from "@/lib/sync";

type AuthMode = "signin" | "signup";

export default function LoginPage() {
  const [mounted, setMounted] = useState(false);
  const [mode, setMode] = useState<AuthMode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [currentUserEmail, setCurrentUserEmail] = useState<string | null>(null);
  const [configured, setConfigured] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    setMounted(true);
    const hasConfig = isSupabaseConfigured();
    setConfigured(hasConfig);

    const supabase = getSupabaseClient();
    if (!supabase) return;

    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (active) {
          setCurrentUserEmail(data.session?.user?.email ?? null);
        }
      })
      .catch(() => {
        if (active) setCurrentUserEmail(null);
      });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (active) {
          setCurrentUserEmail(session?.user?.email ?? null);
        }
      }
    );

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const validation = validateAuthCredentials({ email, password });
    if (!validation.ok) {
      setFeedback({ type: "error", text: validation.message });
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      setFeedback({
        type: "error",
        text: "現在クラウド認証設定が未接続です。ローカルモードのまま計測・プロフィール設定をご利用いただけます。",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({
          email: validation.data.email,
          password: validation.data.password,
        });
        if (error) {
          setFeedback({
            type: "error",
            text: formatAuthErrorMessage(error.message),
          });
        } else {
          setPassword("");
          void syncPendingData();
          setFeedback({
            type: "success",
            text: "ログインしました。ローカル記録のクラウド同期をバックグラウンドで実行します。",
          });
        }
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: validation.data.email,
          password: validation.data.password,
        });
        if (error) {
          setFeedback({
            type: "error",
            text: formatAuthErrorMessage(error.message),
          });
        } else if (data.session) {
          setPassword("");
          void syncPendingData();
          setFeedback({
            type: "success",
            text: "アカウント登録とログインが完了しました。",
          });
        } else {
          setPassword("");
          setFeedback({
            type: "success",
            text: "確認メールを送信しました。メール内のリンクを開いて登録を完了してください。",
          });
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "予期しないエラー";
      setFeedback({ type: "error", text: formatAuthErrorMessage(msg) });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setIsSubmitting(true);
    setFeedback(null);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        setFeedback({
          type: "error",
          text: formatAuthErrorMessage(error.message),
        });
      } else {
        setCurrentUserEmail(null);
        setFeedback({
          type: "success",
          text: "ログアウトしました。ローカルモードで引き続き利用できます。",
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!mounted) {
    return <div className="py-12 text-center text-gray-400">読み込み中...</div>;
  }

  return (
    <div className="space-y-6 max-w-md mx-auto py-2">
      <div>
        <h1 className="text-xl font-bold flex items-center gap-2">
          <LogIn className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          <span>アカウント・ログイン</span>
        </h1>
        <p className="text-xs text-gray-400 mt-0.5">
          複数端末でのデータ同期や統計比較のためのログイン管理
        </p>
      </div>

      {/* ログイン済みビュー */}
      {currentUserEmail ? (
        <section className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex items-center gap-3 p-4 rounded-xl bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-800">
            <CheckCircle2 className="w-5 h-5 text-green-600 dark:text-green-400 flex-shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-green-800 dark:text-green-300">
                ログイン中
              </div>
              <div className="text-sm font-bold text-gray-900 dark:text-white truncate">
                {currentUserEmail}
              </div>
            </div>
          </div>

          {feedback && (
            <div
              className={`p-3.5 rounded-xl border text-xs sm:text-sm flex items-start gap-2.5 ${
                feedback.type === "success"
                  ? "bg-green-50 dark:bg-green-950/30 border-green-200 dark:border-green-800 text-green-800 dark:text-green-300"
                  : "bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-800 dark:text-red-300"
              }`}
            >
              {feedback.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 mt-0.5 flex-shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          <div className="space-y-2.5">
            <Link
              href="/profile"
              className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition flex items-center justify-center gap-2 text-sm"
            >
              <User className="w-4 h-4" />
              <span>プロフィール設定を開く</span>
            </Link>

            <button
              type="button"
              onClick={handleSignOut}
              disabled={isSubmitting}
              className="w-full py-3 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 font-semibold rounded-xl transition flex items-center justify-center gap-2 text-sm"
            >
              <LogOut className="w-4 h-4" />
              <span>{isSubmitting ? "処理中..." : "ログアウト"}</span>
            </button>
          </div>
        </section>
      ) : (
        /* 未ログイン：ログイン／新規登録フォーム */
        <section className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-6 shadow-sm space-y-5">
          {/* モード切り替えタブ */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-gray-100 dark:bg-gray-900/70">
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setFeedback(null);
              }}
              className={`py-2 text-sm font-semibold rounded-lg transition flex items-center justify-center gap-1.5 ${
                mode === "signin"
                  ? "bg-white dark:bg-gray-800 text-blue-600 dark:text-blue-400 shadow-sm"
                  : "text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"
              }`}
            >
              <LogIn className="w-4 h-4" />
              <span>ログイン</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setFeedback(null);
              }}
              className={`py-2 text-sm font-semibold rounded-lg transition flex items-center justify-center gap-1.5 ${
                mode === "signup"
                  ? "bg-white dark:bg-gray-800 text-blue-600 dark:text-blue-400 shadow-sm"
                  : "text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"
              }`}
            >
              <UserPlus className="w-4 h-4" />
              <span>新規登録</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* メールアドレス */}
            <div className="space-y-1.5">
              <label
                htmlFor="email"
                className="block text-xs font-semibold text-gray-700 dark:text-gray-300"
              >
                メールアドレス
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  autoComplete="email"
                  required
                  className="w-full pl-10 pr-4 py-3 text-sm bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-600 focus:border-blue-500 focus:outline-none rounded-xl transition"
                />
              </div>
            </div>

            {/* パスワード */}
            <div className="space-y-1.5">
              <label
                htmlFor="password"
                className="block text-xs font-semibold text-gray-700 dark:text-gray-300"
              >
                パスワード（6文字以上）
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="6文字以上のパスワード"
                  autoComplete={
                    mode === "signin" ? "current-password" : "new-password"
                  }
                  required
                  className="w-full pl-10 pr-11 py-3 text-sm bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-600 focus:border-blue-500 focus:outline-none rounded-xl transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword ? "パスワードを隠す" : "パスワードを表示"
                  }
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {feedback && (
              <div
                className={`p-3.5 rounded-xl border text-xs sm:text-sm flex items-start gap-2.5 ${
                  feedback.type === "success"
                    ? "bg-green-50 dark:bg-green-950/30 border-green-200 dark:border-green-800 text-green-800 dark:text-green-300"
                    : "bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-800 dark:text-red-300"
                }`}
              >
                {feedback.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 mt-0.5 flex-shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-bold rounded-xl shadow transition flex items-center justify-center gap-2 text-sm"
            >
              {mode === "signin" ? (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>{isSubmitting ? "ログイン中..." : "ログイン"}</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>
                    {isSubmitting ? "登録処理中..." : "アカウントを作成する"}
                  </span>
                </>
              )}
            </button>
          </form>

          <div className="pt-2 border-t border-gray-100 dark:border-gray-700/60 text-center">
            <Link
              href="/"
              className="text-xs text-gray-500 hover:text-blue-600 dark:hover:text-blue-400 underline"
            >
              ログインせずにローカルモードのまま利用する
            </Link>
          </div>
        </section>
      )}

      {/* ローカル優先モード・接続ステータス案内 */}
      <div className="p-4 rounded-xl bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-xs text-gray-500 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-gray-400 mt-0.5 flex-shrink-0" />
        <div className="space-y-1">
          <p className="font-semibold text-gray-700 dark:text-gray-300">
            認証バックエンド接続状態：
            {configured ? "設定済み（Supabase）" : "未設定（ローカル専用）"}
          </p>
          <p className="leading-relaxed">
            本アプリはオフラインファースト設計のため、ログインしなくてもすべての計測とローカル履歴保存をご利用いただけます。
          </p>
        </div>
      </div>

      <div className="pt-1">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm text-blue-600 dark:text-blue-400 hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>ホームへ戻る</span>
        </Link>
      </div>
    </div>
  );
}

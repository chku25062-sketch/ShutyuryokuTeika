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
  User,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Send,
} from "lucide-react";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";
import {
  validateAuthCredentials,
  validateEmailOnly,
  formatAuthErrorMessage,
  getAuthCallbackUrl,
} from "@/lib/auth";
import { syncPendingData } from "@/lib/sync";

type AuthMode = "signin" | "signup" | "reset";

function GoogleIcon() {
  return (
    <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.45a5.52 5.52 0 0 1-2.39 3.62v3.01h3.87c2.26-2.08 3.56-5.15 3.56-8.87Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.29v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28v-3.1H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.99-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.29 6.62l3.99 3.1c.95-2.84 3.6-4.95 6.72-4.95Z"
      />
    </svg>
  );
}

const GOOGLE_AUTH_ENABLED =
  process.env.NEXT_PUBLIC_ENABLE_GOOGLE_AUTH === "true";

export default function LoginPage() {
  const [mounted, setMounted] = useState(false);
  const [showEmailForm, setShowEmailForm] = useState(!GOOGLE_AUTH_ENABLED);
  const [mode, setMode] = useState<AuthMode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isOAuthLoading, setIsOAuthLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [canResendConfirm, setCanResendConfirm] = useState(false);
  const [currentUserEmail, setCurrentUserEmail] = useState<string | null>(null);
  const [currentProvider, setCurrentProvider] = useState<string | null>(null);
  const [configured, setConfigured] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    setMounted(true);
    setConfigured(isSupabaseConfigured());

    const supabase = getSupabaseClient();
    if (!supabase) return;

    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        const user = data.session?.user;
        setCurrentUserEmail(user?.email ?? null);
        setCurrentProvider(
          typeof user?.app_metadata?.provider === "string"
            ? user.app_metadata.provider
            : null
        );
      })
      .catch(() => {
        if (active) setCurrentUserEmail(null);
      });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (!active) return;
        const user = session?.user;
        setCurrentUserEmail(user?.email ?? null);
        setCurrentProvider(
          typeof user?.app_metadata?.provider === "string"
            ? user.app_metadata.provider
            : null
        );
      }
    );

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const handleGoogleLogin = async () => {
    setFeedback(null);
    const supabase = getSupabaseClient();
    if (!supabase) {
      setFeedback({
        type: "error",
        text: "クラウド認証が未設定です。ローカルモードのままご利用いただけます。",
      });
      return;
    }

    setIsOAuthLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: getAuthCallbackUrl(),
        },
      });
      if (error) {
        setFeedback({
          type: "error",
          text: formatAuthErrorMessage(error.message),
        });
        setIsOAuthLoading(false);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "予期しないエラー";
      setFeedback({ type: "error", text: formatAuthErrorMessage(msg) });
      setIsOAuthLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setCanResendConfirm(false);

    const supabase = getSupabaseClient();
    if (!supabase) {
      setFeedback({
        type: "error",
        text: "クラウド認証が未設定です。ローカルモードのままご利用いただけます。",
      });
      return;
    }

    // パスワード再設定メール送信
    if (mode === "reset") {
      const emailCheck = validateEmailOnly(email);
      if (!emailCheck.ok) {
        setFeedback({ type: "error", text: emailCheck.message });
        return;
      }

      setIsSubmitting(true);
      try {
        const { error } = await supabase.auth.resetPasswordForEmail(
          emailCheck.email,
          { redirectTo: getAuthCallbackUrl() }
        );
        if (error) {
          setFeedback({
            type: "error",
            text: formatAuthErrorMessage(error.message),
          });
        } else {
          setFeedback({
            type: "success",
            text: "パスワード再設定メールを送信しました。メール内のリンクから新しいパスワードを設定してください。",
          });
        }
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const validation = validateAuthCredentials({ email, password });
    if (!validation.ok) {
      setFeedback({ type: "error", text: validation.message });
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
          if (error.message.toLowerCase().includes("email not confirmed")) {
            setCanResendConfirm(true);
          }
          setFeedback({
            type: "error",
            text: formatAuthErrorMessage(error.message),
          });
        } else {
          setPassword("");
          const syncOutcome = await syncPendingData();
          setFeedback({
            type: "success",
            text: `ログインしました。${syncOutcome.message}`,
          });
        }
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: validation.data.email,
          password: validation.data.password,
          options: {
            emailRedirectTo: getAuthCallbackUrl(),
          },
        });
        if (error) {
          setFeedback({
            type: "error",
            text: formatAuthErrorMessage(error.message),
          });
        } else if (
          data.user &&
          Array.isArray(data.user.identities) &&
          data.user.identities.length === 0
        ) {
          // 既に登録済みのメールアドレスに対するサイレント成功を検知
          setFeedback({
            type: "error",
            text: "このメールアドレスはすでに登録されています。「ログイン」タブからログインしてください。",
          });
          setMode("signin");
        } else if (data.session) {
          setPassword("");
          const syncOutcome = await syncPendingData();
          setFeedback({
            type: "success",
            text: `登録とログインが完了しました。${syncOutcome.message}`,
          });
        } else {
          setPassword("");
          setCanResendConfirm(true);
          setFeedback({
            type: "success",
            text: "確認メールを送信しました。届いたリンクを開いたあと、PCまたはスマホの「ログイン」タブからログインしてください。",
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

  const handleResendConfirmation = async () => {
    const emailCheck = validateEmailOnly(email);
    if (!emailCheck.ok) {
      setFeedback({ type: "error", text: emailCheck.message });
      return;
    }
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setIsSubmitting(true);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: emailCheck.email,
        options: { emailRedirectTo: getAuthCallbackUrl() },
      });
      if (error) {
        setFeedback({
          type: "error",
          text: formatAuthErrorMessage(error.message),
        });
      } else {
        setFeedback({
          type: "success",
          text: "確認メールを再送信しました。迷惑メールフォルダもあわせてご確認ください。",
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleManualSync = async () => {
    setIsSyncing(true);
    setFeedback(null);
    try {
      const outcome = await syncPendingData();
      setFeedback({
        type: outcome.ok ? "success" : "error",
        text: outcome.message,
      });
    } finally {
      setIsSyncing(false);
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
        setCurrentProvider(null);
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
    <div className="space-y-5 max-w-md mx-auto py-2">
      <div className="space-y-0.5">
        <h1 className="text-xl font-bold flex items-center gap-2">
          <LogIn className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          <span>アカウント</span>
        </h1>
        <p className="text-xs text-gray-400">
          ログインすると複数端末で計測記録とプロフィールを同期できます
        </p>
      </div>

      {/* ログイン済みビュー */}
      {currentUserEmail ? (
        <section className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-3 p-3.5 rounded-xl bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-800">
            <CheckCircle2 className="w-5 h-5 text-green-600 dark:text-green-400 flex-shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-green-800 dark:text-green-300">
                ログイン中
                {currentProvider === "google" ? "（Googleアカウント）" : ""}
              </div>
              <div className="text-sm font-bold text-gray-900 dark:text-white truncate">
                {currentUserEmail}
              </div>
            </div>
          </div>

          {feedback && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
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
            <button
              type="button"
              onClick={handleManualSync}
              disabled={isSyncing}
              className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-bold rounded-xl transition flex items-center justify-center gap-2 text-sm"
            >
              <RefreshCw
                className={`w-4 h-4 ${isSyncing ? "animate-spin" : ""}`}
              />
              <span>{isSyncing ? "同期中..." : "今すぐデータを同期"}</span>
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <Link
                href="/profile"
                className="py-3 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 font-semibold rounded-xl transition flex items-center justify-center gap-1.5 text-xs sm:text-sm"
              >
                <User className="w-4 h-4" />
                <span>設定を開く</span>
              </Link>

              <button
                type="button"
                onClick={handleSignOut}
                disabled={isSubmitting}
                className="py-3 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 font-semibold rounded-xl transition flex items-center justify-center gap-1.5 text-xs sm:text-sm"
              >
                <LogOut className="w-4 h-4" />
                <span>{isSubmitting ? "処理中..." : "ログアウト"}</span>
              </button>
            </div>
          </div>
        </section>
      ) : (
        /* 未ログイン：Googleログイン（有効化時）＋ メールログイン */
        <section className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
          {/* 主導線：Googleアカウントで1タップログイン（外部設定完了後に有効化） */}
          {GOOGLE_AUTH_ENABLED && (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={isOAuthLoading || !configured}
                className="w-full py-3.5 px-4 bg-white hover:bg-gray-50 dark:bg-gray-900 dark:hover:bg-gray-700/70 disabled:opacity-50 text-gray-800 dark:text-gray-100 font-bold rounded-xl border border-gray-300 dark:border-gray-600 shadow-sm transition flex items-center justify-center gap-2.5 text-sm"
              >
                <GoogleIcon />
                <span>
                  {isOAuthLoading
                    ? "Google認証へ移動中..."
                    : "Googleアカウントでログイン"}
                </span>
              </button>
              <p className="text-[11px] text-center text-gray-400">
                確認メールやパスワード管理なしで、PC・スマホ共通ですぐ使えます
              </p>
            </div>
          )}

          {!configured && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
              クラウド認証設定が未接続のため、現在はローカル専用モードで動作しています。
            </div>
          )}

          {/* フィードバック（Googleログイン失敗時など） */}
          {!showEmailForm && feedback && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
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

          {/* メールアドレスでログイン・新規登録（Google有効時は折りたたみ） */}
          <div
            className={
              GOOGLE_AUTH_ENABLED
                ? "pt-2 border-t border-gray-100 dark:border-gray-700/60 space-y-4"
                : "space-y-4"
            }
          >
            {GOOGLE_AUTH_ENABLED && (
              <button
                type="button"
                onClick={() => {
                  setShowEmailForm((prev) => !prev);
                  setFeedback(null);
                }}
                aria-expanded={showEmailForm}
                className="w-full py-1.5 flex items-center justify-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 transition"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>メールアドレスでログイン・新規登録</span>
                {showEmailForm ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
            )}

            {showEmailForm && (
              <div className="space-y-4 pt-1">
                {mode !== "reset" && (
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-gray-100 dark:bg-gray-900/70">
                    <button
                      type="button"
                      onClick={() => {
                        setMode("signin");
                        setFeedback(null);
                        setCanResendConfirm(false);
                      }}
                      className={`py-2 text-xs font-bold rounded-lg transition flex items-center justify-center gap-1.5 ${
                        mode === "signin"
                          ? "bg-white dark:bg-gray-800 text-blue-600 dark:text-blue-400 shadow-sm"
                          : "text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"
                      }`}
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>ログイン</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMode("signup");
                        setFeedback(null);
                        setCanResendConfirm(false);
                      }}
                      className={`py-2 text-xs font-bold rounded-lg transition flex items-center justify-center gap-1.5 ${
                        mode === "signup"
                          ? "bg-white dark:bg-gray-800 text-blue-600 dark:text-blue-400 shadow-sm"
                          : "text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"
                      }`}
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>新規登録</span>
                    </button>
                  </div>
                )}

                <form onSubmit={handleEmailSubmit} className="space-y-3.5">
                  <div className="space-y-1">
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
                        className="w-full pl-10 pr-4 py-2.5 text-sm bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-600 focus:border-blue-500 focus:outline-none rounded-xl transition"
                      />
                    </div>
                  </div>

                  {mode !== "reset" && (
                    <div className="space-y-1">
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
                            mode === "signin"
                              ? "current-password"
                              : "new-password"
                          }
                          required
                          className="w-full pl-10 pr-11 py-2.5 text-sm bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-600 focus:border-blue-500 focus:outline-none rounded-xl transition"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={
                            showPassword
                              ? "パスワードを隠す"
                              : "パスワードを表示"
                          }
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {feedback && (
                    <div
                      className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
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

                  {canResendConfirm && (
                    <button
                      type="button"
                      onClick={handleResendConfirmation}
                      disabled={isSubmitting}
                      className="w-full py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-xs font-semibold text-gray-700 dark:text-gray-200 transition inline-flex items-center justify-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>確認メールを再送信する</span>
                    </button>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-bold rounded-xl shadow transition flex items-center justify-center gap-2 text-sm"
                  >
                    {mode === "signin"
                      ? isSubmitting
                        ? "ログイン中..."
                        : "メールでログイン"
                      : mode === "signup"
                      ? isSubmitting
                        ? "登録中..."
                        : "アカウントを作成する"
                      : isSubmitting
                      ? "送信中..."
                      : "再設定メールを送信"}
                  </button>
                </form>

                <div className="text-center">
                  {mode === "reset" ? (
                    <button
                      type="button"
                      onClick={() => {
                        setMode("signin");
                        setFeedback(null);
                      }}
                      className="text-xs text-gray-500 hover:text-blue-600 underline"
                    >
                      ログインに戻る
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setMode("reset");
                        setFeedback(null);
                        setCanResendConfirm(false);
                      }}
                      className="text-xs text-gray-400 hover:text-blue-600 underline"
                    >
                      パスワードを忘れた方はこちら
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="text-center pt-1">
            <Link
              href="/"
              className="text-xs text-gray-400 hover:text-blue-600 dark:hover:text-blue-400"
            >
              ログインせずにローカルのまま使う
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}

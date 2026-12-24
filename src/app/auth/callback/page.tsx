"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  Lock,
  Eye,
  EyeOff,
  Home,
  LogIn,
} from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";
import { formatAuthErrorMessage } from "@/lib/auth";
import { syncPendingData } from "@/lib/sync";

type CallbackStatus = "processing" | "success" | "recovery" | "error";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [status, setStatus] = useState<CallbackStatus>("processing");
  const [message, setMessage] = useState("認証情報を確認しています...");
  const [subMessage, setSubMessage] = useState<string | null>(null);

  // パスワード再設定用状態
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<string | null>(null);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setStatus("error");
      setMessage("認証バックエンドが未設定のため処理を完了できませんでした。");
      return;
    }

    let active = true;
    let redirectTimer: ReturnType<typeof setTimeout> | null = null;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

    const searchParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(
      window.location.hash.replace(/^#/, "")
    );

    const errDesc =
      searchParams.get("error_description") ??
      hashParams.get("error_description") ??
      searchParams.get("error") ??
      hashParams.get("error");

    const authType = searchParams.get("type") ?? hashParams.get("type");
    const code = searchParams.get("code");

    const completeSignedIn = async (isRecovery: boolean) => {
      if (!active) return;

      // URLから認証トークン・コードを消去して見た目をクリーンに保つ
      if (window.location.search || window.location.hash) {
        window.history.replaceState(null, "", window.location.pathname);
      }

      if (isRecovery) {
        setStatus("recovery");
        setMessage("新しいパスワードを設定してください。");
        return;
      }

      const syncOutcome = await syncPendingData();
      if (!active) return;

      setStatus("success");
      setMessage("ログインが完了しました。");
      setSubMessage(syncOutcome.message);

      redirectTimer = setTimeout(() => {
        router.replace("/");
      }, 1500);
    };

    if (errDesc) {
      setStatus("error");
      setMessage(formatAuthErrorMessage(errDesc));
      return;
    }

    const { data: listener } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (!active) return;
        if (event === "PASSWORD_RECOVERY") {
          void completeSignedIn(true);
        } else if (
          (event === "SIGNED_IN" || event === "INITIAL_SESSION") &&
          session
        ) {
          void completeSignedIn(authType === "recovery");
        }
      }
    );

    const run = async () => {
      try {
        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (!active) return;
          if (error) {
            setStatus("error");
            setMessage(formatAuthErrorMessage(error.message));
            setSubMessage(
              "メール確認自体は完了している場合があります。元の端末またはこの端末のログイン画面からログインをお試しください。"
            );
            return;
          }
          await completeSignedIn(authType === "recovery");
          return;
        }

        const { data, error } = await supabase.auth.getSession();
        if (!active) return;
        if (error) {
          setStatus("error");
          setMessage(formatAuthErrorMessage(error.message));
          return;
        }
        if (data.session) {
          await completeSignedIn(authType === "recovery");
          return;
        }

        // ハッシュトークン処理を少し待機し、取得できなければ案内へ切り替え
        fallbackTimer = setTimeout(async () => {
          if (!active) return;
          const retry = await supabase.auth.getSession();
          if (!active) return;
          if (retry.data.session) {
            await completeSignedIn(authType === "recovery");
          } else {
            setStatus("error");
            setMessage("セッションを確認できませんでした。");
            setSubMessage(
              "認証リンクの有効期限が切れているか、別端末で開かれた可能性があります。ログイン画面から再度お試しください。"
            );
          }
        }, 3500);
      } catch (err) {
        if (!active) return;
        const msg = err instanceof Error ? err.message : "予期しないエラー";
        setStatus("error");
        setMessage(formatAuthErrorMessage(msg));
      }
    };

    void run();

    return () => {
      active = false;
      listener.subscription.unsubscribe();
      if (redirectTimer) clearTimeout(redirectTimer);
      if (fallbackTimer) clearTimeout(fallbackTimer);
    };
  }, [router]);

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordFeedback(null);

    if (newPassword.length < 6) {
      setPasswordFeedback("パスワードは6文字以上で入力してください。");
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) return;

    setUpdatingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) {
        setPasswordFeedback(formatAuthErrorMessage(error.message));
      } else {
        setNewPassword("");
        setStatus("success");
        setMessage("パスワードを更新しました。");
        setSubMessage("ホーム画面へ移動します。");
        setTimeout(() => {
          router.replace("/");
        }, 1200);
      }
    } finally {
      setUpdatingPassword(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-8">
      <section className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-6 shadow-sm space-y-5 text-center">
        {status === "processing" && (
          <div className="space-y-3 py-4">
            <Loader2 className="w-8 h-8 text-blue-600 dark:text-blue-400 animate-spin mx-auto" />
            <div className="text-sm font-bold text-gray-800 dark:text-gray-100">
              {message}
            </div>
            <p className="text-xs text-gray-400">
              完了後、自動でホーム画面へ移動します。
            </p>
          </div>
        )}

        {status === "success" && (
          <div className="space-y-4 py-2">
            <CheckCircle2 className="w-10 h-10 text-green-600 dark:text-green-400 mx-auto" />
            <div className="space-y-1">
              <div className="text-base font-bold text-gray-900 dark:text-white">
                {message}
              </div>
              {subMessage && (
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {subMessage}
                </p>
              )}
            </div>
            <Link
              href="/"
              className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition inline-flex items-center justify-center gap-1.5 text-sm"
            >
              <Home className="w-4 h-4" />
              <span>ホームへ進む</span>
            </Link>
          </div>
        )}

        {status === "recovery" && (
          <form
            onSubmit={handleUpdatePassword}
            className="space-y-4 text-left"
          >
            <div className="text-center space-y-1">
              <h1 className="text-lg font-bold text-gray-900 dark:text-white">
                新しいパスワードの設定
              </h1>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {message}
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="newPassword"
                className="block text-xs font-semibold text-gray-700 dark:text-gray-300"
              >
                新しいパスワード（6文字以上）
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="newPassword"
                  type={showPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="6文字以上の新しいパスワード"
                  autoComplete="new-password"
                  required
                  className="w-full pl-10 pr-11 py-3 text-sm bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-600 focus:border-blue-500 focus:outline-none rounded-xl transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword ? "パスワードを隠す" : "パスワードを表示"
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

            {passwordFeedback && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                {passwordFeedback}
              </div>
            )}

            <button
              type="submit"
              disabled={updatingPassword}
              className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-bold rounded-xl transition text-sm"
            >
              {updatingPassword ? "更新中..." : "パスワードを更新する"}
            </button>
          </form>
        )}

        {status === "error" && (
          <div className="space-y-4 py-2">
            <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
            <div className="space-y-1.5">
              <div className="text-sm font-bold text-gray-900 dark:text-white">
                {message}
              </div>
              {subMessage && (
                <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                  {subMessage}
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Link
                href="/login"
                className="py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm"
              >
                <LogIn className="w-4 h-4" />
                <span>ログイン画面へ</span>
              </Link>
              <Link
                href="/"
                className="py-3 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 font-semibold rounded-xl transition inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm"
              >
                <Home className="w-4 h-4" />
                <span>ホームへ</span>
              </Link>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

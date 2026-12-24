import { z } from "zod";

export const AuthCredentialsSchema = z.object({
  email: z.string().trim().email("有効なメールアドレスを入力してください。"),
  password: z
    .string()
    .min(6, "パスワードは6文字以上で入力してください。")
    .max(72, "パスワードは72文字以内で入力してください。"),
});

export type AuthCredentials = z.infer<typeof AuthCredentialsSchema>;

const EmailOnlySchema = z
  .string()
  .trim()
  .email("有効なメールアドレスを入力してください。");

/**
 * 認証フォームの入力値をZodで検証する
 */
export function validateAuthCredentials(input: {
  email: string;
  password: string;
}): { ok: true; data: AuthCredentials } | { ok: false; message: string } {
  const result = AuthCredentialsSchema.safeParse(input);
  if (!result.success) {
    const firstIssue = result.error.issues[0];
    return {
      ok: false,
      message: firstIssue?.message ?? "入力内容を確認してください。",
    };
  }
  return { ok: true, data: result.data };
}

/**
 * メールアドレス単体の入力値を検証する（確認メール再送・パスワードリセット用）
 */
export function validateEmailOnly(
  email: string
): { ok: true; email: string } | { ok: false; message: string } {
  const result = EmailOnlySchema.safeParse(email);
  if (!result.success) {
    return {
      ok: false,
      message:
        result.error.issues[0]?.message ??
        "有効なメールアドレスを入力してください。",
    };
  }
  return { ok: true, email: result.data };
}

/**
 * 現在のオリジンに基づいた認証コールバックURLを返す
 */
export function getAuthCallbackUrl(): string {
  if (typeof window === "undefined") return "";
  return `${window.location.origin}/auth/callback`;
}

/**
 * Supabase Authの英語エラーメッセージを分かりやすい日本語へ変換する
 */
export function formatAuthErrorMessage(rawMessage: string): string {
  const msg = rawMessage.toLowerCase();
  if (msg.includes("invalid login credentials")) {
    return "メールアドレスまたはパスワードが正しくありません。";
  }
  if (msg.includes("email not confirmed")) {
    return "メールアドレスの確認が完了していません。受信メールのリンクを開くか、確認メールを再送信してください。";
  }
  if (msg.includes("user already registered")) {
    return "このメールアドレスはすでに登録されています。ログインをお試しください。";
  }
  if (
    msg.includes("provider is not enabled") ||
    msg.includes("unsupported provider")
  ) {
    return "Googleログインがまだ有効化されていません。Supabase管理画面でGoogle認証を有効にしてください。";
  }
  if (
    msg.includes("pkce") ||
    msg.includes("code verifier") ||
    msg.includes("both auth code and code verifier")
  ) {
    return "別の端末やブラウザから確認リンクを開いたため自動ログインできませんでした。元の端末またはこの端末からログインをお試しください。";
  }
  if (
    msg.includes("otp_expired") ||
    msg.includes("expired") ||
    msg.includes("invalid_grant") ||
    msg.includes("access_denied")
  ) {
    return "認証リンクの有効期限が切れているか、認証がキャンセルされました。もう一度お試しください。";
  }
  if (msg.includes("rate limit")) {
    return "短時間にリクエストが集中しました。しばらく時間をおいて再度お試しください。";
  }
  if (msg.includes("failed to fetch") || msg.includes("network")) {
    return "ネットワークに接続できません。オフライン状態でもローカルモードとして引き続き計測できます。";
  }
  return `認証処理でエラーが発生しました（${rawMessage}）`;
}

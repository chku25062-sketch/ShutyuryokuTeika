import { z } from "zod";

export const AuthCredentialsSchema = z.object({
  email: z.string().trim().email("有効なメールアドレスを入力してください。"),
  password: z
    .string()
    .min(6, "パスワードは6文字以上で入力してください。")
    .max(72, "パスワードは72文字以内で入力してください。"),
});

export type AuthCredentials = z.infer<typeof AuthCredentialsSchema>;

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
 * Supabase Authの英語エラーメッセージを分かりやすい日本語へ変換する
 */
export function formatAuthErrorMessage(rawMessage: string): string {
  const msg = rawMessage.toLowerCase();
  if (msg.includes("invalid login credentials")) {
    return "メールアドレスまたはパスワードが正しくありません。";
  }
  if (msg.includes("email not confirmed")) {
    return "メールアドレスの確認が完了していません。受信メールのリンクをご確認ください。";
  }
  if (msg.includes("user already registered")) {
    return "このメールアドレスはすでに登録されています。ログインをお試しください。";
  }
  if (msg.includes("rate limit")) {
    return "短時間にリクエストが集中しました。しばらく時間をおいて再度お試しください。";
  }
  if (msg.includes("failed to fetch") || msg.includes("network")) {
    return "ネットワークに接続できません。オフライン状態でもローカルモードとして引き続き計測できます。";
  }
  return `認証処理でエラーが発生しました（${rawMessage}）`;
}

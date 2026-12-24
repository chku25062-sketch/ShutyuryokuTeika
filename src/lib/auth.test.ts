import { describe, it, expect } from "vitest";
import {
  validateAuthCredentials,
  validateEmailOnly,
  formatAuthErrorMessage,
} from "./auth";

describe("認証バリデーションロジック", () => {
  it("有効なメールアドレスと6文字以上のパスワードを受け入れること", () => {
    const res = validateAuthCredentials({
      email: "  user@example.com ",
      password: "password123",
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.email).toBe("user@example.com");
    }
  });

  it("不正なメールアドレスを弾くこと", () => {
    const res = validateAuthCredentials({
      email: "invalid-email",
      password: "password123",
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.message).toContain("メールアドレス");
    }
  });

  it("6文字未満のパスワードを弾くこと", () => {
    const res = validateAuthCredentials({
      email: "user@example.com",
      password: "12345",
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.message).toContain("6文字以上");
    }
  });
});

describe("認証エラーメッセージ変換", () => {
  it("Supabaseの代表的なエラーを日本語メッセージへ変換すること", () => {
    expect(formatAuthErrorMessage("Invalid login credentials")).toContain(
      "メールアドレスまたはパスワード"
    );
    expect(formatAuthErrorMessage("Email not confirmed")).toContain(
      "確認が完了していません"
    );
    expect(formatAuthErrorMessage("User already registered")).toContain(
      "すでに登録されています"
    );
    expect(
      formatAuthErrorMessage("Unsupported provider: provider is not enabled")
    ).toContain("Googleログインがまだ有効化されていません");
    expect(formatAuthErrorMessage("Email link is invalid or has expired")).toContain(
      "有効期限"
    );
    expect(formatAuthErrorMessage("both auth code and code verifier should be non-empty")).toContain(
      "別の端末"
    );
  });

  it("メールアドレス単体バリデーションが正しく動作すること", () => {
    expect(validateEmailOnly("  test@example.com ").ok).toBe(true);
    expect(validateEmailOnly("not-an-email").ok).toBe(false);
  });
});

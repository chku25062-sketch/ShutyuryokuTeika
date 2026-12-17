# 機能仕様書：ローカルデータ保存（ストレージ仕様）

## 1. 概要・設計原則
- **完全オフライン対応**: ネットワーク状態に一切依存せず、テスト完了時に即座にクライアント側（LocalStorage）へ永続化する。
- **データ整合性と後方互換性**: 保存・読み込み時に **Zod** スキーマによるランタイムバリデーションを実施し、破損データを安全に除外する。第10回で追加した拡張フィールドはすべてオプショナル設計とし、第9回で保存済みのデータもシームレスに読み込める。
- **将来のクラウド同期への備え**: 各レコードにユニークID（UUID）とISOタイムスタンプ（`createdAt`）を持たせ、後のスライスでSupabaseと容易にマージ・同期できるようにする。

---

## 2. ストレージ仕様（LocalStorage）

### 2.1 ストレージキー
- `shutyuryoku_sessions_v1`: 測定セッションの履歴リスト（JSON配列）
- `shutyuryoku_seen_reading_v1`: 直近出題した文章読解テンプレートIDリスト（重複防止用・最大9件）
- `shutyuryoku_profile_v1`: ローカルユーザープロフィール（表示名・ユーザー分類・更新日時）
- `shutyuryoku_anonymous_id_v1`: 個人情報と紐づかない匿名クライアントUUID（将来の匿名統計用）
- `shutyuryoku_settings_v1`: ローカル動作設定（匿名統計協力オプトインフラグ `anonymousStatsOptIn`）

### 2.2 プロフィールデータスキーマ（第10〜11回実装）
```typescript
interface UserProfile {
  displayName: string;     // 1〜30文字（前後空白トリム済み）
  userCategory: "university_student" | "graduate_student" | "high_school_student" | "working_adult" | "other";
  ageGroup?: "under_19" | "20s" | "30s" | "40s" | "50s_plus" | "prefer_not_to_say";
  updatedAt: string;       // ISO 8601
}
```

### 2.3 セッションデータスキーマ定義（第10〜12回拡張版）
```typescript
interface TestSessionRecord {
  id: string;              // UUID v4
  createdAt: string;       // ISO 8601 (例: "2026-12-03T00:10:00.000Z")
  totalScore: number;      // 0〜100
  subScores: {
    memory: number;        // 0〜100
    calculation: number;   // 0〜100
    typing: number;        // 0〜100
    reading: number;       // 0〜100
  };
  contextTag: "normal" | "after_exam" | "sleep_deprived" | "after_exercise" | "after_meal" | "after_holiday";
  subjectiveEnergy?: 1 | 2 | 3 | 4 | 5; // 第12回追加：テスト開始前の5段階元気度（任意）
  userCategory?: "university_student" | "graduate_student" | "high_school_student" | "working_adult" | "other";
  ageGroup?: "under_19" | "20s" | "30s" | "40s" | "50s_plus" | "prefer_not_to_say";
  feedbackType: "high" | "medium" | "low";
  // 第10回拡張フィールド（後方互換のためオプショナル）
  testMode?: "quick" | "comprehensive";
  testVersion?: string;          // 測定ロジックバージョン（現行 "2.0"、未設定の旧記録は "1.0" 扱い）
  synced?: boolean;              // クラウド／統計同期済みフラグ（ローカル保存時 false）
  durationSec?: number;
  metrics?: {
    accuracyRate: number;        // 0〜100 (%)
    avgResponseSec: number;      // 1問あたり平均所要時間(秒)
    responseTimeSd: number;      // 回答時間の標準偏差(秒)
    responseTimeCv: number;      // パート内正規化変動係数(CV)
    stabilityLevel: "stable" | "moderate" | "unstable";
  };
}
```

---

## 3. ストレージ操作API（クライアント関数：`src/lib/storage.ts`）
- `saveSession(record: Omit<TestSessionRecord, "id" | "createdAt">): TestSessionRecord`: 新規記録の追加（`testMode` 未指定時は `"quick"`）
- `getAllSessions(): TestSessionRecord[]`: 過去全履歴の取得（Zod検証済み、新しい順にソート）
- `getLatestSession(): TestSessionRecord | null`: 最新の1件を取得
- `clearAllSessions(): void`: デバッグ・リセット用全消去
- `getSeenReadingTemplateIds(): string[]`: 直近出題した読解テンプレートID一覧の取得
- `recordSeenReadingTemplateIds(templateIds: string[]): void`: 出題した読解テンプレートIDの記録
- `getUserProfile(): UserProfile | null`: ローカルプロフィールの取得（Zod検証済み）
- `saveUserProfile(input: { displayName: string; userCategory: UserCategory }): UserProfile`: ローカルプロフィールの保存
- `clearUserProfile(): void`: ローカルプロフィールの初期化

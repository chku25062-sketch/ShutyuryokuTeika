import { z } from "zod";

// 測定ロジックバージョン（仕様変更時に統計を汚染しないための分別キー）
export const CURRENT_TEST_VERSION = "2.0";
export const LEGACY_TEST_VERSION = "1.0";

// ユーザー分類
export const UserCategorySchema = z.enum([
  "university_student",
  "graduate_student",
  "high_school_student",
  "working_adult",
  "other",
]);
export type UserCategory = z.infer<typeof UserCategorySchema>;

export const USER_CATEGORY_LABELS: Record<UserCategory, string> = {
  university_student: "大学生",
  graduate_student: "大学院生",
  high_school_student: "高校生",
  working_adult: "社会人",
  other: "その他",
};

// 年齢層
export const AgeGroupSchema = z.enum([
  "under_19",
  "20s",
  "30s",
  "40s",
  "50s_plus",
  "prefer_not_to_say",
]);
export type AgeGroup = z.infer<typeof AgeGroupSchema>;

export const AGE_GROUP_LABELS: Record<AgeGroup, string> = {
  under_19: "10代以下",
  "20s": "20代",
  "30s": "30代",
  "40s": "40代",
  "50s_plus": "50代以上",
  prefer_not_to_say: "未回答",
};

// ローカルユーザープロフィール
export const UserProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(30),
  userCategory: UserCategorySchema,
  ageGroup: AgeGroupSchema.optional(),
  updatedAt: z.string().datetime(),
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

// 計測環境タグ（過去データ後方互換のため維持）
export const ContextTagSchema = z.enum([
  "normal",
  "after_exam",
  "sleep_deprived",
  "after_exercise",
  "after_meal",
  "after_holiday",
]);
export type ContextTag = z.infer<typeof ContextTagSchema>;

// テスト開始前の主観的な元気度（5段階：1=かなり疲れている 〜 5=絶好調）
export const SubjectiveEnergySchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
]);
export type SubjectiveEnergy = z.infer<typeof SubjectiveEnergySchema>;

export const SUBJECTIVE_ENERGY_LEVELS: readonly SubjectiveEnergy[] = [
  1, 2, 3, 4, 5,
];

export const SUBJECTIVE_ENERGY_LABELS: Record<SubjectiveEnergy, string> = {
  1: "かなり疲れている",
  2: "やや疲れ気味",
  3: "ふつう",
  4: "まあまあ元気",
  5: "絶好調",
};

// 主観（元気度）vs 客観（実測スコア）のギャップ判定種別
export type SubjectiveGapType = "underestimated" | "overestimated" | "aligned";

export interface SubjectiveGapFeedback {
  type: SubjectiveGapType;
  badgeLabel: string;
  title: string;
  advice: string;
}

// ローカル動作設定（匿名統計協力オプトイン等）
export const LocalSettingsSchema = z.object({
  anonymousStatsOptIn: z.boolean().default(true),
  updatedAt: z.string().datetime(),
});
export type LocalSettings = z.infer<typeof LocalSettingsSchema>;

// テストモード（第9回クイック / 第10回4種総合 / 第13回マイ演習・標準演習）
export const TestModeSchema = z.enum(["quick", "comprehensive", "study"]);
export type TestMode = z.infer<typeof TestModeSchema>;

// 崩れ方原因タグ（ミス・フリーズ発生時に結果画面から1タップ任意記録）
export const LapseReasonSchema = z.enum([
  "careless_mistake",
  "skimming",
  "distracted",
  "sleepy",
  "knowledge_gap",
]);
export type LapseReason = z.infer<typeof LapseReasonSchema>;

export const LAPSE_REASON_LABELS: Record<LapseReason, string> = {
  careless_mistake: "単純・符号ミス",
  skimming: "読み飛ばし",
  distracted: "別のことを考えた",
  sleepy: "眠気・疲労",
  knowledge_gap: "知識・解法不足",
};

// 1問ごとの集中カーブ生ログ
export const QuestionLogSchema = z.object({
  index: z.number().int().min(1),
  responseSec: z.number().min(0).max(120),
  isCorrect: z.boolean(),
  replayCount: z.number().int().min(0).optional(), // リスニング聴き直し回数
});
export type QuestionLog = z.infer<typeof QuestionLogSchema>;

// 1演習内の集中カーブ分析サマリー
export const FadeStatusSchema = z.enum(["sustained", "slowing", "dropped"]);
export type FadeStatus = z.infer<typeof FadeStatusSchema>;

export const FocusCurveSummarySchema = z.object({
  firstHalfAvgSec: z.number().min(0),
  secondHalfAvgSec: z.number().min(0),
  firstHalfAccuracy: z.number().min(0).max(100),
  secondHalfAccuracy: z.number().min(0).max(100),
  medianSec: z.number().min(0),
  maxStreak: z.number().int().min(0),
  freezeCount: z.number().int().min(0),
  freezeIndices: z.array(z.number().int().min(1)),
  fadeStatus: FadeStatusSchema,
  fadeStartIndex: z.number().int().min(1).nullable(),
  observationComment: z.string(),
});
export type FocusCurveSummary = z.infer<typeof FocusCurveSummarySchema>;

// 演習問題（2〜6択＋任意本文パッセージ・任意英語音声読み上げ・任意解説）
export const StudyQuestionSchema = z.object({
  id: z.string().min(1),
  prompt: z.string().trim().min(1).max(600),
  passage: z.string().trim().max(2000).optional(),
  audioText: z.string().trim().max(1500).optional(),
  audioLang: z.enum(["en-US", "ja-JP"]).optional(),
  options: z.array(z.string().trim().min(1).max(200)).min(2).max(6),
  correctIndex: z.number().int().min(0).max(5),
  explanation: z.string().trim().max(600).optional(),
});
export type StudyQuestion = z.infer<typeof StudyQuestionSchema>;

export const StudyDeckSourceSchema = z.enum([
  "builtin",
  "manual",
  "ai_import",
  "ai_generated",
]);
export type StudyDeckSource = z.infer<typeof StudyDeckSourceSchema>;

export const StudyDeckSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(1).max(60),
  subject: z.string().trim().min(1).max(24),
  folderPath: z.string().trim().max(80).optional(), // 例: "情報/AWS"（未設定時は subject をルートフォルダ扱い）
  source: StudyDeckSourceSchema,
  description: z.string().trim().max(200).optional(),
  questions: z.array(StudyQuestionSchema).min(1).max(50),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type StudyDeck = z.infer<typeof StudyDeckSchema>;

// 集中の安定度レベル（変動係数CVに基づく）
export const StabilityLevelSchema = z.enum(["stable", "moderate", "unstable"]);
export type StabilityLevel = z.infer<typeof StabilityLevelSchema>;

// 4種テストの各結果
export const SubTestScoreSchema = z.object({
  memory: z.number().min(0).max(100),
  calculation: z.number().min(0).max(100),
  typing: z.number().min(0).max(100),
  reading: z.number().min(0).max(100),
});
export type SubTestScore = z.infer<typeof SubTestScoreSchema>;

export type SubTestKey = keyof SubTestScore;

// 計測詳細メトリクス
export const SessionMetricsSchema = z.object({
  accuracyRate: z.number().min(0).max(100),
  avgResponseSec: z.number().min(0),
  responseTimeSd: z.number().min(0),
  responseTimeCv: z.number().min(0),
  stabilityLevel: StabilityLevelSchema,
});
export type SessionMetrics = z.infer<typeof SessionMetricsSchema>;

// アクションフィードバック種別
export type FeedbackType = "high" | "medium" | "low";

export interface FeedbackMessage {
  type: FeedbackType;
  title: string;
  actionAdvice: string;
}

export interface StabilityFeedback {
  level: StabilityLevel;
  label: string;
  description: string;
}

export interface AbilityBalanceSummary {
  strongest: SubTestKey;
  weakest: SubTestKey;
  spread: number;
  comment: string;
}

// 測定セッション記録（第9回データとの後方互換性を維持）
export const TestSessionRecordSchema = z.object({
  id: z.string().uuid(),
  createdAt: z.string().datetime(),
  totalScore: z.number().min(0).max(100),
  subScores: SubTestScoreSchema,
  contextTag: ContextTagSchema.default("normal"),
  subjectiveEnergy: SubjectiveEnergySchema.optional(),
  userCategory: UserCategorySchema.optional(),
  ageGroup: AgeGroupSchema.optional(),
  feedbackType: z.enum(["high", "medium", "low"]),
  testMode: TestModeSchema.optional(),
  testVersion: z.string().optional(),
  synced: z.boolean().optional(),
  durationSec: z.number().min(0).optional(),
  metrics: SessionMetricsSchema.optional(),
  // 第13回拡張フィールド（後方互換のためオプショナル）
  deckId: z.string().optional(),
  deckTitle: z.string().optional(),
  questionLogs: z.array(QuestionLogSchema).optional(),
  focusCurve: FocusCurveSummarySchema.optional(),
  lapseReason: LapseReasonSchema.optional(),
});
export type TestSessionRecord = z.infer<typeof TestSessionRecordSchema>;

// --- 4種総合テスト用 問題・結果型定義 ---

export interface VocabPair {
  id: string;
  word: string;
  partOfSpeech: string;
  meaning: string;
}

export interface MemoryQuestion {
  id: string;
  pairs: VocabPair[]; // 記憶フェーズで表示する3組の英単語ペア
  targetWord: string; // 出題される英単語
  targetPartOfSpeech: string;
  correctMeaning: string;
  options: string[]; // 4択（同時提示ペアの取り違えトラップ含む）
  correctIndex: number;
  displayDurationMs: number;
}

export type CalculationKind = "arithmetic" | "derivative" | "integral";

export interface CalculationQuestion {
  id: string;
  kind: CalculationKind;
  prompt: string; // 設問文（例：次の計算をせよ / 微分係数 f'(2) を求めよ / 定積分を求めよ）
  expression: string; // 表示数式
  answer: number;
  options: number[];
}

export interface TypingWordItem {
  word: string;
  meaning: string;
}

export interface TypingQuestion {
  id: string;
  words: TypingWordItem[];
  text: string; // スペース区切りの小文字英単語列
  charCount: number;
}

export interface ReadingQuestion {
  id: string;
  templateId: string;
  category: string; // 例：認知科学、学習論、情報社会
  title: string;
  paragraphs: string[]; // 2〜3段落の本格エッセイ本文
  question: string;
  options: string[];
  correctIndex: number;
}

export interface PartResult {
  part: SubTestKey;
  score: number;
  accuracyRate: number; // 0〜100
  responseTimesSec: number[];
  totalQuestions: number;
  correctUnits: number;
}

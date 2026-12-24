import { describe, it, expect } from "vitest";
import { buildAiDeckPrompt, parseAiDeckInput } from "./importer";
import {
  buildBuiltinDeck,
  BUILTIN_MATH_DECK_ID,
  BUILTIN_ENGLISH_DECK_ID,
} from "./builtinDecks";

describe("AI問題取り込みインポーター ＆ 標準パック生成", () => {
  it("プロンプト生成が科目・テーマ・問題数・英語音声指示を含めること", () => {
    const prompt = buildAiDeckPrompt({
      subject: "英語",
      topic: "大学講義リスニング",
      notes: "会議の予定変更に関する内容",
      questionCount: 8,
      includeAudio: true,
    });
    expect(prompt).toContain("英語");
    expect(prompt).toContain("大学講義リスニング");
    expect(prompt).toContain("8 問");
    expect(prompt).toContain("audioText");
  });

  it("前後の挨拶文とMarkdownコードブロックが混ざったAI出力を正常にパースできること", () => {
    const aiReply = `はい、線形代数の演習問題を作成しました！

\`\`\`json
{
  "title": "線形代数 基礎確認",
  "subject": "数学",
  "description": "行列の基本演算を確認",
  "questions": [
    {
      "prompt": "2×2単位行列の行列式はいくつか？",
      "options": ["0", "1", "2", "-1"],
      "correctIndex": 1,
      "explanation": "単位行列の行列式は常に1です。"
    }
  ]
}
\`\`\`

ぜひ演習にお役立てください。`;

    const res = parseAiDeckInput(aiReply);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.draft.title).toBe("線形代数 基礎確認");
      expect(res.draft.subject).toBe("数学");
      expect(res.draft.questions).toHaveLength(1);
      expect(res.draft.questions[0].correctIndex).toBe(1);
    }
  });

  it("配列のみのJSON出力も受け入れること", () => {
    const raw = JSON.stringify([
      {
        prompt: "HTTPステータス404の意味は？",
        options: ["成功", "未検出", "サーバーエラー", "リダイレクト"],
        correctIndex: 1,
      },
    ]);
    const res = parseAiDeckInput(raw, { title: "Web基礎", subject: "情報" });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.draft.title).toBe("Web基礎");
      expect(res.draft.subject).toBe("情報");
      expect(res.draft.questions).toHaveLength(1);
    }
  });

  it("correctIndexが選択肢数を超えている場合は分かりやすいエラーを返すこと", () => {
    const bad = JSON.stringify({
      title: "不正パック",
      subject: "数学",
      questions: [
        {
          prompt: "1+1=?",
          options: ["1", "2"],
          correctIndex: 3,
        },
      ],
    });
    const res = parseAiDeckInput(bad);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.message).toContain("問1");
    }
  });

  it("標準パック（連続基礎計算12問・英語リスニング6問）が正常に構築されること", () => {
    const mathDeck = buildBuiltinDeck(BUILTIN_MATH_DECK_ID);
    expect(mathDeck).not.toBeNull();
    expect(mathDeck?.questions).toHaveLength(12);
    for (const q of mathDeck?.questions ?? []) {
      expect(q.options).toHaveLength(4);
      expect(q.correctIndex).toBeGreaterThanOrEqual(0);
      expect(q.correctIndex).toBeLessThan(4);
    }

    const engDeck = buildBuiltinDeck(BUILTIN_ENGLISH_DECK_ID, ["en-p01", "en-p02"]);
    expect(engDeck).not.toBeNull();
    expect(engDeck?.questions).toHaveLength(6);
    expect(engDeck?.questions[0].audioText).toBeTruthy();
  });

  it("JSONではない通常のAIテキスト問題集（問題・A〜D・正解・解説）を自動パースできること", () => {
    const plainText = `
問題1: AWSの責任共有モデルで顧客側の責任範囲に含まれるものはどれですか？
A. ゲストOSのパッチ適用とファイアウォール設定
B. ハイパーバイザー層の更新と管理
C. 基盤となるネットワークハードウェアの交換
D. データセンターの物理的なセキュリティ
正解: A
解説: ゲストOSやファイアウォール設定は顧客側の責任範囲です。

問題2: S3の主な用途はどれですか？
A. リレーショナルデータベース
B. オブジェクトストレージ
C. 仮想サーバー実行
D. DNS名前解決
正解: B
解説: Amazon S3はオブジェクトストレージサービスです。
`;
    const res = parseAiDeckInput(plainText, { title: "AWS基礎", subject: "情報" });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.draft.questions).toHaveLength(2);
      expect(res.draft.questions[0].correctIndex).toBe(0);
      expect(res.draft.questions[0].explanation).toContain("ゲストOS");
      expect(res.draft.questions[1].correctIndex).toBe(1);
    }
  });

  it("ChatGPTクイズカード画面からそのままコピーしたテキスト（Correct answer / Your answer付き）を取り込めること", () => {
    const quizCardCopy = `
問題 1/10
AWSの責任共有モデルにおいて、AWS側ではなく「顧客側」の責任範囲に含まれるものはどれですか？
ゲストOSのパッチ適用とファイアウォール設定 Correct answer
ハイパーバイザー層の更新と管理 Your answer
C 基盤となるネットワークハードウェアの交換
D データセンターの物理的なセキュリティ
不正解です。 仮想化レイヤー（ハイパーバイザー）の保守や更新は、AWSが管理するインフラストラクチャの一部です。
次へ
`;
    const res = parseAiDeckInput(quizCardCopy, { title: "AWSクイズ", subject: "情報" });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.draft.questions).toHaveLength(1);
      expect(res.draft.questions[0].options).toEqual([
        "ゲストOSのパッチ適用とファイアウォール設定",
        "ハイパーバイザー層の更新と管理",
        "基盤となるネットワークハードウェアの交換",
        "データセンターの物理的なセキュリティ",
      ]);
      expect(res.draft.questions[0].correctIndex).toBe(0);
      expect(res.draft.questions[0].explanation).toContain("仮想化レイヤー");
    }
  });

  it("末尾に解答一覧がまとまっているテキスト問題集も取り込めること", () => {
    const endKeyText = `
Q1. 2の10乗はいくつか？
A. 512
B. 1024
C. 2048
D. 256

Q2. TCPとUDPのうちコネクションレス型はどれか？
A. TCP
B. UDP
C. HTTP
D. SSH

解答一覧
1. B
2. B
`;
    const res = parseAiDeckInput(endKeyText);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.draft.questions).toHaveLength(2);
      expect(res.draft.questions[0].correctIndex).toBe(1);
      expect(res.draft.questions[1].correctIndex).toBe(1);
    }
  });

  it("単に「JSON形式で出力して」と依頼した自由キー形式（question + correctAnswer・選択肢省略）でも4択を自動補完して取り込めること", () => {
    const freeFormJson = JSON.stringify({
      title: "AWS Academy Cloud Foundations 基礎問題集",
      number_of_questions: 4,
      questions: [
        {
          questionNumber: 1,
          question: "顧客側の責任範囲に含まれるものはどれですか？",
          correctAnswer: "ゲストOSのパッチ適用とファイアウォール設定",
          category: "セキュリティとコンプライアンス",
        },
        {
          questionNumber: 2,
          question: "長期アーカイブデータを最も低コストで保存するS3クラスは？",
          correctAnswer: "S3 Glacier Flexible Retrieval",
          category: "ストレージ",
        },
        {
          questionNumber: 3,
          question: "イベント駆動のサーバーレスコンピューティングサービスは？",
          correctAnswer: "AWS Lambda",
          category: "サーバーレス",
        },
        {
          questionNumber: 4,
          question: "フルマネージドNoSQLデータベースは？",
          correctAnswer: "Amazon DynamoDB",
          category: "データベース",
        },
      ],
    });

    const res = parseAiDeckInput(freeFormJson);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.draft.title).toBe("AWS Academy Cloud Foundations 基礎問題集");
      expect(res.draft.questions).toHaveLength(4);
      expect(res.draft.autoSynthesizedOptions).toBe(true);
      for (const q of res.draft.questions) {
        expect(q.options).toHaveLength(4);
        expect(q.correctIndex).toBe(0);
      }
      expect(res.draft.questions[0].options[0]).toBe(
        "ゲストOSのパッチ適用とファイアウォール設定"
      );
      expect(res.draft.questions[0].explanation).toContain("セキュリティ");
    }
  });

  it("answerOptions（{ text, isCorrect, rationale }）形式と5択問題の両方を正確に取り込めること", () => {
    const answerOptionsJson = JSON.stringify({
      title: "AWS Academy Cloud Foundations 基礎問題集",
      questions: [
        {
          questionNumber: 1,
          question: "顧客側の責任範囲に含まれるものはどれですか？",
          category: "セキュリティ",
          answerOptions: [
            {
              text: "データセンターの物理的な警備",
              isCorrect: false,
              rationale: "AWSの責任範囲です。",
            },
            {
              text: "ゲストOSのパッチ適用とファイアウォール設定",
              isCorrect: true,
              rationale: "EC2上のOS管理やSGは顧客の責任範囲です。",
            },
            {
              text: "ハイパーバイザー層の更新",
              isCorrect: false,
              rationale: "AWS側が行います。",
            },
            {
              text: "物理サーバーの交換",
              isCorrect: false,
              rationale: "AWSの責任です。",
            },
            {
              text: "データセンターの電源管理",
              isCorrect: false,
              rationale: "AWSの責任です。",
            },
          ],
        },
      ],
    });

    const res = parseAiDeckInput(answerOptionsJson);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.draft.questions).toHaveLength(1);
      expect(res.draft.questions[0].options).toHaveLength(5);
      expect(res.draft.questions[0].correctIndex).toBe(1);
      expect(res.draft.questions[0].explanation).toContain("EC2上のOS管理");
      expect(res.draft.autoSynthesizedOptions).toBe(false);
    }
  });
});

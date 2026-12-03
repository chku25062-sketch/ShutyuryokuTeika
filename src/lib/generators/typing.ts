import { TypingQuestion, TypingWordItem } from "@/types";

export interface TypingGeneratorOptions {
  count: number;
  wordsPerQuestion?: number;
}

/**
 * 予測変換が効きにくく学習効果も高い英単語プール（6〜10文字中心で難易度均質化）
 */
const TYPING_WORD_POOL: readonly TypingWordItem[] = [
  { word: "focus", meaning: "集中" },
  { word: "memory", meaning: "記憶" },
  { word: "logic", meaning: "論理" },
  { word: "metric", meaning: "指標" },
  { word: "review", meaning: "復習" },
  { word: "output", meaning: "出力" },
  { word: "signal", meaning: "信号" },
  { word: "stable", meaning: "安定" },
  { word: "method", meaning: "手法" },
  { word: "factor", meaning: "要因" },
  { word: "verify", meaning: "検証" },
  { word: "deploy", meaning: "配備" },
  { word: "schema", meaning: "構造" },
  { word: "branch", meaning: "分岐" },
  { word: "sample", meaning: "標本" },
  { word: "steady", meaning: "堅実" },
  { word: "margin", meaning: "余白" },
  { word: "update", meaning: "更新" },
  { word: "filter", meaning: "選別" },
  { word: "target", meaning: "目標" },
  { word: "budget", meaning: "予算" },
  { word: "impact", meaning: "影響" },
  { word: "theory", meaning: "理論" },
  { word: "rhythm", meaning: "調子" },
  { word: "vector", meaning: "方向" },
  { word: "module", meaning: "部品" },
  { word: "domain", meaning: "領域" },
  { word: "client", meaning: "端末" },
  { word: "buffer", meaning: "緩衝" },
  { word: "syntax", meaning: "構文" },
];

function shuffle<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * 案A：英単語スペル連続入力用の問題を動的生成する
 * 意味の関連がない3語をスペース区切りで組み合わせることで、
 * フレーズ予測変換の成立を防ぎつつ、英単語スペル定着と純粋な入力精度を測定する
 */
export function generateTypingQuestions(
  options: TypingGeneratorOptions = { count: 2, wordsPerQuestion: 3 }
): TypingQuestion[] {
  const { count, wordsPerQuestion = 3 } = options;
  const pool = shuffle(TYPING_WORD_POOL);
  const questions: TypingQuestion[] = [];
  let cursor = 0;

  for (let i = 0; i < count; i++) {
    const words: TypingWordItem[] = [];
    for (let w = 0; w < wordsPerQuestion; w++) {
      words.push(pool[cursor % pool.length]);
      cursor++;
    }
    const text = words.map((item) => item.word).join(" ");
    questions.push({
      id: `type-${i + 1}-${words.map((w) => w.word).join("-")}`,
      words,
      text,
      charCount: text.length,
    });
  }

  return questions;
}

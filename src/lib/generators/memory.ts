import { MemoryQuestion, VocabPair } from "@/types";

export interface MemoryGeneratorOptions {
  count: number;
  pairsPerQuestion?: number;
  displayDurationMs?: number;
}

/**
 * 大学教養・TOEIC・IT分野の実用英単語プール
 */
export const VOCAB_POOL: readonly VocabPair[] = [
  { id: "v01", word: "mitigate", partOfSpeech: "動", meaning: "緩和する・軽減する" },
  { id: "v02", word: "allocate", partOfSpeech: "動", meaning: "割り当てる・配分する" },
  { id: "v03", word: "feasible", partOfSpeech: "形", meaning: "実現可能な" },
  { id: "v04", word: "coherent", partOfSpeech: "形", meaning: "首尾一貫した" },
  { id: "v05", word: "redundant", partOfSpeech: "形", meaning: "冗長な・余分な" },
  { id: "v06", word: "empirical", partOfSpeech: "形", meaning: "実証的な・経験に基づく" },
  { id: "v07", word: "scrutinize", partOfSpeech: "動", meaning: "精査する・綿密に調べる" },
  { id: "v08", word: "ambiguous", partOfSpeech: "形", meaning: "曖昧な・多義的な" },
  { id: "v09", word: "resilient", partOfSpeech: "形", meaning: "回復力のある・しなやかな" },
  { id: "v10", word: "substantiate", partOfSpeech: "動", meaning: "実証する・裏付ける" },
  { id: "v11", word: "discrepancy", partOfSpeech: "名", meaning: "食い違い・不一致" },
  { id: "v12", word: "ubiquitous", partOfSpeech: "形", meaning: "いたる所に存在する" },
  { id: "v13", word: "prudent", partOfSpeech: "形", meaning: "慎重な・思慮深い" },
  { id: "v14", word: "correlate", partOfSpeech: "動", meaning: "相互に関連する" },
  { id: "v15", word: "arbitrary", partOfSpeech: "形", meaning: "恣意的な・任意の" },
  { id: "v16", word: "proficient", partOfSpeech: "形", meaning: "熟達した・堪能な" },
  { id: "v17", word: "plausible", partOfSpeech: "形", meaning: "もっともらしい・妥当な" },
  { id: "v18", word: "consolidate", partOfSpeech: "動", meaning: "統合する・強化する" },
  { id: "v19", word: "divergent", partOfSpeech: "形", meaning: "分岐する・相違する" },
  { id: "v20", word: "volatile", partOfSpeech: "形", meaning: "変動しやすい・不安定な" },
  { id: "v21", word: "concise", partOfSpeech: "形", meaning: "簡潔な" },
  { id: "v22", word: "implicit", partOfSpeech: "形", meaning: "暗黙の・暗に含まれた" },
  { id: "v23", word: "explicit", partOfSpeech: "形", meaning: "明確な・明示的な" },
  { id: "v24", word: "hypothesis", partOfSpeech: "名", meaning: "仮説" },
  { id: "v25", word: "threshold", partOfSpeech: "名", meaning: "しきい値・境界点" },
  { id: "v26", word: "constraint", partOfSpeech: "名", meaning: "制約・制限" },
  { id: "v27", word: "leverage", partOfSpeech: "動", meaning: "最大限に活用する" },
  { id: "v28", word: "benchmark", partOfSpeech: "名", meaning: "比較基準・指標" },
  { id: "v29", word: "latency", partOfSpeech: "名", meaning: "遅延時間・待ち時間" },
  { id: "v30", word: "heuristic", partOfSpeech: "形", meaning: "経験則に基づく" },
  { id: "v31", word: "anomaly", partOfSpeech: "名", meaning: "異常・例外現象" },
  { id: "v32", word: "paradigm", partOfSpeech: "名", meaning: "規範・枠組み" },
  { id: "v33", word: "synthesise", partOfSpeech: "動", meaning: "統合する・合成する" },
  { id: "v34", word: "inference", partOfSpeech: "名", meaning: "推論・推測" },
  { id: "v35", word: "rigorous", partOfSpeech: "形", meaning: "厳密な・厳格な" },
  { id: "v36", word: "tentative", partOfSpeech: "形", meaning: "暫定的な・仮の" },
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
 * 短期暗記テスト用の英単語ペア問題を動的生成する（セッション内重複排除）
 * 誤答選択肢には同時に表示した別単語の訳を含め、ワーキングメモリの混濁を正確に検出する
 */
export function generateMemoryQuestions(
  options: MemoryGeneratorOptions = { count: 2 }
): MemoryQuestion[] {
  const {
    count,
    pairsPerQuestion = 3,
    displayDurationMs = 5000,
  } = options;

  const shuffledPool = shuffle(VOCAB_POOL);
  const questions: MemoryQuestion[] = [];
  let cursor = 0;

  for (let i = 0; i < count; i++) {
    // 各問題で3組の重複しない英単語ペアを取得
    const pairs: VocabPair[] = [];
    for (let p = 0; p < pairsPerQuestion; p++) {
      pairs.push(shuffledPool[cursor % shuffledPool.length]);
      cursor++;
    }

    // 出題対象をランダムに1組選択
    const targetIdx = Math.floor(Math.random() * pairs.length);
    const target = pairs[targetIdx];

    // 誤答：同時表示した他の2組の訳（取り違えトラップ）＋ プール内の未表示単語から1つ
    const usedIds = new Set(pairs.map((p) => p.id));
    const distractorCandidates = shuffledPool.filter((v) => !usedIds.has(v.id));
    const extraDistractor =
      distractorCandidates[i % distractorCandidates.length] ?? shuffledPool[0];

    const rawOptions = [
      target.meaning,
      ...pairs.filter((p) => p.id !== target.id).map((p) => p.meaning),
      extraDistractor.meaning,
    ];

    const uniqueOptions = Array.from(new Set(rawOptions)).slice(0, 4);
    const shuffledOptions = shuffle(uniqueOptions);
    const correctIndex = shuffledOptions.indexOf(target.meaning);

    questions.push({
      id: `mem-${i + 1}-${target.id}`,
      pairs,
      targetWord: target.word,
      targetPartOfSpeech: target.partOfSpeech,
      correctMeaning: target.meaning,
      options: shuffledOptions,
      correctIndex,
      displayDurationMs,
    });
  }

  return questions;
}

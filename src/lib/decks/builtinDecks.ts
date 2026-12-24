import { StudyDeck, StudyQuestion } from "@/types";

export const BUILTIN_MATH_DECK_ID = "builtin-math-sustain";
export const BUILTIN_ENGLISH_DECK_ID = "builtin-english-listen";

export interface BuiltinDeckMeta {
  id: string;
  title: string;
  subject: string;
  description: string;
  questionCount: number;
  supportsAudio: boolean;
}

export const BUILTIN_DECK_METAS: readonly BuiltinDeckMeta[] = [
  {
    id: BUILTIN_MATH_DECK_ID,
    title: "連続・基礎計算（ケアレスミス観察）",
    subject: "数学",
    description:
      "普段なら解ける簡単な計算を連続12問。符号ミスや後半のペース低下を観察します。",
    questionCount: 12,
    supportsAudio: false,
  },
  {
    id: BUILTIN_ENGLISH_DECK_ID,
    title: "英語リーディング＆リスニング",
    subject: "英語",
    description:
      "短い英語パッセージを音声または文章で追い、内容が頭に入っているかを観察します。",
    questionCount: 6,
    supportsAudio: true,
  },
];

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * ケアレスミスを再現する誤答（符号逆転・±1・±10・演算順序ミス）を含む4択を生成する
 */
function buildMathOptions(answer: number, trapCandidates: number[]): {
  options: string[];
  correctIndex: number;
} {
  const wrongSet = new Set<number>();
  for (const cand of trapCandidates) {
    if (cand !== answer && Number.isFinite(cand)) {
      wrongSet.add(cand);
    }
    if (wrongSet.size >= 3) break;
  }

  const fallbackOffsets = [1, -1, 10, -10, 2, -2, 3, -3, 11, -11];
  for (const off of shuffle(fallbackOffsets)) {
    if (wrongSet.size >= 3) break;
    const v = answer + off;
    if (v !== answer) wrongSet.add(v);
  }

  const combined = shuffle([answer, ...Array.from(wrongSet).slice(0, 3)]);
  const correctIndex = combined.indexOf(answer);
  return {
    options: combined.map((n) => String(n)),
    correctIndex,
  };
}

/**
 * ケアレスミス観察用の基礎計算問題（12問）を毎回動的に生成する
 */
export function generateMathSustainQuestions(count = 12): StudyQuestion[] {
  const questions: StudyQuestion[] = [];

  for (let i = 0; i < count; i++) {
    const pattern = i % 4;
    let expression = "";
    let answer = 0;
    let explanation = "";
    let traps: number[] = [];

    if (pattern === 0) {
      // 符号付き2桁の引き算（例: 34 - 58 = -24）
      const a = randInt(16, 68);
      const b = randInt(24, 89);
      const safeB = a === b ? b + 7 : b;
      answer = a - safeB;
      expression = `${a} - ${safeB}`;
      explanation = `${a} - ${safeB} = ${answer}（符号の向きと繰り下がりに注意）`;
      traps = [-answer, answer + 10, answer - 10, answer + 1];
    } else if (pattern === 1) {
      // 負の数を含む加減（例: -17 + 42 - 9）
      const a = randInt(12, 39);
      const b = randInt(25, 64);
      const c = randInt(6, 19);
      answer = -a + b - c;
      expression = `-${a} + ${b} - ${c}`;
      explanation = `-${a} + ${b} = ${-a + b}、そこから ${c} を引いて ${answer}`;
      traps = [a + b - c, -a + b + c, answer + 10, answer - 2];
    } else if (pattern === 2) {
      // 乗算＋加減（例: 8 × 7 - 29）
      const a = randInt(4, 9);
      const b = randInt(4, 9);
      const c = randInt(12, 38);
      const isAdd = Math.random() > 0.5;
      answer = isAdd ? a * b + c : a * b - c;
      expression = isAdd ? `${a} × ${b} + ${c}` : `${a} × ${b} - ${c}`;
      explanation = `先に ${a} × ${b} = ${a * b} を計算し、${isAdd ? `+ ${c}` : `- ${c}`} = ${answer}`;
      traps = [
        isAdd ? a * (b + 1) + c : a * (b - 1) - c,
        isAdd ? a * b - c : a * b + c,
        answer + 10,
        answer - 1,
      ];
    } else {
      // カッコ付き計算（例: (15 - 8) × 6）
      const a = randInt(11, 24);
      const b = randInt(3, 9);
      const c = randInt(3, 8);
      const isSub = Math.random() > 0.35;
      const inside = isSub ? a - b : a + b;
      answer = inside * c;
      expression = isSub ? `(${a} - ${b}) × ${c}` : `(${a} + ${b}) × ${c}`;
      explanation = `カッコ内は ${inside}、それに ${c} を掛けて ${answer}`;
      traps = [
        isSub ? a - b * c : a + b * c,
        (inside + 1) * c,
        (inside - 1) * c,
        answer + 10,
      ];
    }

    const { options, correctIndex } = buildMathOptions(answer, traps);
    questions.push({
      id: `math-${i + 1}-${Math.random().toString(36).slice(2, 6)}`,
      prompt: `${expression} = ?`,
      options,
      correctIndex,
      explanation,
    });
  }

  return questions;
}

const ENGLISH_PASSAGE_POOL: readonly StudyQuestion[] = [
  {
    id: "en-p01",
    passage:
      "The university library will extend its opening hours during final exam week. From Monday through Friday, the main reading room will stay open until 11 p.m. instead of 8 p.m. However, the group study rooms on the third floor still require an online reservation at least two hours in advance.",
    audioText:
      "The university library will extend its opening hours during final exam week. From Monday through Friday, the main reading room will stay open until 11 p.m. instead of 8 p.m. However, the group study rooms on the third floor still require an online reservation at least two hours in advance.",
    audioLang: "en-US",
    prompt: "What is required to use the group study rooms on the third floor?",
    options: [
      "An online reservation at least two hours ahead",
      "A student ID check after 11 p.m.",
      "A signature from a professor",
      "No reservation during exam week",
    ],
    correctIndex: 0,
    explanation:
      "最後の文で「3階のグループ学習室は少なくとも2時間前までのオンライン予約が引き続き必要（require an online reservation at least two hours in advance）」と述べられています。",
  },
  {
    id: "en-p02",
    passage:
      "Maya usually takes the 7:40 express train to campus, which gets her to the station in twenty minutes. This morning, because of heavy rain, express services were suspended and she had to take a local train instead. Even though she left home ten minutes earlier than usual, she arrived five minutes after her first lecture had started.",
    audioText:
      "Maya usually takes the 7:40 express train to campus, which gets her to the station in twenty minutes. This morning, because of heavy rain, express services were suspended and she had to take a local train instead. Even though she left home ten minutes earlier than usual, she arrived five minutes after her first lecture had started.",
    audioLang: "en-US",
    prompt: "Why was Maya late for her first lecture?",
    options: [
      "Express trains were suspended due to heavy rain",
      "She overslept and left home ten minutes late",
      "She missed the local train at the station",
      "The lecture started ten minutes earlier than usual",
    ],
    correctIndex: 0,
    explanation:
      "普段より10分早く家を出たものの、大雨で急行が運休（express services were suspended）し各駅停車に乗ったため5分遅刻しました。",
  },
  {
    id: "en-p03",
    passage:
      "A small study compared two groups of students reviewing lecture notes. One group simply reread their notes twice, while the other group closed their notebooks and wrote down everything they could remember before checking mistakes. One week later, the recall group remembered nearly twice as many key concepts.",
    audioText:
      "A small study compared two groups of students reviewing lecture notes. One group simply reread their notes twice, while the other group closed their notebooks and wrote down everything they could remember before checking mistakes. One week later, the recall group remembered nearly twice as many key concepts.",
    audioLang: "en-US",
    prompt: "What did the better-performing group do first when reviewing?",
    options: [
      "Closed their notebooks and wrote down what they remembered",
      "Reread their lecture notes twice aloud",
      "Highlighted key concepts in different colors",
      "Reviewed their notes immediately after one week",
    ],
    correctIndex: 0,
    explanation:
      "記憶定着が約2倍高かったグループ（the recall group）は、ノートを閉じて思い出せる内容を書き出してから間違いを確認しました。",
  },
  {
    id: "en-p04",
    passage:
      "Attention passengers on Flight 204 to Sapporo. Boarding has been moved from Gate 12 to Gate 18 in the south wing. Because the new gate is about a seven-minute walk from here, we kindly ask all passengers to proceed there right away. Departure remains scheduled for 3:15 p.m.",
    audioText:
      "Attention passengers on Flight 204 to Sapporo. Boarding has been moved from Gate 12 to Gate 18 in the south wing. Because the new gate is about a seven-minute walk from here, we kindly ask all passengers to proceed there right away. Departure remains scheduled for 3:15 p.m.",
    audioLang: "en-US",
    prompt: "What changed about Flight 204?",
    options: [
      "The boarding gate changed from 12 to 18",
      "The departure time was delayed until 3:15 p.m.",
      "The destination was changed to the south wing",
      "Boarding was delayed by seven minutes",
    ],
    correctIndex: 0,
    explanation:
      "出発時刻は午後3時15分のまま（remains scheduled）で、搭乗口のみ12番から18番へ変更（moved from Gate 12 to Gate 18）されました。",
  },
  {
    id: "en-p05",
    passage:
      "When Ken started learning Python, he tried to watch three hours of tutorial videos every night. After a week, he noticed he could barely write a ten-line program without looking at the screen. Switching to twenty-minute sessions where he built tiny scripts himself improved his confidence much faster.",
    audioText:
      "When Ken started learning Python, he tried to watch three hours of tutorial videos every night. After a week, he noticed he could barely write a ten-line program without looking at the screen. Switching to twenty-minute sessions where he built tiny scripts himself improved his confidence much faster.",
    audioLang: "en-US",
    prompt: "What helped Ken gain confidence more quickly?",
    options: [
      "Short twenty-minute sessions building small scripts himself",
      "Watching three hours of videos every night",
      "Memorizing ten-line programs from the screen",
      "Taking a one-week break from Python",
    ],
    correctIndex: 0,
    explanation:
      "毎晩3時間の動画視聴から、自分で小さなスクリプトを書く20分セッションへ切り替えたことで自信が早くつきました。",
  },
  {
    id: "en-p06",
    passage:
      "Our neighborhood bakery used to throw away dozens of loaves every evening. Last month, the owner introduced a mobile app that lists unsold bread at half price after 6 p.m. Now almost every loaf is picked up before closing time, and several new regular customers visit in the morning as well.",
    audioText:
      "Our neighborhood bakery used to throw away dozens of loaves every evening. Last month, the owner introduced a mobile app that lists unsold bread at half price after 6 p.m. Now almost every loaf is picked up before closing time, and several new regular customers visit in the morning as well.",
    audioLang: "en-US",
    prompt: "What unexpected benefit did the bakery gain from the app?",
    options: [
      "New regular customers started visiting in the morning too",
      "The bakery was able to close earlier than 6 p.m.",
      "Bread prices doubled during evening hours",
      "Customers began ordering loaves a month in advance",
    ],
    correctIndex: 0,
    explanation:
      "廃棄削減だけでなく、新しい常連客が朝にも来店するようになった（several new regular customers visit in the morning as well）と述べられています。",
  },
  {
    id: "en-p07",
    passage:
      "Before starting a difficult report, many people keep their smartphone face up beside the keyboard just in case an urgent message arrives. Researchers found that even when the phone stays silent, its mere presence on the desk reduces available mental focus. Placing it in another room or inside a bag noticeably improves sustained attention.",
    audioText:
      "Before starting a difficult report, many people keep their smartphone face up beside the keyboard just in case an urgent message arrives. Researchers found that even when the phone stays silent, its mere presence on the desk reduces available mental focus. Placing it in another room or inside a bag noticeably improves sustained attention.",
    audioLang: "en-US",
    prompt: "According to the passage, what reduces mental focus?",
    options: [
      "Simply having a silent smartphone visible on the desk",
      "Writing a difficult report without a keyboard",
      "Turning off notifications before starting work",
      "Putting the smartphone inside a bag",
    ],
    correctIndex: 0,
    explanation:
      "通知が鳴っていなくても、机の上にスマホがあること自体（its mere presence on the desk）が集中リソースを奪うと説明されています。",
  },
  {
    id: "en-p08",
    passage:
      "The robotics club will hold its annual demonstration in the auditorium on Saturday afternoon. Although the showcase opens to visitors at 1 p.m., team members must arrive by 10:30 a.m. to test the sensors under the stage lighting. Lunch boxes will be provided for all participating members.",
    audioText:
      "The robotics club will hold its annual demonstration in the auditorium on Saturday afternoon. Although the showcase opens to visitors at 1 p.m., team members must arrive by 10:30 a.m. to test the sensors under the stage lighting. Lunch boxes will be provided for all participating members.",
    audioLang: "en-US",
    prompt: "Why do club members need to arrive by 10:30 a.m.?",
    options: [
      "To test the sensors under the stage lighting",
      "To welcome visitors entering the auditorium",
      "To prepare lunch boxes for the guests",
      "To move the demonstration to another room",
    ],
    correctIndex: 0,
    explanation:
      "開場は午後1時ですが、部員はステージ照明下でセンサーをテストするため午前10時半までに集合する必要があります。",
  },
  {
    id: "en-p09",
    passage:
      "Walking outdoors for just fifteen minutes without checking messages can refresh a tired mind more effectively than scrolling social media for the same amount of time. While scrolling feels relaxing at first, constant rapid updates keep the brain processing new signals instead of actually resting.",
    audioText:
      "Walking outdoors for just fifteen minutes without checking messages can refresh a tired mind more effectively than scrolling social media for the same amount of time. While scrolling feels relaxing at first, constant rapid updates keep the brain processing new signals instead of actually resting.",
    audioLang: "en-US",
    prompt: "Why does scrolling social media fail to truly rest the brain?",
    options: [
      "Rapid updates force the brain to keep processing new signals",
      "It always takes longer than fifteen minutes",
      "It requires walking outdoors at the same time",
      "People rarely receive messages during short breaks",
    ],
    correctIndex: 0,
    explanation:
      "SNSの絶え間ない更新（constant rapid updates）が脳に新しい信号を処理させ続けるため、実際には休まらないと述べられています。",
  },
  {
    id: "en-p10",
    passage:
      "During our lab meeting, Professor Sato reminded us that the dataset submitted on Friday should exclude incomplete survey responses. Instead of deleting those rows permanently, we were asked to move them into a separate folder so that we can still report how many entries were filtered out.",
    audioText:
      "During our lab meeting, Professor Sato reminded us that the dataset submitted on Friday should exclude incomplete survey responses. Instead of deleting those rows permanently, we were asked to move them into a separate folder so that we can still report how many entries were filtered out.",
    audioLang: "en-US",
    prompt: "What should the students do with incomplete survey responses?",
    options: [
      "Move them to a separate folder rather than deleting them",
      "Keep them inside the main dataset submitted on Friday",
      "Delete them permanently before the lab meeting",
      "Ask participants to refill them by Friday",
    ],
    correctIndex: 0,
    explanation:
      "除外件数を報告できるよう、完全削除ではなく別フォルダへ移動（move them into a separate folder）するよう指示されています。",
  },
];

/**
 * 英語リーディング＆リスニング標準パック用の問題（6問）を既出回避して抽出する
 */
export function selectEnglishQuestions(
  count = 6,
  seenIds: string[] = []
): StudyQuestion[] {
  const seenSet = new Set(seenIds);
  const unseen = ENGLISH_PASSAGE_POOL.filter((q) => !seenSet.has(q.id));
  const seen = ENGLISH_PASSAGE_POOL.filter((q) => seenSet.has(q.id));

  const ordered = [...shuffle(unseen), ...shuffle(seen)].slice(0, count);
  return ordered.map((q) => ({ ...q, options: [...q.options] }));
}

/**
 * 指定IDの標準パックを構築する（存在しない場合はnull）
 */
export function buildBuiltinDeck(
  deckId: string,
  seenEnglishIds: string[] = []
): StudyDeck | null {
  const now = new Date().toISOString();

  if (deckId === BUILTIN_MATH_DECK_ID) {
    return {
      id: BUILTIN_MATH_DECK_ID,
      title: "連続・基礎計算（ケアレスミス観察）",
      subject: "数学",
      source: "builtin",
      description:
        "普段なら解ける簡単な計算を連続12問。符号ミスや後半のペース低下を観察します。",
      questions: generateMathSustainQuestions(12),
      createdAt: now,
      updatedAt: now,
    };
  }

  if (deckId === BUILTIN_ENGLISH_DECK_ID) {
    return {
      id: BUILTIN_ENGLISH_DECK_ID,
      title: "英語リーディング＆リスニング",
      subject: "英語",
      source: "builtin",
      description:
        "短い英語パッセージを音声または文章で追い、内容が頭に入っているかを観察します。",
      questions: selectEnglishQuestions(6, seenEnglishIds),
      createdAt: now,
      updatedAt: now,
    };
  }

  return null;
}

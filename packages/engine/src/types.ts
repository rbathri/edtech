// Engine types. Nothing here is specific to one topic: a topic arrives as a CurriculumPack.

export type Weight = 1 | 2 | 3;

export interface Level { level: number; label: string; short: string; hoursFactor?: number }

export interface SubTopic {
  id: string;
  name: string;
  minLevel: number;
  maxLevel?: number; // highest level this sub-topic goes to (foundation topics stop early)
  hoursPerLevel: number;
  prerequisites: string[];
}

export interface ExamBlueprint {
  id: string;
  name: string;
  targetLevel: number;
  unitMarks?: number;
  weights: Record<string, Weight>; // sub-topics not listed are not in the exam
}

export interface CurriculumPack {
  id: string;
  version: string;
  subject: string;
  unit: string;
  levels: Level[];
  classStartLevel: Record<string, number>;
  subTopics: SubTopic[];
  exams: ExamBlueprint[];
  tiers?: Tier[];
}

/** A question tier shown to students (board, topic-wise, JEE Main, ...). maxB bands items by difficulty; a tier without it is set by hand. */
export interface Tier { id: string; name: string; short: string; maxB?: number; about?: string }

export type ItemStatus = 'draft' | 'in_review' | 'approved' | 'retired';

/** A stored question with 3PL IRT parameters on the 6-level scale. */
export interface Item {
  id: string;
  subTopicId: string;
  a: number; // discrimination
  b: number; // difficulty, on the pack's level scale (1 = Class 6 ... 9 = JEE Advanced)
  c: number; // guessing floor
  stem: string;
  options: string[];
  answerIndex: number;
  solution: string;
  status: ItemStatus;
  source: string;
  tags?: string[];
  tier?: string | null;
}

export type Confidence = 'sure' | 'unsure' | 'guess';
export type ResponseSource = 'diagnostic' | 'practice' | 'topic_mock' | 'gate_mock' | 'full_mock';

export interface Response {
  itemId: string;
  subTopicId: string;
  a: number; b: number; c: number;
  correct: boolean;
  confidence: Confidence;
  seconds: number;
  source: ResponseSource;
}

export interface Ability { theta: number; sd: number; n: number }

export interface StudentContext {
  className: string;          // 'Class 11'
  examId: string;
  examDate: string;           // YYYY-MM-DD
  weekdayHours: number;
  weekendHours: number;
  planMode?: 'weak' | 'weight';
  review?: Record<string, { rating?: number; covered?: boolean }>;
}

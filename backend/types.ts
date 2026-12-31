export type PointStatus = "confirmed" | "unclear";
export type BriefStatus = "confirmed" | "unclear" | "missing";

export type AiPoint = {
  category?: string;
  field: string;
  status: PointStatus;
  quote: string;
};

export type ValidatedAiPoint = {
  sourceId?: string;
  category: string;
  field: string;
  status: PointStatus;
  quote: string;
};

export type AiOutput = {
  categories: string[];
  points: ValidatedAiPoint[];
};

export type FieldCondition = {
  /** Regex pattern (case-insensitive) checked against masked source text */
  pattern: string;
  exclude?: string;
};

export type FrameworkField = {
  id: string;
  stage: string;
  label: string;
  priority: 1 | 2 | 3;
  question: string;
  condition?: FieldCondition;
  confirmed?: string;
  unclear?: string;
};

export type SecurityRule = {
  pattern: string;
  question: string;
};

export type Framework = {
  category: string;
  label?: string;
  detection?: { pattern: string; ignore?: string };
  workflow?: { stage: string; goal: string }[];
  fields: FrameworkField[];
  security?: SecurityRule;
};

export type SourceInput = {
  id: string;
  name: string;
  text: string;
};

export type MaskedSource = {
  id: string;
  name: string;
  text: string;
  maskedCount: number;
};

export type VerifiedQuote = {
  text: string;
  sourceId: string;
  sourceName: string;
  status?: PointStatus;
};

export type BriefItem = {
  fieldKey: string;
  category: string;
  field: string;
  stage: string;
  label: string;
  priority: 1 | 2 | 3;
  status: BriefStatus;
  displayValue: string;
  quotes: VerifiedQuote[];
};

export type ChecklistItem = {
  fieldKey: string;
  category: string;
  field: string;
  label: string;
  status: BriefStatus;
  text: string;
};

export type QuestionItem = {
  fieldKey: string;
  category: string;
  field: string;
  priority: 1 | 2 | 3;
  text: string;
};

export type RejectedQuote = {
  fieldKey: string;
  category: string;
  field: string;
  quote: string;
  reason:
    | "not_found_in_source"
    | "empty_quote"
    | "unknown_category"
    | "unknown_field"
    | "invalid_status"
    | "invalid_shape";
};

export type AnalysisResult = {
  maskedSources: MaskedSource[];
  warnings: string[];
  categories: string[];
  brief: BriefItem[];
  checklist: ChecklistItem[];
  questions: QuestionItem[];
  rejectedQuotes: RejectedQuote[];
  updatedFields: string[];
  meta?: {
    provider: "fake-sample" | "foundry";
    isSampleData: boolean;
    estimatedTokens: number;
  };
};

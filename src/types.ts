export type PointStatus = "confirmed" | "unclear";
export type BriefStatus = "confirmed" | "unclear" | "missing";

export type FrameworkField = {
  id: string;
  stage: string;
  label: string;
  priority: 1 | 2 | 3;
  question: string;
};

export type FrameworkSummary = {
  category: string;
  label: string;
  fields: FrameworkField[];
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
  reason: string;
};

export type AiMode = "fake-sample" | "foundry";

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
    provider: AiMode;
    isSampleData: boolean;
    estimatedTokens: number;
  };
};

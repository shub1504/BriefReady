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
  projectTitle?: string;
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

export type WorkflowStageReport = {
  stage: string;
  goal: string;
  fields: string[];
  confirmed: number;
  blockers: number;
};

export type WorkflowReport = {
  category: string;
  label: string;
  via: "selected" | "detected" | "agent";
  stages: WorkflowStageReport[];
  blockers: number;
  next: string | null;
};

export type AuthUser = {
  id: string;
  email: string;
  name?: string;
  avatarUrl?: string;
};

export type ProjectUpdateEntry = {
  id: string;
  type: "created" | "client_update" | "form_submission" | "manual_save";
  summary: string;
  updatedFields: string[];
  createdAt: string;
};

export type ProjectRecord = {
  id: string;
  userId: string;
  title: string;
  clientName: string;
  categories: string[];
  sources: MaskedSource[];
  brief: BriefItem[];
  briefEdits: Record<string, string>;
  checklist: ChecklistItem[];
  checkedItems: Record<string, boolean>;
  questions: QuestionItem[];
  questionEdits: Record<string, string>;
  workflows: WorkflowReport[];
  rejectedQuotes: RejectedQuote[];
  warnings: string[];
  updatedFields: string[];
  updateHistory: ProjectUpdateEntry[];
  meta?: AnalysisResult["meta"];
  partial: boolean;
  createdAt: string;
  updatedAt: string;
};

export type FormQuestionType = "short_text" | "long_text" | "date" | "choice";

export type FormQuestion = {
  id: string;
  fieldKey: string | null;
  category: string | null;
  field: string | null;
  label: string;
  prompt: string;
  type: FormQuestionType;
  options?: string[];
  required: boolean;
  placeholder?: string;
  priority?: 1 | 2 | 3;
};

export type ProjectForm = {
  id: string;
  projectId: string;
  userId: string;
  shareToken: string;
  title: string;
  intro: string;
  questions: FormQuestion[];
  isActive: boolean;
  expiresAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type FormAnswer = {
  questionId: string;
  fieldKey: string | null;
  label: string;
  prompt: string;
  answer: string;
};

export type FormSubmission = {
  id: string;
  formId: string;
  projectId: string;
  clientName: string;
  clientNote: string;
  answers: FormAnswer[];
  appliedFields: string[];
  submittedAt: string;
};

export type NotificationItem = {
  id: string;
  userId: string;
  projectId: string | null;
  submissionId: string | null;
  type: "form_submission" | "brief_updated";
  title: string;
  message: string;
  updatedFields: string[];
  isRead: boolean;
  createdAt: string;
};

export type ProjectSummary = {
  id: string;
  title: string;
  clientName: string;
  categories: string[];
  confirmedCount: number;
  totalCount: number;
  blockerCount: number;
  openQuestionCount: number;
  hasForm: boolean;
  formActive: boolean;
  shareToken: string | null;
  submissionCount: number;
  updatedFieldsCount: number;
  createdAt: string;
  updatedAt: string;
};

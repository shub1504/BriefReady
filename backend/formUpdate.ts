import crypto from "node:crypto";
import { analyzeBatches } from "./batches.ts";
import { analyzeSources, normalise } from "./engine.ts";
import { maskPersonalData, maskSources } from "./privacy.ts";
import { workflowReport } from "./workflows.ts";
import type {
  BriefItem,
  FormAnswer,
  FormQuestion,
  FormQuestionType,
  Framework,
  MaskedSource,
  NotificationItem,
  ProjectForm,
  ProjectRecord,
  ProjectUpdateEntry,
  QuestionItem,
  SourceInput,
} from "./types.ts";

const VAGUE_ANSWER_REGEX =
  /^(?:tbd|tbc|unknown|not sure|don't know|do not know|none yet|to be (?:decided|confirmed)|n\/a|na|later|maybe|flexible|asap|soon|not decided(?: yet)?)$/i;

const LONG_TEXT_FIELDS = new Set([
  "features",
  "deliverables",
  "constraints",
  "done",
  "style",
  "references",
  "moodboard",
  "content",
  "integrations",
  "maintenance",
  "topic",
  "audience",
  "users",
]);

const DATE_FIELDS = new Set(["deadline", "dates", "shoot_dates", "schedule"]);

function inferQuestionType(field: string): FormQuestionType {
  if (DATE_FIELDS.has(field)) return "date";
  if (LONG_TEXT_FIELDS.has(field)) return "long_text";
  return "short_text";
}

/**
 * Generates initial customizable form questions from the project's open questions.
 * Preserves edited wording from questionEdits and maps each item back to its brief fieldKey.
 */
export function buildInitialFormQuestions(project: ProjectRecord): FormQuestion[] {
  const briefMap = new Map(project.brief.map((b) => [b.fieldKey, b]));

  return project.questions.map((q) => {
    const prompt = (project.questionEdits[q.fieldKey] ?? q.text).trim();
    const briefItem = briefMap.get(q.fieldKey);
    const label = briefItem?.label ?? (q.field === "security" ? "Access & data protection" : q.field);
    return {
      id: crypto.randomUUID(),
      fieldKey: q.fieldKey,
      category: q.category,
      field: q.field,
      label,
      prompt,
      type: inferQuestionType(q.field),
      required: q.priority === 1,
      placeholder:
        q.field === "deadline" ? "Select a target date or leave a note" : "Type your answer...",
      priority: q.priority,
    };
  });
}

function recomputeWorkflows(project: ProjectRecord): ProjectRecord["workflows"] {
  const briefByKey = new Map(project.brief.map((b) => [b.fieldKey, b]));
  const questionsByCategory = new Map<string, QuestionItem[]>();
  for (const q of project.questions) {
    const list = questionsByCategory.get(q.category) ?? [];
    list.push(q);
    questionsByCategory.set(q.category, list);
  }

  return project.workflows.map((wf) => {
    const stages = wf.stages.map((st) => {
      const fields = st.fields.map((fk) => briefByKey.get(fk)).filter(Boolean) as BriefItem[];
      return {
        ...st,
        confirmed: fields.filter((f) => f.status === "confirmed").length,
        blockers: fields.filter((f) => f.priority === 1 && f.status !== "confirmed").length,
      };
    });
    const catQuestions = questionsByCategory.get(wf.category) ?? [];
    return {
      ...wf,
      stages,
      blockers: catQuestions.filter((q) => q.priority === 1).length,
      next: catQuestions[0]?.fieldKey ?? null,
    };
  });
}

/**
 * Merges newly received client messages or documents into an existing saved project.
 * Re-masks inputs, runs analysis across combined sources, preserves prior edits, and marks updated fields.
 */
export async function applyClientUpdateToProject(params: {
  project: ProjectRecord;
  newSources: SourceInput[];
  frameworks: Framework[];
}): Promise<{
  updatedProject: ProjectRecord;
  newlyUpdatedFields: string[];
}> {
  const { project, newSources, frameworks } = params;
  const { maskedSources: maskedNew, warnings: newWarnings } = maskSources(newSources);

  // Ensure unique source IDs when appending new client updates to existing sources
  const existingIds = new Set(project.sources.map((s) => s.id));
  const normalizedNew: MaskedSource[] = maskedNew.map((src, idx) => {
    let id = src.id;
    while (existingIds.has(id)) {
      id = `${src.id}-u${Date.now()}-${idx}`;
    }
    existingIds.add(id);
    return { ...src, id };
  });

  const combinedSources: MaskedSource[] = [...project.sources, ...normalizedNew];
  const agentResult = await analyzeBatches(
    combinedSources,
    frameworks,
    project.categories.length ? project.categories : undefined,
  );
  const analysis = analyzeSources({
    sources: combinedSources,
    aiOutput: agentResult.rawOutput,
    frameworks: agentResult.plans.map((p) => p.framework),
    selectedCategories: agentResult.rawOutput.categories,
    preRejectedPoints: agentResult.rejectedPoints,
  });

  const prevBriefByKey = new Map(project.brief.map((b) => [b.fieldKey, b]));
  const newlyUpdatedFields: string[] = [];

  // Merge new analysis with existing confirmed details (never lose prior form/client answers)
  const mergedBrief: BriefItem[] = analysis.brief.map((item) => {
    const prev = prevBriefByKey.get(item.fieldKey);
    if (!prev) {
      if (item.status !== "missing") newlyUpdatedFields.push(item.fieldKey);
      return item;
    }

    const changed =
      normalise(item.displayValue) !== normalise(prev.displayValue) ||
      item.status !== prev.status;

    // If previous was confirmed from a form response and new batch analysis didn't pick up a change, retain previous
    const prevFromForm = prev.quotes.some((q) => q.sourceId.startsWith("form-sub-"));
    if (prevFromForm && item.status === "missing") {
      return prev;
    }

    if (changed && item.status !== "missing") {
      newlyUpdatedFields.push(item.fieldKey);
    }

    const mergedQuotes = [...item.quotes];
    for (const pq of prev.quotes) {
      if (
        !mergedQuotes.some(
          (mq) => mq.sourceId === pq.sourceId && normalise(mq.text) === normalise(pq.text),
        )
      ) {
        mergedQuotes.push(pq);
      }
    }

    return {
      ...item,
      quotes: mergedQuotes,
    };
  });

  const mergedBriefMap = new Map(mergedBrief.map((b) => [b.fieldKey, b]));
  const mergedChecklist = analysis.checklist.map((c) => {
    const b = mergedBriefMap.get(c.fieldKey);
    return b ? { ...c, status: b.status, text: b.displayValue } : c;
  });

  // Keep questions only for items not already confirmed after merge
  const mergedQuestions = analysis.questions.filter((q) => {
    const b = mergedBriefMap.get(q.fieldKey);
    if (b && b.status === "confirmed") return false;
    return true;
  });

  const now = new Date().toISOString();
  const historyEntry: ProjectUpdateEntry = {
    id: crypto.randomUUID(),
    type: "client_update",
    summary:
      newlyUpdatedFields.length > 0
        ? `Added client update (${normalizedNew.length} source${normalizedNew.length === 1 ? "" : "s"}) — ${newlyUpdatedFields.length} field${newlyUpdatedFields.length === 1 ? "" : "s"} updated.`
        : `Added client update (${normalizedNew.length} source${normalizedNew.length === 1 ? "" : "s"}).`,
    updatedFields: newlyUpdatedFields,
    createdAt: now,
  };

  const nextProject: ProjectRecord = {
    ...project,
    categories: analysis.categories.length ? analysis.categories : project.categories,
    sources: combinedSources,
    brief: mergedBrief,
    checklist: mergedChecklist,
    questions: mergedQuestions,
    workflows: workflowReport(agentResult.plans, {
      ...analysis,
      brief: mergedBrief,
      questions: mergedQuestions,
    }),
    rejectedQuotes: analysis.rejectedQuotes,
    warnings: [...new Set([...project.warnings, ...newWarnings, ...analysis.warnings])],
    updatedFields: [...new Set([...project.updatedFields, ...newlyUpdatedFields])],
    updateHistory: [historyEntry, ...project.updateHistory].slice(0, 50),
    meta: agentResult.meta,
    updatedAt: now,
  };

  return { updatedProject: nextProject, newlyUpdatedFields };
}

/**
 * Applies a submitted public client form directly into the owner's saved Project brief,
 * updates checklist & open questions, preserves submission history, and builds an owner notification.
 */
export function applyFormSubmissionToProject(params: {
  project: ProjectRecord;
  form: ProjectForm;
  clientName: string;
  clientNote: string;
  answers: FormAnswer[];
  submissionId: string;
  submittedAt: string;
}): {
  updatedProject: ProjectRecord;
  maskedClientName: string;
  maskedClientNote: string;
  maskedAnswers: FormAnswer[];
  appliedFields: string[];
  notification: Omit<NotificationItem, "id">;
} {
  const { project, form, clientName, clientNote, answers, submissionId, submittedAt } = params;

  const maskedClientName = maskPersonalData(clientName.trim()).maskedText;
  const maskedClientNote = maskPersonalData(clientNote.trim()).maskedText;
  const maskedAnswers: FormAnswer[] = answers.map((ans) => ({
    ...ans,
    answer: maskPersonalData(ans.answer.trim()).maskedText,
  }));

  const dateLabel = new Date(submittedAt).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const sourceId = `form-sub-${submissionId}`;
  const sourceName = maskedClientName
    ? `Client form (${maskedClientName} · ${dateLabel})`
    : `Client form (${dateLabel})`;

  const sourceLines: string[] = [];
  if (maskedClientName) sourceLines.push(`Client: ${maskedClientName}`);
  for (const ans of maskedAnswers) {
    if (ans.answer) sourceLines.push(`${ans.label}: ${ans.answer}`);
  }
  if (maskedClientNote) sourceLines.push(`Additional notes: ${maskedClientNote}`);

  const newSource: MaskedSource = {
    id: sourceId,
    name: sourceName,
    text: sourceLines.join("\n"),
    maskedCount: 0,
  };

  const nextBrief = project.brief.map((item) => ({ ...item, quotes: [...item.quotes] }));
  const nextBriefEdits = { ...project.briefEdits };
  const nextChecklist = project.checklist.map((item) => ({ ...item }));
  let nextQuestions = [...project.questions];
  const nextQuestionEdits = { ...project.questionEdits };
  const appliedFields: string[] = [];

  for (const ans of maskedAnswers) {
    const val = ans.answer.trim();
    if (!val) continue;

    // Resolve security or brief field keys
    if (ans.fieldKey) {
      const briefIdx = nextBrief.findIndex((b) => b.fieldKey === ans.fieldKey);
      if (briefIdx !== -1) {
        const item = nextBrief[briefIdx]!;
        const isVague = VAGUE_ANSWER_REGEX.test(val);
        const nextStatus = isVague ? "unclear" : "confirmed";

        item.status = nextStatus;
        item.displayValue = isVague ? `${val} (To be confirmed)` : val;
        item.quotes.push({
          text: val,
          sourceId,
          sourceName,
          status: nextStatus,
        });

        // Clear stale manual edit so the new client answer renders cleanly and gets highlighted
        delete nextBriefEdits[ans.fieldKey];

        const checkIdx = nextChecklist.findIndex((c) => c.fieldKey === ans.fieldKey);
        if (checkIdx !== -1) {
          nextChecklist[checkIdx] = {
            ...nextChecklist[checkIdx]!,
            status: nextStatus,
            text: item.displayValue,
          };
        }

        if (nextStatus === "confirmed") {
          nextQuestions = nextQuestions.filter((q) => q.fieldKey !== ans.fieldKey);
          delete nextQuestionEdits[ans.fieldKey];
        } else {
          nextQuestions = nextQuestions.map((q) =>
            q.fieldKey === ans.fieldKey
              ? { ...q, text: `Client replied "${val}". ${ans.prompt}` }
              : q,
          );
        }

        if (!appliedFields.includes(ans.fieldKey)) {
          appliedFields.push(ans.fieldKey);
        }
      } else if (ans.fieldKey.endsWith(":security")) {
        nextQuestions = nextQuestions.filter((q) => q.fieldKey !== ans.fieldKey);
        delete nextQuestionEdits[ans.fieldKey];
        if (!appliedFields.includes(ans.fieldKey)) {
          appliedFields.push(ans.fieldKey);
        }
      }
    }
  }

  const answeredCount = maskedAnswers.filter((a) => a.answer.trim().length > 0).length;
  const senderLabel = maskedClientName || "Your client";
  const historyEntry: ProjectUpdateEntry = {
    id: crypto.randomUUID(),
    type: "form_submission",
    summary:
      appliedFields.length > 0
        ? `${senderLabel} submitted "${form.title}" — ${appliedFields.length} brief field${appliedFields.length === 1 ? "" : "s"} automatically updated.`
        : `${senderLabel} submitted "${form.title}" with ${answeredCount} answer${answeredCount === 1 ? "" : "s"}.`,
    updatedFields: appliedFields,
    createdAt: submittedAt,
  };

  const baseUpdated: ProjectRecord = {
    ...project,
    clientName: project.clientName || maskedClientName,
    sources: sourceLines.length > 0 ? [...project.sources, newSource] : project.sources,
    brief: nextBrief,
    briefEdits: nextBriefEdits,
    checklist: nextChecklist,
    questions: nextQuestions,
    questionEdits: nextQuestionEdits,
    updatedFields: [...new Set([...project.updatedFields, ...appliedFields])],
    updateHistory: [historyEntry, ...project.updateHistory].slice(0, 50),
    updatedAt: submittedAt,
  };
  baseUpdated.workflows = recomputeWorkflows(baseUpdated);

  const notification: Omit<NotificationItem, "id"> = {
    userId: project.userId,
    projectId: project.id,
    submissionId,
    type: "form_submission",
    title: `Client form response · ${project.title}`,
    message:
      appliedFields.length > 0
        ? `${senderLabel} answered ${answeredCount} question${answeredCount === 1 ? "" : "s"} and automatically updated ${appliedFields.length} brief field${appliedFields.length === 1 ? "" : "s"}.`
        : `${senderLabel} submitted ${answeredCount} answer${answeredCount === 1 ? "" : "s"} on "${form.title}".`,
    updatedFields: appliedFields,
    isRead: false,
    createdAt: submittedAt,
  };

  return {
    updatedProject: baseUpdated,
    maskedClientName,
    maskedClientNote,
    maskedAnswers,
    appliedFields,
    notification,
  };
}

export function mapFieldKeyList(keys: string[], brief: BriefItem[]): string[] {
  const byKey = new Map(brief.map((b) => [b.fieldKey, b.label]));
  return keys.map((k) => byKey.get(k) ?? fieldKeyLabelFallback(k));
}

function fieldKeyLabelFallback(key: string): string {
  const [, field = key] = key.split(":");
  return field.replaceAll("_", " ");
}

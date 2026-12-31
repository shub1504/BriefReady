import { ArrowUpRight, ChevronDown, Check } from "lucide-react";
import type { AnalysisResult } from "../types.ts";

type Props = {
  result: AnalysisResult;
  questions: Record<string, string>;
  reviewField: (key: string) => void;
};

export function Workflows({ result, questions, reviewField }: Props) {
  if (!result.workflows?.length) return null;
  const byKey = new Map(result.brief.map(field => [field.fieldKey, field]));
  return (
    <section className="flows" aria-label="Category workflows">
      {result.workflows.map(flow => {
        const next = result.questions.find(q => q.fieldKey === flow.next);
        return (
          <details className="flow" key={flow.category}>
            <summary>
              <span className="flow-name">{flow.label}</span>
              <span className="flow-meta">{flow.via === "selected" ? "Selected" : "Detected"} · {flow.stages.length} stages · {flow.blockers} blocking</span>
              <ChevronDown size={17}/>
            </summary>
            <div className="flow-body">
              <p className="flow-next">{next ? <><strong>Ask next</strong> {questions[next.fieldKey] ?? next.text}</> : "All requested details are confirmed."}</p>
              <ol>
                {flow.stages.map((step, index) => (
                  <li key={step.stage}>
                    <span className="flow-number">{step.confirmed === step.fields.length ? <Check size={15}/> : index + 1}</span>
                    <div>
                      <h3>{step.stage} <small>{step.confirmed}/{step.fields.length} confirmed</small></h3>
                      <p>{step.goal}</p>
                      <div className="flow-fields">
                        {step.fields.map(key => {
                          const field = byKey.get(key)!;
                          return <button key={key} className={"flow-" + field.status}
                            title={field.status + " · Review in draft"} onClick={() => reviewField(key)}>
                            {field.label}<span className="sr-only"> ({field.status})</span><ArrowUpRight size={13}/>
                          </button>;
                        })}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </details>
        );
      })}
    </section>
  );
}

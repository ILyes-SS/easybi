"use client";

import { ArrowRight, BrainCircuit, Download, FileSearch, LoaderCircle, Save, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { NewDashboardButton } from "@/components/dashboard/new-dashboard-button";
import { IssueList } from "@/components/quality/issue-list";
import { PreviewTable } from "@/components/quality/preview-table";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import type { ColumnSummary, NodePreview, StepParams, TablePreview } from "@/lib/engine/types";
import type { PipelineNode } from "@/lib/pipeline/build-graph";
import { cleanParams, defaultParams, type Field, STEP_TYPES } from "@/lib/pipeline/step-types";
import { useAction } from "@/lib/use-action";
import { usePipeline } from "./pipeline-context";
import { STATUS_META } from "./pipeline-node";

/**
 * The panel that opens when a node is clicked, laid out like n8n's:
 * what comes in on the left, the node's settings in the middle, what goes
 * out on the right.
 * @param parent the node this one reads from (its columns fill the form's lists).
 */
export function NodePanel({ node, parent, onClose }: { node: PipelineNode | null; parent: PipelineNode | null; onClose: () => void }) {
  return (
    <Dialog open={node !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex h-[88vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(96vw,92rem)]">
        {/* A new key when the node or its saved settings change: the body starts again and loads fresh data. */}
        {node && <PanelBody key={node.id + JSON.stringify(node.data)} node={node} parent={parent} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

/** One of the three columns of the panel. */
function Section({ title, hint, children, className = "" }: { title: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`flex min-w-0 flex-col gap-3 p-4 lg:min-h-0 ${className}`}>
      <div>
        <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h3>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

/** A table preview, or the reason there is none. */
function Data({ table, loading, empty, className }: { table: TablePreview | null | undefined; loading: boolean; empty: string; className: string }) {
  if (loading) return <Skeleton className="h-64 rounded-xl" />;
  if (!table) return <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">{empty}</p>;
  return <PreviewTable columns={table.columns} rows={table.rows} total={table.rowCount} className={className} />;
}

const controlClass =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 dark:bg-input/30";

/** One setting of a step, drawn from its description in `STEP_TYPES`. */
function FieldControl(props: { field: Field; value: StepParams[string] | undefined; columns: ColumnSummary[]; onChange: (value: StepParams[string]) => void }) {
  const { field, value, columns, onChange } = props;
  let control;
  if (field.kind === "text") {
    control = <Input value={String(value ?? "")} onChange={(event) => onChange(event.target.value)} />;
  } else if (field.kind === "choice") {
    // <select> only carries text, so the option's position is used to get the real value (a number, true/false) back.
    const options = field.options!;
    control = (
      <select className={controlClass} value={options.findIndex((option) => option.value === value)} onChange={(event) => onChange(options[Number(event.target.value)].value)}>
        {options.map((option, index) => (
          <option key={index} value={index} className="bg-popover text-popover-foreground">
            {option.label}
          </option>
        ))}
      </select>
    );
  } else {
    const offered = columns.filter((column) => !field.numbersOnly || column.type === "number").map((column) => column.name);
    // A column chosen earlier may be gone (removed or renamed by a step before): keep it visible so the problem can be seen.
    const gone = typeof value === "string" && value !== "" && !offered.includes(value);
    control = (
      <select className={controlClass} value={String(value ?? "")} onChange={(event) => onChange(event.target.value)}>
        <option value="" disabled>
          Choose a column…
        </option>
        {gone && <option value={String(value)}>{String(value)} (not in the incoming data)</option>}
        {offered.map((name) => (
          <option key={name} value={name} className="bg-popover text-popover-foreground">
            {name}
          </option>
        ))}
      </select>
    );
  }
  return (
    <label className="grid gap-1 text-sm">
      <span className="text-muted-foreground">{field.label}</span>
      {control}
    </label>
  );
}

function PanelBody({ node, parent, onClose }: { node: PipelineNode; parent: PipelineNode | null; onClose: () => void }) {
  const { datasetId, addStep, removeStep } = usePipeline();
  const { run, pending } = useAction();
  const { data } = node;
  const status = STATUS_META[data.status];
  const StatusIcon = status.icon;

  // What flows in and out, asked from the server each time the panel opens.
  const [preview, setPreview] = useState<NodePreview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  useEffect(() => {
    let closed = false; // the panel may be closed before the answer arrives
    fetch(`/api/datasets/${datasetId}/preview?step=${encodeURIComponent(data.at)}`)
      .then(async (response) => {
        const body = await response.json();
        if (closed) return;
        if (response.ok) setPreview(body);
        else setLoadError(body.error);
      })
      .catch(() => !closed && setLoadError("The data could not be loaded."));
    return () => {
      closed = true;
    };
  }, [datasetId, data.at]);
  const loading = !preview && !loadError;

  // The form starts from the saved settings; "Save" is enabled once something differs.
  const type = data.kind === "step" ? STEP_TYPES[data.type] : undefined;
  const saved = data.kind === "step" ? { ...defaultParams(data.type), ...data.params } : {};
  const [params, setParams] = useState<StepParams>(saved);
  const changed = JSON.stringify(params) !== JSON.stringify(saved);
  const incoming = parent && "columns" in parent.data ? (parent.data.columns ?? []) : [];

  const producesData = data.kind === "source" || data.kind === "step";
  const stepQuery = `step=${encodeURIComponent(data.at)}`;
  const linkButton = buttonVariants({ variant: "outline", size: "sm" });

  return (
    <>
      <header className="flex items-start gap-3 border-b p-4 pr-12">
        <div className="min-w-0 flex-1">
          <DialogTitle className="truncate leading-snug">{data.title}</DialogTitle>
          <DialogDescription className={`flex items-center gap-1.5 ${status.text}`}>
            <StatusIcon className="size-4 shrink-0" />
            {data.error ?? `${status.label} · ${data.subtitle}`}
          </DialogDescription>
        </div>
      </header>

      {/* Three columns side by side on a wide screen, each scrolling on its own; stacked in one scrolling page on a small one. */}
      <div className={`grid min-h-0 flex-1 content-start divide-y overflow-y-auto lg:content-stretch lg:divide-x lg:divide-y-0 lg:overflow-hidden ${producesData ? "lg:grid-cols-[1fr_20rem_1fr]" : "lg:grid-cols-[1fr_20rem]"}`}>
        {/* Left: what comes in. For a dashboard or a model, that is the output of the step it reads. */}
        <Section title="Input" hint={parent ? `Coming from: ${parent.data.title}` : "Nothing comes in: this is where the data starts."} className="lg:overflow-y-auto">
          {data.kind === "source" ? (
            <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">Your file is read as it is. It is never modified: every step works on a copy.</p>
          ) : (
            <Data table={data.kind === "step" ? preview?.input : preview?.output} loading={loading} empty={loadError ?? "No data arrives here: the step before did not run."} className="h-80 shrink-0 lg:h-auto lg:min-h-40 lg:flex-1" />
          )}
        </Section>

        {/* Middle: the node's own settings. */}
        <Section title="Settings" className="bg-muted/30 lg:overflow-y-auto">
          {data.kind === "source" && <p className="text-sm">The starting point of the pipeline. Add steps after it to clean or reshape the data.</p>}
          {data.kind === "dashboard" && (
            <p className="text-sm">This dashboard draws its charts from the data shown on the left. To feed it from another step, drag a link from that step to this node on the canvas.</p>
          )}
          {data.kind === "model" && (
            <p className="text-sm">This model learned from the data shown on the left. To learn from other data, train a new model from another step.</p>
          )}
          {(data.kind === "dashboard" || data.kind === "model") && (
            <Link href={data.href} className={buttonVariants({ size: "sm" })}>
              Open {data.kind === "dashboard" ? "the dashboard" : "the model"}
              <ArrowRight />
            </Link>
          )}
          {data.kind === "step" && (
            <form
              className="grid gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                run(`/api/datasets/${datasetId}/steps`, "PATCH", { stepId: node.id, params: cleanParams(data.type, params) });
              }}
            >
              <p className="text-sm text-muted-foreground">{type?.description ?? "This kind of step has no settings here."}</p>
              {type?.fields
                .filter((field) => field.showIf?.(params) ?? true)
                .map((field) => (
                  <FieldControl key={field.name} field={field} value={params[field.name]} columns={incoming} onChange={(value) => setParams({ ...params, [field.name]: value })} />
                ))}
              {type?.fields.length === 0 && <p className="text-sm">Nothing to set: this step works on the whole table.</p>}
              <div className="flex flex-wrap gap-2 pt-1">
                {type && type.fields.length > 0 && (
                  <Button type="submit" size="sm" disabled={pending || !changed}>
                    {pending ? <LoaderCircle className="animate-spin" /> : <Save />}
                    Save and run
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={() => {
                    removeStep(node.id);
                    onClose();
                  }}
                >
                  <Trash2 />
                  Remove step
                </Button>
              </div>
            </form>
          )}
        </Section>

        {/* Right: what goes out, its quality issues, and what can be built on it. */}
        {producesData && (
          <Section title="Output" hint="What the next nodes receive." className="lg:overflow-y-auto">
            <Data table={preview?.output} loading={loading} empty={loadError ?? data.error ?? "This step produced no data."} className="h-80 shrink-0" />
            {preview?.output && (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <NewDashboardButton datasetId={datasetId} stepId={data.at} />
                  <Link href={`/datasets/${datasetId}/predict?${stepQuery}`} className={linkButton}>
                    <BrainCircuit />
                    Predict or forecast
                  </Link>
                  <Link href={`/datasets/${datasetId}/report?${stepQuery}`} className={linkButton}>
                    <FileSearch />
                    Quality report
                  </Link>
                  {/* Plain download links: the browser handles the file. */}
                  <a href={`/api/datasets/${datasetId}/export?format=csv&${stepQuery}`} download className={linkButton}>
                    <Download />
                    CSV
                  </a>
                  <a href={`/api/datasets/${datasetId}/export?format=xlsx&${stepQuery}`} download className={linkButton}>
                    <Download />
                    Excel
                  </a>
                </div>
                <div className="space-y-2">
                  <h4 className="text-sm font-medium">Things to look at in this data</h4>
                  {/* A fix becomes a new step right after this node. */}
                  <IssueList datasetId={datasetId} issues={preview.issues} onApply={(fix) => addStep(fix.step.type, node.id, undefined, fix.step.params)} />
                </div>
              </>
            )}
          </Section>
        )}
      </div>
    </>
  );
}

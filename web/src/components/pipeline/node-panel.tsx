"use client";

import { ArrowRight, Download, FileSearch, GitCompareArrows, LoaderCircle, Maximize2, Plus, Save, Settings2, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ModelReportView } from "@/components/ml/model-report";
import { ColumnCard } from "@/components/quality/column-card";
import { type Picked, PickedRows } from "@/components/quality/picked-rows";
import { PreviewTable } from "@/components/quality/preview-table";
import { SummaryCards } from "@/components/quality/summary-cards";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import type { ColumnSummary, QualityReport, StepChanges, StepParams, TablePreview } from "@/lib/engine/types";
import type { PipelineNode } from "@/lib/pipeline/build-graph";
import { ALSO_COLUMNS, cleanParams, defaultParams, describeEdit, type Field, moreColumns, savedParams, STEP_TYPES, type TableEdit } from "@/lib/pipeline/step-types";
import { FILE } from "@/lib/pipeline/steps";
import { useAction } from "@/lib/use-action";
import { FileUpload } from "./file-upload";
import { reportUrl, useLoaded } from "./load";
import { usePipeline } from "./pipeline-context";
import { STATUS_META } from "./pipeline-node";

/**
 * The panel that opens when a node is clicked, laid out like n8n's:
 * what comes in on the left, the node's settings in the middle, what goes
 * out on the right. The file node has nothing coming in: its quality report
 * takes the left and the middle instead.
 * @param parent the node this one reads from (its columns fill the form's lists).
 * @param steps the steps of the pipeline, offered as the second table of a merge step.
 */
export function NodePanel({ node, parent, steps, onClose }: { node: PipelineNode | null; parent: PipelineNode | null; steps: PipelineNode[]; onClose: () => void }) {
  return (
    <Dialog open={node !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex h-[88vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(96vw,92rem)]">
        {/* A new key when the node or its saved settings change: the body starts again and loads fresh data. */}
        {node && <PanelBody key={node.id + JSON.stringify(node.data)} node={node} parent={parent} steps={steps} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

/** One of the columns of the panel. `action` sits on the right of its title. */
function Section({ title, hint, action, children, className = "" }: { title: string; hint?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`flex min-w-0 flex-col gap-3 p-4 lg:min-h-0 lg:overflow-y-auto ${className}`}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h3>
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/**
 * A table preview, or the reason there is none. In the panel the table is
 * turned (one line per column) to fit a narrow space; "Bigger view" shows it
 * almost full screen, the usual way round.
 */
function DataSection({ title, hint, table, empty, onEdit }: { title: string; hint: string; table: TablePreview | undefined; empty: string; onEdit?: (edit: TableEdit) => void }) {
  const [big, setBig] = useState(false);
  return (
    <Section
      title={title}
      hint={hint}
      action={
        table && (
          <Button variant="ghost" size="xs" onClick={() => setBig(true)}>
            <Maximize2 />
            Bigger view
          </Button>
        )
      }
    >
      {table ? (
        <PreviewTable columns={table.columns} rows={table.rows} total={table.rowCount} transposed onEdit={onEdit} className="h-80 shrink-0 lg:h-auto lg:min-h-40 lg:flex-1" />
      ) : (
        <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">{empty}</p>
      )}
      <Dialog open={big} onOpenChange={setBig}>
        <DialogContent className="flex h-[92vh] flex-col sm:max-w-[min(98vw,120rem)]">
          <div className="pr-10">
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{hint}</DialogDescription>
          </div>
          {table && <PreviewTable columns={table.columns} rows={table.rows} total={table.rowCount} onEdit={onEdit} className="min-h-0 flex-1" />}
        </DialogContent>
      </Dialog>
    </Section>
  );
}

/** Steps that build new rows (or bring a file): their rows cannot be compared with the ones they receive. */
const NEW_ROWS = [FILE, "merge", "sql_query"];

/** What a step removed and edited: the removed rows, and the edited rows before and after. */
function ChangesView({ datasetId, stepId }: { datasetId: string; stepId: string }) {
  const [changes, error] = useLoaded<StepChanges>(`/api/datasets/${datasetId}/changes?step=${encodeURIComponent(stepId)}`);
  const block = (title: string, table: TablePreview | undefined, none: string) => (
    <section className="flex min-h-0 min-w-0 flex-col gap-2">
      <h3 className="text-sm font-medium">
        {title}
        {table && ` (${table.rowCount})`}
      </h3>
      {table && table.rowCount > 0 ? <PreviewTable columns={table.columns} rows={table.rows} total={table.rowCount} className="max-h-[32vh]" /> : <p className="text-sm text-muted-foreground">{none}</p>}
    </section>
  );
  return (
    <Section title="Removed and edited rows" hint="The rows this step removed from its input, and the rows whose values it edited, as they came in and as they go out.">
      {error && <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">{error}</p>}
      {!changes && !error && <Skeleton className="h-64 rounded-xl" />}
      {changes && (
        <>
          {block("Removed rows", changes.removed ?? undefined, "No row was removed.")}
          {changes.edited && changes.edited.after.rowCount > 0 ? (
            <div className="grid gap-4 lg:grid-cols-2">
              {block("Edited rows, before", changes.edited.before, "")}
              {block("Edited rows, after", changes.edited.after, "")}
            </div>
          ) : (
            block("Edited rows", undefined, "No value was changed.")
          )}
        </>
      )}
    </Section>
  );
}

type Tab = "settings" | "report" | "changes";

/** The tabs of a step's panel, in the middle of its header. A tab that needs the step's data is off until it ran. */
function Tabs({ tab, onChange, ran, compares }: { tab: Tab; onChange: (tab: Tab) => void; ran: boolean; compares: boolean }) {
  const tabs: [Tab, string, typeof Settings2, boolean][] = [
    ["settings", "Node settings", Settings2, true],
    ["report", "Quality report", FileSearch, ran],
    ...(compares ? [["changes", "Removed and edited rows", GitCompareArrows, ran] as [Tab, string, typeof Settings2, boolean]] : []),
  ];
  return (
    <div role="tablist" aria-label="What to show" className="inline-flex flex-wrap rounded-lg border bg-muted p-0.5 text-sm">
      {tabs.map(([key, label, Icon, enabled]) => (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={tab === key}
          disabled={!enabled}
          onClick={() => onChange(key)}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50 ${tab === key ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
        >
          <Icon className="size-4" />
          {label}
        </button>
      ))}
    </div>
  );
}

const controlClass =
  "w-full rounded-lg border border-input bg-transparent px-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 dark:bg-input/30";
const optionClass = "bg-popover text-popover-foreground";

/** One setting of a step, drawn from its description in `STEP_TYPES`. */
function FieldControl(props: {
  field: Field;
  params: StepParams;
  columns: ColumnSummary[];
  /** The tables a merge step can read: [dataset id, step id, label]. */
  sources: [string, string, string][];
  onChange: (changes: StepParams) => void;
}) {
  const { field, params, columns, sources, onChange } = props;
  const raw = params[field.name];
  // Lists here are lists of texts; lists of settings are drawn by `MoreColumns`.
  const value = Array.isArray(raw) ? raw.filter((item) => typeof item === "string") : raw;
  const set = (next: StepParams[string]) => onChange({ [field.name]: next });
  let control;
  const many = field.kind === "columns" || field.kind === "edits" || Array.isArray(value);
  if (field.kind === "edits") {
    // Removing one shifts nothing by itself: the ones after it were made on the table as it was with it.
    const edits = (Array.isArray(raw) ? raw : []) as TableEdit[];
    control =
      edits.length === 0 ? (
        <p className="text-sm">No change yet.</p>
      ) : (
        <ol className="grid gap-1">
          {edits.map((edit, index) => (
            <li key={index} className="flex items-center gap-1.5 rounded-md border px-2 py-1">
              <span className="min-w-0 flex-1 truncate" title={describeEdit(edit)}>
                {index + 1}. {describeEdit(edit)}
              </span>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove: ${describeEdit(edit)}`} onClick={() => set(edits.filter((_, at) => at !== index))}>
                <X />
              </Button>
            </li>
          ))}
        </ol>
      );
  } else if (field.kind === "text" && Array.isArray(value)) {
    // Several values (a fix for look-alike values replaces them all): one box each.
    control = (
      <div className="grid gap-1.5">
        {value.map((item, index) => (
          <div key={index} className="flex gap-1.5">
            <Input value={item} aria-label={`${field.label} ${index + 1}`} onChange={(event) => set(value.map((other, at) => (at === index ? event.target.value : other)))} />
            {value.length > 1 && (
              <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${item || "this value"}`} onClick={() => set(value.filter((_, at) => at !== index))}>
                <X />
              </Button>
            )}
          </div>
        ))}
        <Button type="button" variant="ghost" size="xs" className="justify-self-start" onClick={() => set([...value, ""])}>
          <Plus />
          Add a value
        </Button>
      </div>
    );
  } else if (field.kind === "text") {
    control = <Input value={String(value ?? "")} onChange={(event) => set(event.target.value)} />;
  } else if (field.kind === "code") {
    control = <textarea rows={8} spellCheck={false} value={String(value ?? "")} onChange={(event) => set(event.target.value)} className={`${controlClass} py-1.5 font-mono text-xs`} />;
  } else if (field.kind === "choice") {
    // <select> only carries text, so the option's position is used to get the real value (a number, true/false) back.
    const options = field.options!;
    control = (
      <select className={`${controlClass} h-8`} value={options.findIndex((option) => option.value === value)} onChange={(event) => set(options[Number(event.target.value)].value)}>
        {options.map((option, index) => (
          <option key={index} value={index} className={optionClass}>
            {option.label}
          </option>
        ))}
      </select>
    );
  } else if (field.kind === "source") {
    // One choice here fills two settings: which dataset, and which of its steps ("" = the end of its pipeline).
    const chosen = sources.findIndex(([dataset, step]) => dataset === params.dataset && step === (params.step ?? ""));
    control = (
      <select
        className={`${controlClass} h-8`}
        value={chosen}
        onChange={(event) => {
          const [dataset, step] = sources[Number(event.target.value)];
          onChange({ dataset, step });
        }}
      >
        <option value={-1} disabled>
          Choose the other data…
        </option>
        {sources.map(([dataset, step, label], index) => (
          <option key={`${dataset}@${step}`} value={index} className={optionClass}>
            {label}
          </option>
        ))}
      </select>
    );
  } else {
    const only = typeof field.only === "function" ? field.only(params) : field.only;
    const offered = columns.filter((column) => !only || column.type === only).map((column) => column.name);
    /** One list of columns. A column chosen earlier may be gone (removed or renamed by a step before): keep it visible so the problem can be seen. */
    const columnSelect = (current: string, onPick: (name: string) => void, optional = field.optional) => (
      <select className={`${controlClass} h-8`} value={current} onChange={(event) => onPick(event.target.value)}>
        <option value="" disabled={!optional}>
          {optional ? "(none)" : "Choose a column…"}
        </option>
        {current !== "" && !offered.includes(current) && <option value={current}>{current} (not usable here)</option>}
        {offered.map((name) => (
          <option key={name} value={name} className={optionClass}>
            {name}
          </option>
        ))}
      </select>
    );
    if (field.kind === "columns") {
      // An ordered list: subtracting or dividing depends on the order. An optional list may stay empty.
      const list = Array.isArray(value) && value.length > 0 ? value : field.optional ? [] : [""];
      control = (
        <div className="grid gap-1.5">
          {list.map((name, index) => (
            <div key={index} className="flex gap-1.5">
              {columnSelect(name, (picked) => set(list.map((other, at) => (at === index ? picked : other))), false)}
              {(list.length > 1 || field.optional) && (
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${name || "this column"}`} onClick={() => set(list.filter((_, at) => at !== index))}>
                  <X />
                </Button>
              )}
            </div>
          ))}
          <Button type="button" variant="ghost" size="xs" className="justify-self-start" onClick={() => set([...list, ""])}>
            <Plus />
            Add a column
          </Button>
        </div>
      );
    } else {
      control = columnSelect(String(value ?? ""), set);
    }
  }
  // A label leads to one control; a list of several gets a plain group.
  const Wrapper = many ? "div" : "label";
  return (
    <Wrapper className="grid gap-1 text-sm" role={many ? "group" : undefined} aria-label={many ? field.label : undefined}>
      <span className="text-muted-foreground">{field.label}</span>
      {control}
      {field.hint && <span className="text-xs text-muted-foreground">{field.hint}</span>}
    </Wrapper>
  );
}

/**
 * "Apply to more columns" (`ALSO_COLUMNS`): the same operation on other columns, or on the same column
 * again (another value to replace), each with its own settings. Another column starts as a copy of the step's
 * settings; the same column again starts empty (copying the values it replaces would replace them twice).
 */
function MoreColumns({ field, stepType, params, columns, sources, onChange }: { field: Field; stepType: string; params: StepParams; columns: ColumnSummary[]; sources: [string, string, string][]; onChange: (changes: StepParams) => void }) {
  const entries = moreColumns(params);
  const fields = STEP_TYPES[stepType].fields;
  const set = (next: StepParams[]) => onChange({ [ALSO_COLUMNS]: next });
  const add = (column: string) => set([...entries, { ...(column === params.column ? defaultParams(stepType) : params), [ALSO_COLUMNS]: [], column }]);
  return (
    <div className="grid gap-2 rounded-lg border bg-background p-3">
      <div>
        <p className="text-sm font-medium">{field.label}</p>
        {field.hint && <p className="text-xs text-muted-foreground">{field.hint}</p>}
      </div>
      {entries.map((entry, index) => (
        <div key={index} className="relative grid gap-2 rounded-md border bg-muted/30 p-2 pr-9">
          <Button type="button" variant="ghost" size="icon-sm" className="absolute top-1 right-1" aria-label={`Remove ${entry.column || "this column"}`} onClick={() => set(entries.filter((_, at) => at !== index))}>
            <X />
          </Button>
          {fields
            .filter((other) => other.name !== ALSO_COLUMNS && (other.showIf?.(entry) ?? true))
            .map((other) => (
              <FieldControl key={other.name} field={other} params={entry} columns={columns} sources={sources} onChange={(changes) => set(entries.map((old, at) => (at === index ? { ...old, ...changes } : old)))} />
            ))}
        </div>
      ))}
      <div className="flex flex-wrap gap-1">
        <Button type="button" variant="ghost" size="xs" onClick={() => add("")}>
          <Plus />
          Another column
        </Button>
        {field.again && typeof params.column === "string" && params.column && (
          <Button type="button" variant="ghost" size="xs" onClick={() => add(String(params.column))}>
            <Plus />
            Again on &quot;{params.column}&quot;
          </Button>
        )}
      </div>
    </div>
  );
}

function PanelBody({ node, parent, steps, onClose }: { node: PipelineNode; parent: PipelineNode | null; steps: PipelineNode[]; onClose: () => void }) {
  const { datasetId, datasets, removeStep, updateStep, editTable, pending: saving } = usePipeline();
  const { run, pending } = useAction();
  const { data } = node;
  const status = STATUS_META[data.status];
  const StatusIcon = status.icon;
  const stepQuery = `step=${encodeURIComponent(data.at)}`;

  // What flows in and out came with the canvas: what the node before produced, and what this one produces.
  const input = parent && "table" in parent.data ? parent.data.table : undefined;
  const output = "table" in data ? data.table : undefined;
  // The file and the file nodes: nothing comes in, nothing to set. They show the quality report of
  // their file (loaded when the node was hovered, see `reportUrl`), and a file node takes a new file.
  const isFileNode = data.kind === "step" && data.type === FILE;
  const fileLike = data.kind === "source" || isFileNode;
  // A step has tabs: its settings (with its input and output), the quality report of the data it produces
  // (laid out like a file's), and the rows it removed and edited.
  const [tab, setTab] = useState<Tab>("settings");
  const hasTabs = data.kind === "step" && !isFileNode;
  const showReport = fileLike || tab === "report";
  const [report, reportError] = useLoaded<QualityReport>(showReport && data.status === "ok" && !data.adding ? reportUrl(datasetId, data.at) : null);
  // A bar clicked in the quality report: its rows take the place of the output, on the right.
  const [picked, setPicked] = useState<Picked | null>(null);

  // The form starts from the saved settings; "Save" is enabled once something differs.
  const type = data.kind === "step" ? STEP_TYPES[data.type] : undefined;
  const saved = data.kind === "step" ? savedParams(data.type, data.params) : {};
  const [params, setParams] = useState<StepParams>(saved);
  const changed = JSON.stringify(params) !== JSON.stringify(saved);
  const incoming = parent && "columns" in parent.data ? (parent.data.columns ?? []) : [];
  // A merge step can read another dataset, or another step of this pipeline (not itself).
  const sources: [string, string, string][] = [
    ...datasets.filter((dataset) => dataset.id !== datasetId).map((dataset): [string, string, string] => [dataset.id, "", `Dataset: ${dataset.name}`]),
    ...steps.filter((step) => step.id !== node.id).map((step): [string, string, string] => [datasetId, step.id, `This pipeline: ${step.data.title}`]),
  ];

  const fields = type?.fields.filter((field) => field.showIf?.(params) ?? true) ?? [];
  const also = fields.find((field) => field.name === ALSO_COLUMNS);
  const producesData = data.kind === "source" || data.kind === "step";
  const linkButton = buttonVariants({ variant: "outline", size: "sm" });
  const layout = tab === "changes" ? "" : showReport ? "lg:grid-cols-[2fr_1fr]" : producesData || data.kind === "model" ? "lg:grid-cols-[1fr_20rem_1fr]" : "lg:grid-cols-[1fr_20rem]";

  return (
    <>
      <header className="flex flex-wrap items-start gap-3 border-b p-4 pr-12 xl:grid xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <div className="min-w-0 flex-1 basis-64">
          <DialogTitle className="truncate leading-snug">{data.title}</DialogTitle>
          <DialogDescription className={`flex items-center gap-1.5 ${status.text}`}>
            {data.adding || data.running ? <LoaderCircle className="size-4 shrink-0 animate-spin" /> : <StatusIcon className="size-4 shrink-0" />}
            {data.adding ? "Being added: its data arrives in a moment." : data.running ? "Running with the new settings…" : (data.error ?? `${status.label} · ${data.subtitle}`)}
          </DialogDescription>
        </div>
        {hasTabs ? <Tabs tab={tab} onChange={setTab} ran={data.status === "ok" && !data.adding} compares={!NEW_ROWS.includes(data.type)} /> : <span />}
        {/* Download the data this node produces. */}
        {producesData && data.status === "ok" && (
          <div className="flex flex-wrap items-center gap-2 xl:justify-self-end">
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
        )}
      </header>

      {/* Columns side by side on a wide screen, each scrolling on its own; stacked in one scrolling page on a small one. */}
      <div className={`grid min-h-0 flex-1 content-start divide-y overflow-y-auto lg:content-stretch lg:divide-x lg:divide-y-0 lg:overflow-hidden ${layout}`}>
        {tab === "changes" ? (
          <ChangesView datasetId={datasetId} stepId={node.id} />
        ) : showReport ? (
          // A file: nothing comes in and there is nothing to set, so the room goes to its quality report.
          <Section
            title="Quality report"
            hint={fileLike ? "What the app understood of your file. The file itself is never modified: every step works on a copy." : "How the data looks once this step has run."}
          >
            {isFileNode && (
              <FileUpload
                current={typeof data.params.file === "string" ? String(data.params.name) : null}
                onUpload={(file) => {
                  const form = new FormData();
                  form.append("file", file);
                  form.append("stepId", node.id);
                  void run(`/api/datasets/${datasetId}/uploads`, "POST", form, `Now using ${file.name}`);
                }}
                onRemove={() => {
                  removeStep(node.id);
                  onClose();
                }}
                pending={pending || Boolean(data.adding)}
              />
            )}
            {reportError && <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">{reportError}</p>}
            {data.status === "ok" && !report && !reportError && <Skeleton className="h-96 rounded-xl" />}
            {report && (
              <>
                <SummaryCards report={report} />
                <div className="grid gap-4 sm:grid-cols-2">
                  {report.columns.map((column) => (
                    <ColumnCard key={column.name} column={column} rows={report.rows} onPick={(bar) => setPicked({ column: column.name, bar })} />
                  ))}
                </div>
              </>
            )}
          </Section>
        ) : (
          // What comes in: the output of the node it reads (for a dashboard or a model too).
          <DataSection
            title="Input"
            hint={parent ? `Coming from: ${parent.data.title}` : "Not linked: nothing comes in."}
            table={input}
            empty="No data arrives here: the step before did not run, or the link is missing."
          />
        )}

        {/* Middle: the node's own settings. */}
        {!showReport && tab !== "changes" && (
          <Section title="Settings" className="bg-muted/30">
            {data.kind === "dashboard" && (
              <p className="text-sm">This dashboard draws its charts from the data shown on the left. To feed it from another step, drag a link from that step to this node on the canvas.</p>
            )}
            {data.kind === "model" && (
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                <dt className="text-muted-foreground">Predicts</dt>
                <dd>{data.report.target}</dd>
                <dt className="text-muted-foreground">Kind of model</dt>
                <dd>{data.report.algorithmName ?? "Random forest"}</dd>
                <dt className="text-muted-foreground">Learns from</dt>
                <dd>{data.report.features.map((feature) => feature.name).join(", ")}</dd>
                <dt className="text-muted-foreground">Rows</dt>
                <dd>
                  {data.report.trainRows} to learn, {data.report.testRows} to check
                </dd>
              </dl>
            )}
            {data.kind === "model" && <p className="text-sm text-muted-foreground">A model keeps what it learned. To change its settings or its data, train a new one from a step.</p>}
            {(data.kind === "dashboard" || data.kind === "model") && (
              <Link href={data.href} className={buttonVariants({ size: "sm" })}>
                {data.kind === "dashboard" ? "Open the dashboard" : "Open it: full report and what-if"}
                <ArrowRight />
              </Link>
            )}
            {data.kind === "step" && (
              <form
                className="grid gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  updateStep(node.id, cleanParams(data.type, params));
                }}
              >
                <div className="flex flex-wrap gap-2 border-b pb-3">
                  {type && type.fields.length > 0 && (
                    <Button type="submit" size="sm" disabled={saving || !changed || data.adding}>
                      {saving ? <LoaderCircle className="animate-spin" /> : <Save />}
                      Save and run
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={saving || data.adding}
                    onClick={() => {
                      removeStep(node.id);
                      onClose();
                    }}
                  >
                    <Trash2 />
                    Remove step
                  </Button>
                </div>
                <p className="text-sm text-muted-foreground">{type?.description ?? "This kind of step has no settings here."}</p>
                {/* Locked while the step is being added or run: the panel then starts again with its new data, and a choice made meanwhile would be lost. */}
                <fieldset disabled={data.adding || data.running} className="grid gap-3 disabled:opacity-60">
                  {fields
                    .filter((field) => field.name !== ALSO_COLUMNS)
                    .map((field) => (
                      <FieldControl key={field.name} field={field} params={params} columns={incoming} sources={sources} onChange={(changes) => setParams({ ...params, ...changes })} />
                    ))}
                  {type?.fields.length === 0 && <p className="text-sm">Nothing to set: this step works on the whole table.</p>}
                  {also && data.kind === "step" && <MoreColumns field={also} stepType={data.type} params={params} columns={incoming} sources={sources} onChange={(changes) => setParams({ ...params, ...changes })} />}
                </fieldset>
              </form>
            )}
          </Section>
        )}

        {/* Right: what the node produces. A table for the file and the steps, its results for a model. */}
        {data.kind === "model" && (
          <Section title="Output" hint="What the model learned, checked on rows it had never seen.">
            <ModelReportView report={data.report} />
          </Section>
        )}
        {tab === "changes" ? null : picked ? (
          <PickedRows key={JSON.stringify(picked)} datasetId={datasetId} at={data.at} picked={picked} onClose={() => setPicked(null)} className="p-4" />
        ) : (
          producesData && (
            <DataSection
              title="Output"
              hint="What the next nodes receive. Click a cell to change it; the menus of the rows and columns remove or add them. Each change is kept in an edit step."
              table={output}
              empty={data.adding ? "It runs as soon as it is added." : (data.error ?? "This step produced no data.")}
              // Not while it runs: the table shown is about to be replaced, and positions in it with it.
              onEdit={data.status === "ok" && !data.adding && !data.running && !saving ? (edit) => editTable(node.id, edit) : undefined}
            />
          )
        )}
      </div>
    </>
  );
}

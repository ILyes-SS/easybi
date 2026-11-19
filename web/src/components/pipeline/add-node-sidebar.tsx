"use client";

import { BrainCircuit, ChevronRight, LayoutDashboard, Lightbulb, Search } from "lucide-react";
import { useState } from "react";
import { IssueList, mergeable, useRemovedSuggestions } from "@/components/quality/issue-list";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { Fix, Issue } from "@/lib/engine/types";
import { ALSO_COLUMNS, moreColumns, STEP_TYPES } from "@/lib/pipeline/step-types";
import { FILE, UNLINKED } from "@/lib/pipeline/steps";
import { type Place, usePipeline } from "./pipeline-context";

/**
 * The sidebar that opens to add a node: after a node, on a link (`place.before`),
 * or on its own (`place.after` = "none", linked by hand afterwards). It offers
 * the fixes for the quality problems of the data at that place, every kind of
 * step, and a dashboard or a prediction model, all filtered by a search box.
 * @param title the name of the node the new one reads from.
 * @param issuesAt the quality problems of the data a node produces, as the canvas received them:
 * undefined while the canvas does not have that node yet, null when it produced no data.
 * @param stepAt the kind and settings of a step node (a fix of the same kind joins it), undefined for other nodes.
 */
export function AddNodeSidebar({ place, title, issuesAt, stepAt, onClose }: { place: Place | null; title: string; issuesAt: (nodeId: string) => Issue[] | null | undefined; stepAt: StepAt; onClose: () => void }) {
  return (
    <Dialog open={place !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="top-0 right-0 left-auto flex h-dvh max-h-dvh w-full max-w-md translate-x-0 translate-y-0 flex-col gap-0 rounded-none p-0 data-open:slide-in-from-right-8 data-open:zoom-in-100 sm:max-w-md">
        {/* A new key for each place: the search and the fixes start again. */}
        {place && <SidebarBody key={`${place.after}>${place.before ?? ""}`} place={place} title={title} issuesAt={issuesAt} stepAt={stepAt} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

type StepAt = (nodeId: string) => Fix["step"] | undefined;

function SidebarBody({ place: start, title, issuesAt, stepAt, onClose }: { place: Place; title: string; issuesAt: (nodeId: string) => Issue[] | null | undefined; stepAt: StepAt; onClose: () => void }) {
  const { addStep, addSteps, updateStep, addDashboard, trainModel, pending } = usePipeline();
  const [query, setQuery] = useState("");
  // After a fix, the next one goes after it: the place moves on while the sidebar stays open.
  const [place, setPlace] = useState(start);
  const [fixed, setFixed] = useState(0);
  // Right after a fix, the canvas does not have the new step yet: its problems are guessed as
  // the ones before, minus the one just fixed, until the real ones arrive.
  const [guessed, setGuessed] = useState<Issue[] | null>(null);
  // After such a fix, the node still shows its old problems until the server sends new ones.
  const [stale, setStale] = useState<Issue[] | null | undefined>(undefined);
  const known = issuesAt(place.after);
  const issues = known === undefined || known === stale ? guessed : known;
  const alone = place.after === UNLINKED;
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (...texts: string[]) => words.every((word) => texts.some((text) => text.toLowerCase().includes(word)));
  // A file node reads nothing, so it is only offered on its own.
  const steps = Object.entries(STEP_TYPES).filter(([type, { label, description }]) => (type !== FILE || alone) && matches(label, description));
  const builds = [
    { key: "dashboard", label: "Dashboard", description: "Charts and indicators on this data.", icon: LayoutDashboard, tint: "text-violet-600 dark:text-violet-400", pick: () => addDashboard(place.after) },
    { key: "model", label: "Prediction model", description: "Predict a column, or forecast a trend, from this data.", icon: BrainCircuit, tint: "text-sky-600 dark:text-sky-400", pick: () => trainModel(place.after) },
  ].filter((build) => matches(build.label, build.description));

  const where = alone ? "On its own: link it to a node afterwards." : place.before ? `Between "${title}" and the node after it.` : `After "${title}".`;
  const choose = (pick: () => void) => {
    pick();
    onClose();
  };

  return (
    <>
      <header className="space-y-3 border-b p-4 pr-12">
        <div>
          <DialogTitle>Add a node</DialogTitle>
          <DialogDescription>{fixed > 0 ? `${fixed} fix${fixed > 1 ? "es" : ""} added. Next ones go after it.` : where}</DialogDescription>
        </div>
        <label className="relative block">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search a step, a fix…" aria-label="Search" className="pl-8" />
        </label>
      </header>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
        {!alone && (
          <Fixes
            issues={issues}
            matches={matches}
            searching={words.length > 0}
            onApply={async (issue, fix) => {
              if (pending) return; // one change at a time
              const left = (issues ?? []).filter((other) => other !== issue);
              // A fix of the same kind as the step it goes after joins that step, rather than making another node.
              // Not on a link: the new step would then sit between two nodes, not after this one.
              const target = place.before ? undefined : stepAt(place.after);
              if (target && target.type === fix.step.type && mergeable(target.type)) {
                updateStep(place.after, { ...target.params, [ALSO_COLUMNS]: [...moreColumns(target.params), fix.step.params] });
                setStale(known);
                setGuessed(left);
                setFixed(fixed + 1);
                return;
              }
              // quiet: stay here instead of opening the new step's panel, to go on with the next fix.
              const stepId = await addStep(fix.step.type, place, fix.step.params, true);
              if (stepId) {
                setGuessed(left);
                setPlace({ ...place, after: stepId });
                setFixed(fixed + 1);
              }
            }}
            onApplyAll={async (chain) => {
              if (pending) return;
              // Every problem gets its recommended fix, in a row: nothing is left to fix here.
              if (await addSteps(chain, place, true)) onClose();
            }}
          />
        )}

        {/* A dashboard or a model reads data: it hangs from a node, never on a link nor on its own. */}
        {!alone && !place.before && builds.length > 0 && (
          <Group title="Build on this data">
            {builds.map((build) => (
              <Choice key={build.key} icon={<build.icon className={`size-5 ${build.tint}`} />} label={build.label} description={build.description} disabled={pending} onPick={() => choose(build.pick)} />
            ))}
          </Group>
        )}
        {(alone || place.before) && !words.length && (
          <p className="text-xs text-muted-foreground">Dashboards and prediction models are added after a node, with its &quot;+&quot;.</p>
        )}

        <Group title="Steps">
          {steps.map(([type, { label, description, icon: Icon, color }]) => (
            <Choice key={type} icon={<Icon className={`size-5 ${color}`} />} label={label} description={description} disabled={pending} onPick={() => choose(() => void addStep(type, place))} />
          ))}
        </Group>

        {steps.length === 0 && builds.length === 0 && <p className="text-sm text-muted-foreground">Nothing matches &quot;{query}&quot;.</p>}
      </div>
    </>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  if (!children || (Array.isArray(children) && children.length === 0)) return null;
  return (
    <section className="space-y-1.5">
      <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h3>
      <ul className="space-y-0.5">{children}</ul>
    </section>
  );
}

function Choice({ icon, label, description, disabled, onPick }: { icon: React.ReactNode; label: string; description: string; disabled: boolean; onPick: () => void }) {
  return (
    <li>
      <button
        type="button"
        disabled={disabled}
        onClick={onPick}
        className="flex w-full items-start gap-3 rounded-lg p-2 text-left hover:bg-muted focus-visible:bg-muted focus-visible:outline-none disabled:opacity-50"
      >
        <span className="mt-0.5 shrink-0">{icon}</span>
        <span>
          <span className="block text-sm font-medium">{label}</span>
          <span className="block text-xs text-muted-foreground">{description}</span>
        </span>
      </button>
    </li>
  );
}

/**
 * The quality problems of the data where the node goes, each with its one-click
 * fix. Folded by default; it opens by itself while searching finds a fix.
 */
function Fixes({ issues, matches, searching, onApply, onApplyAll }: { issues: Issue[] | null; matches: (...texts: string[]) => boolean; searching: boolean; onApply: (issue: Issue, fix: Fix) => void; onApplyAll: (chain: Fix["step"][]) => void }) {
  const { datasetId } = usePipeline();
  const [isRemoved] = useRemovedSuggestions(datasetId);
  const count = (issues ?? []).filter((issue) => !isRemoved(issue)).length;
  const shown = (issues ?? []).filter((issue) => matches(issue.message, ...issue.fixes.map((fix) => fix.label)));
  if (searching && shown.length === 0) return null; // while searching, an empty list is just noise
  return (
    <details open={searching || undefined} className="group/fixes rounded-xl border">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 p-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-3.5 transition-transform group-open/fixes:rotate-90" />
        <Lightbulb className="size-3.5 text-amber-500" />
        Suggested fixes
        <span className="ml-auto font-normal normal-case">{issues === null ? "no data here" : `${count} problem${count === 1 ? "" : "s"}`}</span>
      </summary>
      <div className="px-3 pb-3">
        {issues === null ? (
          <p className="text-sm text-muted-foreground">This node has no data: it did not run. Fix it first.</p>
        ) : (
          <IssueList datasetId={datasetId} issues={shown} onApply={(fix) => onApply(shown.find((issue) => issue.fixes.includes(fix))!, fix)} onApplyAll={onApplyAll} />
        )}
      </div>
    </details>
  );
}

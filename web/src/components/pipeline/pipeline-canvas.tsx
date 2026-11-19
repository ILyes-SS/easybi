"use client";

import { Background, type Connection, Controls, MiniMap, Panel, ReactFlow, SelectionMode, useNodesState, useReactFlow } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { LoaderCircle, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { TrainForm } from "@/components/ml/train-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { StepParams } from "@/lib/engine/types";
import { COLUMN_WIDTH, type FlowEdge, NODE_ROOM, NODE_SIZE, type PipelineNode, ROW_HEIGHT } from "@/lib/pipeline/build-graph";
import { defaultParams, EDIT_TABLE, STEP_TYPES, type TableEdit } from "@/lib/pipeline/step-types";
import { type Layout, UNLINKED } from "@/lib/pipeline/steps";
import { useAction } from "@/lib/use-action";
import { FlowEdgeView } from "./flow-edge";
import { forgetLoaded } from "./load";
import { NodePanel } from "./node-panel";
import { type PipelineActions, PipelineContext, type Place, usePipeline } from "./pipeline-context";
import { PipelineNodeView } from "./pipeline-node";
import { AddNodeSidebar } from "./add-node-sidebar";

// Declared outside the component: React Flow wants the same objects on every render.
const nodeTypes = { pipeline: PipelineNodeView };
const edgeTypes = { flow: FlowEdgeView };
const noSubscription = () => () => {}; // nothing to listen to: "live" changes only once, when the page becomes interactive
const MINIMAP_COLORS = { ok: "#10b981", error: "#ef4444", skipped: "#a1a1aa" };

/**
 * The pipeline of a dataset as a canvas of connected nodes, in the spirit of n8n.
 *
 * - click a node: its panel opens (input, settings, output)
 * - drag from a node's right dot to another node's left dot: that node now reads from it
 * - "+" under a node or on a link: add a step there; "×" on a link: delete it
 * - drag a node: its new place is remembered; Ctrl + drag on the background selects several, to move them together
 *
 * The server owns the pipeline. Every change is sent to it, the engine runs
 * the pipeline again, and the page comes back with fresh `nodes` and `edges`.
 * Meanwhile the canvas already shows the expected result (optimistic UI): the
 * link is drawn, the node is gone... If the server refuses, the canvas goes
 * back to what the server last sent.
 */
export function PipelineCanvas(props: { datasetId: string; datasets: { id: string; name: string }[]; nodes: PipelineNode[]; edges: FlowEdge[] }) {
  const { datasetId, nodes: fresh } = props;
  const router = useRouter();
  // The server does not know the theme and draws the canvas light. The first
  // render in the browser must match it (React keeps the server's HTML), so the
  // real theme is only applied once the page is live.
  const live = useSyncExternalStore(noSubscription, () => true, () => false);
  const { resolvedTheme } = useTheme();
  const colorMode = live && resolvedTheme === "dark" ? "dark" : "light";
  const { run, pending } = useAction();
  const [openId, setOpenId] = useState<string | null>(null);
  const [trainAt, setTrainAt] = useState<string | null>(null);
  const [adder, setAdder] = useState<Place | null>(null); // where the "Add a node" sidebar adds, when it is open

  // The canvas keeps its own copy of the nodes so they can be dragged, and its
  // own guess of the links while a change is on its way (`guess`). Both are
  // dropped for the server's version whenever a new one arrives.
  const [nodes, setNodes, onNodesChange] = useNodesState(fresh);
  const [guess, setGuess] = useState<FlowEdge[] | null>(null);
  const [shown, setShown] = useState(fresh);
  if (shown !== fresh) {
    forgetLoaded(); // what was loaded for the old version (reports, issues) may be out of date
    setShown(fresh);
    setNodes(fresh);
    setGuess(null);
  }
  const edges = guess ?? props.edges;

  /** Send a change to the server; if it is refused, forget the optimistic picture. */
  async function send(url: string, method: "POST" | "PATCH" | "DELETE", body?: object) {
    const response = await run(url, method, body);
    if (!response) {
      setNodes(fresh);
      setGuess(null);
    }
    return response;
  }
  const stepsUrl = `/api/datasets/${datasetId}/steps`;
  const guessedLink = (source: string, target: string, port?: "other"): FlowEdge => ({
    id: `guess:${source}->${target}:${port ?? ""}`, source, target, targetHandle: port, type: "flow", animated: true,
    data: { rows: null, insertable: false, removable: false, port },
  });

  async function addStep(type: string, place: Place, params?: StepParams, quiet?: boolean) {
    return addSteps([{ type, params: params ?? defaultParams(type) }], place, quiet);
  }

  /** Add steps in a row at `place`, each reading the one before (see `PipelineActions.addSteps`). */
  async function addSteps(chain: { type: string; params: StepParams }[], place: Place, quiet?: boolean) {
    const { after, before } = place;
    const width = COLUMN_WIDTH * chain.length; // the room the new nodes take, side by side
    const alone = after === UNLINKED;
    // The node it reads from (just after a fix, it may still be one being added: it has its place already).
    const from = nodes.find((node) => node.id === after)?.position;
    let position = alone || !from ? (place.position ?? { x: 0, y: 0 }) : { x: from.x + COLUMN_WIDTH, y: from.y };
    // Every node's place is saved with the new step. Places that were only computed so far
    // (never dragged) would otherwise shift when the pipeline changes shape, and land on the new node.
    const moved: Layout = Object.fromEntries(nodes.filter((node) => !node.data.adding).map((node) => [node.id, node.position]));
    if (before && !alone) {
      // Inserting on a link: the new node takes the place of the node after it,
      // and that node moves one column right with everything that follows it.
      position = nodes.find((node) => node.id === before)!.position;
      const pushed = new Set([before]);
      // A link's target follows its source. Repeat until no new node is found.
      for (let size = 0; size !== pushed.size; ) {
        size = pushed.size;
        for (const edge of edges) if (pushed.has(edge.source)) pushed.add(edge.target);
      }
      for (const node of nodes) if (pushed.has(node.id)) moved[node.id] = { x: node.position.x + width, y: node.position.y };
    } else {
      // Adding after a node: go down until the spot is free.
      const taken = (spot: { x: number; y: number }) => nodes.some((node) => Math.abs(node.position.x - spot.x) < NODE_ROOM.x && Math.abs(node.position.y - spot.y) < NODE_ROOM.y);
      while (taken(position)) position = { x: position.x, y: position.y + ROW_HEIGHT };
    }
    // ponytail: only the first new node looks for a free spot; the others follow it to the right.
    const positions = chain.map((_, index) => ({ x: position.x + index * COLUMN_WIDTH, y: position.y }));
    // Optimistic: the new nodes are drawn at once, grey and linked, with the ids the server will give them.
    const ids = chain.map(() => crypto.randomUUID());
    const added: PipelineNode[] = chain.map((step, index) => ({
      id: ids[index], type: "pipeline", position: positions[index], draggable: false,
      data: { kind: "step", at: ids[index], type: step.type, params: step.params, reads: index ? ids[index - 1] : after, title: STEP_TYPES[step.type]?.label ?? step.type, subtitle: "Adding…", status: "skipped", adding: true },
    }));
    setNodes([...nodes.map((node) => (moved[node.id] ? { ...node, position: moved[node.id] } : node)), ...added]);
    const links = ids.slice(1).map((id, index) => guessedLink(ids[index], id));
    if (!alone) links.unshift(guessedLink(after, ids[0]));
    if (before && !alone) links.push(guessedLink(ids.at(-1)!, before));
    setGuess([...edges.filter((edge) => !(before && edge.source === after && edge.target === before)), ...links]);
    if (!quiet) setOpenId(ids.at(-1)!); // its panel opens at once; its data follows

    const response = await send(stepsUrl, "POST", { chain, after, before: alone ? undefined : before, positions, moved, ids });
    if (!response) {
      setOpenId(null);
      return null;
    }
    const { id } = await response.json();
    if (!quiet && id !== ids.at(-1)) setOpenId(id); // the server chose another id (it should not happen)
    return id as string;
  }

  function updateStep(stepId: string, params: StepParams) {
    setNodes(nodes.map((node) => (node.id === stepId && node.data.kind === "step" ? { ...node, data: { ...node.data, params, subtitle: "Running…", running: true } } : node)));
    void send(stepsUrl, "PATCH", { stepId, params });
  }

  function editTable(nodeId: string, edit: TableEdit) {
    const node = nodes.find((candidate) => candidate.id === nodeId);
    if (node?.data.kind === "step" && node.data.type === EDIT_TABLE) {
      const edits = Array.isArray(node.data.params.edits) ? node.data.params.edits : [];
      updateStep(nodeId, { ...node.data.params, edits: [...edits, edit] as StepParams[] });
      return;
    }
    // On its one outgoing link, so what follows sees the edit; with none or several, a new branch.
    const next = edges.filter((edge) => edge.source === nodeId && edge.data?.insertable);
    void addStep(EDIT_TABLE, { after: nodeId, before: next.length === 1 ? next[0].target : undefined }, { edits: [edit] as StepParams[] });
  }

  function removeStep(stepId: string) {
    setNodes(nodes.filter((node) => node.id !== stepId));
    setGuess(edges.filter((edge) => edge.source !== stepId && edge.target !== stepId));
    void send(`${stepsUrl}?stepId=${stepId}`, "DELETE");
  }

  /** A link was drawn by hand (or deleted, with source "none"): the target node now reads from the source node. */
  function link(source: string, target: string, port?: "other") {
    if (source === target) return;
    // A node has one link per input: the new one replaces the old one.
    const others = edges.filter((edge) => !(edge.target === target && edge.data?.port === port));
    setGuess(source === UNLINKED ? others : [...others, guessedLink(source, target, port)]);
    void send(`/api/datasets/${datasetId}/connections`, "POST", { from: source, to: target, port });
  }

  async function addDashboard(nodeId: string) {
    const response = await send("/api/dashboards", "POST", { datasetId, stepId: nodeId });
    if (response) setOpenId(`dashboard:${(await response.json()).id}`);
  }

  const actions: PipelineActions = {
    datasetId,
    datasets: props.datasets,
    pending,
    open: setOpenId,
    openAdder: setAdder,
    addStep,
    addSteps,
    updateStep,
    editTable,
    removeStep,
    removeLink: (edge) => link(UNLINKED, edge.target, edge.data?.port),
    addDashboard,
    trainModel: setTrainAt,
  };

  /** Remember where nodes were dropped. Nothing has to be recomputed, so the page is not reloaded. */
  async function savePositions(moved: PipelineNode[]) {
    const body = JSON.stringify(Object.fromEntries(moved.map((node) => [node.id, node.position])));
    const response = await fetch(`/api/datasets/${datasetId}/layout`, { method: "PUT", headers: { "Content-Type": "application/json" }, body }).catch(() => null);
    if (!response?.ok) toast.error("The new positions could not be saved");
  }

  function clicked(event: React.MouseEvent, node: PipelineNode) {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return; // selecting several nodes, not opening one
    if (node.data.kind === "external") router.push(node.data.href); // another dataset: open its own pipeline
    else setOpenId(node.id);
  }

  /** The quality problems of a node's data, as the server sent them (see `AddNodeSidebar`). */
  function issuesAt(nodeId: string) {
    const node = nodes.find((candidate) => candidate.id === nodeId && !candidate.data.adding);
    if (!node) return undefined;
    return node.data.status === "ok" && "issues" in node.data ? (node.data.issues ?? []) : null;
  }

  /** The kind and settings of a step node, even one still being added (they are known already). */
  function stepAt(nodeId: string) {
    const node = nodes.find((candidate) => candidate.id === nodeId);
    return node?.data.kind === "step" ? { type: node.data.type, params: node.data.params } : undefined;
  }

  const openNode = nodes.find((node) => node.id === openId) ?? null;
  const parentId = edges.find((edge) => edge.target === openId && !edge.data?.port)?.source;
  const trainNode = nodes.find((node) => node.id === trainAt);
  const stepIds = new Set(nodes.filter((node) => node.data.kind === "step").map((node) => node.id));

  return (
    <PipelineContext value={actions}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        colorMode={colorMode}
        fitView
        fitViewOptions={{ maxZoom: 1, padding: 0.15 }}
        minZoom={0.2}
        onNodeClick={clicked}
        // Ctrl (⌘ on a Mac) and drag on the background: a rectangle that selects the nodes it touches, to move them together.
        selectionKeyCode={["Control", "Meta"]}
        selectionMode={SelectionMode.Partial}
        multiSelectionKeyCode="Shift"
        onConnect={({ source, target, targetHandle }: Connection) => link(source, target, targetHandle === "other" ? "other" : undefined)}
        onNodeDragStop={(_event, _node, dragged) => savePositions(dragged)}
        deleteKeyCode={null} // steps and links are removed with their own buttons, which ask the server
        edgesFocusable={false}
      >
        <Background gap={20} />
        {pending && (
          <Panel position="top-center" className="flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-sm shadow-sm">
            <LoaderCircle className="size-4 animate-spin" />
            Running the pipeline…
          </Panel>
        )}
        <Panel position="top-left">
          <AddNodeButton />
        </Panel>
        <Controls showInteractive={false} fitViewOptions={{ maxZoom: 1, padding: 0.15 }} />
        <MiniMap position="bottom-right" pannable zoomable className="max-sm:hidden" nodeColor={(node: PipelineNode) => MINIMAP_COLORS[node.data.status]} />
      </ReactFlow>
      <AddNodeSidebar place={adder} title={nodes.find((node) => node.id === adder?.after)?.data.title ?? ""} issuesAt={issuesAt} stepAt={stepAt} onClose={() => setAdder(null)} />
      <NodePanel node={openNode} parent={nodes.find((node) => node.id === parentId) ?? null} steps={nodes.filter((node) => stepIds.has(node.id) && !node.data.adding)} onClose={() => setOpenId(null)} />

      {/* Training a model from the canvas: the same form as the Predictions page; the model then appears as a node. */}
      <Dialog open={trainNode !== undefined} onOpenChange={(open) => !open && setTrainAt(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Train a prediction model</DialogTitle>
            <DialogDescription>It learns from the data coming out of &quot;{trainNode?.data.title}&quot;.</DialogDescription>
          </DialogHeader>
          {trainNode && "columns" in trainNode.data && (
            <TrainForm
              datasetId={datasetId}
              stepId={trainNode.id}
              columns={trainNode.data.columns ?? []}
              onTrained={(modelId) => {
                setTrainAt(null);
                setOpenId(`model:${modelId}`);
                router.refresh();
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </PipelineContext>
  );
}

/** "Add a node": a step on its own, in the middle of the screen, to be linked by hand. Inside the canvas, to know where its middle is. */
function AddNodeButton() {
  const { openAdder, pending } = usePipeline();
  const { screenToFlowPosition } = useReactFlow();
  return (
    <Button
      variant="outline"
      disabled={pending}
      className="bg-card shadow-sm"
      onClick={(event) => {
        const canvas = (event.currentTarget.closest(".react-flow") as HTMLElement).getBoundingClientRect();
        // The node's top-left corner, so that the node itself is centred.
        const middle = screenToFlowPosition({ x: canvas.left + canvas.width / 2, y: canvas.top + canvas.height / 2 });
        openAdder({ after: UNLINKED, position: { x: Math.round(middle.x - NODE_SIZE / 2), y: Math.round(middle.y - NODE_SIZE / 2) } });
      }}
    >
      <Plus />
      Add a node
    </Button>
  );
}

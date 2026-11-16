"use client";

import { CloudUpload, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { useAction } from "@/lib/use-action";
import { ACCEPTED_FILES } from "./file-upload";

/**
 * The canvas of a workflow that has no file yet: one node, drawn like the
 * file node it will become. Dropping or choosing a file on it uploads the
 * workflow's first file, and the full canvas appears.
 */
export function EmptyWorkflow({ datasetId }: { datasetId: string }) {
  const { run, pending } = useAction();
  const [dragging, setDragging] = useState(false);

  function upload(file: File) {
    const form = new FormData();
    form.append("file", file);
    void run(`/api/datasets/${datasetId}/file`, "POST", form, `Now using ${file.name}`);
  }

  return (
    <div className="grid h-full place-items-center bg-[radial-gradient(var(--border)_1px,transparent_1px)] [background-size:20px_20px]">
      <label
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          const file = event.dataTransfer.files[0];
          if (file && !pending) upload(file);
        }}
        className="group flex cursor-pointer flex-col items-center gap-2 text-center"
      >
        <input
          type="file"
          accept={ACCEPTED_FILES}
          className="peer sr-only"
          disabled={pending}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) upload(file);
            event.target.value = "";
          }}
        />
        <span
          className={`grid size-16 place-items-center rounded-l-[2rem] rounded-r-xl border-2 border-dashed bg-card shadow-sm transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-ring group-hover:border-primary ${dragging ? "border-primary bg-primary/10" : ""}`}
        >
          {pending ? <LoaderCircle className="size-7 animate-spin" /> : <CloudUpload className="size-7 text-primary" />}
        </span>
        <span className="text-sm font-medium">{pending ? "Reading the file…" : "Upload a file"}</span>
        <span className="max-w-60 text-xs text-muted-foreground">Drop a file on this node, or click it. CSV, Excel, JSON or a SQL dump. Add more files later with &quot;Add a node&quot;.</span>
      </label>
    </div>
  );
}

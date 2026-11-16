"use client";

import { CloudUpload, LoaderCircle, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export const ACCEPTED_FILES = ".csv,.tsv,.txt,.xlsx,.xls,.json,.sql";

/**
 * Where a file node gets its file: drop it, or click to choose it.
 * @param current the name of the file it has, if any.
 * @param onRemove remove the whole node (shown only when given).
 */
export function FileUpload({ current, onUpload, onRemove, pending }: { current: string | null; onUpload: (file: File) => void; onRemove?: () => void; pending: boolean }) {
  const [dragging, setDragging] = useState(false);
  return (
    <div className="grid gap-2">
      {/* A <label> around a file input: clicking and keyboard use work natively. */}
      <label
        onDragOver={(event) => {
          event.preventDefault(); // required, otherwise the browser opens the file
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          const file = event.dataTransfer.files[0];
          if (file && !pending) onUpload(file);
        }}
        className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed p-4 text-sm transition-colors focus-within:ring-2 focus-within:ring-ring ${
          dragging ? "border-primary bg-primary/5" : "border-border hover:border-primary/50 hover:bg-muted/50"
        }`}
      >
        <input
          type="file"
          accept={ACCEPTED_FILES}
          className="sr-only"
          disabled={pending}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onUpload(file);
            event.target.value = ""; // so the same file can be chosen again
          }}
        />
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
          {pending ? <LoaderCircle className="size-5 animate-spin" /> : <CloudUpload className="size-5" />}
        </span>
        <span>
          <span className="block font-medium">{current ? `File: ${current}` : "Upload a file"}</span>
          <span className="block text-muted-foreground">
            {current ? "Drop another file here, or click, to replace it." : "Drop a file here, or click to choose it. CSV, Excel, JSON or a SQL dump, up to 50 MB."}
          </span>
        </span>
      </label>
      {onRemove && (
        <Button type="button" variant="outline" size="sm" className="justify-self-start" disabled={pending} onClick={onRemove}>
          <Trash2 />
          Remove this file node
        </Button>
      )}
    </div>
  );
}

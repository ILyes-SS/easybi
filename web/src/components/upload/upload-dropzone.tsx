"use client";

import { CloudUpload, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

/** Drag-and-drop (or click) area that uploads one file and opens its pipeline. */
export function UploadDropzone() {
  const router = useRouter();
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null); // name of the file being imported
  // True while the pipeline page is loading, so the spinner stays until we actually leave.
  const [opening, startOpening] = useTransition();
  const busy = uploading !== null || opening;

  async function upload(file: File) {
    setUploading(file.name);
    const form = new FormData();
    form.append("file", file);
    try {
      const response = await fetch("/api/datasets", { method: "POST", body: form });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      startOpening(() => router.push(`/datasets/${body.id}`));
    } catch (error) {
      toast.error("We could not import this file", { description: (error as Error).message });
    } finally {
      // Always reset: Next.js keeps this page's state alive after navigating away,
      // so a leftover value would still say "Reading..." when the user comes back.
      setUploading(null);
    }
  }

  // A <label> around a file input: clicking and keyboard use work natively.
  return (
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
        if (file && !busy) upload(file);
      }}
      className={`flex cursor-pointer flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors focus-within:ring-2 focus-within:ring-ring ${
        dragging ? "border-primary bg-primary/5" : "border-border hover:border-primary/50 hover:bg-muted/50"
      }`}
    >
      <input
        type="file"
        accept=".csv,.tsv,.txt,.xlsx,.xls,.json,.sql"
        className="sr-only"
        disabled={busy}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) upload(file);
          event.target.value = ""; // allow choosing the same file again after an error
        }}
      />
      <span className="grid size-14 place-items-center rounded-full bg-primary/10 text-primary">
        {busy ? <LoaderCircle className="size-7 animate-spin" /> : <CloudUpload className="size-7" />}
      </span>
      {busy ? (
        <>
          <p className="font-medium">{uploading ? `Reading ${uploading}…` : "Opening its pipeline…"}</p>
          <p className="text-sm text-muted-foreground">Detecting columns and checking data quality.</p>
        </>
      ) : (
        <>
          <p className="font-medium">
            Drop a file here, or <span className="text-primary underline underline-offset-4">browse</span>
          </p>
          <p className="text-sm text-muted-foreground">CSV, Excel, JSON or a SQL dump, up to 50 MB. Formats are detected for you.</p>
        </>
      )}
    </label>
  );
}

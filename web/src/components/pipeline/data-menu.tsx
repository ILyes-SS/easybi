"use client";

import { ChevronDown, Eye, EyeOff, FileUp, History, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useAction } from "@/lib/use-action";

type Run = { id: string; status: string; message: string; createdAt: string };
type HistoryData = { watchFile: string | null; inbox: string[]; runs: Run[] };

/**
 * "Data" menu of the pipeline toolbar: give the dataset a new version of its
 * file (by hand, or by watching a file of the inbox folder) and read the
 * history of those changes. The pipeline runs again on every new version.
 */
export function DataMenu({ datasetId, watchFile }: { datasetId: string; watchFile: string | null }) {
  const { run, pending } = useAction();
  const fileInput = useRef<HTMLInputElement>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [inbox, setInbox] = useState<string[] | null>(null);
  const url = `/api/datasets/${datasetId}`;

  /** A new version chosen by hand. Sent as a form, like the first upload. */
  async function upload(file: File) {
    const form = new FormData();
    form.append("file", file);
    const toastId = toast.loading(`Reading ${file.name}…`);
    const response = await fetch(`${url}/file`, { method: "POST", body: form }).catch(() => null);
    const body = await response?.json().catch(() => null);
    if (!response?.ok) return void toast.error("This file was not used", { id: toastId, description: body?.error });
    toast.success(`Now using ${file.name}`, { id: toastId, description: body.failed ? `${body.failed} steps could not run on it: see the red nodes.` : "The pipeline ran again on it." });
    run(url, "PATCH", {}); // nothing to change: only reloads the canvas with the new data
  }

  async function checkNow() {
    const response = await run("/api/automation", "POST");
    const result = await response?.json();
    if (result) toast.success(result.updated ? "A new version of the file was imported" : "No change found in the watched files");
  }

  return (
    <>
      <DropdownMenu onOpenChange={(open) => open && fetch(`${url}/history`).then(async (response) => response.ok && setInbox((await response.json()).inbox))}>
        <DropdownMenuTrigger render={<Button size="sm" variant="outline" disabled={pending} />}>
          <RefreshCw />
          Data
          <ChevronDown />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          <DropdownMenuItem onClick={() => fileInput.current?.click()}>
            <FileUp />
            Upload a new version of the file…
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setHistoryOpen(true)}>
            <History />
            History of changes
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuLabel className="whitespace-normal">
              {watchFile ? `Watching "${watchFile}" in the inbox folder` : "Watch a file of the inbox folder: when it changes, it is imported"}
            </DropdownMenuLabel>
            {(inbox ?? []).filter((name) => name !== watchFile).map((name) => (
              <DropdownMenuItem key={name} onClick={() => run(url, "PATCH", { watchFile: name }, `Now watching ${name}`)}>
                <Eye />
                {name}
              </DropdownMenuItem>
            ))}
            {inbox?.length === 0 && <p className="px-2 py-1 text-xs text-muted-foreground">The inbox folder is empty. Put a file in it (the folder &quot;inbox&quot; next to &quot;web&quot;).</p>}
            {watchFile && (
              <>
                <DropdownMenuItem onClick={checkNow}>
                  <RefreshCw />
                  Check for a change now
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => run(url, "PATCH", { watchFile: null }, "No longer watching a file")}>
                  <EyeOff />
                  Stop watching
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <input
        ref={fileInput}
        type="file"
        accept=".csv,.tsv,.txt,.xlsx,.xls,.json,.sql"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) upload(file);
          event.target.value = ""; // so the same file can be chosen again
        }}
      />
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>History of changes</DialogTitle>
            <DialogDescription>Every time this dataset received a new version of its file, and how its pipeline ran on it.</DialogDescription>
          </DialogHeader>
          {historyOpen && <HistoryList url={`${url}/history`} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

function HistoryList({ url }: { url: string }) {
  const [data, setData] = useState<HistoryData | null>(null);
  useEffect(() => {
    fetch(url).then(async (response) => response.ok && setData(await response.json()));
  }, [url]);
  if (!data) return <Skeleton className="h-32 rounded-xl" />;
  if (data.runs.length === 0) return <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">Nothing yet: the file is still the one first imported.</p>;
  return (
    <ol className="max-h-[60vh] divide-y overflow-y-auto rounded-xl border">
      {data.runs.map((entry) => (
        <li key={entry.id} className="flex gap-3 px-3 py-2 text-sm">
          <span className={`mt-1.5 size-2 shrink-0 rounded-full ${entry.status === "updated" ? "bg-emerald-500" : "bg-red-500"}`} />
          <span className="min-w-0 flex-1">
            {entry.message}
            <span className="block text-xs text-muted-foreground">
              {entry.status === "updated" ? "Updated" : "Problem"} · {new Date(entry.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}

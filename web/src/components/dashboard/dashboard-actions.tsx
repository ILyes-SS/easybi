"use client";

import { Copy, FileDown, FileUp, MoreHorizontal, Printer, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Filter } from "@/lib/dashboard/types";

/**
 * The "More" menu of a dashboard: duplicate, rebuild on a new file, export.
 * `filters` are the ones currently on screen, so exports show what the user sees.
 */
export function DashboardActions(props: { id: string; filters: Filter[]; onSuggest: () => void }) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const url = `/api/dashboards/${props.id}`;
  const exportUrl = `${url}/export?filters=${encodeURIComponent(JSON.stringify(props.filters))}`;

  /** Call a route that creates a dashboard, then open the new dashboard. */
  async function createAndOpen(route: string, body: FormData | undefined, working: string) {
    const toastId = toast.loading(working);
    try {
      const response = await fetch(`${url}/${route}`, { method: "POST", body });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      toast.dismiss(toastId);
      router.push(`/dashboards/${result.id}`);
    } catch (error) {
      toast.error("That did not work", { id: toastId, description: (error as Error).message });
    }
  }

  function replay(file: File) {
    const form = new FormData();
    form.append("file", file);
    createAndOpen("replay", form, `Building this dashboard on ${file.name}…`);
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" size="icon" aria-label="More actions" />}>
          <MoreHorizontal />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-auto">
          <DropdownMenuItem onClick={props.onSuggest}>
            <Sparkles />
            Suggest charts for this data
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => createAndOpen("duplicate", undefined, "Duplicating…")}>
            <Copy />
            Duplicate
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => fileInput.current?.click()}>
            <FileUp />
            Use with a new file…
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {/* Exports are plain links: the server builds the page, the browser downloads or prints it. */}
          <DropdownMenuItem render={<a href={exportUrl} download />}>
            <FileDown />
            Download as HTML
          </DropdownMenuItem>
          <DropdownMenuItem render={<a href={`${exportUrl}&print=1`} target="_blank" rel="noreferrer" />}>
            <Printer />
            Print or save as PDF
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <input
        ref={fileInput}
        type="file"
        accept=".csv,.tsv,.txt,.xlsx,.xls,.json"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) replay(file);
          event.target.value = "";
        }}
      />
    </>
  );
}

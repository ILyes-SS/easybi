"use client";

import { Folder, FolderInput, FolderMinus, FolderPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAction } from "@/lib/use-action";

/**
 * Button on a dataset card that files the dataset under a folder.
 * A folder is only a name written on the dataset: it exists as long as one dataset carries it.
 */
export function FolderMenu({ datasetId, name, folder, folders }: { datasetId: string; name: string; folder: string | null; folders: string[] }) {
  const { run, pending } = useAction();
  const move = (to: string | null) => run(`/api/datasets/${datasetId}`, "PATCH", { folder: to });

  function create() {
    // ponytail: native prompt. Swap for a styled dialog if it feels out of place.
    const typed = window.prompt("Name of the new folder");
    if (typed?.trim()) move(typed);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={`Move ${name} to a folder`} disabled={pending} />}>
        <FolderInput />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {folders
          .filter((other) => other !== folder)
          .map((other) => (
            <DropdownMenuItem key={other} onClick={() => move(other)}>
              <Folder />
              {other}
            </DropdownMenuItem>
          ))}
        {folders.some((other) => other !== folder) && <DropdownMenuSeparator />}
        <DropdownMenuItem onClick={create}>
          <FolderPlus />
          New folder…
        </DropdownMenuItem>
        {folder && (
          <DropdownMenuItem onClick={() => move(null)}>
            <FolderMinus />
            Take out of &quot;{folder}&quot;
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

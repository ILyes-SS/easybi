"use client";

import { LoaderCircle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAction } from "@/lib/use-action";

/** Trash button for a card in a list. Asks for confirmation, then calls DELETE on `url`. */
export function DeleteButton({ url, name }: { url: string; name: string }) {
  const { run, pending } = useAction();

  function remove() {
    // ponytail: native confirm dialog. Swap for a styled dialog if it feels out of place.
    if (!window.confirm(`Delete "${name}"? This cannot be undone.`)) return;
    run(url, "DELETE", undefined, `"${name}" was deleted`);
  }

  return (
    <Button variant="ghost" size="icon" aria-label={`Delete ${name}`} disabled={pending} onClick={remove}>
      {pending ? <LoaderCircle className="animate-spin" /> : <Trash2 />}
    </Button>
  );
}

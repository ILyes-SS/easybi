"use client";

import { LoaderCircle, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/** Trash button on a dataset card. Asks for confirmation, then deletes. */
export function DeleteDatasetButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);

  async function remove() {
    // ponytail: native confirm dialog. Swap for a styled dialog if it feels out of place.
    if (!window.confirm(`Delete "${name}"? This cannot be undone.`)) return;
    setDeleting(true);
    const response = await fetch(`/api/datasets/${id}`, { method: "DELETE" });
    if (response.ok) {
      toast.success(`"${name}" was deleted`);
      router.refresh(); // reload the list from the server
    } else {
      toast.error("We could not delete this dataset", { description: (await response.json()).error });
    }
    setDeleting(false);
  }

  return (
    <Button variant="ghost" size="icon" aria-label={`Delete ${name}`} disabled={deleting} onClick={remove}>
      {deleting ? <LoaderCircle className="animate-spin" /> : <Trash2 />}
    </Button>
  );
}

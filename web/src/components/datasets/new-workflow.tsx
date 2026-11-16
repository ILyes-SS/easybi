"use client";

import { LoaderCircle, Workflow } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Create an empty workflow and open its canvas, where its files are uploaded into file nodes. */
export function NewWorkflow() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [opening, startOpening] = useTransition();
  const busy = creating || opening;

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setCreating(true);
    try {
      const response = await fetch("/api/datasets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      startOpening(() => router.push(`/datasets/${body.id}`));
    } catch (error) {
      toast.error("We could not create this workflow", { description: (error as Error).message });
    } finally {
      setCreating(false);
    }
  }

  return (
    <form onSubmit={create} className="flex flex-wrap items-center gap-2">
      <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Name of the workflow" aria-label="Name of the workflow" maxLength={100} className="max-w-xs" />
      <Button type="submit" variant="outline" disabled={busy || !name.trim()}>
        {busy ? <LoaderCircle className="animate-spin" /> : <Workflow />}
        New empty workflow
      </Button>
    </form>
  );
}

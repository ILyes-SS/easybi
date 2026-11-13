"use client";

import { LoaderCircle, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useAction } from "@/lib/use-action";

/** Creates an empty dashboard on a dataset and opens it. */
export function NewDashboardButton({ datasetId }: { datasetId: string }) {
  const router = useRouter();
  const { run, pending } = useAction();

  async function create() {
    const response = await run("/api/dashboards", "POST", { datasetId });
    if (response) router.push(`/dashboards/${(await response.json()).id}`);
  }

  return (
    <Button size="sm" disabled={pending} onClick={create}>
      {pending ? <LoaderCircle className="animate-spin" /> : <Plus />}
      New dashboard
    </Button>
  );
}

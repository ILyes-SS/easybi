"use client"; // Error boundaries must be Client Components

import { TriangleAlert } from "lucide-react";
import { StateMessage } from "@/components/state-message";
import { Button } from "@/components/ui/button";

/** Shown when a page crashes unexpectedly (a bug, the database being unreachable...). */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <StateMessage icon={TriangleAlert} title="Something went wrong" tone="error">
      <p className="mb-4">This is a problem on our side, not with your data. Please try again.</p>
      <Button onClick={() => retry()}>Try again</Button>
    </StateMessage>
  );
}

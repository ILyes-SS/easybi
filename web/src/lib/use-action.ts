"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

/**
 * Shared behaviour of every button that changes something on the server:
 * call an API route, show the error as a toast if it fails, and otherwise
 * reload the page's data. `pending` stays true until the fresh data is on
 * screen, so buttons can show a spinner for the whole wait.
 */
export function useAction() {
  const router = useRouter();
  const [calling, setCalling] = useState(false);
  const [refreshing, startRefresh] = useTransition();

  /** @returns true if the call succeeded. */
  async function run(url: string, method: "POST" | "DELETE", body?: object, successMessage?: string): Promise<boolean> {
    setCalling(true);
    try {
      const response = await fetch(url, {
        method,
        headers: body && { "Content-Type": "application/json" },
        body: body && JSON.stringify(body),
      });
      if (!response.ok) throw new Error((await response.json()).error);
      if (successMessage) toast.success(successMessage);
      startRefresh(() => router.refresh());
      return true;
    } catch (error) {
      toast.error("That did not work", { description: (error as Error).message });
      return false;
    } finally {
      setCalling(false);
    }
  }

  return { run, pending: calling || refreshing };
}

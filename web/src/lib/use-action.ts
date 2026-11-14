"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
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
  // A ref changes immediately, unlike state: a double click fires its second
  // click before React has re-rendered the button as disabled.
  const running = useRef(false);

  /** @returns the response if the call succeeded, null otherwise (also when another call was still running). */
  async function run(url: string, method: "POST" | "PATCH" | "DELETE", body?: object, successMessage?: string): Promise<Response | null> {
    if (running.current) return null;
    running.current = true;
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
      return response;
    } catch (error) {
      toast.error("That did not work", { description: (error as Error).message });
      return null;
    } finally {
      running.current = false;
      setCalling(false);
    }
  }

  return { run, pending: calling || refreshing };
}

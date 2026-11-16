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

  /** @param body sent as JSON, or as it is when it is a FormData. @returns the response if the call succeeded, null otherwise (also when another call was still running). */
  async function run(url: string, method: "POST" | "PATCH" | "DELETE", body?: object, successMessage?: string): Promise<Response | null> {
    if (running.current) return null;
    running.current = true;
    setCalling(true);
    try {
      // A form (an uploaded file) goes as it is; anything else as JSON.
      const form = body instanceof FormData;
      const response = await fetch(url, {
        method,
        headers: body && !form ? { "Content-Type": "application/json" } : undefined,
        body: form ? body : body && JSON.stringify(body),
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

"use client";

import { useEffect, useState } from "react";

// What the canvas asks the server for (a quality report, the issues of a node), kept
// until the pipeline changes: opening the same panel twice, or after hovering its
// node, shows it at once. The canvas calls `forgetLoaded` when the server sends a
// new version of the pipeline.
const cache = new Map<string, { promise: Promise<unknown>; value?: unknown }>();

/** GET a JSON url once; later calls get the same answer. A failed call is forgotten, so it can be tried again. */
export function load<T>(url: string): Promise<T> {
  let entry = cache.get(url);
  if (!entry) {
    const promise = fetch(url).then(async (response) => {
      const body = await response.json().catch(() => ({ error: "The data could not be loaded." }));
      if (!response.ok) throw new Error(body.error);
      entry!.value = body;
      return body;
    });
    entry = { promise };
    cache.set(url, entry);
    promise.catch(() => cache.delete(url));
  }
  return entry.promise as Promise<T>;
}

/** The quality report of a file of a workflow (its main file, or a file node's), shown in the panel of its node. */
export const reportUrl = (datasetId: string, at = "source") => `/api/datasets/${datasetId}/report?step=${encodeURIComponent(at)}`;

export function forgetLoaded() {
  cache.clear();
}

/** `load` as a hook. Returns [data, error]; data is there on the first render when it was loaded before. */
export function useLoaded<T>(url: string | null): [T | null, string | null] {
  const [state, setState] = useState<{ url: string | null; data: T | null; error: string | null }>(() => ({ url, data: url ? ((cache.get(url)?.value as T) ?? null) : null, error: null }));
  useEffect(() => {
    if (!url) return;
    let closed = false; // the panel may be closed before the answer arrives
    load<T>(url)
      .then((data) => !closed && setState({ url, data, error: null }))
      .catch((error: Error) => !closed && setState({ url, data: null, error: error.message || "The data could not be loaded." }));
    return () => {
      closed = true;
    };
  }, [url]);
  // A state left from another url is not shown.
  return state.url === url ? [state.data, state.error] : [null, null];
}

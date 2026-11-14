import { ChartColumn } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { isEngineOnline } from "@/lib/engine/client";
import { ThemeToggle } from "./theme-toggle";

/** Small badge telling the user whether the Python engine can be reached. */
async function EngineStatus() {
  const online = await isEngineOnline();
  return (
    <Badge variant="outline" className="gap-1.5">
      <span className={`size-2 rounded-full ${online ? "bg-emerald-500" : "bg-red-500"}`} />
      {online ? "Engine connected" : "Engine offline"}
    </Badge>
  );
}

/** Top bar shown on every page. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur print:hidden">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
            <ChartColumn className="size-4" />
          </span>
          PyBI Studio
        </Link>
        <div className="ml-auto flex items-center gap-2">
          <Suspense>
            <EngineStatus />
          </Suspense>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

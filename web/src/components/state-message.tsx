import type { LucideIcon } from "lucide-react";

/** Centered icon + title + explanation, used for empty and error states. */
export function StateMessage(props: { icon: LucideIcon; title: string; children?: React.ReactNode; tone?: "muted" | "error" }) {
  const Icon = props.icon;
  const iconColor = props.tone === "error" ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground";
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-12 text-center">
      <span className={`grid size-12 place-items-center rounded-full ${iconColor}`}>
        <Icon className="size-6" />
      </span>
      <p className="font-medium">{props.title}</p>
      {props.children && <div className="max-w-md text-sm text-muted-foreground">{props.children}</div>}
    </div>
  );
}

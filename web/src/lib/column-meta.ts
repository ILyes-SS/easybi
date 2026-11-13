import { AlignLeft, Calendar, Hash, KeyRound, type LucideIcon, Tags } from "lucide-react";
import type { ColumnRole } from "@/lib/engine/types";

/** How each column role is shown everywhere in the interface (label, icon, colour, explanation). */
export const ROLE_META: Record<ColumnRole, { label: string; icon: LucideIcon; color: string; help: string }> = {
  date: { label: "Date", icon: Calendar, color: "text-sky-600 dark:text-sky-400", help: "A point in time. Used for trends and forecasts." },
  measure: { label: "Measure", icon: Hash, color: "text-emerald-600 dark:text-emerald-400", help: "A number you can sum or average." },
  category: { label: "Category", icon: Tags, color: "text-violet-600 dark:text-violet-400", help: "A small set of labels. Used to group and filter." },
  identifier: { label: "Identifier", icon: KeyRound, color: "text-amber-600 dark:text-amber-400", help: "Names each row. Not useful to aggregate." },
  text: { label: "Free text", icon: AlignLeft, color: "text-rose-600 dark:text-rose-400", help: "Sentences such as comments." },
};

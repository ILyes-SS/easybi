"use client";

import { Factory, GraduationCap, LoaderCircle, type LucideIcon, ShoppingCart } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

const ICONS: Record<string, LucideIcon> = { sales: ShoppingCart, students: GraduationCap, sensors: Factory };

/** Cards on the home page that create a ready-made example (sample data, cleaning steps and dashboard) in one click. */
export function TemplateCards({ templates }: { templates: { id: string; name: string; description: string }[] }) {
  const router = useRouter();
  const [creating, setCreating] = useState<string | null>(null); // id of the template being created

  async function start(templateId: string) {
    setCreating(templateId);
    try {
      const response = await fetch("/api/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templateId }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      router.push(`/dashboards/${body.id}`);
    } catch (error) {
      toast.error("We could not create this example", { description: (error as Error).message });
    } finally {
      setCreating(null);
    }
  }

  return (
    <ul className="grid gap-4 sm:grid-cols-3">
      {templates.map((template) => {
        const Icon = creating === template.id ? LoaderCircle : (ICONS[template.id] ?? ShoppingCart);
        return (
          <li key={template.id}>
            <button
              type="button"
              disabled={creating !== null}
              onClick={() => start(template.id)}
              className="flex h-full w-full items-start gap-3 rounded-xl border bg-card p-4 text-left transition-shadow hover:shadow-md disabled:opacity-60"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                <Icon className={`size-5 ${creating === template.id ? "animate-spin" : ""}`} />
              </span>
              <span>
                <span className="block font-medium">{template.name}</span>
                <span className="block text-sm text-muted-foreground">{template.description}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

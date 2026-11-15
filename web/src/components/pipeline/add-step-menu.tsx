"use client";

import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { STEP_TYPES } from "@/lib/pipeline/step-types";

/**
 * The menu behind every "+" of the canvas: pick the kind of step to add.
 * @param trigger the button that opens it.
 * @param extra more menu entries, shown after the step types.
 */
export function AddStepMenu({ trigger, onPick, extra }: { trigger: React.ReactElement; onPick: (type: string) => void; extra?: React.ReactNode }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={trigger} />
      <DropdownMenuContent align="start" className="max-h-[70vh] w-72">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Add a step</DropdownMenuLabel>
          {Object.entries(STEP_TYPES).map(([type, { label, description, icon: Icon }]) => (
            <DropdownMenuItem key={type} onClick={() => onPick(type)} className="items-start gap-2.5">
              <Icon className="mt-0.5 size-4 text-primary" />
              <span>
                <span className="block font-medium">{label}</span>
                <span className="block text-xs text-muted-foreground">{description}</span>
              </span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        {extra}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

"use client";

import { Tooltip } from "@base-ui/react/tooltip";
import type { ComponentProps, ReactElement } from "react";

/**
 * Names an icon of the folded rail, on hover and keyboard focus. Where the name is visible the styles hide it.
 * `render` is the element itself, and everything else goes to it, so it can also be what opens a dialog or menu.
 */
export function RailTip({ label, render, ...props }: { label: string; render: ReactElement } & ComponentProps<"button">) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger delay={200} {...props} render={render} />
      <Tooltip.Portal>
        <Tooltip.Positioner side="right" sideOffset={8} className="z-50">
          <Tooltip.Popup className="hidden max-w-64 rounded-md bg-foreground px-2 py-1 text-xs break-words text-background folded:block">
            {label}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

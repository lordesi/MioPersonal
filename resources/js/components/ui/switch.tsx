import * as SwitchPrimitive from "@radix-ui/react-switch"
import * as React from "react"

import { cn } from "@/lib/utils"

/**
 * The one switch of the site ("Resta collegato" on the login, ".sw-b" of the
 * design): 48 × 28, outlines only, grey and off on the left, turquoise and on
 * on the right.
 */
function Switch({
  className,
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "peer group/switch inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-0 bg-transparent shadow-[inset_0_0_0_1.5px_var(--field)] transition-shadow outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:shadow-[inset_0_0_0_1.5px_var(--brand)]",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block size-4.5 rounded-full bg-field ring-0 transition-transform data-[state=checked]:translate-x-6.25 data-[state=checked]:bg-brand data-[state=unchecked]:translate-x-1.25"
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }

import * as React from "react"
import { Popover as BasePopover } from "@base-ui/react/popover"
import { cn } from "@/lib/utils"

function AppPopover({
  open,
  onOpenChange,
  trigger,
  children,
  contentClassName,
  align = "end",
  sideOffset = 8,
}: {
  open: boolean
  onOpenChange: NonNullable<React.ComponentProps<typeof BasePopover.Root>["onOpenChange"]>
  trigger: React.ReactElement
  children: React.ReactNode
  contentClassName?: string
  align?: "start" | "center" | "end"
  sideOffset?: number
}) {
  return (
    <BasePopover.Root open={open} onOpenChange={onOpenChange}>
      <BasePopover.Trigger render={trigger} />
      <BasePopover.Portal>
        <BasePopover.Positioner
          align={align}
          sideOffset={sideOffset}
          collisionPadding={12}
          className="z-50"
        >
          <BasePopover.Popup
            className={cn(
              "overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-xl outline-none transition-all duration-150 data-starting-style:translate-y-1 data-starting-style:scale-[0.985] data-starting-style:opacity-0 data-ending-style:translate-y-1 data-ending-style:scale-[0.985] data-ending-style:opacity-0",
              contentClassName,
            )}
          >
            {children}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  )
}

const AppPopoverTitle = BasePopover.Title
const AppPopoverDescription = BasePopover.Description
const AppPopoverClose = BasePopover.Close

export { AppPopover, AppPopoverTitle, AppPopoverDescription, AppPopoverClose }

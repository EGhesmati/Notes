import * as React from "react"
import { Dialog as BaseDialog } from "@base-ui/react/dialog"
import { cn } from "@/lib/utils"

function AppDialog({
  open,
  onOpenChange,
  children,
  contentClassName,
  align = "center",
  zIndexClass = "z-50",
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  children: React.ReactNode
  contentClassName?: string
  align?: "center" | "top" | "sheet"
  zIndexClass?: string
}) {
  return (
    <BaseDialog.Root open={open} onOpenChange={onOpenChange}>
      <BaseDialog.Portal>
        <BaseDialog.Backdrop
          className={cn(
            "fixed inset-0 bg-black/45 transition-opacity duration-150 data-starting-style:opacity-0 data-ending-style:opacity-0",
            zIndexClass,
          )}
        />
        <BaseDialog.Viewport
          className={cn(
            "fixed inset-0 flex justify-center overflow-y-auto p-4",
            align === "center" && "items-center",
            align === "top" && "items-start pt-10 sm:pt-16",
            align === "sheet" && "items-end p-0 sm:items-center sm:p-4",
            zIndexClass,
          )}
        >
          <BaseDialog.Popup
            className={cn(
              "relative w-full overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-xl outline-none transition-all duration-150 data-starting-style:scale-[0.98] data-starting-style:opacity-0 data-ending-style:scale-[0.98] data-ending-style:opacity-0",
              align === "sheet" && "rounded-t-2xl rounded-b-none sm:rounded-xl",
              contentClassName,
            )}
          >
            {children}
          </BaseDialog.Popup>
        </BaseDialog.Viewport>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  )
}

const AppDialogTitle = BaseDialog.Title
const AppDialogDescription = BaseDialog.Description
const AppDialogClose = BaseDialog.Close

export { AppDialog, AppDialogTitle, AppDialogDescription, AppDialogClose }

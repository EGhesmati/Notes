import * as React from "react"
import { cn } from "@/lib/utils"

interface AutoTextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  minRows?: number
  maxHeight?: number
}

const AutoTextarea = React.forwardRef<HTMLTextAreaElement, AutoTextareaProps>(
  function AutoTextarea({ className, minRows = 1, maxHeight = 220, value, onChange, ...props }, forwardedRef) {
    const innerRef = React.useRef<HTMLTextAreaElement | null>(null)

    const setRefs = React.useCallback(
      (node: HTMLTextAreaElement | null) => {
        innerRef.current = node
        if (typeof forwardedRef === "function") {
          forwardedRef(node)
        } else if (forwardedRef) {
          forwardedRef.current = node
        }
      },
      [forwardedRef],
    )

    React.useLayoutEffect(() => {
      const el = innerRef.current
      if (!el) return
      el.style.height = "auto"
      const next = Math.min(el.scrollHeight, maxHeight)
      el.style.height = `${next}px`
      el.style.overflowY = el.scrollHeight > maxHeight ? "auto" : "hidden"
    }, [value, maxHeight])

    return (
      <textarea
        ref={setRefs}
        rows={minRows}
        value={value}
        onChange={onChange}
        data-slot="textarea"
        className={cn(
          "w-full min-w-0 resize-none rounded-lg border border-input bg-background/70 px-3 py-2 text-sm leading-relaxed text-foreground transition-colors duration-150 outline-none placeholder:text-muted-foreground/75 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 dark:bg-muted/70",
          className,
        )}
        {...props}
      />
    )
  },
)

export { AutoTextarea }

import { useCallback } from "react";

interface TimeChipsProps {
  value: string; // "HH:MM" or ""
  onChange: (value: string) => void;
}

export function TimeChips({ value, onChange }: TimeChipsProps) {
  const parts = value ? value.split(":") : ["", ""];
  const hour = parts[0] ?? "";
  const minute = parts[1] ?? "";

  const handleHour = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value.replace(/\D/g, "").slice(0, 2);
      if (!raw && !minute) {
        onChange("");
        return;
      }
      onChange(`${raw}:${minute || "00"}`);
    },
    [minute, onChange],
  );

  const handleMinute = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value.replace(/\D/g, "").slice(0, 2);
      if (!raw && !hour) {
        onChange("");
        return;
      }
      onChange(`${hour || "12"}:${raw}`);
    },
    [hour, onChange],
  );

  return (
    <div className="inline-flex items-center gap-0.5 rounded border border-input bg-card px-1.5 py-0.5">
      <input
        type="text"
        inputMode="numeric"
        aria-label="Due hour"
        placeholder="HH"
        value={hour}
        onChange={handleHour}
        className="w-5 bg-transparent text-center text-[11px] font-mono tabular-nums text-foreground outline-none placeholder:text-muted-foreground/60"
      />
      <span className="text-[11px] text-muted-foreground">:</span>
      <input
        type="text"
        inputMode="numeric"
        aria-label="Due minute"
        placeholder="MM"
        value={minute}
        onChange={handleMinute}
        className="w-5 bg-transparent text-center text-[11px] font-mono tabular-nums text-foreground outline-none placeholder:text-muted-foreground/60"
      />
    </div>
  );
}

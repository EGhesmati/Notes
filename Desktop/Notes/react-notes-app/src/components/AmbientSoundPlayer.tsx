import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AppDialog, AppDialogTitle, AppDialogDescription, AppDialogClose } from "@/components/ui/dialog";
import {
  Headphones,
  Volume2,
  VolumeX,
  Play,
  Pause,
  Waves,
  CloudRain,
  Wind,
  Sparkles,
  Flame,
  Check,
  X,
} from "lucide-react";
import { ambientSound, AMBIENT_SOUND_OPTIONS, type AmbientSoundType } from "@/lib/ambient-sound";

const SOUND_ICONS: Record<AmbientSoundType, React.ReactNode> = {
  none: <VolumeX className="h-4 w-4" />,
  brown: <Waves className="h-4 w-4" />,
  rain: <CloudRain className="h-4 w-4" />,
  white: <Wind className="h-4 w-4" />,
  drone: <Sparkles className="h-4 w-4" />,
  campfire: <Flame className="h-4 w-4" />,
};

const SOUND_SHORT_LABELS: Record<AmbientSoundType, string> = {
  none: "Mute",
  brown: "Brown Noise",
  rain: "Gentle Rain",
  white: "White Noise",
  drone: "Focus Drone",
  campfire: "Campfire",
};

export function AmbientSoundPlayer({
  open: controlledOpen,
  onOpenChange,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const setOpen = onOpenChange ?? setUncontrolledOpen;

  const [config, setConfig] = useState(() => ambientSound.getConfig());
  const [isPlaying, setIsPlaying] = useState(() => ambientSound.getIsPlaying());

  const handleSelectSound = (type: AmbientSoundType) => {
    ambientSound.setSoundType(type);
    setConfig(ambientSound.getConfig());
    setIsPlaying(ambientSound.getIsPlaying());
  };

  const handleVolumeChange = (v: number) => {
    ambientSound.setVolume(v);
    setConfig(ambientSound.getConfig());
  };

  const handleTimerOnlyToggle = () => {
    const next = !config.timerOnly;
    ambientSound.setTimerOnly(next);
    setConfig(ambientSound.getConfig());
    setIsPlaying(ambientSound.getIsPlaying());
  };

  const handleTogglePlay = () => {
    ambientSound.togglePlay();
    setConfig(ambientSound.getConfig());
    setIsPlaying(ambientSound.getIsPlaying());
  };

  return (
    <>
      <Button
        variant="ghost"
        onClick={() => setOpen(!open)}
        aria-label="Ambient sound"
        aria-expanded={open}
        className={`h-9 min-w-9 gap-1.5 rounded-lg px-2 sm:h-8 sm:min-w-0 sm:px-2.5 text-xs font-medium transition-colors ${
          isPlaying || open
            ? "bg-primary/15 text-[#235670] dark:text-primary"
            : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
        }`}
        title="Ambient sound"
      >
        {isPlaying ? <Volume2 className="h-4 w-4 shrink-0" /> : <Headphones className="h-4 w-4 shrink-0" />}
        <span className="hidden md:inline">Sound</span>
      </Button>

      <AppDialog
        open={open}
        onOpenChange={setOpen}
        align="sheet"
        zIndexClass="z-[90]"
        contentClassName="max-w-md sm:w-[23rem] max-h-[90vh] overflow-y-auto p-5"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border/60 pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <Headphones className="h-4 w-4" />
            </div>
            <div>
              <AppDialogTitle className="text-sm font-semibold text-foreground">
                Ambient Sound
              </AppDialogTitle>
              <AppDialogDescription className="text-xs text-muted-foreground">
                Focus atmospheres &amp; noise
              </AppDialogDescription>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleTogglePlay}
              className="flex h-9 sm:h-8 items-center gap-1.5 rounded-full bg-primary px-3 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {isPlaying ? "Pause" : "Play"}
            </button>
            <AppDialogClose
              aria-label="Close ambient sound"
              className="flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </AppDialogClose>
          </div>
        </div>

        {/* Atmosphere Options */}
        <div className="space-y-2.5 py-4">
          <span className="text-xs font-medium text-muted-foreground">Atmosphere</span>
          <div className="grid grid-cols-2 gap-2">
            {AMBIENT_SOUND_OPTIONS.map((opt) => {
              const isSelected = config.type === opt.id;
              const label = SOUND_SHORT_LABELS[opt.id] ?? opt.label;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleSelectSound(opt.id)}
                  className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? "border-primary/50 bg-primary/15 font-semibold text-primary"
                      : "border-border/60 bg-muted/60 text-foreground/85 hover:bg-muted hover:text-foreground"
                  }`}
                >
                  <span className={`shrink-0 ${isSelected ? "text-primary" : "text-muted-foreground"}`}>
                    {SOUND_ICONS[opt.id]}
                  </span>
                  <span className="truncate">{label}</span>
                  {isSelected && <Check className="ml-auto h-3.5 w-3.5 shrink-0 text-primary" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Volume slider */}
        <div className="space-y-2.5 border-t border-border/60 pt-3.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="ambient-volume" className="flex items-center gap-1.5 font-medium text-foreground">
              <Volume2 className="h-3.5 w-3.5 text-muted-foreground" />
              Volume
            </label>
            <span className="tabular-nums font-mono text-xs font-medium text-muted-foreground">
              {Math.round(config.volume * 100)}%
            </span>
          </div>
          <input
            id="ambient-volume"
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={config.volume}
            aria-label="Ambient sound volume"
            onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
            className="h-2 w-full cursor-pointer appearance-none rounded-full bg-foreground/20 accent-primary"
          />
        </div>

        {/* Timer Sync Option */}
        <div className="mt-3.5 flex items-center justify-between gap-3 border-t border-border/60 pt-3.5">
          <div>
            <p className="text-xs font-medium text-foreground">Sync with Focus timer</p>
            <p className="text-xs text-muted-foreground">Only play while a focus session runs</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={config.timerOnly}
            aria-label="Sync ambient sound with focus timer"
            onClick={handleTimerOnlyToggle}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
              config.timerOnly ? "bg-primary" : "bg-foreground/25"
            }`}
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-background shadow-sm transition-transform duration-150 ${
                config.timerOnly ? "translate-x-5.5" : "translate-x-0.5"
              }`}
            />
          </button>
        </div>
      </AppDialog>
    </>
  );
}

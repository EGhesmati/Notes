import { useState, type FormEvent } from "react";
import { Sun, Moon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth-context";
import { AppIcon } from "@/components/AppIcon";

export function LoginPage({
  theme,
  onToggleTheme,
}: {
  theme: "light" | "dark";
  onToggleTheme: () => void;
}) {
  const { signIn, signUp, continueOffline } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [passcode, setPasscode] = useState("");
  const [regName, setRegName] = useState("");
  const [regPasscode, setRegPasscode] = useState("");
  const [regConfirm, setRegConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const switchMode = (m: "login" | "register") => {
    setMode(m);
    setError("");
  };

  const handleLogin = async () => {
    setError("");
    setBusy(true);
    try {
      await signIn(name.trim(), passcode);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid name or passcode.");
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async () => {
    setError("");
    if (regPasscode.length < 4) {
      setError("Passcode must be at least 4 characters.");
      return;
    }
    if (regPasscode !== regConfirm) {
      setError("Passcodes do not match.");
      return;
    }
    setBusy(true);
    try {
      await signUp(regName.trim(), regPasscode);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create account.");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (mode === "login") {
      void handleLogin();
    } else {
      void handleRegister();
    }
  };

  const submitDisabled =
    busy ||
    (mode === "login"
      ? !name.trim() || !passcode.trim()
      : !regName.trim() || !regPasscode.trim() || !regConfirm.trim());

  return (
    <div className="relative flex min-h-svh flex-col items-center justify-center bg-background p-4">
      <div className="absolute right-4 top-4">
        <Button
          variant="ghost"
          size="icon"
          onClick={onToggleTheme}
          className="h-10 w-10 sm:h-9 sm:w-9 rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
          aria-label={theme === "dark" ? "Switch to fjord frost light mode" : "Switch to polar night dark mode"}
          title={theme === "dark" ? "Fjord frost (Light)" : "Polar night (Dark)"}
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </Button>
      </div>

      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-between border-b-2 border-foreground pb-3.5">
          <div className="flex items-center gap-2.5">
            <AppIcon className="h-9 w-9" />
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-foreground">Flux</h1>
              <p className="text-xs text-muted-foreground">Studio ledger &amp; focus vessel</p>
            </div>
          </div>
        </div>

        <div className="rounded-md border border-border bg-card p-6">
          <div role="tablist" aria-label="Authentication mode" className="mb-5 flex gap-5 border-b border-border">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              onClick={() => switchMode("login")}
              className={`min-h-9 border-b-2 pb-2 text-xs font-semibold transition-colors ${
                mode === "login"
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              onClick={() => switchMode("register")}
              className={`min-h-9 border-b-2 pb-2 text-xs font-semibold transition-colors ${
                mode === "register"
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              Register
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label htmlFor="auth-name" className="sr-only">
                Name
              </label>
              <Input
                id="auth-name"
                autoComplete="username"
                placeholder="Name"
                value={mode === "login" ? name : regName}
                onChange={(e) =>
                  mode === "login" ? setName(e.target.value) : setRegName(e.target.value)
                }
              />
            </div>

            {mode === "login" ? (
              <div>
                <label htmlFor="auth-passcode" className="sr-only">
                  Passcode
                </label>
                <Input
                  id="auth-passcode"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Passcode"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                />
              </div>
            ) : (
              <>
                <div>
                  <label htmlFor="reg-passcode" className="sr-only">
                    Choose a passcode
                  </label>
                  <Input
                    id="reg-passcode"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Choose a passcode (4+ chars)"
                    value={regPasscode}
                    onChange={(e) => setRegPasscode(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="reg-confirm" className="sr-only">
                    Confirm passcode
                  </label>
                  <Input
                    id="reg-confirm"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Confirm passcode"
                    value={regConfirm}
                    onChange={(e) => setRegConfirm(e.target.value)}
                  />
                </div>
              </>
            )}

            {error && (
              <p
                role="alert"
                className="rounded border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {error}
              </p>
            )}

            <Button
              type="submit"
              className="h-10 w-full rounded-md bg-foreground text-background hover:bg-foreground/90"
              disabled={submitDisabled}
            >
              {busy ? "Please wait..." : mode === "login" ? "Open ledger" : "Create account"}
            </Button>
          </form>

          {mode === "login" && (
            <div className="mt-4 border-t border-border/70 pt-3">
              <button
                type="button"
                onClick={continueOffline}
                className="flex min-h-10 sm:min-h-9 w-full items-center justify-center rounded-md text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                Continue offline on this device
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

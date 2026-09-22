import { Moon, Sun } from "lucide-react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import { useTheme } from "@/lib/theme";

const ICON_MOTION = "absolute transition-all duration-300 ease-out motion-reduce:transition-none";

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className={cn("relative overflow-hidden", className)}
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      aria-pressed={isDark}
      onClick={toggleTheme}
    >
      <Sun
        aria-hidden="true"
        className={cn(ICON_MOTION, isDark ? "-rotate-90 scale-0 opacity-0" : "rotate-0 scale-100 opacity-100")}
      />
      <Moon
        aria-hidden="true"
        className={cn(ICON_MOTION, isDark ? "rotate-0 scale-100 opacity-100" : "rotate-90 scale-0 opacity-0")}
      />
    </Button>
  );
}

"use client";

import { SettingsIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { RailTip } from "@/components/rail-tip";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuthStatus } from "@/components/sign-in";
import { signOut } from "@/lib/google/auth";
import { cn } from "@/lib/utils";

/** A row in the rail; on the slim one an icon above its name. */
export const railButton =
  "h-9 w-full justify-start gap-2 px-2 max-lg:h-auto max-lg:min-h-11 max-lg:flex-col max-lg:justify-center max-lg:gap-0.5 max-lg:px-0 max-lg:py-2 max-lg:text-[11px] folded:justify-center folded:px-0";

export function SettingsMenu({ variant = "icon" }: { variant?: "icon" | "rail" }) {
  const status = useAuthStatus();
  const { theme, setTheme } = useTheme();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <RailTip
            label="Settings"
            render={
              <Button
                variant="ghost"
                className={cn(
                  "pointer-coarse:min-h-11 pointer-coarse:min-w-11",
                  variant === "icon" && "size-9",
                  variant === "rail" && railButton,
                )}
                aria-label="Settings"
              />
            }
          />
        }
      >
        <SettingsIcon className="size-5 shrink-0" />
        {variant === "rail" && <span className="folded:sr-only">Settings</span>}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
          <DropdownMenuLabel>Theme</DropdownMenuLabel>
          <DropdownMenuRadioItem closeOnClick value="light">
            Light
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem closeOnClick value="dark">
            Dark
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem closeOnClick value="system">
            System
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        {status !== "signed-out" && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem closeOnClick onClick={signOut}>
              Sign out
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

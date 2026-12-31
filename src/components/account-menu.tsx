"use client";

import { CircleUserRoundIcon } from "lucide-react";
import { useTheme } from "next-themes";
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

export function AccountMenu({ variant = "icon" }: { variant?: "icon" | "rail" }) {
  const status = useAuthStatus();
  const { theme, setTheme } = useTheme();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            className={cn(
              "pointer-coarse:min-h-11 pointer-coarse:min-w-11",
              variant === "icon" && "size-9",
              variant === "rail" &&
                "h-9 w-full justify-start gap-2 px-2 max-lg:mx-auto max-lg:size-9 max-lg:justify-center max-lg:px-0",
            )}
            aria-label="Account and theme"
          />
        }
      >
        <CircleUserRoundIcon className="size-5 shrink-0" />
        {variant === "rail" && <span className="text-sm max-lg:sr-only">Account</span>}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuLabel>Theme</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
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
        {status === "signed-in" && (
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
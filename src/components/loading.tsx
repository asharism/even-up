import { Spinner } from "@/components/ui/spinner";

export function Loading({ children }: { children: string }) {
  return (
    <p role="status" className="flex items-center justify-center gap-2 py-16 text-muted-foreground">
      <Spinner aria-hidden="true" />
      {children}
    </p>
  );
}

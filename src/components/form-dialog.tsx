"use client";

import {
  createContext,
  type FormEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { useBack } from "@/components/use-back";

type Controls = {
  close: () => void;
  /** Closing by accident now asks first. */
  markEdited: () => void;
  setSaving: (saving: boolean) => void;
  /** The form has unsaved edits. */
  edited: boolean;
};

const FormDialogContext = createContext<Controls | null>(null);

export function useFormDialog(): Controls {
  const value = useContext(FormDialogContext);
  if (!value) throw new Error("useFormDialog needs a FormDialog");
  return value;
}

/**
 * Follows the part of the page that can be seen. iPhones lay the keyboard over the page without
 * making it smaller, so only the visual viewport knows how much room a dialog has.
 */
function useVisibleArea() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const { style } = document.documentElement;
    const update = () => {
      if (viewport.scale > 1.01) return; // zoomed in by hand: leave the dialog where it was
      style.setProperty("--visible-top", `${viewport.offsetTop}px`);
      style.setProperty("--visible-height", `${viewport.height}px`);
    };
    const resized = () => {
      update();
      // The keyboard may have taken the room of the very field being typed in.
      if (document.activeElement?.matches("input")) document.activeElement.scrollIntoView({ block: "nearest" });
    };
    update();
    viewport.addEventListener("resize", resized);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", resized);
      viewport.removeEventListener("scroll", update);
      style.removeProperty("--visible-top");
      style.removeProperty("--visible-height");
    };
  }, []);
}

const VISIBLE_AREA =
  "flex max-h-[max(16rem,calc(var(--visible-height,100dvh)-1rem))] flex-col gap-0 p-0 transition-none sm:max-w-md pointer-coarse:top-[calc(var(--visible-top,0px)+0.5rem)] pointer-coarse:max-w-[calc(100%-1rem)] pointer-coarse:translate-y-0 pointer-coarse:sm:max-w-md";

export function VisibleArea() {
  useVisibleArea();
  return null;
}

/** The same for a panel at the right side from `md` up, which leaves the list beside it readable. */
export const SIDE_VISIBLE_AREA =
  "flex flex-col gap-0 p-0 transition-none max-md:max-h-[max(16rem,calc(var(--visible-height,100dvh)-1rem))] max-md:sm:max-w-md max-md:pointer-coarse:top-[calc(var(--visible-top,0px)+0.5rem)] max-md:pointer-coarse:max-w-[calc(100%-1rem)] max-md:pointer-coarse:translate-y-0 max-md:pointer-coarse:sm:max-w-md";

/** A dialog with a form in it. `form` is mounted anew each time the dialog opens. */
export function FormDialog({
  title,
  description,
  trigger,
  children,
  form,
  focusId,
  side = false,
}: {
  title: string;
  description?: string;
  trigger: ReactElement;
  /** What the trigger shows. */
  children: ReactNode;
  form: ReactNode;
  /** The field to start in. Leave out when there is something to read or check first. */
  focusId?: string;
  side?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [edited, setEdited] = useState(false);
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState(false);
  /** Closes, unless there is something to lose. Says whether it did. */
  const tryClose = () => {
    if (saving) return false; // if saving fails, the message needs somewhere to appear
    if (edited) setAsking(true);
    else setOpen(false);
    return !edited;
  };
  useBack(open, tryClose);
  useBack(asking, () => {
    setAsking(false);
    return true;
  });
  const controls = useMemo<Controls>(
    () => ({
      close: () => {
        setAsking(false);
        setOpen(false);
      },
      markEdited: () => setEdited(true),
      setSaving,
      edited,
    }),
    [edited],
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setEdited(false);
          setOpen(true);
        } else {
          tryClose();
        }
      }}
    >
      <DialogTrigger render={trigger}>{children}</DialogTrigger>
      <DialogContent
        side={side}
        initialFocus={focusId ? () => document.getElementById(focusId) : undefined}
        className={side ? SIDE_VISIBLE_AREA : VISIBLE_AREA}
      >
        <VisibleArea />
        <DialogHeader className={side ? "shrink-0 p-5 pr-12" : "shrink-0 p-4 pr-12"}>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <FormDialogContext value={controls}>
          {side ? <div className="flex min-h-0 flex-1 flex-col">{form}</div> : form}
        </FormDialogContext>
        <AlertDialog open={asking} onOpenChange={setAsking}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Discard what you entered?</AlertDialogTitle>
              <AlertDialogDescription>It hasn&apos;t been saved.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep editing</AlertDialogCancel>
              <Button variant="destructive" onClick={controls.close}>
                Discard
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}

/** Fields that scroll above a footer that is always in view, so messages and Save can't be missed. */
export function DialogForm({
  formRef,
  pending,
  onSubmit,
  messages,
  actions,
  children,
  side = false,
}: {
  formRef: RefObject<HTMLFormElement | null>;
  pending: boolean;
  onSubmit: () => void;
  messages?: ReactNode;
  actions: ReactNode;
  children: ReactNode;
  side?: boolean;
}) {
  const { markEdited, setSaving } = useFormDialog();
  useEffect(() => setSaving(pending), [pending, setSaving]);
  return (
    <form
      ref={formRef}
      noValidate
      onInput={markEdited}
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (!pending) onSubmit();
      }}
      className={side ? "flex min-h-0 flex-1 flex-col" : "flex min-h-0 flex-col"}
    >
      <div
        className={
          side
            ? "min-h-0 flex-1 scroll-py-3 overflow-y-auto overscroll-contain px-5 pt-1 pb-4"
            : "min-h-0 scroll-py-3 overflow-y-auto overscroll-contain px-4 pt-1 pb-4"
        }
      >
        <FieldGroup>{children}</FieldGroup>
      </div>
      <DialogFooter
        className={
          side
            ? "m-0 shrink-0 flex-col gap-3 rounded-none border-t px-5 py-3 sm:flex-col"
            : "m-0 shrink-0 flex-col gap-3 px-4 py-3 sm:flex-col"
        }
      >
        {messages}
        <div className="flex items-center justify-between gap-2">{actions}</div>
      </DialogFooter>
    </form>
  );
}

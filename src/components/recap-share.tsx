"use client";

import { DownloadIcon, Share2Icon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useBack } from "@/components/use-back";
import { useGroup } from "@/components/use-group";
import type { Recap } from "@/lib/recap";
import { currentFile, drawImage, type ImageContent, imageContent, imageSize, imageText } from "@/lib/recap-image";

/** The Recap and this fill a phone, and are about as large on anything wider. */
export const RECAP_AREA =
  "flex flex-col gap-0 overflow-hidden p-0 max-sm:top-0 max-sm:left-0 max-sm:h-dvh max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none sm:h-[min(44rem,calc(100dvh-2rem))] sm:max-w-[30rem]";

/** A button at the end of a Recap, and the preview it opens. Nothing is made or sent before that. */
export function RecapShare({ recap }: { recap: Recap }) {
  const [open, setOpen] = useState(false);
  useBack(open, () => {
    setOpen(false);
    return true;
  });
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Share2Icon data-icon="inline-start" />
        Share a summary
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={RECAP_AREA}>
          <DialogHeader className="shrink-0 gap-1 px-5 pt-5 pr-14">
            <DialogTitle className="text-lg">Share a summary</DialogTitle>
            <DialogDescription>A picture, made on this device. Check it before you send it.</DialogDescription>
          </DialogHeader>
          <Preview recap={recap} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function Preview({ recap }: { recap: Recap }) {
  const { group } = useGroup();
  const [myShare, setMyShare] = useState(false);
  const [biggest, setBiggest] = useState(false);
  const [problem, setProblem] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  // The picture as a file, and what is in it. Safari only shares right after a tap, so it is made before.
  const [made, setMade] = useState<{ content: string; file: File } | null>(null);
  const content = JSON.stringify(imageContent(group.name, recap, { myShare, biggest }));
  const shown = JSON.parse(content) as ImageContent;
  const file = currentFile(made, content);
  const hasShare = recap.cards.some((c) => c.id === "total" && c.yours !== null);

  useEffect(() => {
    let current = true;
    const family = getComputedStyle(document.body).fontFamily;
    // Only the first font: its fallback isn't on every device, and one that is missing fails the whole list.
    const ready = document.fonts.load(`600 40px ${family.split(",")[0]}`).catch(() => {});
    void ready.then(() => {
      const pen = canvas.current?.getContext("2d");
      if (!current || !pen) return;
      const what = JSON.parse(content) as ImageContent;
      Object.assign(pen.canvas, imageSize(what)); // also clears it
      drawImage(pen, what, family);
      pen.canvas.toBlob((blob) => {
        if (current && blob) setMade({ content, file: new File([blob], "even-up-recap.png", { type: "image/png" }) });
      }, "image/png");
    });
    return () => {
      current = false;
    };
  }, [content]);

  const download = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file!);
    link.download = file!.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  };
  const canShare = problem === "" && file !== null && !!navigator.canShare?.({ files: [file] });

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="min-h-60 flex-1 px-5 pt-4">
        <canvas ref={canvas} role="img" aria-label={`Preview: ${imageText(shown)}`} {...imageSize(shown)} className="mx-auto max-h-full max-w-full rounded-xl" />
      </div>
      <div className="flex shrink-0 flex-col gap-3 p-5">
        <fieldset className="flex flex-col">
          <legend className="sr-only">Also show</legend>
          {hasShare && <Choice label="My share" checked={myShare} onChange={setMyShare} />}
          <Choice label="Biggest expenses" hint="What they were for, and how much" checked={biggest} onChange={setBiggest} />
        </fieldset>
        {problem && <p role="alert">{problem}</p>}
        <Button
          disabled={!file}
          onClick={() => {
            if (!canShare) return download();
            navigator.share({ files: [file] }).catch((error: unknown) => {
              if (error instanceof DOMException && error.name === "AbortError") return; // changed their mind
              setProblem("This device couldn't share the picture. You can download it instead.");
            });
          }}
        >
          {canShare ? <Share2Icon data-icon="inline-start" /> : <DownloadIcon data-icon="inline-start" />}
          {canShare ? "Share" : "Download"}
        </Button>
      </div>
    </div>
  );
}

function Choice({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <Label className="flex min-h-9 items-center gap-3 pointer-coarse:min-h-11">
      <Checkbox checked={checked} onCheckedChange={onChange} />
      <span className="leading-snug">
        {label}
        {hint && <span className="block font-normal text-muted-foreground">{hint}</span>}
      </span>
    </Label>
  );
}

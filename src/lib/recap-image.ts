// The picture someone can send of a Recap. `imageContent` decides what may be in it, and `drawImage` gets
// nothing else, so whatever isn't chosen can't end up in the picture.
import { formatCents } from "./money";
import { countOf, type Recap } from "./recap";

export type ImageContent = {
  group: string;
  period: string;
  total: string;
  count: string;
  held?: string;
  busiest?: string;
  myShare?: string;
  biggest?: { description: string; amount: string }[];
};

/** Null when there is too little for a Recap. */
export function imageContent(
  group: string,
  { label, held, cards }: Recap,
  choices: { myShare: boolean; biggest: boolean },
): ImageContent | null {
  const find = <Id extends (typeof cards)[number]["id"]>(id: Id) =>
    cards.find((c): c is Extract<(typeof cards)[number], { id: Id }> => c.id === id);
  const total = find("total");
  if (!total) return null;
  const busiest = find("busiest");
  return {
    group,
    period: label,
    total: formatCents(total.cents),
    count: countOf(total.count, "expense"),
    ...(held > 0 && { held: `Not counting ${countOf(held, "expense")} on hold` }),
    ...(busiest && { busiest: `Busiest ${busiest.unit}: ${busiest.label}` }),
    ...(choices.myShare && total.yours !== null && { myShare: `My share: ${formatCents(total.yours)}` }),
    ...(choices.biggest && {
      biggest: find("biggest")!.expenses.map((e) => ({ description: e.description, amount: formatCents(e.cents) })),
    }),
  };
}

/** All of it as text, for people who can't see the preview. */
export const imageText = (c: ImageContent) =>
  [c.group, c.period, c.total, c.count, c.held, c.busiest, c.myShare, ...(c.biggest ?? []).map((e) => `${e.description} ${e.amount}`)]
    .filter(Boolean)
    .join(", ");

/** The file, unless the switches have changed since: the old picture may have what was just turned off. */
export const currentFile = <F>(made: { content: string; file: F } | null, content: string) =>
  made?.content === content ? made.file : null;

const WIDTH = 1080;
const MARGIN = 88;
const ROOM = WIDTH - 2 * MARGIN;

export const imageSize = (content: ImageContent) => ({ width: WIDTH, height: content.biggest ? 1350 : 1080 });

type Pen = Pick<
  CanvasRenderingContext2D,
  "fillStyle" | "font" | "textAlign" | "fillRect" | "beginPath" | "roundRect" | "fill" | "fillText" | "measureText"
>;

/** Always the light theme's olive with white, whatever the sender's theme is. */
export function drawImage(pen: Pen, content: ImageContent, family: string) {
  const { width, height } = imageSize(content);
  const bar = (x: number, y: number, w: number, h: number, color: string) => {
    pen.fillStyle = color;
    pen.beginPath();
    pen.roundRect(x, y, w, h, h / 2);
    pen.fill();
  };
  const write = (text: string, y: number, size: number, { weight = 400, color = "#fff", room = ROOM, x = MARGIN } = {}) => {
    pen.fillStyle = color;
    pen.font = `${weight} ${size}px ${family}`;
    let shown = text;
    const letters = Array.from(text); // so that an emoji isn't cut in half
    while (letters.length > 1 && pen.measureText(shown).width > room) {
      letters.pop();
      shown = `${letters.join("").trimEnd()}…`;
    }
    pen.fillText(shown, x, y);
  };
  const quiet = "rgb(255 255 255 / 0.85)";

  pen.fillStyle = "#566419";
  pen.fillRect(0, 0, width, height);
  if (!content.biggest) {
    // The two bars of the logo, very large, where the list would be.
    bar(-120, height - 275, 860, 130, "rgb(255 255 255 / 0.07)");
    bar(420, height - 105, 860, 130, "rgb(255 255 255 / 0.07)");
  }

  bar(MARGIN, 92, 44, 12, "#fff");
  bar(MARGIN + 18, 116, 44, 12, "#fff");
  pen.textAlign = "left";
  write("Even Up", 122, 36, { weight: 600, x: MARGIN + 82 });

  write(content.group, 262, 68, { weight: 600 });
  write(content.period, 322, 40, { color: quiet });
  // An amount gets smaller where it has to, and is never cut off.
  pen.font = `600 150px ${family}`;
  write(content.total, 510, Math.floor(150 * Math.min(1, (ROOM - 4) / pen.measureText(content.total).width)), { weight: 600 });
  write(`across ${content.count}`, 580, 44, { color: quiet });
  if (content.held) write(content.held, 628, 30, { color: quiet });
  let y = content.held ? 714 : 690;
  for (const line of [content.busiest, content.myShare]) {
    if (!line) continue;
    write(line, y, 44, { weight: 500 });
    y += 68;
  }
  if (content.biggest) {
    write("Biggest expenses", 870, 36, { color: quiet });
    content.biggest.forEach(({ description, amount }, i) => {
      const line = 944 + i * 76;
      pen.font = `500 44px ${family}`;
      write(description, line, 44, { weight: 500, room: ROOM - pen.measureText(amount).width - 40 });
      pen.textAlign = "right";
      write(amount, line, 44, { weight: 500, x: WIDTH - MARGIN });
      pen.textAlign = "left";
    });
  }
}

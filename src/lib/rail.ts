// Whether the rail at the left is open on a wide screen. Closed unless someone opened it in this browser.
// It is an attribute of the page that the styles read (`folded:` in globals.css), so that a script can set
// it before anything is drawn. Otherwise an open rail would jump on every load.
import { recall, remember } from "./device";

export const railOpen = () => recall("rail") === "open";

export function setRail(open: boolean) {
  remember("rail", open ? "open" : "closed");
  document.documentElement.dataset.rail = open ? "open" : "closed";
}

/** Runs in the page before React. Throws where the browser blocks storage, and then the rail stays closed. */
export const RAIL_SCRIPT = `try{if(localStorage.getItem("even-up:rail")==="open")document.documentElement.dataset.rail="open"}catch{}`;

/** Two characters that stand for a group where only an icon fits. */
export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("")
    .toUpperCase();

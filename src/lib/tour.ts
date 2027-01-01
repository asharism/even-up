/** Parts of the page the tour can point at, marked with `tourTarget`. */
export type TargetId =
  | "new-group"
  | "first-group"
  | "home-data"
  | "add-person"
  | "people"
  | "add-expense"
  | "first-expense"
  | "recap"
  | "balances"
  | "settle"
  | "record"
  | "record-payment"
  | "share"
  | "share-link"
  | "sheet-link"
  | "view-only";

/** What the tour can be about. `empty` is a list without groups, or a group without expenses and payments. */
export type Place = { page: "home"; empty: boolean } | { page: "group"; empty: boolean; canEdit: boolean };

export type Step = {
  id: string;
  /** The first one on the page is used. Without any, the step is left out. */
  targets: TargetId[];
  title: string;
  text: string;
};

export const tourTarget = (id: TargetId) => ({ "data-tour": id });

const BALANCES: Step = {
  id: "balances",
  targets: ["balances"],
  title: "Balances",
  text: "Who owes and who is owed, from all expenses and payments.",
};
const WAYS =
  "Fewer payments is the short way, so you may pay someone you shared nothing with. Who owes whom goes by what each pair shared.";

/** In the order of the page, so that it scrolls one way. */
export function tourSteps(place: Place): Step[] {
  if (place.page === "home") {
    return [
      {
        id: "new-group",
        targets: ["new-group"],
        title: "Start with a group",
        text: `A group is for people who share costs, like a trip or a home. This makes a new one.${place.empty ? " Then press Tour again inside it to see the rest." : ""}`,
      },
      {
        id: "home-data",
        targets: ["home-data"],
        title: "Where your data lives",
        text: "Each group is a Google Sheet in the Drive of whoever created it. Even Up can open only the files it made or that you chose for it.",
      },
      {
        id: "open-group",
        targets: ["first-group"],
        title: "Open a group",
        text: "The list shows how each group stands. Open one and press Tour there to see expenses, settling up and sharing.",
      },
    ];
  }
  if (!place.canEdit) {
    return [
      {
        id: "viewer",
        targets: ["view-only"],
        title: "You are a viewer",
        text: "You can look at everything here, but not change it. You aren't part of any split. If you need to make changes, ask whoever shared the group with you.",
      },
      {
        id: "sheet",
        targets: ["sheet-link"],
        title: "Where the data lives",
        text: "This group is a Google Sheet in the Drive of whoever created it. You can open it from here and look at it too.",
      },
      {
        id: "recap",
        targets: ["recap"],
        title: "Recap",
        text: "The biggest expenses, the busiest month and more, for a year or for all time.",
      },
      BALANCES,
      {
        id: "settle",
        targets: ["settle"],
        title: "Settle up",
        text: `These are the payments that would make everyone even. ${WAYS}`,
      },
      {
        id: "expense",
        targets: ["first-expense"],
        title: "Each expense",
        text: "Open one to see who paid and how it was split. One marked On hold is being questioned, and counts for nothing until it is taken off hold.",
      },
    ];
  }
  const again = " Press Tour again once there is an expense, to see splits, holds and settling up.";
  return [
    // A new group starts with a form for them. Later they are behind a button.
    place.empty
      ? {
          id: "people",
          targets: ["add-person"],
          title: "Add the people",
          text: "Add everyone who shares costs. They don't need an account for you to split with them.",
        }
      : {
          id: "people",
          targets: ["people"],
          title: "The people",
          text: "Everyone who shares costs is here. Add someone, or say which one is you. They don't need an account for you to split with them.",
        },
    {
      id: "add-expense",
      targets: ["add-expense"],
      title: "Add an expense",
      text: "Enter the amount, what it was for and who paid. It is split equally unless you choose amounts, percent or shares. Untick anyone who wasn't part of it.",
    },
    {
      id: "share",
      targets: ["share"],
      title: "Share the group",
      text: "Enter someone's Google email here. Can edit lets them add and change things. Can view lets them look, and viewers aren't part of any split.",
    },
    {
      id: "link",
      targets: ["share-link"],
      title: "Share the group",
      text: "Here is a link that works for people who already have access. To invite someone else, ask whoever created the group.",
    },
    {
      id: "sheet",
      targets: ["share", "share-link"],
      title: "Where your data lives",
      text: `This group is a Google Sheet in the Drive of whoever created it, and you can open it from here. Look at it whenever you like, but make changes in Even Up, not in the Sheet, or the balances can break.${place.empty ? again : ""}`,
    },
    {
      id: "recap",
      targets: ["recap"],
      title: "Recap",
      text: "The biggest expenses with your part of each, what you covered and more, for a year or for all time. At its end you can share a summary as a picture.",
    },
    BALANCES,
    { id: "settle", targets: ["settle"], title: "Settle up", text: WAYS },
    {
      id: "record",
      targets: ["record", "record-payment"],
      title: "Record a payment",
      text: "Pay each other as you normally would, then record it here. Even Up doesn't move any money.",
    },
    {
      id: "expense",
      targets: ["first-expense"],
      title: "Each expense",
      text: "Open one to see everyone's share or change it. If you disagree with it, press Put on hold there. It stays in the list but counts for nothing until someone takes it off hold.",
    },
  ];
}

export const presentSteps = (steps: Step[], isThere: (target: TargetId) => boolean) =>
  steps.filter((step) => step.targets.some(isThere));

/** The current step, or the nearest one left when the page changed: first the next, then the one before. */
export function stayOn(steps: Step[], present: Step[], current: string): Step | undefined {
  const at = steps.findIndex((step) => step.id === current);
  return present.find((step) => steps.indexOf(step) >= at) ?? present.at(-1);
}

/** What the button that opens sharing is for, for this person. */
export const shareTarget = (group: { canEdit: boolean; canShare: boolean }): TargetId =>
  !group.canEdit ? "sheet-link" : group.canShare ? "share" : "share-link";

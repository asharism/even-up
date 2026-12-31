export type TourStep = {
  title: string;
  text: string;
  points?: { term: string; text: string }[];
};

export function tourSteps(viewer: boolean): TourStep[] {
  const settlePoints = [
    { term: "Fewer payments", text: "The short way. You may pay someone you shared nothing with." },
    { term: "Who owes whom", text: "Each pair of people, from what they actually shared." },
  ];

  if (viewer) {
    return [
      {
        title: "You are a viewer",
        text: "You can look at everything in this group, but not change it. You aren't part of any split. If you need to make changes, ask whoever shared the group with you.",
      },
      {
        title: "Expenses",
        text: "Each one shows who paid. Open it to see how it was split: equally, by amounts, by percent or by shares.",
      },
      {
        title: "Balances and Settle up",
        text: "Balances show who owes and who is owed. Settle up shows the payments that would make everyone even.",
        points: settlePoints,
      },
      {
        title: "On hold",
        text: "An expense marked On hold is being questioned. It stays in the list but counts for nothing until it is taken off hold.",
      },
      {
        title: "Where the data lives",
        text: "The group is a Google Sheet in the Drive of whoever created it. Even Up reads it for you, and can open only the files it made or that you chose for it.",
      },
    ];
  }

  return [
    {
      title: "Groups and people",
      text: "A group is for people who share costs, like a trip or a home. Make one with New group, then add everyone's name under People. They don't need an account for you to split with them.",
    },
    {
      title: "Add an expense",
      text: "Press Add expense, enter the amount and what it was for, and choose who paid. It is split equally between everyone. Untick anyone who wasn't part of it.",
    },
    {
      title: "Four ways to split",
      text: "Choose how to split while adding or editing an expense.",
      points: [
        { term: "Equally", text: "Everyone ticked pays the same." },
        { term: "Amounts", text: "Type what someone owes. Anyone you leave empty shares the rest." },
        { term: "Percent", text: "The same, with parts of 100%." },
        { term: "Shares", text: "Someone with 2 shares pays twice as much as someone with 1." },
      ],
    },
    {
      title: "Settle up",
      text: "Balances show who owes and who is owed. Settle up lists payments that make everyone even. Pay each other as you normally would, then press Record. Even Up doesn't move any money.",
      points: settlePoints,
    },
    {
      title: "Put an expense on hold",
      text: "If you disagree about an expense, open it and press Put on hold. It stays in the list but counts for nothing until someone takes it off hold.",
    },
    {
      title: "Share the group",
      text: "Enter someone's Google email under Share this group. Google emails them an invite link, and you can copy it to send yourself.",
      points: [
        { term: "Can edit", text: "They can add and change expenses, payments and people." },
        { term: "Can view", text: "They can look, but change nothing. Viewers aren't part of any split." },
      ],
    },
    {
      title: "Where your data lives",
      text: "Each group is a Google Sheet in the Drive of whoever created it. Make changes here in Even Up, not in the Sheet, or the balances can break. Even Up can open only the files it made or that you chose for it.",
    },
  ];
}
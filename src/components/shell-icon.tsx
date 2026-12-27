const paths: Record<string, string> = {
  panel: "M3 3h18v18H3z M9 3v18",
  chevron: "M6 15l6-6 6 6",
  check: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M8 12l3 3 5-6",
  activity: "M3 12h4l3-8 4 16 3-8h4",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 7v6l4 2",
  fuel: "M3 21h12 M5 21V3h8v18 M5 9h8 M13 7h3l4 4v7a2 2 0 0 0 4 0V9l-4-4 M20 7v4h4",
  attention: "M12 3l10 18H2z M12 9v5 M12 17h.01",
  overview: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  fleet: "M4 15l8 6 8-6-8-3z M6 14V7h12v7 M9 7V3h6v4 M2 21c2-2 3 2 5 0s3 2 5 0 3 2 5 0 3 2 5 0",
  documents: "M14 2H5v20h14V7z M14 2v5h5 M8 12h8 M8 16h8",
  crew: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M16 4a4 4 0 0 1 0 8 M22 21v-2a4 4 0 0 0-3-3.87 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  inventory: "M3 7l9-4 9 4v10l-9 4-9-4z M3 7l9 4 9-4 M12 11v10 M7.5 5l9 4",
  maintenance: "M14 6a5 5 0 0 0-6 6L2 18l4 4 6-6a5 5 0 0 0 6-6l-4 4-4-4z",
  suppliers: "M2 5h12v11H2z M14 9h4l4 4v3h-8z M8 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0 M20 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0",
  reports: "M4 3v18h17 M9 17v-5 M14 17V8 M19 17V4",
  bell: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4",
  settings: "M4 7h9 M17 7h3 M4 17h3 M11 17h9 M17 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0 M11 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0",
  menu: "M4 6h16 M4 12h16 M4 18h16",
  list: "M9 6h12 M9 12h12 M9 18h12 M3 6h1 M3 12h1 M3 18h1",
  tasks: "M9 5h12 M9 12h12 M9 19h12 M3 5l1 1 2-2 M3 12l1 1 2-2 M3 19l1 1 2-2",
  search: "M21 21l-5-5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
  anchor: "M12 7v14 M5 12H2a10 10 0 0 0 20 0h-3 M8 12h8 M15 4a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  shield: "M12 3l8 3v6c0 4.4-3.4 8.2-8 9-4.6-.8-8-4.6-8-9V6z M9 12l2 2 4-4",
};

export function ShellIcon({ name }: { name: string }) {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
    >
      <path d={paths[name] || paths.menu} />
    </svg>
  );
}

const PATHS = {
  homework: 'M5 4h11l3 3v13H5zM9 10h7M9 14h7M9 18h4',
  check: 'M4 12l5 5L20 6',
  messages: 'M4 5h16v11H10l-5 4v-4H4z',
  students: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 3.5a4 4 0 010 7M18 15.5c2.5.8 4 2.6 4 5.5',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM9 19.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z',
  schools: 'M3 21h18M5 21V10l7-6 7 6v11M10 21v-6h4v6',
  classes: 'M3 5h18v12H3zM8 21h8M12 17v4',
  calendar: 'M4 6h16v15H4zM4 11h16M8 3v5M16 3v5',
  panel: 'M3 5h18v12H3zM8 21h8M12 17v4',
  back: 'M15 5l-7 7 7 7',
  account: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4.5 3.5-6.5 8-6.5s8 2 8 6.5',
  clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l4 2',
};

export function Icon({ name }) {
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>;
}

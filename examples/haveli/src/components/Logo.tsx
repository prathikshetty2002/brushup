export default function Logo() {
  return (
    <a href="#top" className="flex items-center gap-2.5 text-ink">
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="#8e3412" />
        <path d="M8 24V15c0-4 3.6-7 8-9 4.4 2 8 5 8 9v9" fill="none" stroke="#fbeedb" strokeWidth="2.4" strokeLinejoin="round" />
        <circle cx="16" cy="6" r="1.6" fill="#e8a33d" />
      </svg>
      <span className="font-display text-2xl leading-none">Kesar Mahal</span>
    </a>
  );
}

export default function Logo({ tone = 'ink' }: { tone?: 'ink' | 'paper' }) {
  const paper = tone === 'paper';
  return (
    <a href="#top" className={`group flex items-center gap-3 ${paper ? 'text-paper' : 'text-ink'}`} aria-label="Kesar Mahal, back to top">
      {/* a jharokha arch with the sun setting inside it */}
      <svg viewBox="0 0 40 44" className="h-11 w-10 shrink-0" aria-hidden="true">
        <path d="M4 42V20C4 10 11 4 20 2c9 2 16 8 16 18v22Z" fill={paper ? '#fbeedb' : '#8e3412'} />
        <path d="M10 42V22c0-6 4.4-10.4 10-12 5.6 1.6 10 6 10 12v20Z" fill={paper ? '#2a1208' : '#fbeedb'} />
        <circle cx="20" cy="31" r="5.5" fill="#e8a33d" />
        <path d="M10 34.5h20M10 38h20" stroke={paper ? '#2a1208' : '#fbeedb'} strokeWidth="1.6" />
        <circle cx="20" cy="2.5" r="1.6" fill="#e8a33d" />
      </svg>
      <span className="grid leading-none">
        <span className="font-display text-[1.65rem] tracking-tight">Kesar Mahal</span>
        <span className={`mt-1 text-[0.625rem] font-semibold uppercase tracking-[0.28em] ${paper ? 'text-saffron' : 'text-laterite'}`}>Jaisalmer · 1840</span>
      </span>
    </a>
  );
}

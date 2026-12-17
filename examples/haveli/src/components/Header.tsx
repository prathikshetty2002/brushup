import { useEffect, useState } from 'react';
import Button from './Button';
import Logo from './Logo';

const links = [
  { href: '#rooms', label: 'Rooms' },
  { href: '#experiences', label: 'Experiences' },
  { href: '#story', label: 'Our story' },
  { href: '#visit', label: 'Visit' },
];

export default function Header() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className={`sticky top-0 z-30 transition-[background,box-shadow] duration-300 ${scrolled || open ? 'bg-paper/95 shadow-[0_1px_0_var(--color-line)] backdrop-blur' : 'bg-paper'}`}>
      <div className="hidden bg-ink text-paper/80 md:block">
        <p className="mx-auto flex max-w-6xl items-center justify-between px-6 py-2 text-xs">
          <span>Sunset over the fort tonight at 6:42 pm</span>
          <a href="tel:+912992000000" className="hover:text-paper">+91 2992 000 000 · reservations</a>
        </p>
      </div>
      <div className="mx-auto flex h-20 max-w-6xl items-center justify-between gap-6 px-6">
        <Logo />
        <nav className="hidden items-center gap-1 text-sm font-medium md:flex" aria-label="Main">
          {links.map((link) => (
            <a key={link.href} href={link.href} className="rounded-full px-4 py-2 text-ink/75 transition-colors hover:bg-sand hover:text-ink">
              {link.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Button href="#book" className="h-11 px-5 max-sm:hidden">
            Book a stay
          </Button>
          <button
            type="button"
            className="grid size-11 place-items-center rounded-full border border-line md:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen((v) => !v)}
          >
            <svg viewBox="0 0 20 20" className="size-5" aria-hidden="true">
              <path d={open ? 'M5 5l10 10M15 5 5 15' : 'M3 6h14M3 10h14M3 14h14'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </div>
      {open && (
        <nav id="mobile-nav" className="border-t border-line px-6 pb-6 md:hidden" aria-label="Mobile">
          {links.map((link) => (
            <a key={link.href} href={link.href} onClick={() => setOpen(false)} className="block border-b border-line py-4 font-display text-2xl">
              {link.label}
            </a>
          ))}
          <Button href="#book" onClick={() => setOpen(false)} className="mt-6 w-full">
            Book a stay
          </Button>
        </nav>
      )}
    </header>
  );
}

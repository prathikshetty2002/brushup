import Button from './Button';
import Logo from './Logo';

const links = [
  { href: '#rooms', label: 'Rooms' },
  { href: '#experiences', label: 'Experiences' },
  { href: '#story', label: 'Our story' },
];

export default function Header() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-paper/95 backdrop-blur">
      <div className="mx-auto flex h-20 max-w-6xl items-center justify-between px-6">
        <Logo />
        <nav className="hidden items-center gap-8 text-sm font-medium md:flex" aria-label="Main">
          {links.map((link) => (
            <a key={link.href} href={link.href} className="text-ink/80 hover:text-ink">
              {link.label}
            </a>
          ))}
        </nav>
        <Button href="#book" className="h-10 px-5">
          Book a stay
        </Button>
      </div>
    </header>
  );
}

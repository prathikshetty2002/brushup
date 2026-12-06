import Logo from './Logo';

export default function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-6 py-10 text-sm text-muted">
        <Logo />
        <p>Kesar Mahal is a made-up hotel, built as an example for Brushup.</p>
      </div>
    </footer>
  );
}

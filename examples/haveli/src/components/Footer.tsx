import { useState } from 'react';
import { startBooking } from '../rooms';
import Logo from './Logo';

const columns = [
  { title: 'Stay', links: [['Rooms', '#rooms'], ['Check dates', '#book'], ['Monsoon offer', '#offer']] },
  { title: 'Do', links: [['Camel rides', '#experiences'], ['Stepwell walk', '#experiences'], ['Roof dinners', '#experiences']] },
  { title: 'House', links: [['Our story', '#story'], ['Getting here', '#visit'], ['Write to us', 'mailto:stay@kesarmahal.example']] },
];

export default function Footer() {
  const [email, setEmail] = useState('');
  const [joined, setJoined] = useState(false);

  return (
    <footer id="visit" className="bg-ink text-paper">
      <div className="relative h-56 overflow-hidden sm:h-72">
        <img src="/art/camel-fort.webp" alt="" className="size-full object-cover object-[50%_70%]" />
        <div className="absolute inset-0 bg-gradient-to-b from-paper via-transparent to-ink" />
        <p className="absolute inset-x-0 bottom-8 mx-auto max-w-6xl px-6 font-display text-4xl leading-tight sm:text-5xl">The fort is waiting.</p>
      </div>

      <div className="mx-auto grid max-w-6xl gap-14 px-6 py-16 lg:grid-cols-[1.2fr_2fr]">
        <div className="grid content-start gap-6">
          <Logo tone="paper" />
          <p className="max-w-xs text-paper/70">Gandhi Chowk, inside the old walls, Jaisalmer 345001. Twenty minutes from the airport, five from the fort gate.</p>
          <button type="button" onClick={() => startBooking({})} className="h-12 w-fit rounded-full bg-saffron px-6 text-sm font-semibold text-ink hover:bg-paper">
            Check dates
          </button>
        </div>

        <div className="grid gap-10 sm:grid-cols-3">
          {columns.map((col) => (
            <nav key={col.title} aria-label={col.title} className="grid content-start gap-3 text-sm">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-saffron">{col.title}</p>
              {col.links.map(([label, href]) => (
                <a key={label} href={href} className="text-paper/80 hover:text-paper">
                  {label}
                </a>
              ))}
            </nav>
          ))}
          <form
            className="grid gap-3 sm:col-span-3"
            onSubmit={(e) => {
              e.preventDefault();
              setJoined(true);
            }}
          >
            <label htmlFor="letters" className="text-sm text-paper/80">
              One letter a season: festivals, full moons, the best weeks to come.
            </label>
            {joined ? (
              <p role="status" className="rounded-full bg-paper/10 px-5 py-3 text-sm">You're on the list. (A demo hotel, so nothing was sent.)</p>
            ) : (
              <div className="flex gap-2 rounded-full bg-paper/10 p-1.5">
                <input id="letters" type="email" required autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className="min-w-0 flex-1 bg-transparent px-4 text-sm text-paper outline-none placeholder:text-paper/40" />
                <button type="submit" className="h-10 rounded-full bg-paper px-5 text-sm font-semibold text-ink hover:bg-saffron">
                  Sign up
                </button>
              </div>
            )}
          </form>
        </div>
      </div>

      <div className="bg-laterite-deep">
        <p className="mx-auto flex max-w-6xl flex-wrap justify-between gap-2 px-6 py-4 text-xs text-paper/70">
          <span>Kesar Mahal is a made-up hotel, built as an example for Brushup.</span>
          <a href="https://brushup.site" className="hover:text-paper">Edited on the page with Brushup</a>
        </p>
      </div>
    </footer>
  );
}

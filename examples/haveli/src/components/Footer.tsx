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
    <footer id="visit" className="border-t border-line bg-paper text-ink">
      <div className="mx-auto grid max-w-6xl gap-14 px-6 pt-20 pb-14 lg:grid-cols-[1.2fr_2fr]">
        <div className="grid content-start gap-6">
          <Logo />
          <p className="max-w-xs text-muted">Gandhi Chowk, inside the old walls, Jaisalmer 345001. Twenty minutes from the airport, five from the fort gate.</p>
          <button type="button" onClick={() => startBooking({})} className="h-12 w-fit rounded-full bg-laterite px-6 text-sm font-semibold text-paper hover:bg-laterite-deep">
            Check dates
          </button>
        </div>

        <div className="grid grid-cols-3 gap-x-6 gap-y-10">
          {columns.map((col) => (
            <nav key={col.title} aria-label={col.title} className="grid content-start gap-3 text-sm">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-laterite">{col.title}</p>
              {col.links.map(([label, href]) => (
                <a key={label} href={href} className="text-ink/75 hover:text-ink">
                  {label}
                </a>
              ))}
            </nav>
          ))}
          <form
            className="grid gap-3 col-span-3 border-t border-line pt-8"
            onSubmit={(e) => {
              e.preventDefault();
              setJoined(true);
            }}
          >
            <label htmlFor="letters" className="text-sm text-muted">
              One letter a season: festivals, full moons, the best weeks to come.
            </label>
            {joined ? (
              <p role="status" className="rounded-full bg-sand px-5 py-3 text-sm">You're on the list. (A demo hotel, so nothing was sent.)</p>
            ) : (
              <div className="flex gap-2 rounded-full bg-white p-1.5 shadow-card">
                <input id="letters" type="email" required autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className="min-w-0 flex-1 bg-transparent px-4 text-sm outline-none placeholder:text-muted/60" />
                <button type="submit" className="h-10 rounded-full bg-ink px-5 text-sm font-semibold text-paper hover:bg-laterite">
                  Sign up
                </button>
              </div>
            )}
          </form>
        </div>
      </div>

      {/* the print rises out of the paper, like brushup.site */}
      <div className="relative h-56 overflow-hidden sm:h-80">
        <img src="/art/camel-fort.webp" alt="" className="size-full object-cover object-[50%_75%]" />
        <div className="absolute inset-0 bg-gradient-to-b from-paper via-paper/10 to-transparent" />
        <p className="absolute inset-x-0 top-6 mx-auto max-w-6xl px-6 font-display text-3xl text-ink sm:text-4xl">The fort is waiting.</p>
      </div>

      <div className="bg-laterite">
        <p className="mx-auto flex max-w-6xl flex-wrap justify-between gap-2 px-6 py-4 text-xs text-paper/80">
          <span>Kesar Mahal is a made-up hotel, built as an example for Brushup.</span>
          <a href="https://brushup.site" className="hover:text-paper">Edited on the page with Brushup</a>
        </p>
      </div>
    </footer>
  );
}

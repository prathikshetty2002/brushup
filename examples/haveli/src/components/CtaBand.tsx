import { nextJune, startBooking } from '../rooms';
import Button from './Button';

export default function CtaBand() {
  return (
    <section id="offer" className="relative overflow-hidden">
      <img src="/art/dome-arch.webp" alt="" className="absolute inset-0 size-full object-cover" />
      <div className="relative mx-auto flex max-w-6xl justify-center px-6 py-28">
        <div className="max-w-md rounded-card bg-ink p-10 text-paper">
          <h2 className="font-display text-4xl leading-tight">Stay three nights, the fourth is on us.</h2>
          <p className="mt-4 text-paper/80">For stays between June and September.</p>
          <Button variant="light" href="#book" onClick={(e) => { e.preventDefault(); startBooking({ nights: 4, from: nextJune() }); }} className="mt-8">
            Check four nights
          </Button>
        </div>
      </div>
    </section>
  );
}

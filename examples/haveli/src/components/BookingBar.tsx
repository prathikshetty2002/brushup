import { useEffect, useRef, useState } from 'react';
import { rooms, rupees } from '../rooms';

const day = (offset: number) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10);
const nightsBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
export default function BookingBar() {
  const [arrive, setArrive] = useState(day(14)), [leave, setLeave] = useState(day(17)), [guests, setGuests] = useState('2'), [room, setRoom] = useState(''), [shown, setShown] = useState(false), [held, setHeld] = useState(''); const arriveRef = useRef<HTMLInputElement>(null);
  return (
    <div id="book" className="relative z-10 mx-auto -mt-14 max-w-4xl scroll-mt-32 px-6 max-lg:mt-8">
      <form className="grid gap-4 rounded-card bg-white p-4 shadow-card sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-center" onSubmit={(e) => { e.preventDefault(); setHeld(''); setShown(true); }}>
        <Field label="Arrive"><input ref={arriveRef} type="date" required min={day(0)} value={arrive} onChange={(e) => { setArrive(e.target.value); if (e.target.value >= leave) setLeave(day(nightsBetween(day(0), e.target.value) + 1)); }} className="w-full bg-transparent text-base font-medium outline-none" /></Field>
        <Field label="Leave"><input type="date" required min={arrive} value={leave} onChange={(e) => setLeave(e.target.value)} className="w-full bg-transparent text-base font-medium outline-none" /></Field>
        <Field label="Guests">
          <select value={guests} onChange={(e) => setGuests(e.target.value)} className="w-full bg-transparent text-base font-medium outline-none">
            {['1', '2', '3', '4'].map((n) => <option key={n} value={n}>{n} {n === '1' ? 'adult' : 'adults'}</option>)}
          </select>
        </Field>
        <button type="submit" className="h-14 rounded-full bg-laterite px-8 font-semibold text-paper hover:bg-laterite-deep">
          Check rooms
        </button>
      </form>
      <Listen onBook={({ room: r, nights, from }) => { const a = from ?? arrive; if (from) setArrive(from); if (r) setRoom(r); if (nights) setLeave(day(nightsBetween(day(0), a) + nights)); setShown(true); setHeld(''); arriveRef.current?.focus({ preventScroll: true }); }} />
      {shown && <Results nights={nightsBetween(arrive, leave)} guests={Number(guests)} picked={room} held={held} onHold={setHeld} arrive={arrive} />}
      <p className="mt-3 text-center text-sm text-[#d4b896]">Free cancellation up to 7 days before you arrive.</p>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1 rounded-xl px-4 py-2 focus-within:bg-sand hover:bg-sand">
      <span className="text-xs font-semibold text-muted">{label}</span>
      {children}
    </label>
  );
}

function Listen({ onBook }: { onBook: (d: { room?: string; nights?: number; from?: string }) => void }) {
  const cb = useRef(onBook);
  cb.current = onBook;
  useEffect(() => {
    const on = (e: Event) => cb.current((e as CustomEvent).detail ?? {});
    window.addEventListener('haveli:book', on);
    return () => window.removeEventListener('haveli:book', on);
  }, []);
  return null;
}

type ResultsProps = { nights: number; guests: number; picked: string; held: string; onHold: (id: string) => void; arrive: string };

function Results({ nights, guests, picked, held, onHold, arrive }: ResultsProps) {
  if (nights < 1) {
    return <p role="status" className="mt-4 rounded-card bg-white p-5 text-center shadow-card">Pick a leaving date after the day you arrive.</p>;
  }
  const month = new Date(arrive).getMonth();
  const offer = nights >= 4 && month >= 5 && month <= 8;
  const fits = rooms.filter((r) => guests <= (r.id === 'chhatri' ? 4 : 2));
  const list = [...fits].sort((a, b) => Number(b.id === picked) - Number(a.id === picked));
  return (
    <div role="status" className="rise mt-4 grid gap-3 rounded-card bg-white p-4 shadow-card">
      <p className="px-2 pt-1 text-sm text-muted">
        {nights} {nights === 1 ? 'night' : 'nights'} · {guests} {guests === 1 ? 'adult' : 'adults'}
        {offer && <span className="ml-2 rounded-full bg-saffron/25 px-2 py-0.5 font-semibold text-laterite-deep">Fourth night free</span>}
      </p>
      {list.length === 0 && <p className="px-2 pb-2">No single room sleeps {guests}. Try two rooms, or call us.</p>}
      {list.map((r) => {
        const total = r.price * (offer ? nights - 1 : nights);
        const isHeld = held === r.id;
        return (
          <div key={r.id} className={`flex flex-wrap items-center gap-4 rounded-xl p-2 ${r.id === picked ? 'bg-sand' : ''}`}>
            <img src={r.image} alt="" className="size-16 rounded-lg object-cover" />
            <div className="min-w-0 flex-1">
              <p className="font-display text-xl leading-tight">{r.name}</p>
              <p className="text-sm text-muted">{rupees(r.price)} a night · {rupees(total)} total</p>
            </div>
            <button type="button" onClick={() => onHold(r.id)} disabled={isHeld} className={`h-11 rounded-full px-5 text-sm font-semibold ${isHeld ? 'bg-sand text-laterite-deep' : 'bg-ink text-paper hover:bg-laterite'}`}>
              {isHeld ? 'Held for 24 hours ✓' : 'Hold this room'}
            </button>
          </div>
        );
      })}
      {held && <p className="px-2 pb-1 text-sm text-muted">This is a demo hotel, so nothing is booked and no one is charged.</p>}
    </div>
  );
}

import { rooms } from '../rooms';
import RoomCard from './RoomCard';

export default function Rooms() {
  return (
    <section id="rooms" className="mx-auto max-w-6xl px-6 py-24">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <h2 className="max-w-xl font-display text-5xl leading-[1.05]">Rooms with a view of the fort.</h2>
        <p className="max-w-sm text-muted">Every room has a jharokha balcony, a carved ceiling and breakfast on the terrace.</p>
      </div>
      <div className="mt-12 grid gap-6 md:grid-cols-3">
        {rooms.map((room) => (
          <RoomCard key={room.id} {...room} />
        ))}
      </div>
    </section>
  );
}

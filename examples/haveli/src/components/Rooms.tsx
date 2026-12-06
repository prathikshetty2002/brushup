import RoomCard from './RoomCard';

export default function Rooms() {
  return (
    <section id="rooms" className="mx-auto max-w-6xl px-6 py-24">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <h2 className="max-w-xl font-display text-5xl leading-[1.05]">Rooms with a view of the fort.</h2>
        <p className="max-w-sm text-muted">Every room has a jharokha balcony, a carved ceiling and breakfast on the terrace.</p>
      </div>
      <div className="mt-12 grid gap-6 md:grid-cols-3">
        <RoomCard image="/art/room-chhatri.webp" name="Chhatri Suite" detail="The domed pavilion on the roof, open on four sides." price="₹21,000" />
        <RoomCard image="/art/room-fort.webp" name="Fort View Room" detail="Wake up facing the ridge and the old city walls." price="₹14,500" />
        <RoomCard image="/art/room-jali.webp" name="Courtyard Room" detail="Quiet, shaded, with a stone jali over the window." price="₹11,000" />
      </div>
    </section>
  );
}

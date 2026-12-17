export type Room = { id: string; image: string; name: string; detail: string; price: number };

export const rooms: Room[] = [
  { id: 'chhatri', image: '/art/room-chhatri.webp', name: 'Chhatri Suite', detail: 'The domed pavilion on the roof, open on four sides.', price: 21000 },
  { id: 'fort', image: '/art/room-fort.webp', name: 'Fort View Room', detail: 'Wake up facing the ridge and the old city walls.', price: 14500 },
  { id: 'courtyard', image: '/art/room-jali.webp', name: 'Courtyard Room', detail: 'Quiet, shaded, with a stone jali over the window.', price: 11000 },
];

export const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;

/** Ask the booking bar to open with a room or a stay length picked. */
export function startBooking(detail: { room?: string; nights?: number; from?: string }) {
  window.dispatchEvent(new CustomEvent('haveli:book', { detail }));
  document.getElementById('book')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

/** The next 12 June, the start of the monsoon offer. */
export function nextJune() {
  const now = new Date();
  const year = now.getMonth() > 5 ? now.getFullYear() + 1 : now.getFullYear();
  return `${year}-06-12`;
}

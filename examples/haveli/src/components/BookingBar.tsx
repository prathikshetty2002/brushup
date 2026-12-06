const fields = [
  { label: 'Arrive', value: 'Fri 12 Feb' },
  { label: 'Leave', value: 'Mon 15 Feb' },
  { label: 'Guests', value: '2 adults' },
];

export default function BookingBar() {
  return (
    <div id="book" className="relative z-10 mx-auto -mt-14 max-w-4xl px-6 max-lg:mt-8">
      <form className="grid gap-4 rounded-card bg-white p-4 shadow-card sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-center" onSubmit={(e) => e.preventDefault()}>
        {fields.map((field) => (
          <label key={field.label} className="grid gap-1 rounded-xl px-4 py-2 hover:bg-sand">
            <span className="text-xs font-semibold text-muted">{field.label}</span>
            <span className="text-base font-medium">{field.value}</span>
          </label>
        ))}
        <button type="submit" className="h-14 rounded-full bg-laterite px-8 font-semibold text-paper hover:bg-laterite-deep">
          Check rooms
        </button>
      </form>
      <p className="mt-3 text-center text-sm text-[#d4b896]">Free cancellation up to 7 days before you arrive.</p>
    </div>
  );
}

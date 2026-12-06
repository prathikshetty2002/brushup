import BookingBar from './BookingBar';
import Button from './Button';

export default function Hero() {
  return (
    <section id="top" className="relative">
      <div className="relative aspect-[16/9] min-h-[560px] w-full overflow-hidden lg:min-h-[680px]">
        <img src="/art/desert-sunset.webp" alt="A carved sandstone pavilion looking out over dunes at sunset, a fort on the ridge and a camel on the sand" className="absolute inset-0 size-full object-cover" />
        <div className="relative mx-auto flex h-full max-w-6xl justify-end px-6 pt-20">
          <div className="rise max-w-md max-lg:hidden">
            <p className="text-sm font-semibold text-laterite-deep">A heritage stay near Jaisalmer</p>
            <h1 className="mt-4 font-display text-6xl leading-[1.02] text-ink">Wake up inside a sandstone palace.</h1>
            <p className="mt-5 text-lg leading-relaxed text-ink/85">Twelve rooms in an 1840s haveli on the edge of the Thar. Camel rides at dusk, dinner on the roof, and the fort turning gold outside your window.</p>
            <div className="mt-8 flex gap-3">
              <Button href="#rooms">See the rooms</Button>
              <Button variant="secondary" href="#experiences">
                What to do here
              </Button>
            </div>
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-6xl px-6 lg:hidden">
        <h1 className="mt-10 font-display text-5xl leading-[1.04]">Wake up inside a sandstone palace.</h1>
        <p className="mt-4 text-lg leading-relaxed text-muted">Twelve rooms in an 1840s haveli on the edge of the Thar.</p>
      </div>
      <BookingBar />
    </section>
  );
}

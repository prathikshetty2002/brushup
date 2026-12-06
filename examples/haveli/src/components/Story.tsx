export default function Story() {
  return (
    <section id="story" className="mx-auto grid max-w-6xl items-center gap-14 px-6 py-24 lg:grid-cols-[1fr_1.1fr]">
      <div>
        <h2 className="font-display text-5xl leading-[1.05]">Built for a merchant in 1840. Restored by his great-great-granddaughter.</h2>
        <p className="mt-[15px] text-lg leading-relaxed text-muted">The carvings, the jalis and the painted arches are the originals. The plumbing, the beds and the coffee are new.</p>
      </div>
      <img src="/art/courtyard.webp" alt="The inner courtyard: carved balconies, a domed pavilion and bougainvillea over the arches" className="w-full rounded-card shadow-card" />
    </section>
  );
}

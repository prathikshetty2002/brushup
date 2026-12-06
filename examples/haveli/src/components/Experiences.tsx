const items = [
  { time: 'At dusk', title: 'Camel ride into the dunes', text: 'Ninety minutes out to Sam, back by lantern light.' },
  { time: 'At dawn', title: 'Stepwell walk', text: 'A local guide, the old town before the heat, and chai on the way back.' },
  { time: 'Every night', title: 'Dinner on the roof', text: 'A Rajasthani thali under the stars, with folk music on Fridays.' },
];

export default function Experiences() {
  return (
    <section id="experiences" className="bg-sand">
      <div className="mx-auto grid max-w-6xl items-center gap-14 px-6 py-24 lg:grid-cols-2">
        <img src="/art/camel.webp" className="w-full rounded-card shadow-card" />
        <div>
          <h2 className="font-display text-5xl leading-[1.05]">Things to do between breakfast and dinner.</h2>
          <ul className="mt-10 grid gap-6">
            {items.map((item) => (
              <li key={item.title} className="grid grid-cols-[7rem_1fr] gap-4 border-t border-line pt-6">
                <span className="text-sm font-semibold text-laterite">{item.time}</span>
                <div>
                  <h3 className="text-lg font-semibold">{item.title}</h3>
                  <p className="mt-1 text-muted">{item.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

type Props = {
  image: string;
  name: string;
  detail: string;
  price: string;
};

export default function RoomCard({ image, name, detail, price }: Props) {
  return (
    <article className="overflow-hidden rounded-card bg-white shadow-card">
      <img src={image} alt="" className="aspect-[4/3.4] w-full object-cover" />
      <div className="grid gap-2 p-6">
        <h3 className="font-display text-2xl leading-tight">{name}</h3>
        <p className="text-muted">{detail}</p>
        <div className="mt-3 flex items-center justify-between">
          <p>
            <span className="text-xl font-semibold">{price}</span>
            <span className="text-sm text-muted"> a night</span>
          </p>
          <a href="#book" className="text-sm font-semibold text-laterite underline underline-offset-4">
            Book this room
          </a>
        </div>
      </div>
    </article>
  );
}

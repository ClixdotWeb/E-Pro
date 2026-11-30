import Image from "next/image";
import Link from "next/link";

export type DesignCard = {
  key: string;
  href: string;
  name: string;
  imageUrl: string | null;
  price: string | null;
};

export function DesignCards({ title, cards }: { title: string; cards: DesignCard[] }) {
  if (cards.length === 0) return null;

  return (
    <section className="py-10 md:py-16">
      <h2 className="mb-8 text-center text-3xl font-bold tracking-tight text-text-hi md:text-[40px]">
        {title}
      </h2>
      <ul className="grid grid-cols-2 gap-4 md:grid-cols-4 md:gap-6 xl:grid-cols-6">
        {cards.map((c) => (
          <li key={c.key}>
            <Link href={c.href} className="group block">
              <span className="relative block aspect-square overflow-hidden rounded-[12px] bg-white">
                {c.imageUrl && (
                  <Image
                    src={c.imageUrl}
                    alt={c.name}
                    fill
                    sizes="(min-width: 1280px) 16vw, (min-width: 768px) 25vw, 50vw"
                    className="object-contain p-3 transition-transform duration-300 group-hover:scale-[1.04]"
                  />
                )}
              </span>
              <span className="mt-3 block text-[15px] font-bold text-text-hi group-hover:text-accent">
                {c.name}
              </span>
              {c.price && (
                <span className="mt-1 block text-[14px] text-text-mid">{c.price}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

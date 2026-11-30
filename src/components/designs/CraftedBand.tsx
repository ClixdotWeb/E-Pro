import Image from "next/image";
import { getSettings } from "@/lib/settings";

export async function CraftedBand() {
  const s = await getSettings();
  const paragraphs = s["crafted.body"].split(/\n{2,}/).filter(Boolean);
  const image = s["crafted.image"];
  if (!s["crafted.heading"] && paragraphs.length === 0) return null;

  return (
    <section className="py-10 md:py-20">
      <div className="grid items-center gap-10 md:grid-cols-2 md:gap-16">
        <div>
          <h2 className="text-3xl font-bold leading-tight tracking-tight text-text-hi md:text-[40px]">
            {s["crafted.heading"]}
          </h2>
          <div className="mt-6 space-y-5">
            {paragraphs.map((p) => (
              <p key={p} className="text-[15px] leading-relaxed text-text-mid md:text-base">
                {p}
              </p>
            ))}
          </div>
        </div>
        {image && (
          <div className="relative aspect-square overflow-hidden rounded-[24px] bg-surface-1">
            <Image
              src={image}
              alt=""
              fill
              sizes="(min-width: 768px) 50vw, 100vw"
              className="object-cover"
            />
          </div>
        )}
      </div>
    </section>
  );
}

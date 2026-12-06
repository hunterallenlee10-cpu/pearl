import Image from "next/image";
import { Img } from "@/components/ui/Img";
import { LoafDoodle } from "@/components/ui/Doodle";
import type { ShopPhoto as Photo } from "@/lib/shop-types";

/** One product photo, filling a positioned 4:5 parent: a site photo, an upload, or the kraft placeholder. */
export function ShopPhoto({
  photo,
  name,
  sizes,
  priority,
}: {
  photo: Photo | undefined;
  name: string;
  sizes: string;
  priority?: boolean;
}) {
  if (!photo) return <PhotoPlaceholder name={name} />;
  if (photo.kind === "site")
    return <Img id={photo.id} fill sizes={sizes} priority={priority} className="h-full w-full" />;
  const local = /^https?:\/\/(127\.0\.0\.1|localhost)/.test(photo.url);
  return (
    <Image
      src={photo.url}
      alt={photo.alt}
      fill
      sizes={sizes}
      priority={priority}
      unoptimized={local}
      className="object-cover"
    />
  );
}

/** No photo yet: kraft card with a hand-drawn loaf and the item's name. Never a stock photo. */
export function PhotoPlaceholder({ name }: { name: string }) {
  return (
    <div className="kraft text-crust absolute inset-0 grid place-items-center p-6 text-center">
      <div>
        <LoafDoodle className="text-crust/70 mx-auto w-24" />
        <p className="font-display mt-4 text-2xl leading-tight italic">{name}</p>
        <p className="font-hand text-crust-soft mt-2 text-xl">Photo coming soon</p>
      </div>
    </div>
  );
}

"use client";

import { useActionState, useRef, useState } from "react";
import { uploadPhoto } from "@/app/admin/actions/menu";
import { Status } from "./ui";

/** Shrinks a phone photo in the browser (max 2000px, JPEG) so uploads stay small; the server crops and cleans it. */
async function shrink(file: File): Promise<File> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.9));
    return blob ? new File([blob], "photo.jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file; // the server tries anyway
  }
}

export function PhotoUploader({ productId }: { productId: string }) {
  const [state, run, pending] = useActionState(uploadPhoto, null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return (
    <form
      action={async (fd) => {
        const f = fd.get("photo");
        if (f instanceof File && f.size) {
          setBusy(true);
          fd.set("photo", await shrink(f));
          setBusy(false);
        }
        run(fd);
        if (input.current) input.current.value = "";
      }}
    >
      <input type="hidden" name="id" value={productId} />
      <label htmlFor="photo" className="font-semibold">
        Add a photo
      </label>
      <p className="text-crust-soft text-sm">
        Your own photos only. It&apos;s cropped to the menu&apos;s 4:5 shape, and location data is removed.
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <input
          ref={input}
          id="photo"
          name="photo"
          type="file"
          accept="image/*"
          required
          className="admin-field max-w-xs py-2"
        />
        <button className="btn btn-primary" disabled={pending || busy}>
          {pending || busy ? "Uploading…" : "Upload"}
        </button>
      </div>
      <Status state={state} />
    </form>
  );
}

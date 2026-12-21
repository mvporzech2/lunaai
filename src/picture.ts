/** Zmniejsza zdjęcie w przeglądarce. Przy okazji znikają z niego miejsce i data zrobienia. */
export async function shrink(file: File): Promise<string> {
  if (file.size > 30_000_000) throw new Error("To zdjęcie jest za duże.");
  const pic = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => { throw new Error("Nie umiem otworzyć tego pliku. Wybierz zdjęcie JPG albo PNG."); });
  try {
    // API modelu przyjmuje tylko niewielkie zdjęcia, więc schodzimy z rozmiarem, aż się zmieści.
    for (const [side, quality] of [[1280, 0.72], [1100, 0.62], [900, 0.55], [720, 0.5], [560, 0.45]]) {
      const k = Math.min(1, side / Math.max(pic.width, pic.height)), c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(pic.width * k)); c.height = Math.max(1, Math.round(pic.height * k));
      const x = c.getContext("2d")!;
      x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(pic, 0, 0, c.width, c.height);
      const url = c.toDataURL("image/jpeg", quality);
      if (url.length < 175_000) return url;
    }
  } finally { pic.close(); }
  throw new Error("Nie udało się zmniejszyć zdjęcia. Przytnij je i spróbuj ponownie.");
}

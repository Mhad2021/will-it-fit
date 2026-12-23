// The four typefaces of the page: Big Shoulders for what is painted on a truck, Archivo for what is read, Courier for
// what a dispatcher typed on the bill, and Permanent Marker for what someone wrote on a box. The scene draws its
// lettering on canvases, which use a font only once it is loaded, so it waits for `fontsReady`.

import '@fontsource-variable/big-shoulders-display';
import '@fontsource-variable/archivo/wght.css';
import '@fontsource/courier-prime/400.css';
import '@fontsource/courier-prime/700.css';
import '@fontsource/permanent-marker/400.css';

export const LIVERY_FONT = '"Big Shoulders Display Variable", "Arial Narrow", sans-serif';
export const MARKER_FONT = '"Permanent Marker", cursive';

export async function fontsReady(): Promise<void> {
  const wanted = [`900 200px ${LIVERY_FONT}`, `400 40px ${MARKER_FONT}`, '700 40px "Courier Prime"'];
  await Promise.allSettled(wanted.map((font) => document.fonts.load(font)));
}

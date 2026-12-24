/** Shared by the bulk upload (browser) and the server. No Node imports. */

/**
 * The device category a photo shows, read from its file name:
 * "Black Sparkle Laptop Top.jpg" -> laptop, "New Sony Lens.jpg" -> lens.
 * Null when the name names no device (the swatch, a close-up).
 */
const DEVICE_WORDS: [string, RegExp][] = [
  ["laptop", /\b(lap\s*top|macbook|notebook|loq)\b/i],
  ["lens", /\blens\b/i],
  ["camera", /\b(camera|canon|nikon|fujifilm|eos|r5)\b/i],
  ["gimbal", /\bgimbal\b/i],
  ["drone", /\bdrone\b/i],
  ["charger", /\bcharger\b/i],
  ["wireless-earbuds", /\b(ear\s*buds?|air\s*pods?|tws)\b/i],
  ["tablet", /\b(i\s*pad|ipd|tablet|tab)\b/i],
  ["gaming-consoles", /\b(ps[45]|playstation|xbox|nintendo|console|controller)\b/i],
  ["phone", /\b(phone|mobile|iphone|samsung|galaxy|s2\d|pixel|oneplus|redmi|vivo|oppo|realme)\b/i],
  // Only laptops are sold in parts, so a bare "bottom" / "inside" is one.
  ["laptop", /\b(bottom|inside)\b/i],
];

export function deviceFromFilename(name: string): string | null {
  const base = name.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ");
  for (const [slug, re] of DEVICE_WORDS) if (re.test(base)) return slug;
  return null;
}

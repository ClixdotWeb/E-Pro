import Image from "next/image";

/**
 * The wordmark, in whichever of its two versions the theme needs.
 *
 * The real mark is white with a green bolt, which vanishes on a white
 * page. The dark one is the same artwork with only the white changed,
 * to the light theme's text colour, so the bolt is still brand green.
 *
 * Both are in the markup and CSS shows one. The server does not know
 * which theme the visitor picked, so choosing in React would either
 * mismatch on hydration or flash the wrong logo. Neither is `priority`:
 * that would preload the hidden one too.
 */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <>
      <Image
        src="/brand/Epro_LOGO_LIGHT-01.png"
        alt="Epro Gadgets"
        width={2833}
        height={942}
        className={`light:hidden ${className}`}
      />
      <Image
        src="/brand/Epro_LOGO_DARK-01.png"
        alt="Epro Gadgets"
        width={2833}
        height={942}
        className={`hidden light:block ${className}`}
      />
    </>
  );
}

import { Noto_Sans_Malayalam } from "next/font/google";
import { cookies } from "next/headers";
import { TutorialPlayer } from "@/components/admin/tutorial/TutorialPlayer";
import { LANG_COOKIE, TUTORIALS, asLang } from "@/lib/tutorial";

export const metadata = { title: "Tutorial" };

// Poppins has no Malayalam letters. Only this screen needs them, and
// only when that language is chosen, so nothing is preloaded.
const malayalam = Noto_Sans_Malayalam({
  variable: "--font-malayalam",
  subsets: ["malayalam"],
  weight: ["400", "500", "700"],
  display: "swap",
  preload: false,
});

/**
 * How to use the dashboard, as a video, in English or Malayalam.
 *
 * `?topic=orders` opens it at that topic. Every screen's help link in
 * the top bar uses that, and so does "Copy link" under the video.
 *
 * The language is a cookie rather than browser storage so the server
 * already knows it: the page arrives in the right one instead of
 * arriving in English and changing.
 */
export default async function AdminTutorialPage({
  searchParams,
}: PageProps<"/admin/tutorial">) {
  const [{ topic }, jar] = await Promise.all([searchParams, cookies()]);
  const asked = typeof topic === "string" ? topic : null;
  const known = TUTORIALS.en.topics.some((t) => t.id === asked) ? asked : null;

  return (
    <div className={malayalam.variable}>
      <TutorialPlayer
        // Another topic's link is another starting point.
        key={known ?? "start"}
        tutorials={TUTORIALS}
        initialLang={asLang(jar.get(LANG_COOKIE)?.value)}
        startAt={known}
      />
    </div>
  );
}

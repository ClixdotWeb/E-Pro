import { PageHeader } from "@/components/admin/ui";
import { TutorialPlayer } from "@/components/admin/tutorial/TutorialPlayer";
import { TUTORIAL } from "@/lib/tutorial";

export const metadata = { title: "Tutorial" };

/**
 * How to use the dashboard, as a video.
 *
 * `?topic=orders` opens it at that topic. Every screen's help link in
 * the top bar uses that, and so does "Copy link" under the video.
 */
export default async function AdminTutorialPage({
  searchParams,
}: PageProps<"/admin/tutorial">) {
  const { topic } = await searchParams;
  const asked = typeof topic === "string" ? topic : null;
  const known = TUTORIAL.topics.some((t) => t.id === asked) ? asked : null;

  return (
    <>
      <PageHeader
        title="Tutorial"
        description={`Every screen explained in ${Math.round(TUTORIAL.duration / 60)} minutes. Watch it through, or jump to the topic you need.`}
      />
      <TutorialPlayer
        // Another topic's link is another starting point.
        key={known ?? "start"}
        tutorial={TUTORIAL}
        startAt={known}
      />
    </>
  );
}

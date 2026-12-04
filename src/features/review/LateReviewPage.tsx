import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getLateReview } from "./data";
import { reviewSlides } from "./slides";
import { Story } from "./Story";

/** /late-review: your own year, signed in only. Nothing to show yet (or not December or January): back home. */
export async function LateReviewPage() {
  const session = await getSession();
  if (!session) redirect("/login?next=/late-review");
  const review = await getLateReview(session.user.id);
  if (!review) redirect("/");
  return <Story year={review.year} slides={reviewSlides(review, session.user.username ?? session.user.name)} />;
}

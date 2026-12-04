import { Suspense } from "react";
import { LateReviewPage } from "@/features/review/LateReviewPage";

export const metadata = { title: "Late Review · Lateshow", robots: { index: false } };

export default function Page() {
  return (
    <Suspense fallback={<div className="fixed inset-0 bg-bg" />}>
      <LateReviewPage />
    </Suspense>
  );
}

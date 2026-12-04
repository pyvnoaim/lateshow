import { Container } from "@/components/ui/Container";
import { PosterGridSkeleton } from "@/components/ui/PosterGrid";
import { SearchResults } from "@/features/search/SearchResults";
import { Suspense } from "react";

export const metadata = { title: "Search · Lateshow" };

// The field itself is the top bar search, which stays open on this page.
export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <main className="flex flex-col gap-8">
      <Suspense
        fallback={
          <Container className="pt-page-top">
            <PosterGridSkeleton page />
          </Container>
        }
      >
        <SearchResults searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

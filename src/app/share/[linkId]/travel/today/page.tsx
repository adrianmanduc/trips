import { redirectViewerToToday } from "@/features/share/pages/share-trip-layout";

export default async function Page({ params }: PageProps<"/share/[linkId]/travel/today">) {
  return redirectViewerToToday((await params).linkId);
}

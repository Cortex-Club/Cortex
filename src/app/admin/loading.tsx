import { SkeletonPage } from "@/components/ui/skeleton-page";

export default function AdminLoading() {
  return <SkeletonPage variant="dashboard" cards={4} />;
}

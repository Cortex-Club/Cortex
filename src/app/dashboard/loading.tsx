import { SkeletonPage } from "@/components/ui/skeleton-page";

export default function DashboardLoading() {
  return <SkeletonPage variant="dashboard" cards={4} />;
}

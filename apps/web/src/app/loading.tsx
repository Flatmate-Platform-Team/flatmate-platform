import { Skeleton } from "@/components/skeleton";

export default function Loading() {
  return (
    <main className="product-page">
      <div className="dashboard-shell">
        <Skeleton shape="dashboard" label="Loading page" />
      </div>
    </main>
  );
}

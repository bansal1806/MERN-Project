import Card from './Card';

function Block({ className }) {
  return <div className={`animate-pulse rounded-lg bg-sand-100 ${className}`} />;
}

export function ListingGridSkeleton({ label, count = 6 }) {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">{label}</span>
      <div className="listings-grid" aria-hidden="true">
        {Array.from({ length: count }, (_, i) => (
          <Card key={i} className="mb-0 flex flex-col gap-3">
            <Block className="h-40" />
            <Block className="h-5 w-3/4" />
            <Block className="h-4 w-1/2" />
            <Block className="h-10" />
          </Card>
        ))}
      </div>
    </div>
  );
}

export function DetailSkeleton({ label }) {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">{label}</span>
      <Card className="detail-grid" aria-hidden="true">
        <Block className="aspect-4/3" />
        <div className="flex flex-col gap-4">
          <Block className="h-8 w-3/4" />
          <Block className="h-4 w-1/2" />
          <Block className="h-20" />
          <Block className="h-40" />
        </div>
      </Card>
    </div>
  );
}

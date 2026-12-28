export function Spinner({ className = '' }: { className?: string }) {
  return (
    <div className={`flex justify-center py-6 ${className}`} role="status" aria-label="Loading">
      <span className="loading loading-spinner loading-md text-primary" />
    </div>
  );
}

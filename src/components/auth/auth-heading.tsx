export function AuthHeading({ title, lead }: { title: string; lead?: string }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      {lead ? <p className="mt-1.5 text-sm text-muted-foreground">{lead}</p> : null}
    </div>
  );
}

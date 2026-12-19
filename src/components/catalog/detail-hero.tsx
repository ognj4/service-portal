// Top part of a device or part page: images on the left, and on the right a label (category and status),
// title, subtitle and the rest (details, specs, buttons). On phones one below the other.
export function DetailHero({
  media,
  eyebrow,
  title,
  subtitle,
  children,
}: {
  media: React.ReactNode;
  eyebrow?: React.ReactNode;
  title: string;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="grid items-start gap-6 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-8">
      <div className="md:sticky md:top-4">{media}</div>
      <div className="grid min-w-0 content-start gap-4">
        <div className="grid gap-1">
          {eyebrow && (
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium tracking-wider text-muted-foreground uppercase">
              {eyebrow}
            </div>
          )}
          <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
          {subtitle && <p className="text-muted-foreground">{subtitle}</p>}
        </div>
        {children}
      </div>
    </section>
  );
}

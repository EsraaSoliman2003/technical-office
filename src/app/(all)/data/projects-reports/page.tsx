import { FileChartColumn } from "lucide-react";

export default function ProjectsReportsPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-8">
      <h1 className="mb-8 flex items-center gap-3 text-2xl font-bold text-foreground">
        <span className="h-7 w-1.5 rounded-full bg-primary" aria-hidden="true" />
        تقارير المشاريع
      </h1>
      <section className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-surface px-6 py-12 text-center">
        <FileChartColumn className="text-muted-foreground" size={28} aria-hidden="true" />
        <p className="font-semibold text-foreground">صفحة تقارير المشاريع قيد الإعداد.</p>
      </section>
    </div>
  );
}

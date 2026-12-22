import { SegmentedFilter } from "./SegmentedFilter";

/**
 * A titled row of counter buttons above a list (موقف العقد, السلفة, موقف المستخلص): the title, then الكل and one button
 * per status with its count. Clicking the active status again clears it.
 */
export function CounterFilterRow({
  title,
  items,
  value,
  onChange,
}: {
  title: string;
  items: { value: string | null; label: string; count?: number }[];
  value: string | null | undefined;
  onChange: (value: string | null) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm font-semibold text-foreground">{title}</span>
      <SegmentedFilter
        label={`تصفية حسب ${title}`}
        items={items}
        value={value}
        onChange={(next) => onChange(next === value ? null : next)}
      />
    </div>
  );
}

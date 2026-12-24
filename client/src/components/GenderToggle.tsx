import type { GenderFilter } from "../hooks/useGender";

const OPTIONS: { id: GenderFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "men", label: "Men" },
  { id: "women", label: "Women" },
];

export default function GenderToggle({ value, onChange }: { value: GenderFilter; onChange: (g: GenderFilter) => void }) {
  return (
    <div className="seg gender-toggle" role="group" aria-label="Show matches for">
      {OPTIONS.map((o) => (
        <button key={o.id} aria-pressed={value === o.id} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

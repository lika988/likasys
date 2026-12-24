import ModuleCard from '../components/ModuleCard.jsx';
import { MODULES } from '../modules.js';

export default function ModulesPage() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Modulet</h2>
        <p className="text-slate-500 mt-1">
          9 module — ndërtim një nga një, sipas specifikimit.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {MODULES.map((m) => (
          <ModuleCard key={m.slug} module={m} />
        ))}
      </div>
    </div>
  );
}

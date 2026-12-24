import { Link, useParams } from 'react-router-dom';
import { MODULES } from '../modules.js';
import Icon from '../components/Icon.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { MODULE_COLORS } from '../modules.js';

export default function ModulePage() {
  const { slug } = useParams();
  const m = MODULES.find((x) => x.slug === slug);

  if (!m) {
    return (
      <div className="text-center py-16 space-y-3">
        <p className="text-slate-500">Moduli nuk u gjet.</p>
        <Link to="/modules" className="text-indigo-600 font-medium">
          ← Kthehu te modulet
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-5">
      <Link
        to="/modules"
        className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"
      >
        <Icon name="chevron" className="h-4 w-4 rotate-180" /> Të gjitha modulet
      </Link>

      {/* Krye moduli */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-start gap-4">
          <span
            className={`w-12 h-12 rounded-xl grid place-items-center shrink-0 ${
              MODULE_COLORS[m.color] || MODULE_COLORS.slate
            }`}
          >
            <Icon name={m.icon} className="h-6 w-6" />
          </span>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-mono text-slate-400">Moduli {m.id}</span>
              <StatusBadge status={m.status} />
            </div>
            <h2 className="text-xl font-bold text-slate-900 mt-0.5">{m.name}</h2>
            <p className="font-mono text-xs text-indigo-600 mt-0.5">{m.component}</p>
            <p className="text-slate-600 mt-2">{m.desc}</p>
            {m.path && (
              <Link
                to={m.path}
                className="mt-3 inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition"
              >
                <Icon name="chevron" className="h-4 w-4" /> Hap modulin
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Çfarë do të përmbajë */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <h3 className="font-semibold text-slate-900 mb-3">Çfarë do të përmbajë</h3>
        <ul className="grid gap-2 sm:grid-cols-2">
          {m.highlights.map((h) => (
            <li key={h} className="flex items-center gap-2 text-sm text-slate-600">
              <span className="w-5 h-5 rounded-full bg-emerald-50 text-emerald-600 grid place-items-center shrink-0">
                <Icon name="check" className="h-3 w-3" />
              </span>
              {h}
            </li>
          ))}
        </ul>
      </div>

      {/* Shënim ndërtimi */}
      <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5 text-sm text-slate-500">
        Ndërtimi i këtij moduli vjen në fazat e radhës. Specifikimi i plotë:{' '}
        <span className="font-mono">docs/LIKAsys-Specification.md</span>
      </div>
    </div>
  );
}

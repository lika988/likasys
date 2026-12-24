import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import StatusBadge from './StatusBadge.jsx';
import { MODULE_COLORS } from '../modules.js';

/** Kartë moduli — përdoret te Kryefaqja dhe te Lista e moduleve. */
export default function ModuleCard({ module: m }) {
  return (
    <Link
      to={m.path || `/modules/${m.slug}`}
      className="group rounded-xl bg-white border border-slate-200 p-4 hover:border-indigo-300 hover:shadow-sm transition flex flex-col gap-3"
    >
      <div className="flex items-start justify-between">
        <span
          className={`w-10 h-10 rounded-xl grid place-items-center ${
            MODULE_COLORS[m.color] || MODULE_COLORS.slate
          }`}
        >
          <Icon name={m.icon} className="h-5 w-5" />
        </span>
        <span className="text-xs font-mono text-slate-400">{m.id}</span>
      </div>
      <div>
        <div className="flex items-center gap-2 flex-wrap">
          <h4 className="font-semibold text-slate-900 group-hover:text-indigo-700">
            {m.name}
          </h4>
          <StatusBadge status={m.status} />
        </div>
        <p className="text-sm text-slate-500 mt-1 line-clamp-2">{m.desc}</p>
      </div>
      <div className="text-[11px] font-mono text-slate-400 mt-auto">{m.component}</div>
    </Link>
  );
}

import { STATUS_LABELS } from '../modules.js';

const STYLES = {
  planned: 'bg-slate-100 text-slate-500',
  building: 'bg-amber-100 text-amber-700',
  done: 'bg-emerald-100 text-emerald-700',
};

export default function StatusBadge({ status }) {
  return (
    <span
      className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wide ${
        STYLES[status] || STYLES.planned
      }`}
    >
      {STATUS_LABELS[status] || status}
    </span>
  );
}

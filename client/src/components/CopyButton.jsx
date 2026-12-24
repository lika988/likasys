import { useState } from 'react';
import Icon from './Icon.jsx';

/** Buton kopjimi me feedback "U kopjua". */
export default function CopyButton({ text, label = 'Kopjo' }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard i bllokuar — hesht */
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      className={`shrink-0 inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-md border transition ${
        copied
          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
      }`}
      title="Kopjo adresën"
    >
      <Icon name={copied ? 'check' : 'copy'} className="h-3.5 w-3.5" />
      {copied ? 'U kopjua' : label}
    </button>
  );
}

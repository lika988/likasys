import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api.js';
import Icon from '../../components/Icon.jsx';
import ClientAddForm from '../../components/ClientAddForm.jsx';

/** Faqja e shtimit / redaktimit të klientit (ClientAddForm). */
export default function ClientFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const editing = Boolean(id);

  const [initial, setInitial] = useState(null);
  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    if (!editing) return;
    let alive = true;
    api(`/api/clients/${id}`)
      .then((res) => alive && setInitial(res.client))
      .catch((e) => alive && setLoadError(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [id, editing]);

  async function handleSave(data) {
    setSaving(true);
    try {
      const res = editing
        ? await api(`/api/clients/${id}`, { method: 'PUT', body: JSON.stringify(data) })
        : await api('/api/clients', { method: 'POST', body: JSON.stringify(data) });
      navigate(`/clients/${res.client.id}`, { replace: true });
    } catch (e) {
      setSaving(false);
      throw e; // ClientAddForm shfaq gabimin
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Link
          to={editing ? `/clients/${id}` : '/clients'}
          className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
          title="Kthehu"
        >
          <Icon name="arrowLeft" className="h-4 w-4" />
        </Link>
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            {editing ? 'Ndrysho klientin' : 'Klient i ri'}
          </h2>
          <p className="text-slate-500 mt-0.5">
            {editing ? 'Përditëso të dhënat e klientit' : 'Plotëso të dhënat e klientit të ri'}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        {loading && <div className="py-10 text-center text-slate-400 text-sm">Duke ngarkuar…</div>}

        {loadError && (
          <div className="py-10 text-center space-y-3">
            <div className="text-sm text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-4 py-3 inline-block">
              {loadError}
            </div>
            <div>
              <Link to="/clients" className="text-indigo-600 font-medium text-sm">
                ← Kthehu te klientët
              </Link>
            </div>
          </div>
        )}

        {!loading && !loadError && (
          <ClientAddForm
            initial={editing ? initial : null}
            onSave={handleSave}
            onCancel={() => navigate(editing ? `/clients/${id}` : '/clients')}
            busy={saving}
          />
        )}
      </div>
    </div>
  );
}

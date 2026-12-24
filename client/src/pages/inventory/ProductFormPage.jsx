import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api.js';
import Icon from '../../components/Icon.jsx';
import ProductAddForm from '../../components/ProductAddForm.jsx';

/** Faqja e shtimit / redaktimit të produktit (ProductAddForm). */
export default function ProductFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const editing = Boolean(id);

  const [initial, setInitial] = useState(null);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    api('/api/categories')
      .then((d) => setCategories(d.items))
      .catch((e) => setLoadError(e.message));
  }, []);

  useEffect(() => {
    if (!editing) return;
    let alive = true;
    api(`/api/products/${id}`)
      .then((res) => alive && setInitial(res.product))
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
        ? await api(`/api/products/${id}`, { method: 'PUT', body: JSON.stringify(data) })
        : await api('/api/products', { method: 'POST', body: JSON.stringify(data) });
      navigate(`/inventory/products/${res.product.id}`, { replace: true });
    } catch (e) {
      setSaving(false);
      throw e;
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Link
          to={editing ? `/inventory/products/${id}` : '/inventory/products'}
          className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
          title="Kthehu"
        >
          <Icon name="arrowLeft" className="h-4 w-4" />
        </Link>
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            {editing ? 'Ndrysho produktin' : 'Produkt i ri'}
          </h2>
          <p className="text-slate-500 mt-0.5">
            {editing ? 'Përditëso të dhënat e produktit' : 'Plotëso të dhënat e produktit të ri'}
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
              <Link to="/inventory/products" className="text-emerald-600 font-medium text-sm">
                ← Kthehu te produktet
              </Link>
            </div>
          </div>
        )}

        {!loading && !loadError && (
          <ProductAddForm
            initial={editing ? initial : null}
            categories={categories}
            onSave={handleSave}
            onCancel={() => navigate(editing ? `/inventory/products/${id}` : '/inventory/products')}
            busy={saving}
          />
        )}
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { apiFetch } from '@/lib/api';

export function QrLink() {
  const { token = '' } = useParams();
  const [result, setResult] = useState<{ token: string; id: string | null }>();
  useEffect(() => {
    let active = true;
    apiFetch<{ id: string }>(`/api/bins/qr/${encodeURIComponent(token)}`)
      .then(({ id }) => {
        if (active) setResult({ token, id });
      })
      .catch(() => {
        if (active) setResult({ token, id: null });
      });
    return () => {
      active = false;
    };
  }, [token]);
  if (result?.token !== token) return <p className="page-content">Opening bin…</p>;
  if (result.id) return <Navigate replace to={`/bin/${result.id}`} />;
  return (
    <div className="page-content">
      <p>Could not open this label. Check your connection and access to the bin.</p>
      <Link className="text-[var(--accent)]" to="/bins">
        Back to bins
      </Link>
    </div>
  );
}

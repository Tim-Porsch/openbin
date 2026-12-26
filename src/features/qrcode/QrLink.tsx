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
  if (result?.token !== token) return <p className="page-content">Kiste wird geöffnet…</p>;
  if (result.id) return <Navigate replace to={`/bin/${result.id}`} />;
  return (
    <div className="page-content">
      <p>Dieses Etikett konnte nicht geöffnet werden. Prüfe deine Verbindung und deinen Zugriff auf die Kiste.</p>
      <Link className="text-[var(--accent)]" to="/bins">
        Zurück zu den Kisten
      </Link>
    </div>
  );
}

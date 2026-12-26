import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { isPendingDeletion } from './adminUserDetailConstants';
import { type AdminUserDetail, capitalize, statusLabel, statusVariant } from './useAdminUsers';

interface AdminUserIdentityCardProps {
  detail: AdminUserDetail;
  showActiveUntil: boolean;
}

export function AdminUserIdentityCard({ detail, showActiveUntil }: AdminUserIdentityCardProps) {
  const createdAt = new Date(detail.createdAt);
  const showDeletionPending = isPendingDeletion(detail);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Identität</CardTitle>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {showDeletionPending ? (
            <Badge className="bg-[var(--color-warning-soft)] text-[var(--color-warning)]">Löschung ausstehend</Badge>
          ) : detail.deletedAt ? (
            <Badge variant="destructive">Gelöscht</Badge>
          ) : null}
          {detail.suspendedAt && <Badge variant="destructive">Gesperrt</Badge>}
          {detail.isAdmin && <Badge variant="default">Admin</Badge>}
          <Badge variant="secondary">{capitalize(detail.plan)}</Badge>
          <Badge variant={statusVariant(detail.status)}>{statusLabel(detail.status)}</Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <span className="ui-col-header">E-Mail</span>
            <p className="text-[15px] text-[var(--text-primary)]">{detail.email || '—'}</p>
          </div>
          <div>
            <span className="ui-col-header">Anzeigename</span>
            <p className="text-[15px] text-[var(--text-primary)]">{detail.displayName || '—'}</p>
          </div>
          {showActiveUntil && (
            <div>
              <span className="ui-col-header">Aktiv bis</span>
              <p className="text-[15px] text-[var(--text-primary)]">{detail.activeUntil ? new Date(detail.activeUntil).toLocaleString('de-DE') : '—'}</p>
            </div>
          )}
          <div>
            <span className="ui-col-header">Erstellt</span>
            <p className="text-[15px] text-[var(--text-primary)]">{createdAt.toLocaleString('de-DE')}</p>
          </div>
          <div>
            <span className="ui-col-header">Aktualisiert</span>
            <p className="text-[15px] text-[var(--text-primary)]">{new Date(detail.updatedAt).toLocaleString('de-DE')}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

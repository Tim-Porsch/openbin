import { BarChart3, Globe, Lock, Mail, Search, Settings, UserPlus, Users } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { OptionGroup } from '@/components/ui/option-group';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
import { SearchInput } from '@/components/ui/search-input';
import { Skeleton } from '@/components/ui/skeleton';
import type { SortDirection } from '@/components/ui/sort-header';
import { Switch } from '@/components/ui/switch';
import { Table, TableHeader } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/lib/auth';
import { usePlan } from '@/lib/usePlan';
import { getErrorMessage } from '@/lib/utils';
import { AdminColumnVisibilityMenu } from './AdminColumnVisibilityMenu';
import { AdminUsersTable } from './AdminUsersTable';
import { useAdminColumnVisibility } from './useAdminColumnVisibility';
import { type AdminUser, useAdminUsers } from './useAdminUsers';

const AdminMetricsSection = __EE__
  ? lazy(() => import('@/ee/AdminMetricsSection').then((m) => ({ default: m.AdminMetricsSection })))
  : (() => null) as React.FC;

const PAGE_SIZE = 25;

export function AdminUsersPage() {
  const { user } = useAuth();
  const { isSelfHosted } = usePlan();
  const { showToast } = useToast();
  const navigate = useNavigate();

  // Redirect non-admins
  useEffect(() => {
    if (user && !user.isAdmin) navigate('/', { replace: true });
  }, [user, navigate]);

  const [tab, setTab] = useState<'users' | 'metrics'>('users');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [sortColumn, setSortColumn] = useState<string>('created');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const { visibility, toggleField, isVisible } = useAdminColumnVisibility();
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ email: '', password: '', displayName: '', isAdmin: false });
  const [createLoading, setCreateLoading] = useState(false);

  const sortParam = `${sortDirection === 'desc' ? '-' : ''}${sortColumn}`;
  const { users, count, isLoading, registration, deleteUser, updateRegistrationMode, createUser } = useAdminUsers(search, page, sortParam);
  const totalPages = Math.ceil(count / PAGE_SIZE);

  const handleSort = useCallback((column: string, direction: SortDirection) => {
    setSortColumn(column);
    setSortDirection(direction);
    setPage(1);
  }, []);

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return;
    try {
      await deleteUser(deleteTarget.id);
      showToast({ message: `Benutzer ${deleteTarget.email} gelöscht`, variant: 'success' });
      setDeleteTarget(null);
    } catch (err) {
      showToast({ message: getErrorMessage(err, 'Benutzer konnte nicht gelöscht werden'), variant: 'error' });
    }
  }, [deleteTarget, deleteUser, showToast]);

  const handleRegistrationChange = useCallback(async (mode: string) => {
    try {
      await updateRegistrationMode(mode as 'open' | 'invite' | 'closed');
      showToast({ message: `Registrierungsmodus auf „${{ open: 'Offen', invite: 'Mit Einladung', closed: 'Geschlossen' }[mode] ?? mode}“ gesetzt`, variant: 'success' });
    } catch (err) {
      showToast({ message: getErrorMessage(err, 'Registrierungsmodus konnte nicht aktualisiert werden'), variant: 'error' });
    }
  }, [updateRegistrationMode, showToast]);

  const handleCreate = useCallback(async () => {
    setCreateLoading(true);
    try {
      await createUser({
        email: createForm.email,
        password: createForm.password,
        displayName: createForm.displayName || undefined,
        isAdmin: createForm.isAdmin,
      });
      showToast({ message: `Benutzer ${createForm.email} erstellt`, variant: 'success' });
      setCreateOpen(false);
      setCreateForm({ email: '', password: '', displayName: '', isAdmin: false });
    } catch (err) {
      showToast({ message: getErrorMessage(err, 'Benutzer konnte nicht erstellt werden'), variant: 'error' });
    } finally {
      setCreateLoading(false);
    }
  }, [createForm, createUser, showToast]);

  // Prevent flash of admin content for non-admins
  if (user && !user.isAdmin) return null;

  const registrationSection = (
    <Card>
      <CardContent>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-[15px] font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
              {registration.locked ? <Lock className="h-3.5 w-3.5" /> : <Globe className="h-3.5 w-3.5" />}
              Registrierung
            </p>
            {registration.locked && (
              <p className="text-[13px] text-[var(--text-tertiary)] mt-0.5">Durch REGISTRATION_MODE-Umgebungsvariable gesperrt</p>
            )}
          </div>
          <OptionGroup
            options={[
              { key: 'open' as const, label: 'Offen', icon: UserPlus, disabled: registration.locked, disabledTitle: 'Durch Umgebungsvariable gesperrt' },
              { key: 'invite' as const, label: 'Mit Einladung', icon: Mail, disabled: registration.locked, disabledTitle: 'Durch Umgebungsvariable gesperrt' },
              { key: 'closed' as const, label: 'Geschlossen', icon: Lock, disabled: registration.locked, disabledTitle: 'Durch Umgebungsvariable gesperrt' },
            ]}
            value={registration.mode}
            onChange={handleRegistrationChange}
          />
        </div>
      </CardContent>
    </Card>
  );

  return (
    <div className="page-content-wide">
      <PageHeader
        title="Admin"
        back
        actions={
          <div className="flex items-center gap-2">
            {__EE__ && !isSelfHosted && (
              <OptionGroup
                options={[
                  { key: 'users' as const, label: 'Benutzer', icon: Users },
                  { key: 'metrics' as const, label: 'Metriken', icon: BarChart3 },
                ]}
                value={tab}
                onChange={setTab}
              />
            )}
            <Button variant="outline" size="sm" onClick={() => navigate('/admin/system')}>
              <Settings className="h-3.5 w-3.5 mr-1.5" />
              System
            </Button>
            <Button variant="outline" size="sm" onClick={() => setCreateOpen(true)}>
              <UserPlus className="h-3.5 w-3.5 mr-1.5" />
              Benutzer erstellen
            </Button>
          </div>
        }
      />

      {/* Self-hosted: registration + users (no tabs) */}
      {/* Cloud: show tab content */}
      {(isSelfHosted || tab === 'users') && (
        <>
          {/* Registration — self-hosted only shows here (cloud has it in metrics tab) */}
          {isSelfHosted && registrationSection}

          {/* Section label */}
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[var(--text-secondary)]" />
            <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">Benutzer</h2>
            <Badge variant="secondary" className="text-[11px]">{count}</Badge>
          </div>

          <div className="flex items-center gap-2">
            <SearchInput
              placeholder="Benutzer suchen..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              onClear={search ? () => { setSearch(''); setPage(1); } : undefined}
              className="flex-1"
            />
            <AdminColumnVisibilityMenu visibility={visibility} onToggle={toggleField} />
          </div>

          {/* Users table */}
          {isLoading ? (
            <Table>
              <TableHeader>
                <div className="flex-1"><Skeleton className="h-3 w-12" /></div>
                <div className="hidden lg:block w-40"><Skeleton className="h-3 w-12" /></div>
                <div className="w-16"><Skeleton className="h-3 w-8" /></div>
                <div className="w-16"><Skeleton className="h-3 w-8" /></div>
                <div className="w-24"><Skeleton className="h-3 w-10" /></div>
                <div className="hidden lg:block w-14"><Skeleton className="h-3 w-8" /></div>
                <div className="hidden lg:block w-14"><Skeleton className="h-3 w-8" /></div>
                <div className="hidden lg:block w-20"><Skeleton className="h-3 w-10" /></div>
                <div className="hidden sm:block w-24"><Skeleton className="h-3 w-14" /></div>
                <div className="w-9" />
              </TableHeader>
              {Array.from({ length: 8 }, (_, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: skeleton placeholders
                <div key={i} className="flex items-center gap-3 px-3 py-2.5 border-b border-[var(--border-subtle)]">
                  <div className="flex-1 min-w-0 space-y-1">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-3 w-20" />
                  </div>
                  <div className="hidden lg:block w-40"><Skeleton className="h-4 w-24" /></div>
                  <div className="w-16"><Skeleton className="h-5 w-12" /></div>
                  <div className="w-16"><Skeleton className="h-5 w-12" /></div>
                  <div className="w-24"><Skeleton className="h-5 w-14" /></div>
                  <div className="hidden lg:block w-14"><Skeleton className="h-4 w-8" /></div>
                  <div className="hidden lg:block w-14"><Skeleton className="h-4 w-8" /></div>
                  <div className="hidden lg:block w-20"><Skeleton className="h-4 w-12" /></div>
                  <div className="hidden sm:block w-24"><Skeleton className="h-3 w-16" /></div>
                  <div className="w-9" />
                </div>
              ))}
            </Table>
          ) : users.length === 0 ? (
            <EmptyState
              icon={Search}
              title="Keine Benutzer gefunden"
              subtitle={search ? 'Versuche einen anderen Suchbegriff' : undefined}
              variant="search"
            />
          ) : (
            <AdminUsersTable
              users={users}
              currentUserId={user?.id ?? ''}
              sortColumn={sortColumn}
              sortDirection={sortDirection}
              onSort={handleSort}
              onDelete={setDeleteTarget}
              onClickUser={(id) => navigate(`/admin/users/${id}`)}
              isVisible={isVisible}
            />
          )}

          <Pagination
            currentPage={page}
            totalPages={totalPages}
            onPageChange={setPage}
            totalCount={count}
            pageSize={PAGE_SIZE}
            itemLabel="Benutzer"
          />
        </>
      )}

      {__EE__ && !isSelfHosted && tab === 'metrics' && (
        <>
          {registrationSection}
          <Suspense fallback={null}>
            <AdminMetricsSection />
          </Suspense>
        </>
      )}

      {/* Delete confirmation dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Benutzer löschen</DialogTitle>
            <DialogDescription>
              Den Benutzer <strong>{deleteTarget?.email}</strong> dauerhaft löschen? Dies kann nicht rückgängig gemacht werden. Alle Daten werden entfernt.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Abbrechen</Button>
            <Button variant="destructive" onClick={handleDelete}>Löschen</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create user dialog */}
      <Dialog open={createOpen} onOpenChange={(open) => {
        if (!open) {
          setCreateOpen(false);
          setCreateForm({ email: '', password: '', displayName: '', isAdmin: false });
        }
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Benutzer erstellen</DialogTitle>
            <DialogDescription>Erstelle ein neues Benutzerkonto.</DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); handleCreate(); }} className="space-y-5">
            <FormField label="E-Mail" htmlFor="create-email">
              <Input
                id="create-email"
                type="email"
                value={createForm.email}
                onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="E-Mail"
                autoComplete="email"
              />
            </FormField>
            <FormField label="Passwort" htmlFor="create-password" hint="Mindestens 8 Zeichen, Groß- und Kleinbuchstaben, eine Ziffer">
              <Input
                id="create-password"
                type="password"
                value={createForm.password}
                onChange={(e) => setCreateForm((f) => ({ ...f, password: e.target.value }))}
                placeholder="Passwort"
                autoComplete="new-password"
              />
            </FormField>
            <FormField label="Anzeigename" htmlFor="create-displayName">
              <Input
                id="create-displayName"
                value={createForm.displayName}
                onChange={(e) => setCreateForm((f) => ({ ...f, displayName: e.target.value }))}
                placeholder="Optional"
              />
            </FormField>
            <div className="flex items-center gap-2">
              <Switch
                checked={createForm.isAdmin}
                onCheckedChange={(checked) => setCreateForm((f) => ({ ...f, isAdmin: checked }))}
              />
              <Label>Admin</Label>
            </div>
            <DialogFooter>
              <Button variant="outline" type="button" onClick={() => setCreateOpen(false)}>Abbrechen</Button>
              <Button type="submit" disabled={!createForm.email || !createForm.password || createLoading}>
                {createLoading ? 'Wird erstellt...' : 'Erstellen'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

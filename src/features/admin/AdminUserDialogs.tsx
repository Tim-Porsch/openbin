import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import type { AdminUserActions } from './useAdminUserActions';
import { type AdminUserDetail, capitalize, statusLabel } from './useAdminUsers';

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  confirmVariant?: 'default' | 'destructive';
  onConfirm: () => void;
}

function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, confirmVariant = 'default', onConfirm }: ConfirmDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Abbrechen</Button>
          <Button variant={confirmVariant} onClick={onConfirm}>{confirmLabel}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface AdminUserDialogsProps {
  detail: AdminUserDetail;
  actions: AdminUserActions;
}

export function AdminUserDialogs({ detail, actions }: AdminUserDialogsProps) {
  const email = <strong>{detail.email}</strong>;

  return (
    <>
      <ConfirmDialog
        open={actions.suspendOpen}
        onOpenChange={actions.setSuspendOpen}
        title="Benutzer sperren"
        description={<>Sperre {email}? Der Benutzer wird sofort abgemeldet und kann nicht mehr auf die App zugreifen.</>}
        confirmLabel="Sperren"
        confirmVariant="destructive"
        onConfirm={actions.handleSuspend}
      />

      <ConfirmDialog
        open={actions.revokeSessionsOpen}
        onOpenChange={actions.setRevokeSessionsOpen}
        title="Alle Sitzungen widerrufen"
        description={<>Dadurch wird {email} sofort auf allen Geräten abgemeldet.</>}
        confirmLabel="Sitzungen widerrufen"
        confirmVariant="destructive"
        onConfirm={actions.handleRevokeSessions}
      />

      <ConfirmDialog
        open={actions.revokeKeysOpen}
        onOpenChange={actions.setRevokeKeysOpen}
        title="Alle API-Schlüssel widerrufen"
        description={<>Dadurch werden alle API-Schlüssel für {email} sofort ungültig. Integrationen mit diesen Schlüsseln funktionieren nicht mehr.</>}
        confirmLabel="Alle Schlüssel widerrufen"
        confirmVariant="destructive"
        onConfirm={actions.handleRevokeAllApiKeys}
      />

      <ConfirmDialog
        open={actions.deleteOpen}
        onOpenChange={actions.setDeleteOpen}
        title="Benutzer löschen"
        description={<>Den Benutzer {email} dauerhaft löschen? Dies kann nicht rückgängig gemacht werden. Alle Daten werden entfernt.</>}
        confirmLabel="Löschen"
        confirmVariant="destructive"
        onConfirm={actions.handleDelete}
      />

      <ConfirmDialog
        open={actions.regenKeyOpen}
        onOpenChange={actions.setRegenKeyOpen}
        title="API-Schlüssel neu generieren"
        description={<>Dadurch werden alle vorhandenen API-Schlüssel für {email} widerrufen und ein neuer erstellt.</>}
        confirmLabel="Neu generieren"
        onConfirm={actions.handleRegenerateApiKey}
      />

      <ConfirmDialog
        open={actions.pendingPlan !== null}
        onOpenChange={(open) => { if (!open) actions.setPendingPlan(null); }}
        title="Tarif ändern"
        description={<>Tarif von {email} von {capitalize(detail.plan)} auf {actions.pendingPlan ? capitalize(actions.pendingPlan) : ''} ändern?</>}
        confirmLabel="Bestätigen"
        onConfirm={actions.confirmPlanChange}
      />

      <ConfirmDialog
        open={actions.pendingStatus !== null}
        onOpenChange={(open) => { if (!open) actions.setPendingStatus(null); }}
        title="Abostatus ändern"
        description={<>Status von {email} von {statusLabel(detail.status)} auf {actions.pendingStatus ? statusLabel(actions.pendingStatus) : ''} ändern?</>}
        confirmLabel="Bestätigen"
        onConfirm={actions.confirmStatusChange}
      />

      <Dialog open={actions.editOpen} onOpenChange={(open) => !open && actions.setEditOpen(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Benutzer bearbeiten</DialogTitle>
          </DialogHeader>
          <form onSubmit={actions.handleEdit} className="space-y-5">
            <FormField label="Anzeigename" htmlFor="edit-displayName">
              <Input
                id="edit-displayName"
                value={actions.editForm.displayName}
                onChange={(e) => actions.setEditForm((f) => ({ ...f, displayName: e.target.value }))}
              />
            </FormField>
            <FormField label="E-Mail" htmlFor="edit-email">
              <Input
                id="edit-email"
                type="email"
                value={actions.editForm.email}
                onChange={(e) => actions.setEditForm((f) => ({ ...f, email: e.target.value }))}
              />
            </FormField>
            <FormField label="Neues Passwort" htmlFor="edit-password">
              <Input
                id="edit-password"
                type="password"
                value={actions.editForm.password}
                onChange={(e) => actions.setEditForm((f) => ({ ...f, password: e.target.value }))}
                placeholder="Leer lassen, um das aktuelle zu behalten"
              />
            </FormField>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => actions.setEditOpen(false)}>Abbrechen</Button>
              <Button type="submit" disabled={actions.saving}>{actions.saving ? 'Speichern...' : 'Speichern'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

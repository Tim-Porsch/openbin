import { Calendar, Check, Copy, Eye, EyeOff, Key, Link2, Link2Off, Loader2, MapPin, Plus, Trash2 } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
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
import { PasswordChecklist } from '@/components/ui/password-checklist';
import { useToast } from '@/components/ui/toast';
import { Tooltip } from '@/components/ui/tooltip';
import { useLocationList } from '@/features/locations/useLocations';
import { compressImage } from '@/features/photos/compressImage';
import { apiFetch, getAvatarUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { allChecksPassing, computePasswordChecks } from '@/lib/passwordStrength';
import { useAuthStatusConfig } from '@/lib/qrConfig';
import { useTerminology } from '@/lib/terminology';
import { usePlan } from '@/lib/usePlan';
import { useUserPreferences } from '@/lib/userPreferences';
import { useWarnOnUnload } from '@/lib/useWarnOnUnload';
import { EMAIL_REGEX, getErrorMessage } from '@/lib/utils';
import type { User } from '@/types';
import { DeleteAccountDialog, DeletionPendingBanner } from '../dialogs/DeleteAccountDialog';
import { SettingsListRow } from '../SettingsListRow';
import { SettingsPageHeader } from '../SettingsPageHeader';
import { SettingsProfileHeader } from '../SettingsProfileHeader';
import { SettingsSection } from '../SettingsSection';
import { createApiKey, revokeApiKey, useApiKeys } from '../useApiKeys';

const UpgradePrompt = __EE__
  ? lazy(() => import('@/ee/UpgradePrompt').then(m => ({ default: m.UpgradePrompt })))
  : (() => null) as React.FC<Record<string, unknown>>;

function formatDate(iso: string | null): string {
  if (!iso) return 'Nie';
  return new Date(iso).toLocaleDateString('de-DE', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function validateDisplayName(value: string): string | undefined {
  if (!value.trim()) return 'Anzeigename ist erforderlich';
  return undefined;
}

export function AccountSection() {
  const { user, updateUser } = useAuth();
  const t = useTerminology();
  const { showToast } = useToast();
  const { locations } = useLocationList();

  // Profile form
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileErrors, setProfileErrors] = useState<{ displayName?: string; email?: string }>({});

  // Password form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');

  // Avatar
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarKey, setAvatarKey] = useState(() => Date.now());

  // Connected accounts (OAuth)
  const [oauthLinks, setOauthLinks] = useState<{ provider: string; email: string | null; created_at: string }[]>([]);
  const { config: authStatus } = useAuthStatusConfig();
  const oauthProviders = authStatus.oauthProviders;
  const [unlinking, setUnlinking] = useState<string | null>(null);
  const hasPassword = user?.hasPassword !== false;

  // API keys
  const { isGated, isSelfHosted, planInfo } = usePlan();
  const apiKeysGated = !isSelfHosted && isGated('apiKeys');
  const { preferences } = useUserPreferences();
  const apiKeysDismissed = preferences.dismissed_upgrade_prompts.includes('apiKeys');
  const { keys, isLoading: keysLoading } = useApiKeys(!apiKeysGated);
  const [createOpen, setCreateOpen] = useState(false);
  const [keyName, setKeyName] = useState('');
  const [creating, setCreating] = useState(false);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [revokeId, setRevokeId] = useState<string | null>(null);
  const [revoking, setRevoking] = useState(false);

  // Delete account
  const [deleteOpen, setDeleteOpen] = useState(false);

  // Dirty state + beforeunload guard
  const profileDirty = user
    ? displayName !== (user.displayName || '') || email !== (user.email || '')
    : false;
  useWarnOnUnload(profileDirty);

  useEffect(() => {
    const abort = new AbortController();
    apiFetch<{ results: { provider: string; email: string | null; created_at: string }[] }>(
      '/api/auth/oauth/links',
      { signal: abort.signal },
    )
      .then((data) => setOauthLinks(data.results))
      .catch((err) => {
        if (abort.signal.aborted) return;
        showToast({ message: getErrorMessage(err, 'Verbundene Konten konnten nicht geladen werden'), variant: 'error' });
      });
    return () => { abort.abort(); };
  }, [showToast]);

  const passwordChecks = useMemo(() => computePasswordChecks(newPassword), [newPassword]);

  // Reset form state when dialog opens (not on close, to avoid flash during exit animation)
  useEffect(() => {
    if (createOpen) {
      setNewKey(null);
      setKeyName('');
      setCopied(false);
    }
  }, [createOpen]);

  if (!user) return null;

  const avatarSrc = user.avatarUrl ? `${getAvatarUrl(user.avatarUrl)}?v=${avatarKey}` : null;

  const memberSince = user.createdAt
    ? new Date(user.createdAt).toLocaleDateString('de-DE', { year: 'numeric', month: 'long' })
    : 'Unbekannt';

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    const nameError = validateDisplayName(displayName);
    const trimmedEmail = email.trim();
    const emailError = trimmedEmail && !EMAIL_REGEX.test(trimmedEmail) ? 'Gib eine gültige E-Mail-Adresse ein' : undefined;
    if (nameError || emailError) {
      setProfileErrors({ displayName: nameError || undefined, email: emailError });
      return;
    }
    setProfileErrors({});
    setSavingProfile(true);
    try {
      const updated = await apiFetch<User>('/api/auth/profile', {
        method: 'PUT',
        body: { displayName: displayName.trim(), email: email.trim() || null },
      });
      updateUser(updated);
      showToast({ message: 'Profil aktualisiert', variant: 'success' });
    } catch (err) {
      showToast({ message: getErrorMessage(err, 'Profil konnte nicht aktualisiert werden'), variant: 'error' });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPasswordError('');
    if (!allChecksPassing(passwordChecks)) {
      setPasswordError('Passwort erfüllt nicht alle Anforderungen');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Passwörter stimmen nicht überein');
      return;
    }
    setSavingPassword(true);
    try {
      await apiFetch('/api/auth/password', {
        method: 'PUT',
        body: { currentPassword, newPassword },
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordError('');
      showToast({ message: 'Passwort aktualisiert', variant: 'success' });
    } catch (err) {
      setPasswordError(getErrorMessage(err, 'Passwort konnte nicht geändert werden'));
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleAvatarUpload(file: File) {
    setUploadingAvatar(true);
    try {
      const compressed = await compressImage(file);
      const formData = new FormData();
      formData.append('avatar', compressed, file.name);
      const result = await apiFetch<{ avatarUrl: string }>('/api/auth/avatar', {
        method: 'POST',
        body: formData,
      });
      if (user) updateUser({ ...user, avatarUrl: result.avatarUrl });
      setAvatarKey(Date.now());
      showToast({ message: 'Profilbild aktualisiert', variant: 'success' });
    } catch (err) {
      showToast({ message: getErrorMessage(err, 'Profilbild konnte nicht hochgeladen werden'), variant: 'error' });
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleRemoveAvatar() {
    setUploadingAvatar(true);
    try {
      await apiFetch('/api/auth/avatar', { method: 'DELETE' });
      if (user) updateUser({ ...user, avatarUrl: null });
      showToast({ message: 'Profilbild entfernt', variant: 'success' });
    } catch (err) {
      showToast({ message: getErrorMessage(err, 'Profilbild konnte nicht entfernt werden'), variant: 'error' });
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleCreateKey(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const result = await createApiKey(keyName.trim());
      setNewKey(result.key);
      setKeyName('');
    } catch (err) {
      showToast({ message: getErrorMessage(err, 'API-Schlüssel konnte nicht erstellt werden'), variant: 'error' });
    } finally {
      setCreating(false);
    }
  }

  async function handleRevoke() {
    if (!revokeId) return;
    setRevoking(true);
    try {
      await revokeApiKey(revokeId);
      showToast({ message: 'API-Schlüssel widerrufen', variant: 'success' });
      setRevokeId(null);
    } catch (err) {
      showToast({ message: getErrorMessage(err, 'API-Schlüssel konnte nicht widerrufen werden'), variant: 'error' });
    } finally {
      setRevoking(false);
    }
  }

  async function handleCopy() {
    if (!newKey) return;
    try {
      await navigator.clipboard.writeText(newKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast({ message: 'Kopieren fehlgeschlagen', variant: 'error' });
    }
  }

  return (
    <>
      <SettingsPageHeader
        title="Konto"
        description="Verwalte dein Profil, dein Passwort und deine Zugriffsschlüssel."
      />

      <SettingsSection label="Profil">
        <SettingsProfileHeader
          avatarUrl={avatarSrc}
          displayName={user.displayName || user.email}
          email={user.email}
          uploading={uploadingAvatar}
          onAvatarUpload={handleAvatarUpload}
          onAvatarRemove={handleRemoveAvatar}
          meta={
            <>
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                {memberSince}
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3" />
                {locations.length} {locations.length === 1 ? t.location : t.locations}
              </span>
            </>
          }
        />

        <form onSubmit={handleSaveProfile} className="flex flex-col gap-3 pt-5">
          <FormField
            label="Anzeigename"
            htmlFor="profile-name"
            hint={`Anderen Mitgliedern geteilter ${t.locations} angezeigt.`}
            error={profileErrors.displayName}
          >
            <Input
              id="profile-name"
              value={displayName}
              onChange={(e) => {
                setDisplayName(e.target.value);
                if (profileErrors.displayName) setProfileErrors((prev) => ({ ...prev, displayName: undefined }));
              }}
              onBlur={() => {
                const err = validateDisplayName(displayName);
                if (err) setProfileErrors({ displayName: err });
              }}
              maxLength={100}
              required
              aria-invalid={!!profileErrors.displayName}
            />
          </FormField>
          <FormField
            label="E-Mail"
            htmlFor="profile-email"
            hint="Optional — wird zur Kontowiederherstellung verwendet"
            error={profileErrors.email}
          >
            <Input
              id="profile-email"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (profileErrors.email) setProfileErrors((prev) => ({ ...prev, email: undefined }));
              }}
              placeholder="du@beispiel.de"
              autoComplete="email"
              aria-invalid={!!profileErrors.email}
            />
          </FormField>
          <Button
            type="submit"
            disabled={savingProfile || !displayName.trim() || !profileDirty}
            className="self-start mt-1"
          >
            {savingProfile ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Wird gespeichert...</> : 'Profil speichern'}
          </Button>
        </form>
      </SettingsSection>

      {hasPassword && (
        <SettingsSection label="Passwort" dividerAbove>
          <form onSubmit={handleChangePassword} className="flex flex-col gap-3">
            <FormField
              label="Aktuelles Passwort"
              htmlFor="current-password"
              hint="Erforderlich, um zu bestätigen, dass du es bist."
            >
              <Input
                id="current-password"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </FormField>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <FormField
                label="Neues Passwort"
                htmlFor="new-password"
                hint="Muss die Anforderungen unten erfüllen."
              >
                <div className="relative">
                  <Input
                    id="new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (passwordError) setPasswordError('');
                    }}
                    autoComplete="new-password"
                    className="pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 p-1.5 text-[var(--text-tertiary)] hover:text-[var(--text-secondary)] transition-colors duration-150"
                    aria-label={showNewPassword ? 'Passwort ausblenden' : 'Passwort anzeigen'}
                    tabIndex={-1}
                  >
                    {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </FormField>
              <FormField
                label="Passwort bestätigen"
                htmlFor="confirm-password"
                hint="Gib das neue Passwort erneut exakt ein."
              >
                <Input
                  id="confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (passwordError) setPasswordError('');
                  }}
                  autoComplete="new-password"
                  required
                />
              </FormField>
            </div>

            {newPassword && <PasswordChecklist checks={passwordChecks} />}

            {passwordError && (
              <p role="alert" className="settings-row-desc text-[var(--destructive)]">{passwordError}</p>
            )}

            <Button
              type="submit"
              disabled={savingPassword || !currentPassword || !newPassword || !confirmPassword}
              className="self-start mt-1"
            >
              {savingPassword ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Wird aktualisiert...</> : 'Passwort aktualisieren'}
            </Button>
          </form>
        </SettingsSection>
      )}

      {oauthProviders.length > 0 && (
        <SettingsSection label="Verbundene Konten" dividerAbove>
          {oauthProviders.map((provider) => {
            const link = oauthLinks.find((l) => l.provider === provider);
            const providerLabel = provider === 'google'
              ? 'Google'
              : provider === 'apple'
                ? 'Apple'
                : authStatus.oidcDisplayName || 'Single Sign-On';
            const canUnlink = oauthLinks.length > 1 || hasPassword;
            const hintId = `${provider}-unlink-hint`;

            return (
              <SettingsListRow
                key={provider}
                icon={Link2}
                title={providerLabel}
                meta={
                  <>
                    {link ? (link.email || 'Verbunden') : 'Nicht verbunden'}
                    {link && !canUnlink && (
                      <span id={hintId} className="block mt-0.5">Lege ein Passwort fest, um die Verbindung zu trennen</span>
                    )}
                  </>
                }
                action={
                  link ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={!canUnlink || unlinking === provider}
                      aria-describedby={!canUnlink ? hintId : undefined}
                      onClick={async () => {
                        setUnlinking(provider);
                        try {
                          await apiFetch(`/api/auth/oauth/link/${provider}`, { method: 'DELETE' });
                          setOauthLinks((prev) => prev.filter((l) => l.provider !== provider));
                          showToast({ message: `${providerLabel} getrennt`, variant: 'success' });
                        } catch (err) {
                          showToast({ message: getErrorMessage(err, `${providerLabel} konnte nicht getrennt werden`), variant: 'error' });
                        } finally {
                          setUnlinking(null);
                        }
                      }}
                    >
                      {unlinking === provider ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2Off className="h-4 w-4 mr-1.5" />}
                      Trennen
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => { window.location.href = `/api/auth/oauth/${provider}`; }}
                    >
                      <Link2 className="h-4 w-4 mr-1.5" />
                      Verbinden
                    </Button>
                  )
                }
              />
            );
          })}
        </SettingsSection>
      )}

      {apiKeysGated ? (
        __EE__ && !apiKeysDismissed && (
          <SettingsSection label="API-Schlüssel" dividerAbove>
            <Suspense fallback={null}>
              <UpgradePrompt
                feature="API-Schlüssel"
                description="Erstelle API-Schlüssel, um externe Tools anzubinden."
                upgradeAction={planInfo.upgradeAction}
                dismissKey="apiKeys"
              />
            </Suspense>
          </SettingsSection>
        )
      ) : (
        <SettingsSection
          label="API-Schlüssel"
          dividerAbove
          description={`API-Schlüssel sind an dein Konto gebunden und gelten für all deine ${t.locations}. Nutze sie für Smart-Home-Integrationen und Automatisierung.`}
          action={
            <Tooltip content="API-Schlüssel erstellen" side="bottom">
              <Button
                onClick={() => setCreateOpen(true)}
                size="icon"
                aria-label="API-Schlüssel erstellen"
              >
                <Plus className="h-4 w-4" />
              </Button>
            </Tooltip>
          }
        >
          {keysLoading ? null : keys.length === 0 ? (
            <p className="settings-row-desc py-4 text-center">
              Noch keine API-Schlüssel. Erstelle einen, um Integrationen zu verbinden.
            </p>
          ) : (
            keys.map((k) => (
              <SettingsListRow
                key={k.id}
                icon={Key}
                title={k.name || k.key_prefix}
                meta={
                  <>
                    {k.key_prefix}... &middot; Erstellt {formatDate(k.created_at)}
                    {k.last_used_at ? ` \u00b7 Zuletzt verwendet ${formatDate(k.last_used_at)}` : ''}
                  </>
                }
                action={
                  <Tooltip content="API-Schlüssel widerrufen" side="bottom">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-[var(--destructive)] shrink-0"
                      onClick={() => setRevokeId(k.id)}
                      aria-label="API-Schlüssel widerrufen"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </Tooltip>
                }
              />
            ))
          )}
        </SettingsSection>
      )}

      <SettingsSection
        label="Gefahrenbereich"
        dividerAbove
        status="danger"
        tintLabel
        statusMessage={`Wenn du dein Konto löschst, werden alle ${t.locations} entfernt, in denen du das einzige Mitglied bist. Geteilte ${t.locations} bleiben erhalten. Dies kann nicht rückgängig gemacht werden.`}
      >
        {user.deletionRequestedAt && user.deletionScheduledAt && (
          <DeletionPendingBanner scheduledAt={user.deletionScheduledAt} />
        )}
        <div className="pt-1">
          <Button
            variant="destructive"
            onClick={() => setDeleteOpen(true)}
            disabled={!!user.deletionRequestedAt}
          >
            <Trash2 className="h-4 w-4 mr-2.5" />
            Konto löschen
          </Button>
        </div>
      </SettingsSection>

      <DeleteAccountDialog open={deleteOpen} onOpenChange={setDeleteOpen} />

      <Dialog open={createOpen} onOpenChange={(open) => !open && setCreateOpen(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{newKey ? 'API-Schlüssel erstellt' : 'API-Schlüssel erstellen'}</DialogTitle>
            <DialogDescription>
              {newKey
                ? 'Kopiere diesen Schlüssel jetzt — er wird nicht noch einmal angezeigt.'
                : 'Gib deinem Schlüssel einen Namen, damit du ihn später wiedererkennst.'}
            </DialogDescription>
          </DialogHeader>
          {newKey ? (
            <div className="space-y-4">
              <div className="row">
                <code className="flex-1 text-[var(--text-sm)] bg-[var(--bg-input)] px-3 py-2 rounded-[var(--radius-sm)] break-all select-all font-mono">
                  {newKey}
                </code>
                <Button
                  variant="outline"
                  size="icon"
                  className="shrink-0"
                  onClick={handleCopy}
                  aria-label={copied ? 'Kopiert' : 'API-Schlüssel kopieren'}
                >
                  {copied ? <Check className="h-4 w-4 text-[var(--color-success)]" /> : <Copy className="h-4 w-4" />}
                </Button>
              </div>
              <DialogFooter>
                <Button onClick={() => setCreateOpen(false)}>
                  Fertig
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <form onSubmit={handleCreateKey} className="space-y-5">
              <FormField
                label="Name"
                htmlFor="key-name"
                hint="Eine Bezeichnung, damit du diesen Schlüssel später wiedererkennst."
              >
                <Input
                  id="key-name"
                  value={keyName}
                  onChange={(e) => setKeyName(e.target.value)}
                  placeholder="z. B. Home Assistant, Alexa"
                />
              </FormField>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
                  Abbrechen
                </Button>
                <Button type="submit" disabled={creating}>
                  {creating ? 'Wird erstellt...' : 'Erstellen'}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!revokeId} onOpenChange={(open) => !open && setRevokeId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>API-Schlüssel widerrufen?</DialogTitle>
            <DialogDescription>
              Alle Integrationen mit diesem Schlüssel funktionieren sofort nicht mehr. Dies kann nicht rückgängig gemacht werden.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRevokeId(null)}>
              Abbrechen
            </Button>
            <Button
              variant="destructive"
              onClick={handleRevoke}
              disabled={revoking}
            >
              {revoking ? 'Wird widerrufen...' : 'Widerrufen'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

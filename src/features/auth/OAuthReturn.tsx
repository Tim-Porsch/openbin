import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/lib/auth';

const ERROR_MESSAGES: Record<string, string> = {
  provider_denied: 'Anmeldung wurde abgebrochen',
  token_exchange_failed: 'Authentifizierung fehlgeschlagen – bitte versuche es erneut',
  email_not_verified: 'Deine E-Mail-Adresse muss beim Anbieter bestätigt sein',
  nonce_mismatch: 'Authentifizierung fehlgeschlagen – bitte versuche es erneut',
  callback_failed: 'Authentifizierung fehlgeschlagen – bitte versuche es erneut',
  no_email: 'Zum Anmelden ist eine E-Mail-Adresse erforderlich',
  invalid_flow: 'Ungültiger Anmeldeablauf',
  email_in_use: 'Ein Konto mit dieser E-Mail existiert bereits. Melde dich mit deinem Passwort an und verknüpfe es danach in den Einstellungen.',
  link_conflict: 'Dieses Konto ist bereits mit einem anderen OpenBin-Benutzer verknüpft.',
  invalid_state: 'Anmeldung abgelaufen – bitte versuche es erneut',
  token_invalid: 'Authentifizierung fehlgeschlagen – bitte versuche es erneut',
  forbidden: 'Anmeldung für dieses Konto nicht erlaubt',
  discovery_failed: 'Der Anmeldeanbieter ist nicht erreichbar – bitte versuche es später erneut',
  issuer_mismatch: 'Konfigurationsfehler beim Anmeldeanbieter – kontaktiere deinen Administrator',
  missing_nonce: 'Anmeldung abgelaufen – bitte versuche es erneut',
};

export function useOAuthReturn() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { refreshSession } = useAuth();
  const { showToast } = useToast();

  useEffect(() => {
    const oauth = searchParams.get('oauth');
    if (!oauth) return;

    if (oauth === 'success') {
      refreshSession();
    } else if (oauth === 'linked') {
      showToast({ message: 'Konto erfolgreich verknüpft', variant: 'success' });
      refreshSession();
    } else if (oauth === 'error') {
      const reason = searchParams.get('reason') || 'callback_failed';
      showToast({
        message: ERROR_MESSAGES[reason] || 'Authentifizierung fehlgeschlagen',
        variant: 'error',
      });
    }

    setSearchParams((prev) => {
      prev.delete('oauth');
      prev.delete('reason');
      return prev;
    }, { replace: true });
  }, []);
}

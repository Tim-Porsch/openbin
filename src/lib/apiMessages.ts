// The API is also consumed by non-browser clients. Translate known messages
// at the UI boundary, retaining details for unknown errors and providers.
const messages = new Map<string, string>([
  ['Invalid email or password', 'E-Mail-Adresse oder Passwort ist falsch.'],
  ['Invalid email address', 'Die E-Mail-Adresse ist ungültig.'],
  ['Email and password required', 'Gib deine E-Mail-Adresse und dein Passwort ein.'],
  ['Email is required', 'Gib deine E-Mail-Adresse ein.'],
  ['Incorrect password', 'Das Passwort ist falsch.'],
  ['Current password is incorrect', 'Das aktuelle Passwort ist falsch.'],
  ['Current password is required', 'Gib dein aktuelles Passwort ein.'],
  ['New password is required', 'Gib ein neues Passwort ein.'],
  ['Password must be at least 8 characters with uppercase, lowercase, and a number', 'Verwende mindestens 8 Zeichen mit Groß- und Kleinbuchstaben und einer Zahl.'],
  ['Password must be at most 72 characters', 'Das Passwort darf höchstens 72 Zeichen lang sein.'],
  ['Display name must be 1-100 characters', 'Der Anzeigename muss 1 bis 100 Zeichen lang sein.'],
  ['Registration is currently disabled', 'Die Registrierung ist derzeit deaktiviert.'],
  ['Registration failed — please try different credentials', 'Registrierung fehlgeschlagen. Versuche es mit anderen Anmeldedaten.'],
  ['An invite code is required to register', 'Für die Registrierung brauchst du einen Einladungscode.'],
  ['Invalid invite code', 'Der Einladungscode ist ungültig.'],
  ['Invite code is required', 'Gib einen Einladungscode ein.'],
  ['Already a member of this location', 'Du bist bereits Mitglied dieses Standorts.'],
  ['Not a member of this location', 'Du hast keinen Zugriff auf diesen Standort.'],
  ['Location not found', 'Standort nicht gefunden.'],
  ['User not found', 'Benutzer nicht gefunden.'],
  ['Member not found', 'Mitglied nicht gefunden.'],
  ['An area with this name already exists', 'Ein Bereich mit diesem Namen existiert bereits.'],
  ['Bin not found', 'Kiste nicht gefunden.'],
  ['Bin name is required', 'Gib einen Namen für die Kiste ein.'],
  ['Bin name must be 255 characters or less', 'Der Name darf höchstens 255 Zeichen lang sein.'],
  ['Viewers cannot edit bins', 'Mit Leserechten kannst du keine Kisten bearbeiten.'],
  ['Item not found', 'Gegenstand nicht gefunden.'],
  ['Item is not checked out', 'Dieser Gegenstand ist nicht ausgeliehen.'],
  ['Item name too long (max 500 characters)', 'Der Name des Gegenstands darf höchstens 500 Zeichen lang sein.'],
  ['Too many items (max 500)', 'Pro Kiste sind höchstens 500 Gegenstände möglich.'],
  ['Too many tags (max 50)', 'Pro Kiste sind höchstens 50 Tags möglich.'],
  ['Notes too long (max 10000 characters)', 'Die Notizen dürfen höchstens 10.000 Zeichen lang sein.'],
  ['Photo not found', 'Foto nicht gefunden.'],
  ['Photo file not found', 'Fotodatei nicht gefunden.'],
  ['No photo uploaded', 'Kein Foto hochgeladen.'],
  ['File content does not match an allowed image type', 'Dieses Bildformat wird nicht unterstützt.'],
  ['Analysis not found', 'Analyse nicht gefunden.'],
  ['No failed analysis to retry.', 'Es gibt keine fehlgeschlagene Analyse zum Wiederholen.'],
  ['Internal Server Error', 'Interner Serverfehler. Versuche es später erneut.'],
  ['Unauthorized', 'Bitte melde dich erneut an.'],
  ['Forbidden', 'Dafür fehlt dir die Berechtigung.'],
]);

export function apiMessage(message: string, code?: string): string {
  if (code === 'RATE_LIMITED' || code === 'AI_RATE_LIMITED') return 'Zu viele Anfragen. Versuche es später erneut.';
  if (code === 'FORCE_PASSWORD_CHANGE') return 'Setze vor der Anmeldung dein Passwort zurück.';
  return messages.get(message) ?? message
    .replace(/^Maximum (\d+) photos per bin$/, 'Pro Kiste sind höchstens $1 Fotos möglich.')
    .replace(/^Upload exceeds (\d+) MB limit$/, 'Die Datei darf höchstens $1 MB groß sein.');
}

# LaviNovaSite

Moderne Website mit Key-System & Admin-Panel (Firebase + optional Stripe).

## Struktur
- `index.html` – Landing + Key-Einlösen
- `admin.html` – Admin-Dashboard (Login, Keys erstellen, Stats)
- `styles.css` – Neon/LED-UI
- `app.js` – Key Redeem Logik
- `admin.js` – Admin CRUD & Stats
- `firebase-config.js` – **Trage hier deine Firebase Web Config ein**
- `firestore.rules` – Sichere Firestore-Regeln inkl. Admin-Rolle
- `functions/` – Beispiel Firebase Functions (Stripe, Admin-API)

## Einrichtung (schnell)
1. Firebase-Projekt anlegen → Web-App → Config in `firebase-config.js` eintragen.
2. Firestore aktivieren.
3. Firestore-Regeln aus `firestore.rules` deployen (Firebase CLI: `firebase deploy --only firestore:rules`).
4. Öffne `index.html` (für Login/Key-Einlösen) und `admin.html` (für Admin).

### Admin-Rolle setzen
- Nach erstem Login des Admin-Accounts: in Firestore `users/{uid}` → Feld `role: "admin"` setzen.
- Jetzt Admin-Panel sichtbar.

### Keys nutzen
- Admin-Panel → Anzahl/Plan/Tage wählen → **Erstellen**.
- Nutzer gibt Code auf `index.html` ein → wird auf `used` gesetzt & `redeems`-Eintrag erstellt.

## Stripe (optional)
- In `functions/` `npm i` ausführen (via Firebase Functions Environment).
- Umgebung: `firebase functions:config:set stripe.secret=sk_test_xxx stripe.wh=whsec_xxx`
- Deploy: `firebase deploy --only functions`
- Checkout-Endpoint: `https://<region>-<project>.cloudfunctions.net/api/checkout`
- Webhook: `https://<region>-<project>.cloudfunctions.net/stripeWebhook`

> Hinweis: Clientseitiges Schreiben in `keys` ist durch Firestore-Regeln auf Admin beschränkt.
> Für maximale Sicherheit generiere Keys serverseitig über `functions`-Endpoint `/admin/keys`.

Viel Erfolg! ✨

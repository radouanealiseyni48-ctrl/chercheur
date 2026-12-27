# Security Summary

Ce résumé présente les vérifications de sécurité et les renforcements appliqués à **M.ZAK** avant sa mise en ligne publique.

### Issues Resolved

| Zone | Amélioration appliquée | Effet protecteur |
| --- | --- | --- |
| En-têtes HTTP (`server.ts`) | Ajout des en-têtes `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(self), microphone=(), geolocation=()` et `Cross-Origin-Opener-Policy: same-origin-allow-popups`. | Protège les navigateurs contre le détournement de type de fichier, la fuite d'URL de suivi et l'accès non sollicité aux capteurs. (`X-Frame-Options` est volontairement omis pour préserver l'aperçu intégré.) |
| Limitation de débit publique (`server.ts`) | Ajout de `consumeRateQuota` par IP sur `POST /api/registrations` (15 / 15 min), `GET /api/registrations/:code` (60 / 15 min) et `GET /api/registrations/:code/receipt` (60 / 15 min). | Empêche le spam d'inscriptions et le balayage automatisé des codes de suivi (`429 Too Many Requests`). |
| Mémoire des sessions et quotas (`server.ts`) | Plafonnement de `sessions` (50), `pendingSessions` (50) et `failedAttempts` (2000) avec nettoyage des entrées expirées et éviction des plus anciennes. | Évite toute saturation mémoire sous forte charge ou tentatives répétées. |
| Vérification binaire des images (`server.ts`) | Validation stricte de la structure Base64 et des signatures binaires (*magic bytes*) JPEG (`FF D8 FF`), PNG (`89 50 4E 47`) et WEBP (`RIFF...WEBP`) dans `isValidImageDataUrl`, avec correspondance exacte avec le type MIME déclaré. | Bloque les fichiers falsifiés ou exécutables déguisés en image (justificatifs élèves et logo admin). |
| Changement de mot de passe (`server.ts`) | Limitation des échecs à 5 tentatives / 15 min sur `POST /api/admin/change-password`. | Empêche la devinette par force brute des mots de passe actuels même avec une session ouverte. |

### Safeguards Verified

| Contrôle | Mécanisme vérifié | Résultat |
| --- | --- | --- |
| Secrets serveur | `ADMIN_PASSWORD` et `ADMIN_PASSWORD_2` lus uniquement côté serveur via `process.env` / `.data/` (jamais exposés au client ni dans le code source). | Vérifié |
| Double mot de passe admin | Hachage `scrypt` salé + comparaison à temps constant (`timingSafeEqual`) + flux en deux étapes avec jeton temporaire à usage unique (`pendingToken`, 5 min) et session Bearer en mémoire (8 h). | Vérifié |
| Isolation élèves / propriétaire | Aucun lien `/admin`, aucun manifeste PWA ni bouton d'installation dans la page élève (`/`). Manifeste `/admin-manifest.webmanifest` attaché uniquement sur `/admin`. | Vérifié |
| Protection des données locales | Écriture atomique des fichiers dans `.data/` (mode `0o600`, chemins confinés au dossier `.data/`). | Vérifié |
| Rendu sécurisé côté interface | Aucun `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `localStorage` ni `sessionStorage` dans le code source (`src/` et `server.ts`). | Vérifié |
| Dépendances (`bun audit`) | 3 alertes modérées uniquement dans des paquets de build/développement (`glob`/`minimatch` via `vite-plugin-pwa`, `eslint`, `@firebase/eslint-plugin-security-rules`) — non exécutés côté serveur en production. | Documenté |

> **Remarque de déploiement** : En mode « double mot de passe uniquement », les inscriptions et réglages sont stockés localement dans `.data/` sur le serveur. Un redéploiement complet ou une mise en veille prolongée de l'hébergement peut réinitialiser ce dossier local.

## PoC Verification

Tests exécutés en direct sur `http://localhost:3000` après redémarrage du serveur renforcé (données de test supprimées ensuite via `rm -rf .data`).

1. **En-têtes HTTP de sécurité (`GET /api/settings`)**
   - Statut : `200 OK`
   - `x-content-type-options: nosniff`
   - `referrer-policy: strict-origin-when-cross-origin`
   - `permissions-policy: camera=(self), microphone=(), geolocation=()`
   - `cross-origin-opener-policy: same-origin-allow-popups`
   - `x-frame-options`: absent (compatibilité aperçu intégré).
2. **Rejet d'un faux fichier PNG contenant du script (`POST /api/registrations`)**
   - Charge utile : `data:image/png;base64,...` encodant `<script>alert(1)</script>...`
   - Résultat : `400 Bad Request` (`"Justificatif invalide. Veuillez envoyer une photo JPG, JPEG, PNG ou WEBP."`).
3. **Rejet d'un fichier dont la signature JPEG contredit le type déclaré PNG (`POST /api/registrations`)**
   - Résultat : `400 Bad Request` (`"Justificatif invalide. Veuillez envoyer une photo JPG, JPEG, PNG ou WEBP."`).
4. **Acceptation d'une véritable image PNG 1×1 (`POST /api/registrations`)**
   - Résultat : `201 Created`, code généré (`MZ-2026-3L8W893T`), `depositNumber: "97512262"`, `status: "pending"`.
5. **Protection des routes d'administration sans authentification**
   - `GET /api/admin/registrations` -> `401`
   - `PATCH /api/admin/registrations/MZ-2026-ABCDEFGH/status` -> `401`
   - `DELETE /api/admin/registrations/MZ-2026-ABCDEFGH` -> `401`
   - `PUT /api/admin/settings` -> `401`
   - `POST /api/admin/change-password` -> `401`
6. **Rejet d'un jeton d'étape 2 invalide**
   - `POST /api/admin/login/step2` -> `401` (`restartStep1: true`)
   - `POST /api/admin/setup-step2` -> `401` (`restartStep1: true`)
7. **Validation du format de code de suivi (`GET /api/registrations/INVALID`)**
   - Résultat : `400 Bad Request` (`"Format de code de suivi invalide."`).
8. **Isolation de la page élève (`GET /` et `GET /admin-manifest.webmanifest`)**
   - `GET /admin-manifest.webmanifest` -> `200 OK`
   - HTML élève `/` : aucun lien `manifest` et aucun lien `/admin`.
9. **Nettoyage & tests automatisés**
   - Compilation (`compile_applet`) : réussie.
   - Vérification TypeScript (`tsc --noEmit`) : réussie.
   - Tests unitaires (`mzak.test.ts` et `adminPassword.test.ts`) : `11/11` réussis.
   - Dossier `.data/` vérifié supprimé après les tests (`DATA_DIR_CLEAN`).

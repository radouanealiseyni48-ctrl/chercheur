# Spécification de Sécurité Firestore — M.ZAK

## 1. Invariants de données

1. **Isolation des dossiers élèves** : Aucun utilisateur non administrateur ne peut lister, énumérer ou rechercher les documents `/registrations` ou `/receipts`. Seul un accès direct `get` via le code personnel imprévisible `MZ-YYYY-XXXXXXXX` (8 caractères alphanumériques non ambigus ≈ 852 milliards de combinaisons) est autorisé.
2. **Intégrité à la création** : Un élève ne peut créer une inscription qu'avec le statut `pending`, un motif de refus vide (`""`), `confirmedAt == null`, `rejectedAt == null`, des horodatages égaux à `request.time`, et une preuve de dépôt correspondante créée de façon atomique (`existsAfter` sur `/receipts/{registrationId}`).
3. **Justificatifs immuables** : Une fois déposé, un document `/receipts/{registrationId}` ne peut jamais être modifié (`allow update: if false`). Seul un administrateur vérifié peut le lire en liste ou le supprimer.
4. **Contrôle d'accès administrateur strict** : Seuls les comptes authentifiés avec `email_verified == true` correspondant à l'administrateur initial ou présents dans `/admins/{uid}` peuvent lire la liste des dossiers, valider/refuser une inscription, supprimer un dossier, ou modifier `/settings/platform`.
5. **Champs immuables** : Après création, `trackingCode`, `lastName`, `firstName`, `phone`, `className`, `series`, `amount`, `currency`, `depositNumber` et `createdAt` ne peuvent plus être modifiés même lors d'une mise à jour de statut.
6. **Bornes de taille** : Chaque chaîne, tableau et image compressée (`<= 920000` caractères en Data URL) est borné pour éviter les abus de quota ou les écritures surdimensionnées.

## 2. Les 12 charges utiles hostiles ("Dirty Dozen")

1. **Auto-validation à la création** : `status: "confirmed"` envoyé par un élève lors du `create` → REFUSÉ.
2. **Champ fantôme (Shadow Field)** : Ajout de `isAdmin: true` ou `isPaidVerified: true` dans `/registrations` → REFUSÉ (`hasOnly`).
3. **Inscription sans justificatif** : Création de `/registrations/{id}` sans écriture atomique de `/receipts/{id}` → REFUSÉ (`existsAfter`).
4. **Liste publique des élèves** : Requête `list` sur `/registrations` sans session administrateur → REFUSÉ.
5. **Usurpation d'e-mail admin** : Compte avec `email == "radouanealiseyni34@gmail.com"` mais `email_verified: false` → REFUSÉ.
6. **Auto-attribution du rôle admin** : Écriture par un utilisateur dans `/admins/{sonUid}` → REFUSÉ.
7. **Empoisonnement d'identifiant** : `registrationId` non conforme à `^MZ-[0-9]{4}-[A-HJ-NP-Z2-9]{8}$` ou > 128 caractères → REFUSÉ.
8. **Modification de statut par un élève** : `update` sur `/registrations/{id}` sans privilège admin → REFUSÉ.
9. **Modification d'un reçu existant** : `update` sur `/receipts/{id}` → REFUSÉ.
10. **Horodatage falsifié** : `createdAt` ou `updatedAt` différent de `request.time` → REFUSÉ.
11. **Modification des paramètres par un élève** : `update` sur `/settings/platform` sans privilège admin → REFUSÉ.
12. **Charge utile surdimensionnée** : `lastName` > 80 caractères ou `dataUrl` > 920000 caractères ou type MIME `image/svg+xml` → REFUSÉ.

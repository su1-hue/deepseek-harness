# agentiaDSH — plugin de validation du partage

Plugin DSH pour **tous les utilisateurs** : toute application qui demande à
partager des données (via la passerelle SSO `12344.vr2.in`) est **validée par
l'utilisateur**, l'événement est **journalisé**, et la décision est visible
dans une section des Réglages de DSH.

Le plugin est **isolé de DSH standard** : il se compose par overlay
(`agentia.overlay.yml`) sans modifier les paquets DSH, à l'exception d'un
petit patch core (slot `settings.launcher.menu.item`) nécessaire pour la
ligne du menu launcher — voir [Patch core](#patch-core-slot-settingslaunchermenuitem).

## Composition

| Moitié | Paquet | Rôle |
|---|---|---|
| Hôte | `@agentia/dsh-agentia-host` (ce répertoire) | Moteur de politique, journal, file de consentement ; routes `GET/POST /api/agentia/*` sur le web server de DSH |
| Client | `@agentia/dsh-agentia-client` (`packages/client/agentia-dsh/`) | Section « Agentia » des Réglages + ligne du menu launcher (coin inférieur droit) |
| Passerelle | `gateway/agentia_policy.py` | Miroir Python 1:1 du moteur de politique (stdlib uniquement) pour la passerelle `dsh-gateway.py` |

Les deux moitiés partagent **les mêmes sémantiques de politique** : les
fixtures de test sont dupliquées côté TS (`tests/policy.spec.ts`) et Python
(`tests/test_policy.py`) et doivent rester 1:1.

## Fichiers (domicile)

Tous dans `~/.dsh-agentia/` (ou `AGENTIA_HOME` si défini) :

| Fichier | Contenu |
|---|---|
| `policy.json` | Politique (créée avec les valeurs par défaut au premier usage) |
| `shares.jsonl` | Journal append-only — une ligne JSON par événement |
| `pending.json` | File de consentement (demandes en attente de décision) |

## Contrat de politique

```jsonc
{
  "requireConsent": true,      // toute demande passe par validation humaine
  "logAll": true,              // chaque événement est journalisé
  "maxPermission": "view",     // « edit » refusé au-delà
  "allowedRecipients": null,   // null = tous ; sinon liste de sub
  "deniedRecipients": [],      // toujours refusés
  "piiPatterns": [ "…email…", "sk_test_", "6LdpuLQp" ]
}
```

Ordre d'évaluation :

1. destinataire dans `deniedRecipients` → **deny** ;
2. `allowedRecipients` non null et destinataire absent → **deny** ;
3. `permission` > `maxPermission` → **deny** ;
4. un `piiPatterns` matche `title`/`payloadSummary` → **pending**
   (motif `pii-detected`), **quelle que soit** `requireConsent` — une donnée
   PII n'est jamais autorisée automatiquement ;
5. `requireConsent` (et aucun PII) → **pending** (motif `consent-required`) ;
6. sinon **allow**.

Un motif de regex invalide ne casse pas l'évaluation : il est appliqué en
recherche littérale insensible à la casse.

## API (web server de DSH, `127.0.0.1` uniquement)

| Route | Méthode | Rôle |
|---|---|---|
| `/api/agentia/log` | GET | Journal (limité) |
| `/api/agentia/pending` | GET | File de consentement |
| `/api/agentia/request` | POST | Dépose une demande de partage (→ décision `allow`/`deny`/`pending`) |
| `/api/agentia/decide` | POST | Valide ou refuse une demande en attente |
| `/api/agentia/policy` | GET / PUT | Lit / met à jour la politique |

La moitié client consomme ces routes même origine via la passerelle
(`https://12344.vr2.in/api/agentia/*`).

## Activation

```bash
# Depuis le checkout de DSH :
pnpm dsh web --patch packages/host/agentia-dsh/agentia.overlay.yml
```

L'overlay insère deux entrées dans la composition cordis :
`agentia-dsh` (hôte) et `agentia-dsh-client` (client). La section « Agentia »
apparaît alors dans les Réglages, et une ligne « Agentia » dans le menu
launcher (bouton en bas à droite, à côté de Réglages).

### Dégradation gracieuse

Sans le patch core (slot non déclaré), `ctx.slots.inject` est un no-op : la
section Réglages reste fonctionnelle, seule la ligne du launcher manque.
**En revanche, la moitié client ne compile que si le slot est déclaré**
(`inject`/`register` sont typés contre le `SlotMap`) — d'où l'ordre de
commit : patch core d'abord, plugin ensuite.

## Patch core (`settings.launcher.menu.item`)

Cinq fichiers DSH (commit distinct du plugin) :

1. `packages/client/ui-settings/src/client/contract/slots.ts` — déclaration
   du slot + `openSection` sur le props owner du launcher ;
2. `packages/client/ui-settings-general/src/client/SettingsRoot.tsx` — passe
   `openSection` au launcher ;
3. `packages/client/ui-settings-account/src/client/index.ts` — projection
   en cache (version + révision) des entrées du slot vers
   `hooks.menuItems` ;
4. `packages/client/ui-settings-account/src/client/AccountSection.tsx` —
   type du hook (`LauncherMenuItemEntry[]`) ;
5. `packages/client/ui-settings-account/src/client/AccountMenu.tsx` — rend
   les lignes contributées (après « Contact ») et route leur clic vers
   `openSection(id)`.

## Tests

```bash
# Depuis la racine du dépôt (convention du repo : config vitest racine) :
# Moteur de politique (TS) : 45 tests
pnpm exec vitest run packages/host/agentia-dsh
# Miroir Python : 23 tests
python3 -m pytest packages/host/agentia-dsh/gateway/test_agentia_policy.py -q
# Moitié client : 12 tests
pnpm exec vitest run packages/client/agentia-dsh
# Compatibilité version DSH (matrice dshVersions de package.json)
pnpm --filter @agentia/dsh-agentia-host test:version
```

Chaque version de DSH doit être ajoutée à `dshVersions.tested[]` (le check
`test:version` échoue sous `min` et avertit hors `tested[]`). Le workflow CI
`.github/workflows/agentia-dsh.yml` exécute cette matrice sur chaque release
de DSH.

## Limites connues

- Les gates globales du dépôt (`pnpm check:ci`, couverture 100 %) incluront
  les nouveaux paquets après régénération des catalogues ; jusqu'à là,
  vérifier avec `pnpm exec tsx scripts/verify-client-packages.ts` et
  `scripts/verify-client-ui-i18n.ts` (les 2 signalements dans
  `ui-workspace` sont pré-existants, hors plugin).
- `fr` n'est pas enregistré par le plugin : la langue française est déjà
  enregistrée par le plugin locale en production ; en test, le bench
  l'ajoute via `locale.addLanguage`.

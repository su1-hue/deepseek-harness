# @agentia/dsh-agentia-client — moitié client de agentiaDSH

Section « Agentia » des Réglages de DSH + ligne du menu launcher (coin
inférieur droit, à côté de Réglages).

- **Section** (`AgentiaSection.tsx`) : file de consentement (Valider /
  Refuser), journal des partages, édition de la politique
  (`requireConsent`, `logAll`, `maxPermission`).
- **Ligne launcher** : enregistrée via le slot core
  `settings.launcher.menu.item` (voir
  [`packages/host/agentia-dsh/README.md`](../../host/agentia-dsh/README.md)
  pour le patch core complet) ; le clic ouvre la section via `openSection`.
- **Textes** : 100 % dans les dictionnaires de localisation
  (`src/client/locales.ts`, `en` + `fr`), namespace `agentia`.

La moitié client consomme les routes `/api/agentia/*` de la moitié hôte
même origine (passerelle `https://12344.vr2.in/`).

Sans le patch core, la moitié client ne **compile** pas (slots typés) ; à
l'exécution, `ctx.slots.inject` se dégrade gracieusement si le slot est
absent.

```bash
# Depuis la racine du dépôt (convention du repo) :
pnpm exec vitest run packages/client/agentia-dsh # 12 tests
pnpm --filter @agentia/dsh-agentia-client bundle  # bundle web
```

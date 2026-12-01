/** agentiaDSH section copy: the only source files allowed to own translated text. */

/**
 * Typed copy keys of the Agentia settings section and launcher row. The union
 * (not an object type) is what `LocaleNamespaceMap` consumes: dictionary keys
 * and the `t` seat's key domain are both derived from it.
 */
export type AgentiaKey =
  /** Settings navigation label. */
  | 'nav'
  /** Account launcher menu row label. */
  | 'menu'
  /** Section heading. */
  | 'title'
  /** One-line section description. */
  | 'intro'
  /** Pending queue heading. */
  | 'pending'
  /** Pending queue empty state. */
  | 'pendingEmpty'
  /** Request field: requesting origin. */
  | 'requestSource'
  /** Request field: shared target. */
  | 'requestTarget'
  /** Request field: recipient. */
  | 'requestRecipient'
  /** Request field: requested permission. */
  | 'requestPermission'
  /** Request field: requested at. */
  | 'requestRequestedAt'
  /** Approve button. */
  | 'validate'
  /** Refuse button. */
  | 'refuse'
  /** Success note after a recorded decision. */
  | 'decided'
  /** Failure note after a decision round trip. */
  | 'decideError'
  /** Audit log heading. */
  | 'log'
  /** Audit log empty state. */
  | 'logEmpty'
  /** Audit column: time. */
  | 'logTime'
  /** Audit column: event. */
  | 'logEvent'
  /** Audit column: detail. */
  | 'logDetail'
  /** Policy heading. */
  | 'policy'
  /** Policy toggle: consent required. */
  | 'requireConsent'
  /** Policy toggle hint. */
  | 'requireConsentHint'
  /** Policy toggle: log every request. */
  | 'logAll'
  /** Policy toggle hint. */
  | 'logAllHint'
  /** Policy select: maximum permission. */
  | 'maxPermission'
  /** Policy select hint. */
  | 'maxPermissionHint'
  /** Permission option: view only. */
  | 'permissionView'
  /** Permission option: edit. */
  | 'permissionEdit'
  /** Policy save button. */
  | 'save'
  /** Policy saved note. */
  | 'saved'
  /** Policy save failure note. */
  | 'saveError'
  /** Refresh button. */
  | 'refresh'
  /** Data load failure note. */
  | 'loadError'
  /** Access panel heading. */
  | 'accessTitle'
  /** Access panel subtitle. */
  | 'accessSubtitle'
  /** Per-person footer line. */
  | 'accessPerPerson'
  /** App name: Gmail. */
  | 'appGmail'
  /** App name: Drive. */
  | 'appDrive'
  /** App name: Docs. */
  | 'appDocs'
  /** App name: Sheets. */
  | 'appSheets'
  /** App name: Slides. */
  | 'appSlides'
  /** App name: Chat. */
  | 'appChat'
  /** App name: Keep (notes). */
  | 'appKeep'
  /** App name: Apps Script. */
  | 'appAppsScript'
  /** App name: Salesforce (OAuth pilot). */
  | 'appSalesforce'
  /** Source tag: built-in connector. */
  | 'sourceHarness'
  /** Source tag: external OAuth. */
  | 'sourceOAuth'
  /** Level 0 word. */
  | 'levelOff'
  /** Level 1 word. */
  | 'levelRead'
  /** Level 2 word. */
  | 'levelDraft'
  /** Level 3 word. */
  | 'levelWrite'
  /** Connecting strip label (the app name follows). */
  | 'connecting'
  /** "More apps" group title. */
  | 'moreApps'
  /** Connect button on an off app. */
  | 'connect'
  /** "+ Add app" toggle. */
  | 'addApp'
  /** Add-app form: id field label. */
  | 'addAppId'
  /** Add-app form: display name field label. */
  | 'addAppName'
  /** Add-app form submit button. */
  | 'addAppSubmit'
  /** Live summary prefix. */
  | 'summaryNow'
  /** Summary word: level 0. */
  | 'summaryOff'
  /** Summary word: level 1. */
  | 'summaryRead'
  /** Summary word: level 2. */
  | 'summaryDraft'
  /** Summary word: level 3. */
  | 'summaryWrite'
  /** Summary word: app not connected. */
  | 'summaryNotConnected'
  /** Summary word: app connecting. */
  | 'summaryConnecting'
  /** Notice after a level change. */
  | 'levelSaved'
  /** Notice after an app is added. */
  | 'addedApp'
  /** Notice after a connection starts. */
  | 'connectStarted'
  /** Notice when an app action fails. */
  | 'appActionError'
  /** Access panel empty state. */
  | 'appsEmpty'

/** English dictionary. */
export const en: Record<AgentiaKey, string> = {
  nav: 'Agentia',
  menu: 'Agentia sharing',
  title: 'Agentia sharing',
  intro: 'Consent queue, audit and policy for what other applications ask to share with you.',
  pending: 'Pending requests',
  pendingEmpty: 'No request is waiting for a decision.',
  requestSource: 'Origin',
  requestTarget: 'Target',
  requestRecipient: 'Recipient',
  requestPermission: 'Permission',
  requestRequestedAt: 'Requested at',
  validate: 'Approve',
  refuse: 'Refuse',
  decided: 'Decision recorded.',
  decideError: 'The decision could not be recorded.',
  log: 'Share audit',
  logEmpty: 'No share event has been logged yet.',
  logTime: 'Time',
  logEvent: 'Event',
  logDetail: 'Detail',
  policy: 'Policy',
  requireConsent: 'Require consent',
  requireConsentHint: 'Hold every share request in the queue until it is decided here.',
  logAll: 'Log every request',
  logAllHint: 'Record a share-requested line even when the policy allows the request.',
  maxPermission: 'Maximum permission',
  maxPermissionHint: 'Requests above this rank are denied by the policy engine.',
  permissionView: 'View only',
  permissionEdit: 'Edit',
  save: 'Save policy',
  saved: 'Policy saved.',
  saveError: 'The policy could not be saved.',
  refresh: 'Refresh',
  loadError: 'The agentia data could not be loaded from the gateway.',
  accessTitle: 'Agentia access',
  accessSubtitle: 'Shared skills · your memory · your levels',
  accessPerPerson: 'Per person: levels are saved to your profile only — company skills stay shared, your memory and levels never leak.',
  appGmail: 'Gmail',
  appDrive: 'Drive',
  appDocs: 'Docs',
  appSheets: 'Sheets',
  appSlides: 'Slides',
  appChat: 'Chat',
  appKeep: 'Keep',
  appAppsScript: 'Apps Script',
  appSalesforce: 'Salesforce',
  sourceHarness: 'via harness',
  sourceOAuth: 'OAuth',
  levelOff: 'OFF',
  levelRead: 'READ',
  levelDraft: 'DRAFT',
  levelWrite: 'WRITE/SEND',
  connecting: 'Connecting to',
  moreApps: 'More apps',
  connect: 'Connect',
  addApp: '+ Add app (OAuth…)',
  addAppId: 'App id (a-z, 0-9, -)',
  addAppName: 'Display name',
  addAppSubmit: 'Add',
  summaryNow: 'Now',
  summaryOff: 'off',
  summaryRead: 'read-only',
  summaryDraft: 'drafts — you approve sends',
  summaryWrite: 'full access',
  summaryNotConnected: 'not connected',
  summaryConnecting: 'connecting',
  levelSaved: 'Level updated.',
  addedApp: 'App added.',
  connectStarted: 'Connection started.',
  appActionError: 'The app change failed (unknown app or not connected).',
  appsEmpty: 'No app is registered yet.',
}

/** French dictionary. */
export const fr: Record<AgentiaKey, string> = {
  nav: 'Agentia',
  menu: 'Partage Agentia',
  title: 'Partage Agentia',
  intro: 'File de consentement, audit et politique pour ce que les autres applications demandent à partager avec vous.',
  pending: 'Demandes en attente',
  pendingEmpty: 'Aucune demande ne demande de décision.',
  requestSource: 'Origine',
  requestTarget: 'Cible',
  requestRecipient: 'Destinataire',
  requestPermission: 'Permission',
  requestRequestedAt: 'Demandé le',
  validate: 'Valider',
  refuse: 'Refuser',
  decided: 'Décision enregistrée.',
  decideError: 'La décision n’a pas pu être enregistrée.',
  log: 'Journal des parts',
  logEmpty: 'Aucun événement de partage n’a été consigné.',
  logTime: 'Heure',
  logEvent: 'Événement',
  logDetail: 'Détail',
  policy: 'Politique',
  requireConsent: 'Exiger le consentement',
  requireConsentHint: 'Garder chaque demande de part en file tant qu’elle n’est pas décidée ici.',
  logAll: 'Consigner chaque demande',
  logAllHint: 'Consigner une ligne share-requested même quand la politique autorise la demande.',
  maxPermission: 'Permission maximale',
  maxPermissionHint: 'Les demandes au-dessus de ce rang sont refusées par le moteur de politique.',
  permissionView: 'Lecture seule',
  permissionEdit: 'Édition',
  save: 'Enregistrer la politique',
  saved: 'Politique enregistrée.',
  saveError: 'La politique n’a pas pu être enregistrée.',
  refresh: 'Actualiser',
  loadError: 'Les données agentia n’ont pas pu être chargées depuis la passerelle.',
  accessTitle: 'Accès Agentia',
  accessSubtitle: 'Compétences partagées · votre mémoire · vos niveaux',
  accessPerPerson: 'Par personne : les niveaux sont enregistrés uniquement dans votre profil — les compétences de l’entreprise restent partagées, votre mémoire et vos niveaux ne fuient jamais.',
  appGmail: 'Gmail',
  appDrive: 'Drive',
  appDocs: 'Docs',
  appSheets: 'Sheets',
  appSlides: 'Slides',
  appChat: 'Chat',
  appKeep: 'Keep',
  appAppsScript: 'Apps Script',
  appSalesforce: 'Salesforce',
  sourceHarness: 'via harness',
  sourceOAuth: 'OAuth',
  levelOff: 'OFF',
  levelRead: 'LISEZ',
  levelDraft: 'PROJET',
  levelWrite: 'ÉCRIRE/ENVOYER',
  connecting: 'Connexion à',
  moreApps: 'Plus d’apps',
  connect: 'Connecter',
  addApp: '+ Ajouter une app (OAuth…)',
  addAppId: 'Identifiant (a-z, 0-9, -)',
  addAppName: 'Nom d’affichage',
  addAppSubmit: 'Ajouter',
  summaryNow: 'Maintenant',
  summaryOff: 'off',
  summaryRead: 'lecture seule',
  summaryDraft: 'projets — vous approuvez les envois',
  summaryWrite: 'accès complet',
  summaryNotConnected: 'non connecté',
  summaryConnecting: 'connexion en cours',
  levelSaved: 'Niveau mis à jour.',
  addedApp: 'App ajoutée.',
  connectStarted: 'Connexion démarrée.',
  appActionError: 'Le changement d’app a échoué (app inconnue ou non connectée).',
  appsEmpty: 'Aucune app n’est enregistrée.',
}

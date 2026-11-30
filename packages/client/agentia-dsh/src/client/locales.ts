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
}

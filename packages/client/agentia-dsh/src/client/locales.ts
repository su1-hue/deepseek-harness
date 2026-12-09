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
  /** Consent banner: pending-share phrase (the component prepends the count). */
  | 'consentBanner'
  /** Consent banner: where to review the pending queue. */
  | 'consentBannerHint'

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
  consentBanner: 'awaiting consent',
  consentBannerHint: 'Review in the Agentia settings',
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
  consentBanner: 'en attente de consentement',
  consentBannerHint: 'Voir dans les réglages Agentia',
}

/**
 * Simplified Chinese. App names, the `OAuth` tag and the `Agentia` brand are
 * kept verbatim, exactly as in the baseline dictionaries.
 */
export const zh: Record<AgentiaKey, string> = {
  nav: 'Agentia',
  menu: 'Agentia 共享',
  title: 'Agentia 共享',
  intro: '其他应用请求与您共享内容的同意队列、审计与策略。',
  pending: '待处理请求',
  pendingEmpty: '没有等待决定的请求。',
  requestSource: '来源',
  requestTarget: '目标',
  requestRecipient: '接收者',
  requestPermission: '权限',
  requestRequestedAt: '请求时间',
  validate: '批准',
  refuse: '拒绝',
  decided: '决定已记录。',
  decideError: '无法记录该决定。',
  log: '共享审计',
  logEmpty: '尚未记录任何共享事件。',
  logTime: '时间',
  logEvent: '事件',
  logDetail: '详情',
  policy: '策略',
  requireConsent: '需要同意',
  requireConsentHint: '将每个共享请求保留在队列中，直到在此处理。',
  logAll: '记录每个请求',
  logAllHint: '即使策略允许该请求，也记录一条 share-requested 行。',
  maxPermission: '最高权限',
  maxPermissionHint: '超过此等级的请求将被策略引擎拒绝。',
  permissionView: '仅查看',
  permissionEdit: '编辑',
  save: '保存策略',
  saved: '策略已保存。',
  saveError: '无法保存策略。',
  refresh: '刷新',
  loadError: '无法从网关加载 agentia 数据。',
  accessTitle: 'Agentia 访问',
  accessSubtitle: '共享技能 · 您的记忆 · 您的等级',
  accessPerPerson: '按个人：等级仅保存在您的个人资料中——公司技能保持共享，您的记忆和等级永不泄露。',
  appGmail: 'Gmail',
  appDrive: 'Drive',
  appDocs: 'Docs',
  appSheets: 'Sheets',
  appSlides: 'Slides',
  appChat: 'Chat',
  appKeep: 'Keep',
  appAppsScript: 'Apps Script',
  appSalesforce: 'Salesforce',
  sourceHarness: '经由 harness',
  sourceOAuth: 'OAuth',
  levelOff: '关闭',
  levelRead: '只读',
  levelDraft: '草稿',
  levelWrite: '写入/发送',
  connecting: '正在连接',
  moreApps: '更多应用',
  connect: '连接',
  addApp: '+ 添加应用（OAuth…）',
  addAppId: '应用 id（a-z、0-9、-）',
  addAppName: '显示名称',
  addAppSubmit: '添加',
  summaryNow: '当前',
  summaryOff: '关闭',
  summaryRead: '只读',
  summaryDraft: '草稿——您批准发送',
  summaryWrite: '完全访问',
  summaryNotConnected: '未连接',
  summaryConnecting: '连接中',
  levelSaved: '等级已更新。',
  addedApp: '应用已添加。',
  connectStarted: '连接已启动。',
  appActionError: '应用更改失败（未知应用或未连接）。',
  appsEmpty: '尚未注册任何应用。',
  consentBanner: '项共享待确认',
  consentBannerHint: '在 Agentia 设置中查看',
}

/** Japanese. App names, the `OAuth` tag and the `Agentia` brand stay verbatim. */
export const ja: Record<AgentiaKey, string> = {
  nav: 'Agentia',
  menu: 'Agentia シェア',
  title: 'Agentia シェア',
  intro: '他のアプリがあなたと共有を依頼する内容の同意キュー、監査、ポリシー。',
  pending: '保留中のリクエスト',
  pendingEmpty: '判断を待っているリクエストはありません。',
  requestSource: 'オリジン',
  requestTarget: 'ターゲット',
  requestRecipient: '受信者',
  requestPermission: '権限',
  requestRequestedAt: '依頼日時',
  validate: '承認',
  refuse: '拒否',
  decided: '判断を記録しました。',
  decideError: '判断を記録できませんでした。',
  log: 'シェア監査',
  logEmpty: 'まだシェアイベントが記録されていません。',
  logTime: '時刻',
  logEvent: 'イベント',
  logDetail: '詳細',
  policy: 'ポリシー',
  requireConsent: '同意を必須にする',
  requireConsentHint: 'ここで判断されるまで、すべてのシェアリクエストをキューに保持します。',
  logAll: 'すべてのリクエストを記録',
  logAllHint: 'ポリシーがリクエストを許可していても、share-requested 行を記録します。',
  maxPermission: '最大権限',
  maxPermissionHint: 'このランクを超えるリクエストはポリシーエンジンにより拒否されます。',
  permissionView: '表示のみ',
  permissionEdit: '編集',
  save: 'ポリシーを保存',
  saved: 'ポリシーを保存しました。',
  saveError: 'ポリシーを保存できませんでした。',
  refresh: '更新',
  loadError: 'ゲートウェイから agentia データを読み込めませんでした。',
  accessTitle: 'Agentia アクセス',
  accessSubtitle: '共有スキル · あなたの記憶 · あなたのレベル',
  accessPerPerson: '個人単位: レベルはあなたのプロファイルにのみ保存されます — 企業のスキルは共有されたまま、あなたの記憶とレベルは漏れません。',
  appGmail: 'Gmail',
  appDrive: 'Drive',
  appDocs: 'Docs',
  appSheets: 'Sheets',
  appSlides: 'Slides',
  appChat: 'Chat',
  appKeep: 'Keep',
  appAppsScript: 'Apps Script',
  appSalesforce: 'Salesforce',
  sourceHarness: 'harness 経由',
  sourceOAuth: 'OAuth',
  levelOff: 'オフ',
  levelRead: '読み取り',
  levelDraft: '下書き',
  levelWrite: '書き込み/送信',
  connecting: '接続中',
  moreApps: '他のアプリ',
  connect: '接続',
  addApp: '+ アプリを追加（OAuth…）',
  addAppId: 'アプリ id（a-z、0-9、-）',
  addAppName: '表示名',
  addAppSubmit: '追加',
  summaryNow: '現在',
  summaryOff: 'オフ',
  summaryRead: '読み取り専用',
  summaryDraft: '下書き — 送信はあなたが承認',
  summaryWrite: '完全アクセス',
  summaryNotConnected: '未接続',
  summaryConnecting: '接続中',
  levelSaved: 'レベルを更新しました。',
  addedApp: 'アプリを追加しました。',
  connectStarted: '接続を開始しました。',
  appActionError: 'アプリの変更が失敗しました（未知のアプリ、または未接続）。',
  appsEmpty: 'まだアプリが登録されていません。',
  consentBanner: '件の共有が同意待ち',
  consentBannerHint: 'Agentia の設定で確認',
}

/** Spanish. App names, the `OAuth` tag and the `Agentia` brand stay verbatim. */
export const es: Record<AgentiaKey, string> = {
  nav: 'Agentia',
  menu: 'Compartir Agentia',
  title: 'Compartir Agentia',
  intro: 'Cola de consentimiento, auditoría y política de lo que otras aplicaciones piden compartir contigo.',
  pending: 'Solicitudes pendientes',
  pendingEmpty: 'Ninguna solicitud espera una decisión.',
  requestSource: 'Origen',
  requestTarget: 'Destino',
  requestRecipient: 'Destinatario',
  requestPermission: 'Permiso',
  requestRequestedAt: 'Solicitado el',
  validate: 'Aprobar',
  refuse: 'Rechazar',
  decided: 'Decisión registrada.',
  decideError: 'No se pudo registrar la decisión.',
  log: 'Auditoría de compartir',
  logEmpty: 'Aún no se ha registrado ningún evento de compartir.',
  logTime: 'Hora',
  logEvent: 'Evento',
  logDetail: 'Detalle',
  policy: 'Política',
  requireConsent: 'Requerir consentimiento',
  requireConsentHint: 'Mantener cada solicitud de compartir en la cola hasta que se decida aquí.',
  logAll: 'Registrar cada solicitud',
  logAllHint: 'Registrar una línea share-requested aunque la política permita la solicitud.',
  maxPermission: 'Permiso máximo',
  maxPermissionHint: 'Las solicitudes por encima de este rango son denegadas por el motor de política.',
  permissionView: 'Solo ver',
  permissionEdit: 'Editar',
  save: 'Guardar política',
  saved: 'Política guardada.',
  saveError: 'No se pudo guardar la política.',
  refresh: 'Actualizar',
  loadError: 'No se pudieron cargar los datos de agentia desde la pasarela.',
  accessTitle: 'Acceso Agentia',
  accessSubtitle: 'Habilidades compartidas · tu memoria · tus niveles',
  accessPerPerson: 'Por persona: los niveles se guardan solo en tu perfil — las habilidades de la empresa siguen compartidas, tu memoria y niveles nunca se filtran.',
  appGmail: 'Gmail',
  appDrive: 'Drive',
  appDocs: 'Docs',
  appSheets: 'Sheets',
  appSlides: 'Slides',
  appChat: 'Chat',
  appKeep: 'Keep',
  appAppsScript: 'Apps Script',
  appSalesforce: 'Salesforce',
  sourceHarness: 'vía harness',
  sourceOAuth: 'OAuth',
  levelOff: 'OFF',
  levelRead: 'LECTURA',
  levelDraft: 'BORRADOR',
  levelWrite: 'ESCRIBIR/ENVIAR',
  connecting: 'Conectando a',
  moreApps: 'Más apps',
  connect: 'Conectar',
  addApp: '+ Añadir app (OAuth…)',
  addAppId: 'Id de app (a-z, 0-9, -)',
  addAppName: 'Nombre para mostrar',
  addAppSubmit: 'Añadir',
  summaryNow: 'Ahora',
  summaryOff: 'off',
  summaryRead: 'solo lectura',
  summaryDraft: 'borradores — tú apruebas los envíos',
  summaryWrite: 'acceso completo',
  summaryNotConnected: 'no conectado',
  summaryConnecting: 'conectando',
  levelSaved: 'Nivel actualizado.',
  addedApp: 'App añadida.',
  connectStarted: 'Conexión iniciada.',
  appActionError: 'El cambio de app falló (app desconocida o no conectada).',
  appsEmpty: 'Aún no hay ninguna app registrada.',
  consentBanner: 'en espera de consentimiento',
  consentBannerHint: 'Revisar en los ajustes de Agentia',
}

/** German. App names, the `OAuth` tag and the `Agentia` brand stay verbatim. */
export const de: Record<AgentiaKey, string> = {
  nav: 'Agentia',
  menu: 'Agentia-Freigabe',
  title: 'Agentia-Freigabe',
  intro: 'Einwilligungswarteschlange, Audit und Richtlinie dafür, was andere Anwendungen von dir geteilt haben wollen.',
  pending: 'Ausstehende Anfragen',
  pendingEmpty: 'Keine Anfrage wartet auf eine Entscheidung.',
  requestSource: 'Ursprung',
  requestTarget: 'Ziel',
  requestRecipient: 'Empfänger',
  requestPermission: 'Berechtigung',
  requestRequestedAt: 'Angefragt am',
  validate: 'Genehmigen',
  refuse: 'Ablehnen',
  decided: 'Entscheidung erfasst.',
  decideError: 'Die Entscheidung konnte nicht erfasst werden.',
  log: 'Freigabe-Audit',
  logEmpty: 'Noch wurde kein Freigabe-Ereignis protokolliert.',
  logTime: 'Zeit',
  logEvent: 'Ereignis',
  logDetail: 'Detail',
  policy: 'Richtlinie',
  requireConsent: 'Einwilligung erforderlich',
  requireConsentHint: 'Jede Freigabe-Anfrage in der Warteschlange halten, bis sie hier entschieden ist.',
  logAll: 'Jede Anfrage protokollieren',
  logAllHint: 'Eine share-requested-Zeile protokollieren, selbst wenn die Richtlinie die Anfrage erlaubt.',
  maxPermission: 'Maximale Berechtigung',
  maxPermissionHint: 'Anfragen über diesem Rang werden vom Richtlinien-Engine abgelehnt.',
  permissionView: 'Nur ansehen',
  permissionEdit: 'Bearbeiten',
  save: 'Richtlinie speichern',
  saved: 'Richtlinie gespeichert.',
  saveError: 'Die Richtlinie konnte nicht gespeichert werden.',
  refresh: 'Aktualisieren',
  loadError: 'Die agentia-Daten konnten nicht vom Gateway geladen werden.',
  accessTitle: 'Agentia-Zugriff',
  accessSubtitle: 'Geteilte Skills · dein Gedächtnis · deine Stufen',
  accessPerPerson: 'Pro Person: Stufen werden nur in deinem Profil gespeichert — Firmenskills bleiben geteilt, dein Gedächtnis und deine Stufen bleiben vertraulich.',
  appGmail: 'Gmail',
  appDrive: 'Drive',
  appDocs: 'Docs',
  appSheets: 'Sheets',
  appSlides: 'Slides',
  appChat: 'Chat',
  appKeep: 'Keep',
  appAppsScript: 'Apps Script',
  appSalesforce: 'Salesforce',
  sourceHarness: 'über harness',
  sourceOAuth: 'OAuth',
  levelOff: 'AUS',
  levelRead: 'LESEN',
  levelDraft: 'ENTWURF',
  levelWrite: 'SCHREIBEN/SENDEN',
  connecting: 'Verbinde mit',
  moreApps: 'Mehr Apps',
  connect: 'Verbinden',
  addApp: '+ App hinzufügen (OAuth…)',
  addAppId: 'App-id (a-z, 0-9, -)',
  addAppName: 'Anzeigename',
  addAppSubmit: 'Hinzufügen',
  summaryNow: 'Jetzt',
  summaryOff: 'aus',
  summaryRead: 'nur lesen',
  summaryDraft: 'Entwürfe — du genehmigst das Senden',
  summaryWrite: 'voller Zugriff',
  summaryNotConnected: 'nicht verbunden',
  summaryConnecting: 'verbindet',
  levelSaved: 'Stufe aktualisiert.',
  addedApp: 'App hinzugefügt.',
  connectStarted: 'Verbindung gestartet.',
  appActionError: 'Die App-Änderung ist fehlgeschlagen (unbekannte App oder nicht verbunden).',
  appsEmpty: 'Noch ist keine App registriert.',
  consentBanner: 'auf Zustimmung wartend',
  consentBannerHint: 'In den Agentia-Einstellungen prüfen',
}

/** Russian. App names, the `OAuth` tag and the `Agentia` brand stay verbatim. */
export const ru: Record<AgentiaKey, string> = {
  nav: 'Agentia',
  menu: 'Шаринг Agentia',
  title: 'Шаринг Agentia',
  intro: 'Очередь согласия, аудит и политика для того, что другие приложения просят поделиться с вами.',
  pending: 'Ожидающие запросы',
  pendingEmpty: 'Ни один запрос не ждёт решения.',
  requestSource: 'Источник',
  requestTarget: 'Цель',
  requestRecipient: 'Получатель',
  requestPermission: 'Разрешение',
  requestRequestedAt: 'Запрошено',
  validate: 'Одобрить',
  refuse: 'Отказать',
  decided: 'Решение записано.',
  decideError: 'Не удалось записать решение.',
  log: 'Аудит шаринга',
  logEmpty: 'События шаринга ещё не записаны.',
  logTime: 'Время',
  logEvent: 'Событие',
  logDetail: 'Детали',
  policy: 'Политика',
  requireConsent: 'Требовать согласие',
  requireConsentHint: 'Держать каждый запрос на шаринг в очереди, пока он не решён здесь.',
  logAll: 'Логировать каждый запрос',
  logAllHint: 'Записывать строку share-requested, даже если политика разрешает запрос.',
  maxPermission: 'Максимальное разрешение',
  maxPermissionHint: 'Запросы выше этого ранга отклоняются движком политики.',
  permissionView: 'Только просмотр',
  permissionEdit: 'Редактирование',
  save: 'Сохранить политику',
  saved: 'Политика сохранена.',
  saveError: 'Не удалось сохранить политику.',
  refresh: 'Обновить',
  loadError: 'Не удалось загрузить данные agentia с шлюза.',
  accessTitle: 'Доступ Agentia',
  accessSubtitle: 'Общие навыки · ваша память · ваши уровни',
  accessPerPerson: 'По человеку: уровни сохраняются только в вашем профиле — корпоративные навыки остаются общими, ваша память и уровни никогда не утекают.',
  appGmail: 'Gmail',
  appDrive: 'Drive',
  appDocs: 'Docs',
  appSheets: 'Sheets',
  appSlides: 'Slides',
  appChat: 'Chat',
  appKeep: 'Keep',
  appAppsScript: 'Apps Script',
  appSalesforce: 'Salesforce',
  sourceHarness: 'через harness',
  sourceOAuth: 'OAuth',
  levelOff: 'ОФФ',
  levelRead: 'ЧТЕНИЕ',
  levelDraft: 'ЧЕРНОВИК',
  levelWrite: 'ЗАПИСЬ/ОТПРАВКА',
  connecting: 'Подключение к',
  moreApps: 'Больше приложений',
  connect: 'Подключить',
  addApp: '+ Добавить приложение (OAuth…)',
  addAppId: 'Id приложения (a-z, 0-9, -)',
  addAppName: 'Отображаемое имя',
  addAppSubmit: 'Добавить',
  summaryNow: 'Сейчас',
  summaryOff: 'выкл',
  summaryRead: 'только чтение',
  summaryDraft: 'черновики — вы одобряете отправку',
  summaryWrite: 'полный доступ',
  summaryNotConnected: 'не подключено',
  summaryConnecting: 'подключение',
  levelSaved: 'Уровень обновлён.',
  addedApp: 'Приложение добавлено.',
  connectStarted: 'Подключение запущено.',
  appActionError: 'Изменение приложения не удалось (неизвестное приложение или не подключено).',
  appsEmpty: 'Пока нет ни одного зарегистрированного приложения.',
  consentBanner: 'в ожидании согласия',
  consentBannerHint: 'Смотреть в настройках Agentia',
}

/** Portuguese. App names, the `OAuth` tag and the `Agentia` brand stay verbatim. */
export const pt: Record<AgentiaKey, string> = {
  nav: 'Agentia',
  menu: 'Partilha Agentia',
  title: 'Partilha Agentia',
  intro: 'Fila de consentimento, auditoria e política do que outras aplicações pedem para partilhar consigo.',
  pending: 'Pedidos pendentes',
  pendingEmpty: 'Nenhum pedido espera uma decisão.',
  requestSource: 'Origem',
  requestTarget: 'Alvo',
  requestRecipient: 'Destinatário',
  requestPermission: 'Permissão',
  requestRequestedAt: 'Pedido em',
  validate: 'Aprovar',
  refuse: 'Recusar',
  decided: 'Decisão registada.',
  decideError: 'Não foi possível registar a decisão.',
  log: 'Auditoria de partilha',
  logEmpty: 'Nenhum evento de partilha foi ainda registado.',
  logTime: 'Hora',
  logEvent: 'Evento',
  logDetail: 'Detalhe',
  policy: 'Política',
  requireConsent: 'Exigir consentimento',
  requireConsentHint: 'Manter cada pedido de partilha na fila até ser decidido aqui.',
  logAll: 'Registar cada pedido',
  logAllHint: 'Registar uma linha share-requested mesmo quando a política permite o pedido.',
  maxPermission: 'Permissão máxima',
  maxPermissionHint: 'Pedidos acima deste posto são recusados pelo motor de política.',
  permissionView: 'Só ver',
  permissionEdit: 'Editar',
  save: 'Guardar política',
  saved: 'Política guardada.',
  saveError: 'Não foi possível guardar a política.',
  refresh: 'Atualizar',
  loadError: 'Não foi possível carregar os dados agentia a partir da passarela.',
  accessTitle: 'Acesso Agentia',
  accessSubtitle: 'Competências partilhadas · a sua memória · os seus níveis',
  accessPerPerson: 'Por pessoa: os níveis são guardados apenas no seu perfil — as competências da empresa permanecem partilhadas, a sua memória e níveis nunca vazam.',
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
  levelRead: 'LER',
  levelDraft: 'RASCUNHO',
  levelWrite: 'ESCREVER/ENVIAR',
  connecting: 'A ligar a',
  moreApps: 'Mais apps',
  connect: 'Ligar',
  addApp: '+ Adicionar app (OAuth…)',
  addAppId: 'Id da app (a-z, 0-9, -)',
  addAppName: 'Nome de apresentação',
  addAppSubmit: 'Adicionar',
  summaryNow: 'Agora',
  summaryOff: 'off',
  summaryRead: 'só leitura',
  summaryDraft: 'rascunhos — você aprova os envios',
  summaryWrite: 'acesso total',
  summaryNotConnected: 'não ligado',
  summaryConnecting: 'a ligar',
  levelSaved: 'Nível atualizado.',
  addedApp: 'App adicionada.',
  connectStarted: 'Ligação iniciada.',
  appActionError: 'A alteração da app falhou (app desconhecida ou não ligada).',
  appsEmpty: 'Ainda não há nenhuma app registada.',
  consentBanner: 'em espera de consentimento',
  consentBannerHint: 'Ver nas configurações do Agentia',
}

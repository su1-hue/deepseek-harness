/**
 * delete-session namespace dictionaries. Chinese defines the keys; every
 * shipped language is checked against them by TypeScript. The generic `close`
 * and `cancel` labels fall through to the shared common namespace.
 */

export const zh = {
  'menu.deleteSession': '删除会话',
  'actions.delete': '删除会话',
  'delete.confirm.title': '停止并删除此会话？',
  'delete.confirm.desc': '“{title}”仍有正在进行的工作。删除会先停止这些工作，会话及其记录将被永久移除，无法恢复。',
  'delete.confirm.activity': '将被停止的工作',
  'delete.confirm.turn': '进行中的回合',
  'delete.confirm.subagents.one': '{n} 个运行中的子智能体：{names}',
  'delete.confirm.subagents.other': '{n} 个运行中的子智能体：{names}',
  'delete.confirm.jobs.one': '{n} 个后台任务：{names}',
  'delete.confirm.jobs.other': '{n} 个后台任务：{names}',
  'delete.confirm.schedules.one': '{n} 条定时提醒：{names}',
  'delete.confirm.schedules.other': '{n} 条定时提醒：{names}',
  'delete.confirm.other.one': '{n} 项其他工作（{kind}）',
  'delete.confirm.other.other': '{n} 项其他工作（{kind}）',
  'delete.confirm.listSeparator': '、',
  'delete.confirm.action': '停止并删除',
  'delete.confirm.pending': '正在停止并删除…',
  'delete.sharedWarning': '该会话已共享。删除后，所有被共享的人都将失去访问权限。',
  'delete.toast.success': '会话已删除',
  'delete.toast.failure': '删除失败',
} satisfies Record<string, string>

/** The delete-session namespace key union. */
export type DeleteSessionKey = keyof typeof zh

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** The delete-session surface's copy: the row actions and the stop-and-delete dialog. */
    deleteSession: DeleteSessionKey
  }
}

export const en = {
  'menu.deleteSession': 'Delete session',
  'actions.delete': 'Delete',
  'delete.confirm.title': 'Stop and delete this session?',
  'delete.confirm.desc': '“{title}” still has work in progress. Deleting stops it first, then permanently removes the session and its records. This cannot be undone.',
  'delete.confirm.activity': 'Work that will be stopped',
  'delete.confirm.turn': 'The turn in progress',
  'delete.confirm.subagents.one': '{n} running subagent: {names}',
  'delete.confirm.subagents.other': '{n} running subagents: {names}',
  'delete.confirm.jobs.one': '{n} background job: {names}',
  'delete.confirm.jobs.other': '{n} background jobs: {names}',
  'delete.confirm.schedules.one': '{n} scheduled reminder: {names}',
  'delete.confirm.schedules.other': '{n} scheduled reminders: {names}',
  'delete.confirm.other.one': '{n} other item of work ({kind})',
  'delete.confirm.other.other': '{n} other items of work ({kind})',
  'delete.confirm.listSeparator': ', ',
  'delete.confirm.action': 'Stop and delete',
  'delete.confirm.pending': 'Stopping and deleting…',
  'delete.sharedWarning': 'This session is shared. Deleting it removes access for everyone it is shared with.',
  'delete.toast.success': 'Session deleted',
  'delete.toast.failure': 'Delete failed',
} satisfies Record<DeleteSessionKey, string>

export const ja = {
  'menu.deleteSession': 'セッションを削除',
  'actions.delete': '削除',
  'delete.confirm.title': 'このセッションを停止して削除しますか？',
  'delete.confirm.desc': '「{title}」には進行中の作業があります。削除するとまず停止されます。セッションとその記録は完全に削除され、元に戻せません。',
  'delete.confirm.activity': '停止される作業',
  'delete.confirm.turn': '進行中のターン',
  'delete.confirm.subagents.one': '{n} 個のサブエージェントが実行中：{names}',
  'delete.confirm.subagents.other': '{n} 個のサブエージェントが実行中：{names}',
  'delete.confirm.jobs.one': '{n} 個のバックグラウンドジョブ：{names}',
  'delete.confirm.jobs.other': '{n} 個のバックグラウンドジョブ：{names}',
  'delete.confirm.schedules.one': '{n} 個のスケジュールリマインダー：{names}',
  'delete.confirm.schedules.other': '{n} 個のスケジュールリマインダー：{names}',
  'delete.confirm.other.one': '{n} 件のその他の作業（{kind}）',
  'delete.confirm.other.other': '{n} 件のその他の作業（{kind}）',
  'delete.confirm.listSeparator': '、',
  'delete.confirm.action': '停止して削除',
  'delete.confirm.pending': '停止して削除中…',
  'delete.sharedWarning': 'このセッションは共有されています。削除すると、共有先のすべての人のアクセスがなくなります。',
  'delete.toast.success': 'セッションを削除しました',
  'delete.toast.failure': '削除に失敗しました',
} satisfies Record<DeleteSessionKey, string>

export const es = {
  'menu.deleteSession': 'Eliminar sesión',
  'actions.delete': 'Eliminar',
  'delete.confirm.title': '¿Detener y eliminar esta sesión?',
  'delete.confirm.desc': '“{title}” todavía tiene trabajo en curso. Al eliminarlo se detiene primero y se elimina permanentemente la sesión y sus registros. Esta acción no se puede deshacer.',
  'delete.confirm.activity': 'Trabajo que se detendrá',
  'delete.confirm.turn': 'El turno en curso',
  'delete.confirm.subagents.one': '{n} subagente en ejecución: {names}',
  'delete.confirm.subagents.other': '{n} subagentes en ejecución: {names}',
  'delete.confirm.jobs.one': '{n} trabajo en segundo plano: {names}',
  'delete.confirm.jobs.other': '{n} trabajos en segundo plano: {names}',
  'delete.confirm.schedules.one': '{n} recordatorio programado: {names}',
  'delete.confirm.schedules.other': '{n} recordatorios programados: {names}',
  'delete.confirm.other.one': '{n} otro elemento de trabajo ({kind})',
  'delete.confirm.other.other': '{n} otros elementos de trabajo ({kind})',
  'delete.confirm.listSeparator': ', ',
  'delete.confirm.action': 'Detener y eliminar',
  'delete.confirm.pending': 'Deteniendo y eliminando…',
  'delete.sharedWarning': 'Esta sesión está compartida. Al eliminarla se quita el acceso a todas las personas con quienes está compartida.',
  'delete.toast.success': 'Sesión eliminada',
  'delete.toast.failure': 'Error al eliminar',
} satisfies Record<DeleteSessionKey, string>

export const fr = {
  'menu.deleteSession': 'Supprimer la session',
  'actions.delete': 'Supprimer',
  'delete.confirm.title': 'Arrêter et supprimer cette session ?',
  'delete.confirm.desc': '« {title} » a encore du travail en cours. La suppression l\'arrête d\'abord, puis supprime définitivement la session et ses enregistrements. Cette action est irréversible.',
  'delete.confirm.activity': 'Travail qui sera arrêté',
  'delete.confirm.turn': 'Le tour en cours',
  'delete.confirm.subagents.one': '{n} sous-agent en cours : {names}',
  'delete.confirm.subagents.other': '{n} sous-agents en cours : {names}',
  'delete.confirm.jobs.one': '{n} tâche en arrière-plan : {names}',
  'delete.confirm.jobs.other': '{n} tâches en arrière-plan : {names}',
  'delete.confirm.schedules.one': '{n} rappel programmé : {names}',
  'delete.confirm.schedules.other': '{n} rappels programmés : {names}',
  'delete.confirm.other.one': '{n} autre élément de travail ({kind})',
  'delete.confirm.other.other': '{n} autres éléments de travail ({kind})',
  'delete.confirm.listSeparator': ', ',
  'delete.confirm.action': 'Arrêter et supprimer',
  'delete.confirm.pending': 'Arrêt et suppression en cours…',
  'delete.sharedWarning': 'Cette session est partagée. La supprimer retire l\'accès à toutes les personnes avec qui elle est partagée.',
  'delete.toast.success': 'Session supprimée',
  'delete.toast.failure': 'Échec de la suppression',
} satisfies Record<DeleteSessionKey, string>

export const de = {
  'menu.deleteSession': 'Sitzung löschen',
  'actions.delete': 'Löschen',
  'delete.confirm.title': 'Diese Sitzung stoppen und löschen?',
  'delete.confirm.desc': '„{title}“ hat noch laufende Arbeit. Beim Löschen wird sie zuerst gestoppt, dann werden die Sitzung und ihre Aufzeichnungen dauerhaft entfernt. Dies kann nicht rückgängig gemacht werden.',
  'delete.confirm.activity': 'Arbeit, die gestoppt wird',
  'delete.confirm.turn': 'Der laufende Zug',
  'delete.confirm.subagents.one': '{n} laufender Subagent: {names}',
  'delete.confirm.subagents.other': '{n} laufende Subagenten: {names}',
  'delete.confirm.jobs.one': '{n} Hintergrundjob: {names}',
  'delete.confirm.jobs.other': '{n} Hintergrundjobs: {names}',
  'delete.confirm.schedules.one': '{n} geplanter Reminder: {names}',
  'delete.confirm.schedules.other': '{n} geplante Reminder: {names}',
  'delete.confirm.other.one': '{n} weiterer Arbeitseintrag ({kind})',
  'delete.confirm.other.other': '{n} weitere Arbeitseinträge ({kind})',
  'delete.confirm.listSeparator': ', ',
  'delete.confirm.action': 'Stoppen und löschen',
  'delete.confirm.pending': 'Wird gestoppt und gelöscht…',
  'delete.sharedWarning': 'Diese Sitzung ist geteilt. Beim Löschen wird allen Personen, mit denen sie geteilt ist, der Zugriff entzogen.',
  'delete.toast.success': 'Sitzung gelöscht',
  'delete.toast.failure': 'Löschen fehlgeschlagen',
} satisfies Record<DeleteSessionKey, string>

export const ru = {
  'menu.deleteSession': 'Удалить сессию',
  'actions.delete': 'Удалить',
  'delete.confirm.title': 'Остановить и удалить эту сессию?',
  'delete.confirm.desc': 'В «{title}» ещё есть работа в процессе. При удалении она сначала остановится, затем сессия и её записи будут безвозвратно удалены. Это действие нельзя отменить.',
  'delete.confirm.activity': 'Работа, которая будет остановлена',
  'delete.confirm.turn': 'Текущий ход',
  'delete.confirm.subagents.one': '{n} выполняющийся субагент: {names}',
  'delete.confirm.subagents.other': '{n} выполняющихся субагента: {names}',
  'delete.confirm.jobs.one': '{n} фоновая задача: {names}',
  'delete.confirm.jobs.other': '{n} фоновых задач: {names}',
  'delete.confirm.schedules.one': '{n} запланированное напоминание: {names}',
  'delete.confirm.schedules.other': '{n} запланированных напоминания: {names}',
  'delete.confirm.other.one': '{n} другой элемент работы ({kind})',
  'delete.confirm.other.other': '{n} других элемента работы ({kind})',
  'delete.confirm.listSeparator': ', ',
  'delete.confirm.action': 'Остановить и удалить',
  'delete.confirm.pending': 'Остановка и удаление…',
  'delete.sharedWarning': 'Эта сессия общая. При удалении у всех, кому она передана, будет отозван доступ.',
  'delete.toast.success': 'Сессия удалена',
  'delete.toast.failure': 'Не удалось удалить',
} satisfies Record<DeleteSessionKey, string>

export const pt = {
  'menu.deleteSession': 'Excluir sessão',
  'actions.delete': 'Excluir',
  'delete.confirm.title': 'Parar e excluir esta sessão?',
  'delete.confirm.desc': '“{title}” ainda tem trabalho em andamento. Ao excluir, ele é interrompido primeiro e a sessão e seus registros são removidos permanentemente. Essa ação não pode ser desfeita.',
  'delete.confirm.activity': 'Trabalho que será interrompido',
  'delete.confirm.turn': 'A rodada em andamento',
  'delete.confirm.subagents.one': '{n} subagente em execução: {names}',
  'delete.confirm.subagents.other': '{n} subagentes em execução: {names}',
  'delete.confirm.jobs.one': '{n} tarefa em segundo plano: {names}',
  'delete.confirm.jobs.other': '{n} tarefas em segundo plano: {names}',
  'delete.confirm.schedules.one': '{n} lembrete agendado: {names}',
  'delete.confirm.schedules.other': '{n} lembretes agendados: {names}',
  'delete.confirm.other.one': '{n} outro item de trabalho ({kind})',
  'delete.confirm.other.other': '{n} outros itens de trabalho ({kind})',
  'delete.confirm.listSeparator': ', ',
  'delete.confirm.action': 'Parar e excluir',
  'delete.confirm.pending': 'Interrompendo e excluindo…',
  'delete.sharedWarning': 'Esta sessão está compartilhada. Ao excluí-la, o acesso é removido para todas as pessoas com quem ela é compartilhada.',
  'delete.toast.success': 'Sessão excluída',
  'delete.toast.failure': 'Falha ao excluir',
} satisfies Record<DeleteSessionKey, string>

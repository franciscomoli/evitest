export const version = '017-jira-completion-status'

export async function prepare(db) {
  await db.query(`ALTER TABLE qa_case_jira_sync
    ADD COLUMN jira_status VARCHAR(40) NULL`)
}

export const version = '013-jira-case-sync'

export async function prepare(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS qa_case_jira_sync (
    case_id CHAR(36) PRIMARY KEY,
    status ENUM('sending','failed','sent') NOT NULL DEFAULT 'sending',
    issue_id VARCHAR(40) NULL,
    issue_key VARCHAR(40) NULL,
    url VARCHAR(2048) NULL,
    error_message VARCHAR(500) NULL,
    created DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    FOREIGN KEY (case_id) REFERENCES qa_functional_cases(id) ON DELETE CASCADE
  )`)
}

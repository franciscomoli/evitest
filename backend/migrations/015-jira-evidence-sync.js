export const version = '015-jira-evidence-sync'

export async function prepare(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS qa_case_jira_evidence_sync (
    case_id CHAR(36) NOT NULL,
    evidence_id CHAR(36) NOT NULL,
    created DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (case_id,evidence_id),
    INDEX (evidence_id),
    FOREIGN KEY (case_id) REFERENCES qa_functional_cases(id) ON DELETE CASCADE,
    FOREIGN KEY (evidence_id) REFERENCES qa_evidence(id) ON DELETE CASCADE
  )`)
}

export async function backfill(db) {
  await db.query(`INSERT IGNORE INTO qa_case_jira_evidence_sync (case_id,evidence_id)
    SELECT s.case_id,e.id FROM qa_case_jira_sync s
    JOIN qa_executions x ON x.matrix_case_id=s.case_id
    JOIN qa_evidence e ON e.execution_id=x.id
    WHERE s.status='sent'`)
}

export const version = '007-evidence-attachments'

export async function prepare(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS qa_evidence_attachments (
    evidence_id CHAR(36) PRIMARY KEY,
    file_name VARCHAR(255) NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    content LONGBLOB NOT NULL,
    created DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    FOREIGN KEY (evidence_id) REFERENCES qa_evidence(id) ON DELETE CASCADE
  )`)
}

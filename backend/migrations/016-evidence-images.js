export const version = '016-evidence-images'

export async function prepare(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS qa_evidence_images (
    id CHAR(36) PRIMARY KEY,
    evidence_id CHAR(36) NOT NULL,
    position TINYINT UNSIGNED NOT NULL,
    original LONGBLOB NOT NULL,
    adjusted LONGBLOB NOT NULL,
    mime VARCHAR(25) NOT NULL,
    masks LONGBLOB NOT NULL,
    created DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    UNIQUE (evidence_id,position),
    INDEX (evidence_id,created),
    FOREIGN KEY (evidence_id) REFERENCES qa_evidence(id) ON DELETE CASCADE
  )`)
}

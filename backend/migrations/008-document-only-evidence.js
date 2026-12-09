export const version = '008-document-only-evidence'

export async function prepare(db) {
  await db.query(`ALTER TABLE qa_evidence
    MODIFY original LONGBLOB NULL,
    MODIFY adjusted LONGBLOB NULL,
    MODIFY mime VARCHAR(25) NULL`)
}

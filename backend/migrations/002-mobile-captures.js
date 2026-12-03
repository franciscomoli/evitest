export const version = '002-mobile-captures'

export async function prepare(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS qa_mobile_captures (
    user_id CHAR(36) NOT NULL,
    capture_id CHAR(36) NOT NULL,
    fingerprint CHAR(64) NOT NULL,
    evidence_ids JSON NULL,
    created DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (user_id, capture_id),
    FOREIGN KEY (user_id) REFERENCES qa_users(id)
  )`)
}

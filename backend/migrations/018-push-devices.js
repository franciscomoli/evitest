export const version = '018-push-devices'

export async function prepare(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS qa_push_devices (
    token_hash CHAR(64) PRIMARY KEY,
    user_id CHAR(36) NOT NULL,
    environment ENUM('development','production') NOT NULL,
    token LONGBLOB NOT NULL,
    updated DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    INDEX (user_id),
    FOREIGN KEY (user_id) REFERENCES qa_users(id) ON DELETE CASCADE
  )`)
}

export const version = '019-allure-runs'

export async function prepare(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS qa_allure_runs (
    id CHAR(36) PRIMARY KEY,
    lab_id CHAR(36) NOT NULL,
    owner CHAR(36) NOT NULL,
    report_name VARCHAR(120) NOT NULL,
    started_ms BIGINT UNSIGNED NOT NULL DEFAULT 0,
    duration_ms BIGINT UNSIGNED NOT NULL DEFAULT 0,
    total INT UNSIGNED NOT NULL DEFAULT 0,
    passed INT UNSIGNED NOT NULL DEFAULT 0,
    failed INT UNSIGNED NOT NULL DEFAULT 0,
    broken INT UNSIGNED NOT NULL DEFAULT 0,
    skipped INT UNSIGNED NOT NULL DEFAULT 0,
    unknown INT UNSIGNED NOT NULL DEFAULT 0,
    archive_bytes BIGINT UNSIGNED NOT NULL DEFAULT 0,
    created DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX (lab_id, created),
    FOREIGN KEY (lab_id) REFERENCES qa_functional_labs(id) ON DELETE CASCADE,
    FOREIGN KEY (owner) REFERENCES qa_users(id)
  )`)
  await db.query(`CREATE TABLE IF NOT EXISTS qa_allure_results (
    id CHAR(36) PRIMARY KEY,
    run_id CHAR(36) NOT NULL,
    uid VARCHAR(120) NOT NULL,
    result LONGBLOB NOT NULL,
    UNIQUE KEY (run_id, uid),
    FOREIGN KEY (run_id) REFERENCES qa_allure_runs(id) ON DELETE CASCADE
  )`)
  await db.query(`CREATE TABLE IF NOT EXISTS qa_allure_attachments (
    id CHAR(36) PRIMARY KEY,
    run_id CHAR(36) NOT NULL,
    source VARCHAR(512) NOT NULL,
    file_name VARCHAR(200) NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    content LONGBLOB NOT NULL,
    UNIQUE KEY (run_id, source),
    FOREIGN KEY (run_id) REFERENCES qa_allure_runs(id) ON DELETE CASCADE
  )`)
}

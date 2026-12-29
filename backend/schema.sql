CREATE TABLE IF NOT EXISTS qa_users (
  id CHAR(36) PRIMARY KEY, email VARCHAR(254) NOT NULL UNIQUE,
  password VARCHAR(200) NOT NULL, role ENUM('admin','editor','viewer') NOT NULL,
  language ENUM('es','en','ja') NOT NULL DEFAULT 'es',
  enabled BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE TABLE IF NOT EXISTS qa_sessions (
  token CHAR(64) PRIMARY KEY, user_id CHAR(36) NOT NULL, expires DATETIME NOT NULL,
  INDEX (expires), FOREIGN KEY (user_id) REFERENCES qa_users(id)
);
CREATE TABLE IF NOT EXISTS qa_evidence (
  id CHAR(36) PRIMARY KEY, owner CHAR(36) NOT NULL, payload MEDIUMBLOB NOT NULL,
  original LONGBLOB NOT NULL, adjusted LONGBLOB NOT NULL, mime VARCHAR(25) NOT NULL,
  project VARCHAR(120) NOT NULL, cycle VARCHAR(120) NOT NULL,
  case_id VARCHAR(120) NOT NULL, variant VARCHAR(120) NOT NULL,
  execution_code VARCHAR(120) NOT NULL,
  document_type VARCHAR(40) NOT NULL, result VARCHAR(40) NOT NULL,
  status VARCHAR(40) NOT NULL, document_date DATE NULL,
  created DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3), revision INT NOT NULL DEFAULT 1,
  INDEX (project, cycle, case_id, variant, execution_code), INDEX (document_date), INDEX (created),
  INDEX idx_qa_evidence_project_created (project, created),
  FOREIGN KEY (owner) REFERENCES qa_users(id)
);
CREATE TABLE IF NOT EXISTS qa_reports (
  id CHAR(36) PRIMARY KEY, owner CHAR(36) NOT NULL, name VARCHAR(120) NOT NULL,
  format VARCHAR(8) NOT NULL, group_by VARCHAR(12) NOT NULL, items INT NOT NULL,
  content LONGBLOB NOT NULL, created DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
  INDEX (created), FOREIGN KEY (owner) REFERENCES qa_users(id)
);
CREATE TABLE IF NOT EXISTS qa_notifications (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id CHAR(36) NOT NULL, message VARCHAR(200) NOT NULL,
  seen BOOLEAN NOT NULL DEFAULT FALSE, created DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
  INDEX (user_id, seen, id), FOREIGN KEY (user_id) REFERENCES qa_users(id)
);
CREATE TABLE IF NOT EXISTS qa_push_devices (
  token_hash CHAR(64) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  environment ENUM('development','production') NOT NULL,
  token LONGBLOB NOT NULL,
  updated DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  INDEX (user_id),
  FOREIGN KEY (user_id) REFERENCES qa_users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS qa_audit (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id CHAR(36) NULL, action VARCHAR(50) NOT NULL,
  entity CHAR(36) NULL, source VARCHAR(12) NOT NULL DEFAULT 'unknown', created DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3)
);

CREATE TABLE IF NOT EXISTS qa_ocr_templates (
  id CHAR(36) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  document_type VARCHAR(40) NOT NULL,
  regions JSON NOT NULL,
  active BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS qa_ocr_template_images (
  template_id CHAR(36) PRIMARY KEY,
  image LONGBLOB NOT NULL,
  mime VARCHAR(25) NOT NULL,
  adjustments JSON NOT NULL,
  FOREIGN KEY (template_id) REFERENCES qa_ocr_templates(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS qa_functional_labs (
  id CHAR(36) PRIMARY KEY,
  project VARCHAR(120) NOT NULL,
  cycle VARCHAR(120) NOT NULL,
  allure_url VARCHAR(2048) NOT NULL DEFAULT '',
  created DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE (project, cycle)
);

CREATE TABLE IF NOT EXISTS qa_allure_runs (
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
);
CREATE TABLE IF NOT EXISTS qa_allure_results (
  id CHAR(36) PRIMARY KEY,
  run_id CHAR(36) NOT NULL,
  uid VARCHAR(120) NOT NULL,
  result LONGBLOB NOT NULL,
  UNIQUE KEY (run_id, uid),
  FOREIGN KEY (run_id) REFERENCES qa_allure_runs(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS qa_allure_attachments (
  id CHAR(36) PRIMARY KEY,
  run_id CHAR(36) NOT NULL,
  source VARCHAR(512) NOT NULL,
  file_name VARCHAR(200) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  content LONGBLOB NOT NULL,
  UNIQUE KEY (run_id, source),
  FOREIGN KEY (run_id) REFERENCES qa_allure_runs(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS qa_functional_cases (
  id CHAR(36) PRIMARY KEY,
  lab_id CHAR(36) NOT NULL,
  case_id VARCHAR(120) NOT NULL,
  variant VARCHAR(120) NOT NULL DEFAULT '',
  name VARCHAR(120) NOT NULL,
  steps TEXT NOT NULL,
  expected TEXT NOT NULL,
  business_function VARCHAR(160) NOT NULL DEFAULT '',
  email_template VARCHAR(160) NOT NULL DEFAULT '',
  channel VARCHAR(120) NOT NULL DEFAULT '',
  UNIQUE (lab_id, case_id, variant),
  FOREIGN KEY (lab_id) REFERENCES qa_functional_labs(id)
);

CREATE TABLE IF NOT EXISTS qa_functional_lab_jira (
  lab_id CHAR(36) PRIMARY KEY,
  url VARCHAR(2048) NOT NULL,
  FOREIGN KEY (lab_id) REFERENCES qa_functional_labs(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS qa_functional_case_jira (
  case_id CHAR(36) PRIMARY KEY,
  url VARCHAR(2048) NOT NULL,
  FOREIGN KEY (case_id) REFERENCES qa_functional_cases(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS qa_test_records (
  id CHAR(36) PRIMARY KEY,
  owner CHAR(36) NOT NULL,
  section VARCHAR(20) NOT NULL,
  project VARCHAR(120) NOT NULL,
  name VARCHAR(120) NOT NULL,
  category VARCHAR(60) NOT NULL,
  result VARCHAR(40) NOT NULL,
  report MEDIUMBLOB NULL,
  created DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX (section, created),
  FOREIGN KEY (owner) REFERENCES qa_users(id)
);

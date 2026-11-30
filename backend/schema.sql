CREATE TABLE IF NOT EXISTS qa_users (
  id CHAR(36) PRIMARY KEY, email VARCHAR(254) NOT NULL UNIQUE,
  password VARCHAR(200) NOT NULL, role ENUM('admin','editor','viewer') NOT NULL,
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
CREATE TABLE IF NOT EXISTS qa_audit (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id CHAR(36) NULL, action VARCHAR(50) NOT NULL,
  entity CHAR(36) NULL, created DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3)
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

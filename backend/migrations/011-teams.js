export const version = '011-teams'

export async function prepare(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS qa_teams (
    id CHAR(36) PRIMARY KEY,
    name VARCHAR(120) NOT NULL UNIQUE,
    created DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
  )`)
  await db.query(`CREATE TABLE IF NOT EXISTS qa_user_teams (
    user_id CHAR(36) NOT NULL,
    team_id CHAR(36) NOT NULL,
    PRIMARY KEY (user_id,team_id),
    INDEX (team_id,user_id),
    FOREIGN KEY (user_id) REFERENCES qa_users(id) ON DELETE CASCADE,
    FOREIGN KEY (team_id) REFERENCES qa_teams(id) ON DELETE CASCADE
  )`)
  await db.query(`CREATE TABLE IF NOT EXISTS qa_report_projects (
    report_id CHAR(36) NOT NULL,
    project_id CHAR(36) NOT NULL,
    PRIMARY KEY (report_id,project_id),
    INDEX (project_id,report_id),
    FOREIGN KEY (report_id) REFERENCES qa_reports(id) ON DELETE CASCADE,
    FOREIGN KEY (project_id) REFERENCES qa_projects(id) ON DELETE CASCADE
  )`)
  const [[column]] = await db.execute(`SELECT IS_NULLABLE AS nullable FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='qa_projects' AND COLUMN_NAME='team_id'`)
  if (!column) await db.query('ALTER TABLE qa_projects ADD COLUMN team_id CHAR(36) NULL, ADD INDEX (team_id)')
  await db.query(`INSERT INTO qa_teams (id,name) VALUES (UUID(),'Fidelidad'),(UUID(),'Ecommerce')
    ON DUPLICATE KEY UPDATE name=VALUES(name)`)
  const [[fidelidad]] = await db.execute("SELECT id FROM qa_teams WHERE name='Fidelidad'")
  const [[ecommerce]] = await db.execute("SELECT id FROM qa_teams WHERE name='Ecommerce'")
  await db.execute(`UPDATE qa_projects SET team_id=CASE WHEN LOWER(name)='p-app_ios' THEN ? ELSE ? END
    WHERE team_id IS NULL`, [ecommerce.id, fidelidad.id])
  await db.execute(`INSERT IGNORE INTO qa_user_teams (user_id,team_id)
    SELECT id,? FROM qa_users WHERE role<>'admin'`, [fidelidad.id])
  if (!column || column.nullable === 'YES') await db.query('ALTER TABLE qa_projects MODIFY COLUMN team_id CHAR(36) NOT NULL')
  const [[foreignKey]] = await db.execute(`SELECT 1 FROM information_schema.KEY_COLUMN_USAGE
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='qa_projects' AND COLUMN_NAME='team_id'
      AND REFERENCED_TABLE_NAME='qa_teams'`)
  if (!foreignKey) await db.query(`ALTER TABLE qa_projects ADD CONSTRAINT fk_qa_projects_team
    FOREIGN KEY (team_id) REFERENCES qa_teams(id)`)
}

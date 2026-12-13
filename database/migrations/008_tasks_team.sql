-- 008: Team tasks, task comments and staff status updates (where each person is and what they are doing),
-- plus a profile photo for staff. Safe to re-run.
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS tasks (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  title VARCHAR(255) NOT NULL,
  details TEXT NULL,
  assigned_to INT UNSIGNED NULL,
  created_by INT UNSIGNED NULL,
  priority ENUM('low','normal','high','urgent') NOT NULL DEFAULT 'normal',
  status ENUM('todo','in_progress','done','cancelled') NOT NULL DEFAULT 'todo',
  due_date DATE NULL,
  link_type ENUM('booking','enquiry') NULL COMMENT 'Optional: the booking or enquiry this task is about',
  link_id INT UNSIGNED NULL,
  started_at DATETIME NULL,
  completed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_tasks_assignee (assigned_to, status, due_date),
  KEY idx_tasks_link (link_type, link_id),
  CONSTRAINT fk_tasks_assignee FOREIGN KEY (assigned_to) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_tasks_creator FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS task_comments (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  task_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NULL,
  body TEXT NOT NULL,
  kind ENUM('comment','status','assign') NOT NULL DEFAULT 'comment',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_task_comments (task_id, id),
  CONSTRAINT fk_task_comments_task FOREIGN KEY (task_id) REFERENCES tasks (id) ON DELETE CASCADE,
  CONSTRAINT fk_task_comments_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS staff_status (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NOT NULL,
  presence ENUM('office','field','meeting','on_tour','remote','leave','off') NOT NULL DEFAULT 'office',
  location VARCHAR(160) NULL,
  note VARCHAR(500) NULL COMMENT 'What I am working on',
  task_id INT UNSIGNED NULL,
  lat DECIMAL(9,6) NULL COMMENT 'Only when the staff member chose to share GPS',
  lng DECIMAL(9,6) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_staff_status_user (user_id, id),
  CONSTRAINT fk_staff_status_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_staff_status_task FOREIGN KEY (task_id) REFERENCES tasks (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'avatar');
SET @s := IF(@c = 0, 'ALTER TABLE users ADD COLUMN avatar VARCHAR(500) NULL AFTER job_title', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Trip plan the office writes for the guest (pickup point and time, ship/hotel, guide contact).
-- Printed on the "Full trip details" page of the invoice and in the downloadable PDF.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'trip_plan');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN trip_plan TEXT NULL AFTER internal_note', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

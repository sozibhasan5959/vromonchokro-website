-- 016: Website AI assistant: providers with automatic failover, staff-written knowledge, chat log. Safe to re-run.
SET NAMES utf8mb4;

-- Any OpenAI-compatible chat API (Gemini, Groq, OpenRouter, Mistral, Cerebras, OpenAI...). Tried in priority order;
-- one that hits its limit or fails is rested for a while and the next one answers.
CREATE TABLE IF NOT EXISTS ai_providers (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  label VARCHAR(80) NOT NULL,
  base_url VARCHAR(300) NOT NULL COMMENT 'e.g. https://api.groq.com/openai/v1',
  model VARCHAR(160) NOT NULL,
  key_enc TEXT NULL COMMENT 'API key, encrypted (secret-box)',
  priority INT NOT NULL DEFAULT 10,
  daily_limit INT UNSIGNED NULL COMMENT 'Requests per day we allow ourselves; empty = no own limit',
  is_enabled TINYINT(1) NOT NULL DEFAULT 1,
  used_day DATE NULL,
  used_today INT UNSIGNED NOT NULL DEFAULT 0,
  ok_count INT UNSIGNED NOT NULL DEFAULT 0,
  fail_count INT UNSIGNED NOT NULL DEFAULT 0,
  cooldown_until DATETIME NULL,
  last_error VARCHAR(500) NULL,
  last_error_at DATETIME NULL,
  last_ok_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ai_providers_order (is_enabled, priority, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Facts and rules staff "train" the assistant with (policies, payment rules, pickup points...).
CREATE TABLE IF NOT EXISTS ai_knowledge (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  title VARCHAR(200) NOT NULL,
  content TEXT NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ai_chats (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  chat_key CHAR(32) NOT NULL,
  ip_hash CHAR(64) NULL,
  locale VARCHAR(5) NOT NULL DEFAULT 'bn',
  page VARCHAR(300) NULL,
  messages INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ai_chats_key (chat_key),
  KEY idx_ai_chats_updated (updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ai_messages (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  chat_id INT UNSIGNED NOT NULL,
  role ENUM('user','assistant') NOT NULL,
  content TEXT NOT NULL,
  provider VARCHAR(80) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ai_messages_chat (chat_id, id),
  CONSTRAINT fk_ai_messages_chat FOREIGN KEY (chat_id) REFERENCES ai_chats (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

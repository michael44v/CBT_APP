const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

let db = null;

/**
 * Initializes the local SQLite database, creating tables and indices synchronously.
 * @param {string} dbPath The absolute path to the sqlite file.
 */
function initDatabase(dbPath) {
  const dir = path.dirname(dbPath);

  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  db = new Database(dbPath);

  console.log('[SQLite] Database connected:', dbPath);

  // Enable foreign keys.
  db.pragma('foreign_keys = ON');

  createTables();
}

function run(sql, params = []) {
  if (!db) throw new Error('Database is not initialized.');
  const stmt = db.prepare(sql);
  const info = stmt.run(...params);

  return {
    lastID: info.lastInsertRowid,
    changes: info.changes
  };
}

function get(sql, params = []) {
  if (!db) throw new Error('Database is not initialized.');
  const stmt = db.prepare(sql);
  return stmt.get(...params);
}

function all(sql, params = []) {
  if (!db) throw new Error('Database is not initialized.');
  const stmt = db.prepare(sql);
  return stmt.all(...params);
}

function exec(sql) {
  if (!db) throw new Error('Database is not initialized.');
  db.exec(sql);
}

function transaction(fn) {
  if (!db) throw new Error('Database is not initialized.');
  return db.transaction(fn)();
}

function createTables() {
  try {
    exec(`
      CREATE TABLE IF NOT EXISTS activation (
        email TEXT NOT NULL,
        passcode TEXT NOT NULL PRIMARY KEY,
        user_name TEXT,
        profile_picture TEXT,
        exam_category TEXT DEFAULT 'ALL',
        allowed_subjects TEXT DEFAULT '',
        activated_at TEXT NOT NULL,
        expiry_date TEXT,
        is_active INTEGER DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS sync_state (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        last_version INTEGER DEFAULT 0,
        updated_at TEXT
      );

      INSERT OR IGNORE INTO sync_state (id, last_version, updated_at)
      VALUES (1, 0, CURRENT_TIMESTAMP);

      CREATE TABLE IF NOT EXISTS app_settings (
        setting_key TEXT PRIMARY KEY,
        setting_value TEXT
      );

      CREATE TABLE IF NOT EXISTS subjects (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        exam_type TEXT NOT NULL,
        description TEXT,
        sync_version INTEGER DEFAULT 1,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS topics (
        id INTEGER PRIMARY KEY,
        subject_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        content TEXT,
        sync_version INTEGER DEFAULT 1,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS questions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        exam_type TEXT NOT NULL,
        subject_id INTEGER NOT NULL,
        year INTEGER NOT NULL,
        topic_id INTEGER NOT NULL,
        difficulty TEXT DEFAULT 'medium',
        question_type TEXT NOT NULL DEFAULT 'normal',
        question_text TEXT NOT NULL,
        formula TEXT,
        external_link TEXT,
        image_url TEXT,
        option_a TEXT NOT NULL,
        option_b TEXT NOT NULL,
        option_c TEXT NOT NULL,
        option_d TEXT NOT NULL,
        correct_answer TEXT NOT NULL,
        topic_explanation TEXT,
        correct_explanation TEXT,
        wrong_explanations TEXT,
        sync_version INTEGER DEFAULT 1,
        FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
        FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS answers_session (
        session_id TEXT NOT NULL,
        question_id INTEGER NOT NULL,
        selected_answer TEXT NOT NULL,
        PRIMARY KEY (session_id, question_id)
      );

      CREATE TABLE IF NOT EXISTS results (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        exam_type TEXT NOT NULL,
        user_name TEXT NOT NULL,
        score INTEGER NOT NULL,
        total_questions INTEGER NOT NULL,
        percentage REAL NOT NULL,
        details TEXT,
        submitted_at TEXT NOT NULL,
        synced INTEGER DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS sync_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_type TEXT NOT NULL,
        status TEXT NOT NULL,
        message TEXT,
        timestamp TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS news (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        icon_name TEXT,
        thumbnail_url TEXT,
        published_at TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS news_read (
        user_name TEXT NOT NULL,
        news_id TEXT NOT NULL,
        read_at TEXT NOT NULL,
        PRIMARY KEY (user_name, news_id)
      );

      CREATE TABLE IF NOT EXISTS saved_logins (
        email TEXT NOT NULL,
        passcode TEXT NOT NULL PRIMARY KEY,
        user_name TEXT,
        profile_picture TEXT,
        exam_category TEXT DEFAULT 'ALL',
        allowed_subjects TEXT DEFAULT '',
        activated_at TEXT NOT NULL,
        expiry_date TEXT,
        last_used_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_questions_filter
        ON questions (exam_type, subject_id, year);

      CREATE INDEX IF NOT EXISTS idx_questions_topic
        ON questions (exam_type, subject_id, topic_id);

      CREATE INDEX IF NOT EXISTS idx_questions_sync_version
        ON questions (sync_version);

      CREATE INDEX IF NOT EXISTS idx_questions_dup_check
        ON questions (subject_id, question_text);

      CREATE INDEX IF NOT EXISTS idx_results_user_name_exam
        ON results (user_name, exam_type);

      CREATE INDEX IF NOT EXISTS idx_results_submitted_at
        ON results (submitted_at);

      CREATE INDEX IF NOT EXISTS idx_results_synced
        ON results (synced);

      CREATE INDEX IF NOT EXISTS idx_subjects_exam_type
        ON subjects (exam_type);

      CREATE INDEX IF NOT EXISTS idx_topics_subject_id
        ON topics (subject_id);

      CREATE INDEX IF NOT EXISTS idx_news_published_at
        ON news (published_at);

      CREATE INDEX IF NOT EXISTS idx_activation_email
        ON activation (email);
    `);

    // Ensure columns exist if table was created in an earlier version
    try {
      exec(`ALTER TABLE activation ADD COLUMN exam_category TEXT DEFAULT 'ALL'`);
    } catch (e) { /* Column already exists */ }

    try {
      exec(`ALTER TABLE activation ADD COLUMN allowed_subjects TEXT DEFAULT ''`);
    } catch (e) { /* Column already exists */ }

    try {
      exec(`ALTER TABLE news ADD COLUMN thumbnail_url TEXT`);
    } catch (e) { /* Column already exists */ }

    try {
      exec(`ALTER TABLE news ADD COLUMN published_at TEXT`);
    } catch (e) { /* Column already exists */ }

    try {
      exec(`ALTER TABLE questions ADD COLUMN sync_version INTEGER DEFAULT 1`);
    } catch (e) { /* Column already exists */ }

    try {
      exec(`ALTER TABLE questions ADD COLUMN formula TEXT`);
    } catch (e) { /* Column already exists */ }

    try {
      exec(`ALTER TABLE questions ADD COLUMN external_link TEXT`);
    } catch (e) { /* Column already exists */ }

    try {
      exec(`ALTER TABLE questions ADD COLUMN image_url TEXT`);
    } catch (e) { /* Column already exists */ }

    // Guarded so it is only added once; older rows fall back to 'normal'.
    const questionsInfo = all(`PRAGMA table_info(questions)`);
    if (!questionsInfo.some(col => col.name === 'question_type')) {
      exec(`ALTER TABLE questions ADD COLUMN question_type TEXT NOT NULL DEFAULT 'normal'`);
    }

    try {
      exec(`ALTER TABLE subjects ADD COLUMN sync_version INTEGER DEFAULT 1`);
    } catch (e) { /* Column already exists */ }

    try {
      exec(`ALTER TABLE subjects ADD COLUMN description TEXT`);
    } catch (e) { /* Column already exists */ }

    try {
      exec(`ALTER TABLE topics ADD COLUMN sync_version INTEGER DEFAULT 1`);
    } catch (e) { /* Column already exists */ }

    try {
      exec(`ALTER TABLE topics ADD COLUMN description TEXT`);
    } catch (e) { /* Column already exists */ }

    try {
      exec(`ALTER TABLE topics ADD COLUMN content TEXT`);
    } catch (e) { /* Column already exists */ }

    // Check if existing news table has INTEGER id column and migrate to TEXT if needed
    try {
      const newsInfo = all(`PRAGMA table_info(news)`);
      const idCol = newsInfo.find(col => col.name === 'id');
      if (idCol && idCol.type.toUpperCase() === 'INTEGER') {
        console.log('[SQLite] Migrating news and news_read tables to support String/UUID IDs...');
        exec(`
          CREATE TABLE news_new (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            content TEXT NOT NULL,
            icon_name TEXT,
            thumbnail_url TEXT,
            published_at TEXT,
            created_at TEXT NOT NULL
          );
          INSERT INTO news_new (id, title, content, icon_name, thumbnail_url, published_at, created_at)
          SELECT CAST(id AS TEXT), title, content, icon_name, thumbnail_url, published_at, created_at FROM news;
          DROP TABLE news;
          ALTER TABLE news_new RENAME TO news;

          CREATE TABLE news_read_new (
            user_name TEXT NOT NULL,
            news_id TEXT NOT NULL,
            read_at TEXT NOT NULL,
            PRIMARY KEY (user_name, news_id)
          );
          INSERT INTO news_read_new (user_name, news_id, read_at)
          SELECT user_name, CAST(news_id AS TEXT), read_at FROM news_read;
          DROP TABLE news_read;
          ALTER TABLE news_read_new RENAME TO news_read;

          CREATE INDEX IF NOT EXISTS idx_news_published_at ON news (published_at);
        `);
        console.log('[SQLite] News tables successfully migrated to TEXT IDs.');
      }
    } catch (e) {
      console.error('[SQLite] Error checking or migrating news table schema:', e);
    }

    console.log('[SQLite] Local database tables and indices verified.');
    console.log('[SQLite] Database initialization complete.');
  } catch (error) {
    console.error('[SQLite] Initialization failure:', error);
    throw error;
  }
}

function closeDatabase() {
  if (!db) {
    return;
  }

  db.close();
  db = null;
  console.log('[SQLite] Local database connection closed.');
}

function getDb() {
  if (!db) {
    throw new Error(
      'Database is not initialized. Please call initDatabase first.'
    );
  }

  return db;
}

module.exports = {
  initDatabase,
  getDb,
  closeDatabase,
  run,
  get,
  all,
  exec,
  transaction
};

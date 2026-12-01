<?php
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type, Authorization");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
header("Content-Type: application/json; charset=UTF-8");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

require_once '../db.php';

$db = getDbConnection();

$email = trim($_GET['email'] ?? $_POST['email'] ?? '');
$passcode = trim($_GET['passcode'] ?? $_POST['passcode'] ?? '');
$since_version = intval($_GET['since'] ?? $_POST['since'] ?? 0);

/*
 * Sample questions capability gate.
 * Only clients that advertise the capability may receive rows where
 * question_type = 'sample'. Every older build gets normal questions only.
 * A NULL question_type is always treated as 'normal'.
 */
$caps_raw = strtolower(trim((string)($_GET['caps'] ?? $_POST['caps'] ?? '')));
$client_caps = array_filter(array_map('trim', explode(',', $caps_raw)));
$client_supports_samples = in_array('sample_questions', $client_caps, true);

$has_question_type_column = false;
$col_res = $db->query("SELECT COUNT(*) AS col_count FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'questions' AND column_name = 'question_type'");
if ($col_res && $col_row = $col_res->fetch_assoc()) {
    $has_question_type_column = intval($col_row['col_count']) > 0;
}

// Filter applied to every question query for clients without the capability.
$normal_only_sql = ($has_question_type_column && !$client_supports_samples)
    ? " AND COALESCE(question_type, 'normal') = 'normal'"
    : "";

$passcode_info = null;
if (!empty($email) && !empty($passcode)) {
    $stmt = $db->prepare("SELECT * FROM passcodes WHERE passcode = ? AND email = ?");
    $stmt->bind_param("ss", $passcode, $email);
    $stmt->execute();
    $res = $stmt->get_result();
    $p_row = $res->fetch_assoc();
    if ($p_row) {
        $passcode_info = [
            "exam_category" => $p_row['exam_category'] ?? 'ALL',
            "allowed_subjects" => $p_row['allowed_subjects'] ?? '',
            "expires_at" => $p_row['expires_at'],
            "status" => $p_row['status']
        ];
    }
}

// Get current central server sync version from sync_sequence
$seq_res = $db->query("SELECT current_version FROM sync_sequence WHERE id = 1");
$current_server_version = 1;
if ($seq_res && $seq_row = $seq_res->fetch_assoc()) {
    $current_server_version = intval($seq_row['current_version']);
}

// Pull delta subjects
$subjects = [];
if ($since_version <= 0) {
    $subjects_res = $db->query("SELECT * FROM subjects");
    $subjects = $subjects_res ? $subjects_res->fetch_all(MYSQLI_ASSOC) : [];
} else {
    $stmtSub = $db->prepare("SELECT * FROM subjects WHERE sync_version > ?");
    $stmtSub->bind_param("i", $since_version);
    $stmtSub->execute();
    $resSub = $stmtSub->get_result();
    $subjects = $resSub ? $resSub->fetch_all(MYSQLI_ASSOC) : [];
}

// Pull delta topics
$topics = [];
if ($since_version <= 0) {
    $topics_res = $db->query("SELECT * FROM topics");
    $topics = $topics_res ? $topics_res->fetch_all(MYSQLI_ASSOC) : [];
} else {
    $stmtTop = $db->prepare("SELECT * FROM topics WHERE sync_version > ?");
    $stmtTop->bind_param("i", $since_version);
    $stmtTop->execute();
    $resTop = $stmtTop->get_result();
    $topics = $resTop ? $resTop->fetch_all(MYSQLI_ASSOC) : [];
}

// Pull delta questions
$questions = [];
if ($since_version <= 0) {
    $questions_res = $db->query("SELECT * FROM questions WHERE 1 = 1" . $normal_only_sql);
    $questions = $questions_res ? $questions_res->fetch_all(MYSQLI_ASSOC) : [];
} else {
    $stmtQ = $db->prepare("SELECT * FROM questions WHERE sync_version > ?" . $normal_only_sql);
    $stmtQ->bind_param("i", $since_version);
    $stmtQ->execute();
    $resQ = $stmtQ->get_result();
    $questions = $resQ ? $resQ->fetch_all(MYSQLI_ASSOC) : [];
}

// Pull deleted question IDs since $since_version
$deleted_question_ids = [];
if ($since_version > 0) {
    $stmtDel = $db->prepare("SELECT DISTINCT question_id FROM deleted_questions WHERE sync_version > ?");
    $stmtDel->bind_param("i", $since_version);
    $stmtDel->execute();
    $resDel = $stmtDel->get_result();
    if ($resDel) {
        while ($rowDel = $resDel->fetch_assoc()) {
            $deleted_question_ids[] = intval($rowDel['question_id']);
        }
    }
} else {
    $resDel = $db->query("SELECT DISTINCT question_id FROM deleted_questions");
    if ($resDel) {
        while ($rowDel = $resDel->fetch_assoc()) {
            $deleted_question_ids[] = intval($rowDel['question_id']);
        }
    }
}

// External news endpoint URL
define('EXTERNAL_NEWS_ENDPOINT', 'https://studyapi.filloptech.com/api/blog?page=1&limit=10&category=WAEC');

// Pull news (from external endpoint if configured, or from local news table)
$news = [];
if (defined('EXTERNAL_NEWS_ENDPOINT') && !empty(EXTERNAL_NEWS_ENDPOINT)) {
    try {
        $ch = curl_init(EXTERNAL_NEWS_ENDPOINT);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_TIMEOUT, 5);
        $ext_data_raw = curl_exec($ch);
        curl_close($ch);
        if ($ext_data_raw) {
            $ext_data = json_decode($ext_data_raw, true);
            if (is_array($ext_data)) {
                $raw_blogs = $ext_data['data']['blogs'] ?? $ext_data['news'] ?? (isset($ext_data[0]) ? $ext_data : []);
                if (is_array($raw_blogs)) {
                    foreach ($raw_blogs as $b) {
                        $news[] = [
                            'id' => $b['id'] ?? null,
                            'title' => $b['title'] ?? '',
                            'content' => $b['preview'] ?? $b['content'] ?? '',
                            'icon_name' => 'newspaper',
                            'thumbnail_url' => $b['coverImage'] ?? $b['thumbnail_url'] ?? null,
                            'published_at' => $b['publishedAt'] ?? $b['published_at'] ?? date('Y-m-d H:i:s'),
                            'created_at' => $b['publishedAt'] ?? $b['published_at'] ?? $b['created_at'] ?? date('Y-m-d H:i:s'),
                            'url' => isset($b['slug']) ? 'https://filloptech.com/blog/' . $b['slug'] : ($b['url'] ?? ''),
                            'category' => $b['category'] ?? 'WAEC'
                        ];
                    }
                }
            }
        }
    } catch (Throwable $e) {
        error_log("Failed to fetch external news endpoint: " . $e->getMessage());
    }
}

if (empty($news)) {
    $news_res = $db->query("SELECT * FROM news ORDER BY created_at DESC");
    $news = $news_res ? $news_res->fetch_all(MYSQLI_ASSOC) : [];
}

$resInst = $db->query("SELECT setting_key, description, setting_value FROM pricing_settings WHERE setting_key IN ('exam_instructions', 'study_instructions')");
$instMap = [];
if ($resInst) {
    while ($r = $resInst->fetch_assoc()) {
        $val = !empty($r['description']) ? $r['description'] : (is_numeric($r['setting_value']) ? '' : $r['setting_value']);
        $instMap[$r['setting_key']] = $val;
    }
}

$settings = [
    "latest_version" => "1.0.0",
    "download_url" => "https://filloptech.com/downloads/cbt-guru-installer.exe",
    "question_bank_version" => $current_server_version,
    "exam_instructions" => $instMap['exam_instructions'] ?? "Read all questions carefully before choosing your answer.\nEnsure you manage your time effectively.\nClick Submit when you are finished.",
    "study_instructions" => $instMap['study_instructions'] ?? "Study mode allows you to practice at your own pace.\nDetailed explanations are available for every question.\nClick STUDY THIS QUESTION to reveal answers.",
    "notifications" => [
        [
            "id" => 1,
            "title" => "Welcome to Fillop CBT Guru!",
            "message" => "Prepare fully offline for your JAMB, WAEC, or NECO exams. All practice modes are active.",
            "created_at" => date('c')
        ]
    ]
];

$response = [
    "success" => true,
    "server_version" => $current_server_version,
    "is_full_sync" => ($since_version <= 0),
    "subjects" => $subjects,
    "topics" => $topics,
    "questions" => $questions,
    "deleted_question_ids" => $deleted_question_ids,
    "news" => $news,
    "settings" => $settings
];

if ($passcode_info !== null) {
    $response["passcode_info"] = $passcode_info;
}

echo json_encode($response);

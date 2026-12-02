<?php
// Compress responses (JSON shrinks ~80-90%)
if (!ini_get('zlib.output_compression')) {
    ob_start('ob_gzhandler');
}

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type, Authorization");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
header("Content-Type: application/json; charset=UTF-8");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

require_once '../db.php';

// Helper function to verify JWT Bearer Token for admin actions
function verifyAdminAuth() {
    $headers = getallheaders();
    $authHeader = $headers['Authorization'] ?? $headers['authorization'] ?? '';

    if (empty($authHeader) || !preg_match('/Bearer\s+(.*)$/i', $authHeader, $matches)) {
        return null;
    }

    $token = $matches[1];
    $parts = explode('.', $token);
    if (count($parts) !== 3) return null;

    $secret = getenv('JWT_SECRET') ?: 'fillop_jwt_admin_secret_key_2026';
    $validSignature = base64_encode(hash_hmac('sha256', "{$parts[0]}.{$parts[1]}", $secret, true));

    if (!hash_equals($validSignature, $parts[2])) {
        return null;
    }

    $payload = json_decode(base64_decode($parts[1]), true);
    if (!$payload || ($payload['exp'] ?? 0) < time()) {
        return null;
    }

    return $payload;
}

$db = getDbConnection();
$method = $_SERVER['REQUEST_METHOD'];

// Enforce auth check on POST actions
if ($method === 'POST') {
    $authPayload = verifyAdminAuth();
    // Allow login or check bearer token
    if (!$authPayload) {
        // Return error if unauthenticated
        http_response_code(401);
        echo json_encode(["success" => false, "message" => "Unauthorized: Admin authentication required."]);
        exit();
    }
}

// Helper function to bump sync_version in sync_sequence
function bumpSyncVersion($db) {
    $db->query("UPDATE sync_sequence SET current_version = current_version + 1 WHERE id = 1");
    $verRes = $db->query("SELECT current_version FROM sync_sequence WHERE id = 1");
    return ($verRes && $verRow = $verRes->fetch_assoc()) ? intval($verRow['current_version']) : 1;
}

if ($method === 'GET') {
    $exam_type = trim($_GET['exam_type'] ?? '');
    $subject_id = trim($_GET['subject_id'] ?? '');
    $topic_id = trim($_GET['topic_id'] ?? '');
    $search = trim($_GET['search'] ?? '');
    $question_type = strtolower(trim($_GET['question_type'] ?? ''));
    $action = trim($_GET['action'] ?? '');

    if ($action === 'list_subjects') {
        $sql = "SELECT s.*,
                    COALESCE(tc.c, 0) AS topic_count,
                    COALESCE(qc.c, 0) AS question_count
                FROM subjects s
                LEFT JOIN (SELECT subject_id, COUNT(*) c FROM topics GROUP BY subject_id) tc ON tc.subject_id = s.id
                LEFT JOIN (SELECT subject_id, COUNT(*) c FROM questions GROUP BY subject_id) qc ON qc.subject_id = s.id";
        if (!empty($exam_type)) {
            $stmt = $db->prepare($sql . " WHERE s.exam_type = ? ORDER BY s.name");
            $stmt->bind_param("s", $exam_type);
            $stmt->execute();
            $res = $stmt->get_result();
        } else {
            $res = $db->query($sql . " ORDER BY s.exam_type, s.name");
        }
        $subjects = $res ? $res->fetch_all(MYSQLI_ASSOC) : [];
        echo json_encode(["success" => true, "subjects" => $subjects]);
        exit();
    }

    if ($action === 'list_topics') {
        if (empty($subject_id)) {
            echo json_encode(["success" => false, "message" => "subject_id is required for listing topics."]);
            exit();
        }
        $stmt = $db->prepare("SELECT t.id, t.subject_id, t.name, t.description, t.sync_version,
                                    (t.content IS NOT NULL AND t.content <> '') AS has_content,
                                    (SELECT COUNT(*) FROM questions q WHERE q.topic_id = t.id) AS question_count
                              FROM topics t WHERE t.subject_id = ? ORDER BY t.name");
        $subId = intval($subject_id);
        $stmt->bind_param("i", $subId);
        $stmt->execute();
        $res = $stmt->get_result();
        $topics = $res ? $res->fetch_all(MYSQLI_ASSOC) : [];
        echo json_encode(["success" => true, "topics" => $topics]);
        exit();
    }

    if ($action === 'upload_logs') {
        $res = $db->query("SELECT l.*, s.name as subject_name, t.name as topic_name
                          FROM question_upload_logs l
                          LEFT JOIN subjects s ON l.subject_id = s.id
                          LEFT JOIN topics t ON l.topic_id = t.id
                          ORDER BY l.id DESC LIMIT 100");
        $logs = $res ? $res->fetch_all(MYSQLI_ASSOC) : [];
        echo json_encode(["success" => true, "logs" => $logs]);
        exit();
    }

    // Lightweight per-exam-type counts (for dashboard stats/charts)
    if ($action === 'counts') {
        $res = $db->query("SELECT exam_type, COUNT(*) AS c FROM questions GROUP BY exam_type");
        $counts = [];
        while ($res && $r = $res->fetch_assoc()) {
            $counts[$r['exam_type']] = intval($r['c']);
        }
        echo json_encode(["success" => true, "counts" => $counts]);
        exit();
    }

    // Default: paginated questions listing
    // ?page=1&limit=50  (limit capped at 200)
    // &full=1 includes explanations / external_link (heavy columns); default is slim
    $page   = max(1, intval($_GET['page'] ?? 1));
    $limit  = min(200, max(1, intval($_GET['limit'] ?? 50)));
    $offset = ($page - 1) * $limit;
    $full   = ($_GET['full'] ?? '') === '1';

    $cols = $full
        ? "q.*, s.name AS subject_name, t.name AS topic_name"
        : "q.id, q.exam_type, q.subject_id, q.topic_id, q.year, q.difficulty, q.question_type, q.question_text, q.formula, q.image_url,
           q.option_a, q.option_b, q.option_c, q.option_d, q.correct_answer,
           s.name AS subject_name, t.name AS topic_name";

    $from = " FROM questions q
              LEFT JOIN subjects s ON q.subject_id = s.id
              LEFT JOIN topics t ON q.topic_id = t.id";

    $conditions = [];
    $params = [];
    $types = "";

    if (!empty($exam_type)) {
        $conditions[] = "q.exam_type = ?";
        $params[] = $exam_type;
        $types .= "s";
    }

    if (!empty($subject_id)) {
        $conditions[] = "q.subject_id = ?";
        $params[] = intval($subject_id);
        $types .= "i";
    }

    if (!empty($topic_id)) {
        $conditions[] = "q.topic_id = ?";
        $params[] = intval($topic_id);
        $types .= "i";
    }

    if ($question_type === 'normal' || $question_type === 'sample') {
        // Rows saved before the column existed have NULL, which counts as 'normal'.
        $conditions[] = "COALESCE(q.question_type, 'normal') = ?";
        $params[] = $question_type;
        $types .= "s";
    }

    if (!empty($search)) {
        $conditions[] = "(q.question_text LIKE ? OR s.name LIKE ? OR t.name LIKE ? OR q.formula LIKE ? OR q.option_a LIKE ? OR q.option_b LIKE ? OR q.option_c LIKE ? OR q.option_d LIKE ?)";
        $searchPattern = "%" . $search . "%";
        for ($i = 0; $i < 8; $i++) {
            $params[] = $searchPattern;
            $types .= "s";
        }
    }

    $where = count($conditions) > 0 ? " WHERE " . implode(" AND ", $conditions) : "";

    // Total for pagination UI
    $total = 0;
    $stmtCount = $db->prepare("SELECT COUNT(*) AS c" . $from . $where);
    if ($stmtCount) {
        if ($types !== "") {
            $stmtCount->bind_param($types, ...$params);
        }
        $stmtCount->execute();
        $total = intval($stmtCount->get_result()->fetch_assoc()['c'] ?? 0);
    }

    // One page of rows
    $questions = [];
    $stmt = $db->prepare("SELECT $cols" . $from . $where . " ORDER BY q.id DESC LIMIT ? OFFSET ?");
    if ($stmt) {
        $pageParams = array_merge($params, [$limit, $offset]);
        $stmt->bind_param($types . "ii", ...$pageParams);
        $stmt->execute();
        $questions = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);
    }

    echo json_encode([
        "success" => true,
        "questions" => $questions,
        "pagination" => [
            "page" => $page,
            "limit" => $limit,
            "total" => $total,
            "total_pages" => (int) ceil($total / $limit)
        ]
    ]);
    exit();
}

if ($method === 'POST') {
    $data = json_decode(file_get_contents("php://input"), true) ?: $_POST;
    $action = trim($data['action'] ?? '');

    if ($action === 'get_subjects_and_topics') {
        $subs_res = $db->query("SELECT s.*,
                                    COALESCE(tc.c, 0) AS topic_count,
                                    COALESCE(qc.c, 0) AS question_count
                                FROM subjects s
                                LEFT JOIN (SELECT subject_id, COUNT(*) c FROM topics GROUP BY subject_id) tc ON tc.subject_id = s.id
                                LEFT JOIN (SELECT subject_id, COUNT(*) c FROM questions GROUP BY subject_id) qc ON qc.subject_id = s.id
                                ORDER BY s.exam_type, s.name");
        $subjects = $subs_res ? $subs_res->fetch_all(MYSQLI_ASSOC) : [];

        // NOTE: topic `content` (study material) is intentionally excluded here - it is the
        // biggest part of the payload. Use the `get_topic` action to load it on demand.
        $tops_res = $db->query("SELECT t.id, t.subject_id, t.name, t.description, t.sync_version,
                                    (t.content IS NOT NULL AND t.content <> '') AS has_content,
                                    COALESCE(qc.c, 0) AS question_count
                                FROM topics t
                                LEFT JOIN (SELECT topic_id, COUNT(*) c FROM questions GROUP BY topic_id) qc ON qc.topic_id = t.id
                                ORDER BY t.name");
        $topics = $tops_res ? $tops_res->fetch_all(MYSQLI_ASSOC) : [];

        echo json_encode(["success" => true, "subjects" => $subjects, "topics" => $topics]);
        exit();
    }

    // Load a single topic including its full content (used when editing a topic)
    if ($action === 'get_topic') {
        $tid = intval($data['topic_id'] ?? 0);
        if ($tid <= 0) {
            echo json_encode(["success" => false, "message" => "Valid topic_id is required."]);
            exit();
        }
        $stmt = $db->prepare("SELECT * FROM topics WHERE id = ? LIMIT 1");
        $stmt->bind_param("i", $tid);
        $stmt->execute();
        $topicRow = $stmt->get_result()->fetch_assoc();
        if (!$topicRow) {
            echo json_encode(["success" => false, "message" => "Topic not found."]);
            exit();
        }
        echo json_encode(["success" => true, "topic" => $topicRow]);
        exit();
    }

    // Load a single question including all explanation fields (used when editing a question)
    if ($action === 'get_question') {
        $qid = intval($data['id'] ?? 0);
        if ($qid <= 0) {
            echo json_encode(["success" => false, "message" => "Valid question id is required."]);
            exit();
        }
        $stmt = $db->prepare("SELECT q.*, s.name AS subject_name, t.name AS topic_name
                              FROM questions q
                              LEFT JOIN subjects s ON q.subject_id = s.id
                              LEFT JOIN topics t ON q.topic_id = t.id
                              WHERE q.id = ? LIMIT 1");
        $stmt->bind_param("i", $qid);
        $stmt->execute();
        $qRow = $stmt->get_result()->fetch_assoc();
        if (!$qRow) {
            echo json_encode(["success" => false, "message" => "Question not found."]);
            exit();
        }
        echo json_encode(["success" => true, "question" => $qRow]);
        exit();
    }

    if ($action === 'create_subject') {
        $name = trim($data['name'] ?? '');
        $description = trim($data['description'] ?? '');

        if (empty($name)) {
            echo json_encode(["success" => false, "message" => "Subject name is required."]);
            exit();
        }

        $allCategories = ['JAMB', 'WAEC', 'NECO'];
        $createdIds = [];
        $createdCategories = [];
        $existingCategories = [];

        $db->begin_transaction();
        try {
            foreach ($allCategories as $cat) {
                $stmtCheck = $db->prepare("SELECT id FROM subjects WHERE LOWER(TRIM(name)) = LOWER(?) AND exam_type = ? LIMIT 1");
                $stmtCheck->bind_param("ss", $name, $cat);
                $stmtCheck->execute();
                $existingRow = $stmtCheck->get_result()->fetch_assoc();

                if ($existingRow) {
                    $sId = intval($existingRow['id']);
                    $existingCategories[] = $cat;
                    $createdIds[$cat] = $sId;
                    if (!empty($description)) {
                        $sync_v = bumpSyncVersion($db);
                        $stmtUpd = $db->prepare("UPDATE subjects SET description = ?, sync_version = ? WHERE id = ?");
                        $stmtUpd->bind_param("sii", $description, $sync_v, $sId);
                        $stmtUpd->execute();
                    }
                } else {
                    $sync_version = bumpSyncVersion($db);
                    $stmtIns = $db->prepare("INSERT INTO subjects (name, exam_type, description, sync_version) VALUES (?, ?, ?, ?)");
                    $stmtIns->bind_param("sssi", $name, $cat, $description, $sync_version);
                    $stmtIns->execute();
                    $newId = $db->insert_id;
                    $createdIds[$cat] = $newId;
                    $createdCategories[] = $cat;
                }
            }
            $db->commit();
        } catch (Exception $e) {
            $db->rollback();
            echo json_encode(["success" => false, "message" => "Failed to create subject: " . $e->getMessage()]);
            exit();
        }

        $primaryId = reset($createdIds);

        if (count($createdCategories) === 0) {
            echo json_encode([
                "success" => true,
                "subject_id" => $primaryId,
                "existing_categories" => $existingCategories,
                "message" => "Subject '{$name}' already exists in all categories (" . implode(", ", $existingCategories) . ")."
            ]);
            exit();
        }

        $msg = "Subject '{$name}' created for categories: " . implode(", ", $createdCategories) . ".";
        if (count($existingCategories) > 0) {
            $msg .= " Already exists in: " . implode(", ", $existingCategories) . ".";
        }

        echo json_encode([
            "success" => true,
            "subject_id" => $primaryId,
            "created_categories" => $createdCategories,
            "existing_categories" => $existingCategories,
            "message" => $msg
        ]);
        exit();
    }

    if ($action === 'edit_subject') {
        $subject_id = intval($data['subject_id'] ?? 0);
        $subject_name_input = trim($data['subject_name'] ?? $data['name'] ?? '');
        $new_name = trim($data['new_name'] ?? '');
        $description = trim($data['description'] ?? '');

        if ($subject_id <= 0 && empty($subject_name_input)) {
            echo json_encode(["success" => false, "message" => "Valid subject_id or subject_name is required."]);
            exit();
        }

        $subName = $subject_name_input;
        if (empty($subName) && $subject_id > 0) {
            $stmtSubName = $db->prepare("SELECT name FROM subjects WHERE id = ? LIMIT 1");
            $stmtSubName->bind_param("i", $subject_id);
            $stmtSubName->execute();
            $subRow = $stmtSubName->get_result()->fetch_assoc();
            if ($subRow) {
                $subName = $subRow['name'];
            }
        }

        if (empty($subName)) {
            echo json_encode(["success" => false, "message" => "Subject not found."]);
            exit();
        }

        $targetNewName = !empty($new_name) ? $new_name : $subName;
        $sync_version = bumpSyncVersion($db);

        $stmtUpd = $db->prepare("UPDATE subjects SET name = ?, description = ?, sync_version = ? WHERE LOWER(name) = LOWER(?)");
        $stmtUpd->bind_param("ssis", $targetNewName, $description, $sync_version, $subName);
        $stmtUpd->execute();

        echo json_encode(["success" => true, "message" => "Subject updated across all exam categories successfully."]);
        exit();
    }

    if ($action === 'create_topic') {
        $subject_id = intval($data['subject_id'] ?? 0);
        $subject_name_input = trim($data['subject_name'] ?? '');
        $topic_name = trim($data['topic_name'] ?? '');
        $description = trim($data['description'] ?? '');
        $content = trim($data['content'] ?? '');

        if (empty($topic_name) || ($subject_id <= 0 && empty($subject_name_input))) {
            echo json_encode(["success" => false, "message" => "Subject and topic_name are required."]);
            exit();
        }

        // Determine target subject name
        $subName = $subject_name_input;
        if (empty($subName) && $subject_id > 0) {
            $stmtSubName = $db->prepare("SELECT name FROM subjects WHERE id = ? LIMIT 1");
            $stmtSubName->bind_param("i", $subject_id);
            $stmtSubName->execute();
            $subRow = $stmtSubName->get_result()->fetch_assoc();
            if ($subRow) {
                $subName = $subRow['name'];
            }
        }

        if (empty($subName)) {
            echo json_encode(["success" => false, "message" => "Subject not found."]);
            exit();
        }

        // Find all subjects sharing this name across all exam categories (JAMB, WAEC, NECO)
        $stmtFindSubs = $db->prepare("SELECT id, exam_type FROM subjects WHERE LOWER(name) = LOWER(?)");
        $stmtFindSubs->bind_param("s", $subName);
        $stmtFindSubs->execute();
        $targetSubs = $stmtFindSubs->get_result()->fetch_all(MYSQLI_ASSOC);

        if (empty($targetSubs)) {
            echo json_encode(["success" => false, "message" => "No matching subjects found for '{$subName}'."]);
            exit();
        }

        $createdTopicIds = [];
        $createdCategories = [];
        $existingCategories = [];

        foreach ($targetSubs as $ts) {
            $sId = intval($ts['id']);
            $cat = $ts['exam_type'];

            // Check if topic exists under this subject_id
            $stmtCheck = $db->prepare("SELECT id FROM topics WHERE subject_id = ? AND LOWER(name) = LOWER(?) LIMIT 1");
            $stmtCheck->bind_param("is", $sId, $topic_name);
            $stmtCheck->execute();
            $existingRow = $stmtCheck->get_result()->fetch_assoc();

            if ($existingRow) {
                $existingCategories[] = $cat;
                if (!isset($createdTopicIds[$cat])) {
                    $createdTopicIds[$cat] = intval($existingRow['id']);
                }
            } else {
                $sync_version = bumpSyncVersion($db);
                $stmtIns = $db->prepare("INSERT INTO topics (subject_id, name, description, content, sync_version) VALUES (?, ?, ?, ?, ?)");
                $stmtIns->bind_param("isssi", $sId, $topic_name, $description, $content, $sync_version);
                $stmtIns->execute();
                $newId = $db->insert_id;
                $createdTopicIds[$cat] = $newId;
                $createdCategories[] = $cat;
            }
        }

        $primaryTopicId = !empty($createdTopicIds) ? reset($createdTopicIds) : 0;

        if (count($createdCategories) === 0) {
            echo json_encode([
                "success" => true,
                "topic_id" => $primaryTopicId,
                "message" => "Topic '{$topic_name}' already exists for subject '{$subName}' in all categories (" . implode(", ", $existingCategories) . ")."
            ]);
            exit();
        }

        $msg = "Topic '{$topic_name}' created for '{$subName}' across categories: " . implode(", ", $createdCategories) . ".";
        if (count($existingCategories) > 0) {
            $msg .= " Already exists in: " . implode(", ", $existingCategories) . ".";
        }

        echo json_encode([
            "success" => true,
            "topic_id" => $primaryTopicId,
            "created_categories" => $createdCategories,
            "existing_categories" => $existingCategories,
            "message" => $msg
        ]);
        exit();
    }

    if ($action === 'edit_topic') {
        $topic_id = intval($data['topic_id'] ?? 0);
        $name = trim($data['name'] ?? '');
        $description = trim($data['description'] ?? '');
        $content = trim($data['content'] ?? '');

        if ($topic_id <= 0 || empty($name)) {
            echo json_encode(["success" => false, "message" => "Valid topic_id and name are required."]);
            exit();
        }

        $sync_version = bumpSyncVersion($db);
        $stmt = $db->prepare("UPDATE topics SET name = ?, description = ?, content = ?, sync_version = ? WHERE id = ?");
        $stmt->bind_param("sssii", $name, $description, $content, $sync_version, $topic_id);
        $stmt->execute();

        echo json_encode(["success" => true, "message" => "Topic updated successfully."]);
        exit();
    }

    if ($action === 'delete_topic') {
        $topic_id = intval($data['topic_id'] ?? 0);

        if ($topic_id <= 0) {
            echo json_encode(["success" => false, "message" => "Valid topic_id is required."]);
            exit();
        }

        $sync_version = bumpSyncVersion($db);

        // Record soft delete entries in deleted_questions for all questions under this topic
        $stmtSel = $db->prepare("SELECT id FROM questions WHERE topic_id = ?");
        $stmtSel->bind_param("i", $topic_id);
        $stmtSel->execute();
        $resSel = $stmtSel->get_result();

        $stmtDelLog = $db->prepare("INSERT INTO deleted_questions (question_id, sync_version) VALUES (?, ?)");
        $qCount = 0;
        if ($resSel) {
            while ($qRow = $resSel->fetch_assoc()) {
                $qId = intval($qRow['id']);
                $stmtDelLog->bind_param("ii", $qId, $sync_version);
                $stmtDelLog->execute();
                $qCount++;
            }
        }

        // Cleanly delete questions and the topic itself
        $stmtQDel = $db->prepare("DELETE FROM questions WHERE topic_id = ?");
        $stmtQDel->bind_param("i", $topic_id);
        $stmtQDel->execute();

        $stmtDel = $db->prepare("DELETE FROM topics WHERE id = ?");
        $stmtDel->bind_param("i", $topic_id);
        $stmtDel->execute();

        echo json_encode([
            "success" => true,
            "questions_deleted" => $qCount,
            "message" => "Topic and {$qCount} questions deleted cleanly."
        ]);
        exit();
    }

    if ($action === 'upload_image') {
        if (!isset($_FILES['image']) || $_FILES['image']['error'] !== UPLOAD_ERR_OK) {
            echo json_encode(["success" => false, "message" => "No valid image file uploaded."]);
            exit();
        }

        $file = $_FILES['image'];
        $allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml'];
        $ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
        $allowedExts = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'];

        if (!in_array($ext, $allowedExts)) {
            echo json_encode(["success" => false, "message" => "Invalid file extension. Allowed: jpg, jpeg, png, gif, webp, svg."]);
            exit();
        }

        $uploadDir = __DIR__ . '/../../../uploads/questions/';
        if (!file_exists($uploadDir)) {
            mkdir($uploadDir, 0755, true);
        }

        $newFileName = 'q_' . time() . '_' . uniqid() . '.' . $ext;
        $targetFile = $uploadDir . $newFileName;

        if (move_uploaded_file($file['tmp_name'], $targetFile)) {
            $relativeUrl = 'uploads/questions/' . $newFileName;
            echo json_encode(["success" => true, "image_url" => $relativeUrl, "message" => "Image uploaded successfully."]);
        } else {
            echo json_encode(["success" => false, "message" => "Failed to save uploaded image."]);
        }
        exit();
    }

    if ($action === 'create') {
        $exam_type = strtoupper(trim($data['exam_type'] ?? ''));
        $subject_id = intval($data['subject_id'] ?? 0);
        $subject_name = trim($data['subject_name'] ?? '');
        $year = intval($data['year'] ?? 0);
        $topic_id = intval($data['topic_id'] ?? 0);
        $topic_name = trim($data['topic_name'] ?? '');
        $difficulty = trim($data['difficulty'] ?? 'medium');
        $question_type = strtolower(trim($data['question_type'] ?? 'normal'));
        if (!in_array($question_type, ['normal', 'sample'], true)) {
            $question_type = 'normal';
        }
        $question_text = trim($data['question_text'] ?? '');
        $formula = trim($data['formula'] ?? '');
        $external_link = trim($data['external_link'] ?? '');
        $image_url = trim($data['image_url'] ?? '');
        $option_a = trim($data['option_a'] ?? '');
        $option_b = trim($data['option_b'] ?? '');
        $option_c = trim($data['option_c'] ?? '');
        $option_d = trim($data['option_d'] ?? '');
        $correct_answer = strtoupper(trim($data['correct_answer'] ?? ''));
        $topic_explanation = trim($data['topic_explanation'] ?? '');
        $correct_explanation = trim($data['correct_explanation'] ?? '');
        $wrong_explanations = trim($data['wrong_explanations'] ?? '');

        if ($subject_id <= 0 && !empty($subject_name)) {
            $stmt = $db->prepare("SELECT id FROM subjects WHERE exam_type = ? AND LOWER(name) = LOWER(?) LIMIT 1");
            $stmt->bind_param("ss", $exam_type, $subject_name);
            $stmt->execute();
            if ($row = $stmt->get_result()->fetch_assoc()) {
                $subject_id = intval($row['id']);
            }
        }

        if (empty($exam_type) || $subject_id <= 0 || empty($year) || empty($question_text) || !in_array($correct_answer, ['A','B','C','D'])) {
            echo json_encode(["success" => false, "message" => "Valid exam_type, subject, year, question_text, and correct_answer (A/B/C/D) are required."]);
            exit();
        }

        if ($topic_id <= 0 && !empty($topic_name)) {
            $stmt = $db->prepare("SELECT id FROM topics WHERE subject_id = ? AND LOWER(name) = LOWER(?) LIMIT 1");
            $stmt->bind_param("is", $subject_id, $topic_name);
            $stmt->execute();
            if ($row = $stmt->get_result()->fetch_assoc()) {
                $topic_id = intval($row['id']);
            } else {
                $sync_v = bumpSyncVersion($db);
                $stmtIns = $db->prepare("INSERT INTO topics (subject_id, name, sync_version) VALUES (?, ?, ?)");
                $stmtIns->bind_param("isi", $subject_id, $topic_name, $sync_v);
                $stmtIns->execute();
                $topic_id = $db->insert_id;
            }
        }

        $creator_id = intval($authPayload['sub'] ?? 1);
        $sync_version = bumpSyncVersion($db);
        $stmt = $db->prepare("INSERT INTO questions (exam_type, subject_id, year, topic_id, difficulty, question_type, question_text, formula, external_link, image_url, option_a, option_b, option_c, option_d, correct_answer, topic_explanation, correct_explanation, wrong_explanations, sync_version, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
        $stmt->bind_param("siiissssssssssssssii", $exam_type, $subject_id, $year, $topic_id, $difficulty, $question_type, $question_text, $formula, $external_link, $image_url, $option_a, $option_b, $option_c, $option_d, $correct_answer, $topic_explanation, $correct_explanation, $wrong_explanations, $sync_version, $creator_id);
        $stmt->execute();

        echo json_encode(["success" => true, "id" => $db->insert_id, "message" => "Question added successfully."]);
        exit();
    }

    if ($action === 'update') {
        $id = intval($data['id'] ?? 0);
        $exam_type = strtoupper(trim($data['exam_type'] ?? ''));
        $subject_id = intval($data['subject_id'] ?? 0);
        $year = intval($data['year'] ?? 0);
        $topic_id = intval($data['topic_id'] ?? 0);
        $difficulty = trim($data['difficulty'] ?? 'medium');
        $question_type = strtolower(trim($data['question_type'] ?? 'normal'));
        if (!in_array($question_type, ['normal', 'sample'], true)) {
            $question_type = 'normal';
        }
        $question_text = trim($data['question_text'] ?? '');
        $formula = trim($data['formula'] ?? '');
        $external_link = trim($data['external_link'] ?? '');
        $image_url = trim($data['image_url'] ?? '');
        $option_a = trim($data['option_a'] ?? '');
        $option_b = trim($data['option_b'] ?? '');
        $option_c = trim($data['option_c'] ?? '');
        $option_d = trim($data['option_d'] ?? '');
        $correct_answer = strtoupper(trim($data['correct_answer'] ?? ''));
        $topic_explanation = trim($data['topic_explanation'] ?? '');
        $correct_explanation = trim($data['correct_explanation'] ?? '');
        $wrong_explanations = trim($data['wrong_explanations'] ?? '');

        if ($id <= 0 || empty($exam_type) || $subject_id <= 0 || $topic_id <= 0 || empty($question_text) || !in_array($correct_answer, ['A','B','C','D'])) {
            echo json_encode(["success" => false, "message" => "Invalid parameters for editing question."]);
            exit();
        }

        // Verify topic_id belongs to subject_id
        $stmtCheckTop = $db->prepare("SELECT subject_id FROM topics WHERE id = ?");
        $stmtCheckTop->bind_param("i", $topic_id);
        $stmtCheckTop->execute();
        $topSub = intval($stmtCheckTop->get_result()->fetch_assoc()['subject_id'] ?? 0);
        if ($topSub !== $subject_id) {
            echo json_encode(["success" => false, "message" => "Topic must belong to the selected subject."]);
            exit();
        }

        $sync_version = bumpSyncVersion($db);
        $stmt = $db->prepare("UPDATE questions SET exam_type=?, subject_id=?, year=?, topic_id=?, difficulty=?, question_type=?, question_text=?, formula=?, external_link=?, image_url=?, option_a=?, option_b=?, option_c=?, option_d=?, correct_answer=?, topic_explanation=?, correct_explanation=?, wrong_explanations=?, sync_version=? WHERE id=?");
        $stmt->bind_param("siiissssssssssssssii", $exam_type, $subject_id, $year, $topic_id, $difficulty, $question_type, $question_text, $formula, $external_link, $image_url, $option_a, $option_b, $option_c, $option_d, $correct_answer, $topic_explanation, $correct_explanation, $wrong_explanations, $sync_version, $id);
        $stmt->execute();

        echo json_encode(["success" => true, "message" => "Question updated successfully."]);
        exit();
    }

    if ($action === 'delete' || $action === 'admin_delete_question') {
        $id = intval($data['id'] ?? 0);
        if ($id <= 0) {
            echo json_encode(["success" => false, "message" => "Invalid question ID."]);
            exit();
        }

        $sync_version = bumpSyncVersion($db);
        $stmtDel = $db->prepare("INSERT INTO deleted_questions (question_id, sync_version) VALUES (?, ?)");
        $stmtDel->bind_param("ii", $id, $sync_version);
        $stmtDel->execute();

        $stmt = $db->prepare("DELETE FROM questions WHERE id = ?");
        $stmt->bind_param("i", $id);
        $stmt->execute();

        echo json_encode(["success" => true, "message" => "Question deleted successfully."]);
        exit();
    }

    if ($action === 'bulk_delete') {
        $ids = $data['ids'] ?? [];
        if (!is_array($ids) || count($ids) === 0) {
            echo json_encode(["success" => false, "message" => "No question IDs provided for bulk delete."]);
            exit();
        }

        $sync_version = bumpSyncVersion($db);
        $stmtDel = $db->prepare("INSERT INTO deleted_questions (question_id, sync_version) VALUES (?, ?)");
        $stmtRem = $db->prepare("DELETE FROM questions WHERE id = ?");

        $deletedCount = 0;
        foreach ($ids as $rawId) {
            $qId = intval($rawId);
            if ($qId > 0) {
                $stmtDel->bind_param("ii", $qId, $sync_version);
                $stmtDel->execute();
                $stmtRem->bind_param("i", $qId);
                $stmtRem->execute();
                $deletedCount++;
            }
        }

        echo json_encode(["success" => true, "message" => "Successfully soft-deleted {$deletedCount} questions."]);
        exit();
    }

    if ($action === 'delete_all') {
        $sync_version = bumpSyncVersion($db);

        // Fetch all current question IDs to log them into deleted_questions for client sync
        $resAll = $db->query("SELECT id FROM questions");
        $deletedCount = 0;

        if ($resAll) {
            $stmtDel = $db->prepare("INSERT INTO deleted_questions (question_id, sync_version) VALUES (?, ?)");
            while ($row = $resAll->fetch_assoc()) {
                $qId = intval($row['id']);
                if ($qId > 0) {
                    $stmtDel->bind_param("ii", $qId, $sync_version);
                    $stmtDel->execute();
                    $deletedCount++;
                }
            }
        }

        // Delete all questions
        $db->query("DELETE FROM questions");

        echo json_encode([
            "success" => true,
            "message" => "Successfully deleted all {$deletedCount} question(s) from the question bank.",
            "deleted_count" => $deletedCount
        ]);
        exit();
    }

    if ($action === 'bulk_move') {
        $ids = $data['ids'] ?? [];
        $target_topic_id = intval($data['target_topic_id'] ?? 0);

        if (!is_array($ids) || count($ids) === 0 || $target_topic_id <= 0) {
            echo json_encode(["success" => false, "message" => "Valid question IDs and target_topic_id are required."]);
            exit();
        }

        // Fetch subject_id of target topic
        $stmtTop = $db->prepare("SELECT subject_id FROM topics WHERE id = ?");
        $stmtTop->bind_param("i", $target_topic_id);
        $stmtTop->execute();
        $targetSubId = intval($stmtTop->get_result()->fetch_assoc()['subject_id'] ?? 0);

        if ($targetSubId <= 0) {
            echo json_encode(["success" => false, "message" => "Target topic does not exist."]);
            exit();
        }

        $sync_version = bumpSyncVersion($db);
        $stmtMove = $db->prepare("UPDATE questions SET topic_id = ?, subject_id = ?, sync_version = ? WHERE id = ?");

        $movedCount = 0;
        foreach ($ids as $rawId) {
            $qId = intval($rawId);
            if ($qId > 0) {
                $stmtMove->bind_param("iiii", $target_topic_id, $targetSubId, $sync_version, $qId);
                $stmtMove->execute();
                $movedCount++;
            }
        }

        echo json_encode(["success" => true, "message" => "Successfully moved {$movedCount} questions."]);
        exit();
    }

    if ($action === 'bulk_change_difficulty') {
        $ids = $data['ids'] ?? [];
        $difficulty = trim($data['difficulty'] ?? 'medium');

        if (!is_array($ids) || count($ids) === 0 || !in_array($difficulty, ['easy', 'medium', 'hard'])) {
            echo json_encode(["success" => false, "message" => "Valid question IDs and difficulty are required."]);
            exit();
        }

        $sync_version = bumpSyncVersion($db);
        $stmtDiff = $db->prepare("UPDATE questions SET difficulty = ?, sync_version = ? WHERE id = ?");

        $updatedCount = 0;
        foreach ($ids as $rawId) {
            $qId = intval($rawId);
            if ($qId > 0) {
                $stmtDiff->bind_param("sii", $difficulty, $sync_version, $qId);
                $stmtDiff->execute();
                $updatedCount++;
            }
        }

        echo json_encode(["success" => true, "message" => "Successfully updated difficulty for {$updatedCount} questions."]);
        exit();
    }

    // CSV / Structured Bulk Import
    if ($action === 'bulk_import') {
        $filename = trim($data['filename'] ?? 'questions_import.csv');
        $subject_id = intval($data['subject_id'] ?? 0);
        $topic_id = intval($data['topic_id'] ?? 0);
        $rows = $data['rows'] ?? [];

        if (!is_array($rows) || count($rows) === 0) {
            echo json_encode(["success" => false, "message" => "No rows provided for import."]);
            exit();
        }

        $db->begin_transaction();
        $sync_version = bumpSyncVersion($db);

        $inserted_count = 0;
        $skipped_duplicates = 0;

        $stmtCheck = $db->prepare("SELECT id FROM questions WHERE subject_id = ? AND question_text = ? LIMIT 1");
        $creator_id = intval($authPayload['sub'] ?? 1);
        $stmtIns = $db->prepare("INSERT INTO questions (
            exam_type, subject_id, year, topic_id, difficulty, question_type,
            question_text, formula, external_link, image_url, option_a, option_b, option_c, option_d, correct_answer,
            topic_explanation, correct_explanation, wrong_explanations, sync_version, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");

        foreach ($rows as $pRow) {
            $qText = trim($pRow['question_text'] ?? '');
            $formula = trim($pRow['formula'] ?? '');
            $extLink = trim($pRow['external_link'] ?? '');
            $imgUrl = trim($pRow['image_url'] ?? '');
            $subId = intval($pRow['subject_id'] ?? $subject_id);
            $topId = intval($pRow['topic_id'] ?? $topic_id);
            $examType = strtoupper(trim($pRow['exam_type'] ?? 'JAMB'));
            $yr = intval($pRow['year'] ?? 2024);
            $diff = trim($pRow['difficulty'] ?? 'medium');
            $qType = strtolower(trim($pRow['question_type'] ?? 'normal'));
            if (!in_array($qType, ['normal', 'sample'], true)) {
                $qType = 'normal';
            }
            $optA = trim($pRow['option_a'] ?? '');
            $optB = trim($pRow['option_b'] ?? '');
            $optC = trim($pRow['option_c'] ?? '');
            $optD = trim($pRow['option_d'] ?? '');
            $corrAns = strtoupper(trim($pRow['correct_answer'] ?? 'A'));
            $topExp = trim($pRow['topic_explanation'] ?? '');
            $corrExp = trim($pRow['correct_explanation'] ?? '');
            $wrongExp = trim($pRow['wrong_explanations'] ?? '');

            // Duplicate check
            $stmtCheck->bind_param("is", $subId, $qText);
            $stmtCheck->execute();
            if ($stmtCheck->get_result()->fetch_assoc()) {
                $skipped_duplicates++;
                continue;
            }

            $stmtIns->bind_param("siiissssssssssssssii",
                $examType, $subId, $yr, $topId, $diff, $qType,
                $qText, $formula, $extLink, $imgUrl, $optA, $optB, $optC, $optD, $corrAns,
                $topExp, $corrExp, $wrongExp, $sync_version, $creator_id
            );
            $stmtIns->execute();
            $inserted_count++;
        }

        // Record Upload History Log
        if ($inserted_count > 0 || $skipped_duplicates > 0) {
            $creator_id = intval($authPayload['sub'] ?? 1);
            $stmtLog = $db->prepare("INSERT INTO question_upload_logs (admin_user_id, filename, subject_id, topic_id, rows_imported, rows_skipped) VALUES (?, ?, ?, ?, ?, ?)");
            $stmtLog->bind_param("isiiii", $creator_id, $filename, $subject_id, $topic_id, $inserted_count, $skipped_duplicates);
            $stmtLog->execute();
        }

        $db->commit();

        echo json_encode([
            "success" => true,
            "message" => "Imported {$inserted_count} questions, skipped {$skipped_duplicates} duplicates",
            "inserted_count" => $inserted_count,
            "skipped_duplicates" => $skipped_duplicates,
            "sync_version" => $sync_version
        ]);
        exit();
    }

    echo json_encode(["success" => false, "message" => "Unknown action specified."]);
    exit();
}
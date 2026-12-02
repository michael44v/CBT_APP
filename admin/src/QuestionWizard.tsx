import React, { useState, useEffect, useRef } from 'react';
import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import {
  BookOpen,
  Plus,
  Upload,
  Download,
  AlertTriangle,
  CheckCircle,
  XCircle,
  ArrowRight,
  ArrowLeft,
  FileText,
  RefreshCw,
  CheckSquare,
  Sparkles,
  FileSpreadsheet
} from 'lucide-react';
import { Subject, Topic, ParsedRow } from './types';
import { parseFileToRawRows, parseCSVTextToRawRows, validateAndMapRows, isCellBlank } from './utils/parser';
import { MathRenderer } from './FormulaEditor';
import { RichTextEditor } from './RichTextEditor';
import QuestionBuilder from './QuestionBuilder';
import OptionImageInput from './OptionImageInput';

interface QuestionWizardProps {
  apiBase: string;
  dbSubjects: Subject[];
  dbTopics: Topic[];
  onRefreshData: () => void;
  showNotification: (msg: string, type?: 'success' | 'error') => void;
}

export default function QuestionWizard({
  apiBase,
  dbSubjects,
  dbTopics,
  onRefreshData,
  showNotification
}: QuestionWizardProps) {
  // Navigation Mode: 'gui' (Default) vs 'csv'
  const [creationMode, setCreationMode] = useState<'gui' | 'csv'>('gui');

  // Step 1 to 7 for CSV upload workflow
  const [step, setStep] = useState<number>(1);
  

  // Selections for CSV
  const [selectedExamType, setSelectedExamType] = useState<string>('');
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);
  const [selectedTopic, setSelectedTopic] = useState<Topic | null>(null);

  // Distinct subjects list (1 per subject name for dropdowns)
  const distinctSubjects = Array.from(new Set(dbSubjects.map(s => s.name.trim()))).map(name => {
    return dbSubjects.find(s => s.name.trim().toLowerCase() === name.toLowerCase())!;
  }).filter(Boolean);

  // Topic Inline Modal
  const [showAddTopicModal, setShowAddTopicModal] = useState<boolean>(false);
  const [modalSubjectId, setModalSubjectId] = useState<number | ''>('');

  const [newTopicName, setNewTopicName] = useState<string>('');
  const [newTopicDescription, setNewTopicDescription] = useState<string>('');
  const [newTopicContent, setNewTopicContent] = useState<string>('');
  const [addingTopic, setAddingTopic] = useState<boolean>(false);

  // File & Raw Data
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [rawCsvText, setRawCsvText] = useState<string>('');
  const [inputMode, setInputMode] = useState<'file' | 'text'>('file');
  const [rawHeaders, setRawHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, string>[]>([]);
  const [fileFormat, setFileFormat] = useState<'csv' | 'xlsx'>('csv');

  // Column Mapping
  const [columnMapping, setColumnMapping] = useState<Record<string, string>>({
    question_text: 'question_text',
    formula: 'formula',
    external_link: 'external_link',
    image_url: 'image_url',
    option_a: 'option_a',
    option_b: 'option_b',
    option_c: 'option_c',
    option_d: 'option_d',
    correct_answer: 'correct_answer',
    year: 'year',
    difficulty: 'difficulty',
    question_type: 'question_type',
    topic_explanation: 'topic_explanation',
    correct_explanation: 'correct_explanation',
    wrong_explanations: 'wrong_explanations'
  });

  // Validation Results
  const [parsedRows, setParsedRows] = useState<ParsedRow[]>([]);
  const [uploadingImageRow, setUploadingImageRow] = useState<number | null>(null);
  const pendingOptionUploads = useRef(new Set<string>());
  const optionUploadVersion = useRef(0);
  const [pendingOptionUploadCount, setPendingOptionUploadCount] = useState(0);
  const [acknowledgedWarnings, setAcknowledgedWarnings] = useState<boolean>(false);

  const handleOptionUploadStateChange = (key: string, uploading: boolean) => {
    if (uploading) {
      pendingOptionUploads.current.add(key);
      optionUploadVersion.current += 1;
    } else pendingOptionUploads.current.delete(key);
    setPendingOptionUploadCount(pendingOptionUploads.current.size);
  };

  const canDiscardRows = () => {
    if (pendingOptionUploads.current.size === 0) return true;
    showNotification('Please wait for option image uploads to finish or cancel them first.', 'error');
    return false;
  };

  useEffect(() => {
    if (!pendingOptionUploadCount) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [pendingOptionUploadCount]);

  // Import State
  const [importing, setImporting] = useState<boolean>(false);
  const [importProgress, setImportProgress] = useState<number>(0);
  const [importSummary, setImportSummary] = useState<{ imported: number; skipped: number } | null>(null);

  // Unique list of distinct exam types from subjects
  const availableExamTypes = Array.from(new Set(dbSubjects.map(s => s.exam_type))).filter(Boolean);
  if (availableExamTypes.length === 0) availableExamTypes.push('JAMB', 'WAEC', 'NECO');

  // Filtered subjects for selected exam type
  const filteredSubjects = dbSubjects.filter(s => s.exam_type === selectedExamType);

  // Filtered topics for selected subject (using Number conversion for ID safety)
  const filteredTopics = dbTopics.filter(t => Number(t.subject_id) === Number(selectedSubject?.id || 0));

  // Clear the selected subject if it no longer belongs to the chosen exam type (no auto-selection)
  useEffect(() => {
    if (selectedSubject && !filteredSubjects.some(s => Number(s.id) === Number(selectedSubject.id))) {
      setSelectedSubject(null);
      setSelectedTopic(null);
    }
  }, [selectedExamType, dbSubjects]);

  // Handle inline Topic creation
  const handleAddTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetSub = dbSubjects.find(s => Number(s.id) === Number(modalSubjectId));
    if (!targetSub || !newTopicName.trim()) return;

    setAddingTopic(true);
    try {
      const res = await fetch(`${apiBase}/admin/questions.php`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('admin_token') || ''}`
        },
        body: JSON.stringify({
          action: 'create_topic',
          subject_id: targetSub.id,
          subject_name: targetSub.name,
          topic_name: newTopicName.trim(),
          description: newTopicDescription.trim(),
          content: newTopicContent.trim()
        }),
      });
      const data = await res.json();
      if (data.success) {
        showNotification(data.message || 'Topic created across all categories successfully!');
        const createdTopic: Topic = {
          id: Number(data.topic_id),
          subject_id: Number(targetSub.id),
          name: newTopicName.trim(),
          description: newTopicDescription.trim(),
          content: newTopicContent.trim()
        };
        setSelectedTopic(createdTopic);
        setNewTopicName('');
        setNewTopicDescription('');
        setNewTopicContent('');
        setShowAddTopicModal(false);
        onRefreshData();
      } else {
        showNotification(data.message || 'Failed to create topic.', 'error');
      }
    } catch (err) {
      showNotification('Error creating topic.', 'error');
    } finally {
      setAddingTopic(false);
    }
  };

  // Helper to process headers & rows into mapping state
  const processParsedData = (headers: string[], rows: Record<string, string>[]) => {
    setRawHeaders(headers);
    setRawRows(rows);

    const mapping: Record<string, string> = {};
    const targetFields = [
      'id', 'exam_type', 'subject_id', 'topic_id', 'question_text', 'formula', 'external_link', 'image_url',
      'option_a', 'option_b', 'option_c', 'option_d',
      'correct_answer', 'year', 'difficulty', 'question_type', 'topic_explanation',
      'correct_explanation', 'wrong_explanations'
    ];

    targetFields.forEach(tf => {
      const match = headers.find(h => h.toLowerCase().replace(/[^a-z0-9]/g, '_') === tf || h.toLowerCase() === tf);
      if (match) mapping[tf] = match;
    });

    setColumnMapping(prev => ({ ...prev, ...mapping }));
    showNotification(`Data loaded (${rows.length} rows parsed)`);
  };

  // Handle File Selection
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadedFile(file);
    const fname = file.name.toLowerCase();
    setFileFormat(fname.endsWith('.xlsx') || fname.endsWith('.xls') ? 'xlsx' : 'csv');

    try {
      const { headers, rows } = await parseFileToRawRows(file);
      processParsedData(headers, rows);
    } catch (err) {
      showNotification('Error reading uploaded file.', 'error');
    }
  };

  // Handle Raw CSV Text Change
  const handleRawCsvTextChange = async (text: string) => {
    setRawCsvText(text);
    if (!text.trim()) {
      setRawHeaders([]);
      setRawRows([]);
      return;
    }
    try {
      const { headers, rows } = await parseCSVTextToRawRows(text);
      processParsedData(headers, rows);
    } catch (err) {
      console.error(err);
    }
  };

  // Download Expected CSV/XLSX Template
  const handleDownloadTemplate = () => {
    const templateData = [
      {
        question_text: 'Solve for x in the quadratic equation x^2 - 5x + 6 = 0 using the quadratic formula.',
        formula: 'x = (-b ± √(b² - 4ac)) / (2a)',
        external_link: 'https://cbt.filloptech.com/math/quadratic-equations',
        option_a: 'x = 2 or x = 3',
        option_b: 'x = 1 or x = 6',
        option_c: 'x = -2 or x = -3',
        option_d: 'x = 0 or x = 5',
        correct_answer: 'A',
        year: '2024',
        difficulty: 'medium',
        question_type: 'normal',
        topic_explanation: 'Quadratic equations factorisation and formula method.',
        correct_explanation: 'Factoring (x-2)(x-3) = 0 gives x = 2 or x = 3.',
        wrong_explanations: 'Sign errors when factoring -5x and +6.'
      },
      {
        question_text: 'Calculate the area of a circle with radius r = 7 cm.',
        formula: 'A = π * r^2',
        external_link: 'https://cbt.filloptech.com/math/circles',
        option_a: '154 cm²',
        option_b: '44 cm²',
        option_c: '49 cm²',
        option_d: '110 cm²',
        correct_answer: 'A',
        year: '2023',
        difficulty: 'easy',
        question_type: 'normal',
        topic_explanation: 'Circle geometry area formula.',
        correct_explanation: 'A = (22/7) * 7 * 7 = 154 cm².',
        wrong_explanations: 'Confusing circumference C = 2πr with Area A = πr².'
      }
    ];

    if (fileFormat === 'xlsx') {
      const ws = XLSX.utils.json_to_sheet(templateData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'QuestionsTemplate');
      XLSX.writeFile(wb, `${selectedSubject?.name || 'CBT'}_Questions_Template.xlsx`);
    } else {
      const csv = Papa.unparse(templateData);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${selectedSubject?.name || 'CBT'}_Questions_Template.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  // Run Preview Validation
  const handleRunValidation = async () => {
    if (!canDiscardRows()) return;
    if (!selectedSubject || !selectedTopic) {
      showNotification('Please select subject and topic first.', 'error');
      return;
    }

    // Fetch existing question texts to check for DB duplicates
    const uploadVersion = optionUploadVersion.current;
    let existingTexts = new Set<string>();
    try {
      const res = await fetch(`${apiBase}/admin/questions.php?subject_id=${selectedSubject.id}&topic_id=${selectedTopic.id}`);
      const data = await res.json();
      if (data.success && data.questions) {
        existingTexts = new Set(data.questions.map((q: any) => String(q.question_text).toLowerCase().trim()));
      }
    } catch (e) {
      console.error(e);
    }

    // Do not overwrite uploads that started (even if they finished) during the fetch.
    if (!canDiscardRows()) return;
    if (uploadVersion !== optionUploadVersion.current) {
      showNotification('Validation was cancelled because an option image upload started. Re-run validation when ready.', 'error');
      return;
    }
    const validated = validateAndMapRows(
      rawRows,
      columnMapping,
      selectedExamType,
      selectedSubject,
      selectedTopic,
      existingTexts
    );

    setParsedRows(validated);
    setAcknowledgedWarnings(false);
    setStep(5);
  };

  // Selective Import of Valid Rows
  const handleExecuteImport = async (validOnly: boolean = false) => {
    if (!canDiscardRows()) return;
    const rowsToImport = validOnly ? parsedRows.filter(r => r.isValid) : parsedRows;
    if (rowsToImport.length === 0) {
      showNotification('No valid rows available to import.', 'error');
      return;
    }

    setImporting(true);
    setImportProgress(0);

    const batchSize = 200;
    let totalImported = 0;
    let totalSkipped = 0;

    for (let i = 0; i < rowsToImport.length; i += batchSize) {
      const batch = rowsToImport.slice(i, i + batchSize);
      try {
        const res = await fetch(`${apiBase}/admin/questions.php`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('admin_token') || ''}`
          },
          body: JSON.stringify({
            action: 'bulk_import',
            filename: uploadedFile?.name || 'upload.csv',
            subject_id: selectedSubject?.id,
            topic_id: selectedTopic?.id,
            rows: batch
          }),
        });
        const data = await res.json();
        if (data.success) {
          totalImported += data.inserted_count || 0;
          totalSkipped += data.skipped_duplicates || 0;
        }
      } catch (err) {
        console.error(err);
      }
      setImportProgress(Math.min(100, Math.round(((i + batch.length) / rowsToImport.length) * 100)));
    }

    setImporting(false);
    setImportSummary({ imported: totalImported, skipped: totalSkipped });
    onRefreshData();
    setStep(7);
  };

  // Export Errors-Only CSV
  const handleDownloadErrorsCSV = () => {
    const errorRows = parsedRows.filter(r => !r.isValid);
    if (errorRows.length === 0) return;

    const csvData = errorRows.map(r => ({
      row_number: r.row_number,
      errors: r.errors.join(' | '),
      question_text: r.question_text,
      option_a: r.option_a,
      option_b: r.option_b,
      option_c: r.option_c,
      option_d: r.option_d,
      correct_answer: r.correct_answer,
      year: r.year,
      difficulty: r.difficulty,
      question_type: r.question_type
    }));

    const csv = Papa.unparse(csvData);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `import_errors_row_log.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const validCount = parsedRows.filter(r => r.isValid).length;
  const errorCount = parsedRows.filter(r => !r.isValid).length;
  const warningCount = parsedRows.filter(r => r.warnings.length > 0).length;


  // Upload image for a CSV question row
const handleRowImageUpload = async (idx: number, file: File) => {
  const validTypes = [
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/svg+xml'
  ];

  if (!validTypes.includes(file.type)) {
    showNotification(
      'Unsupported file type. Please upload JPEG, PNG, WEBP, GIF, or SVG.',
      'error'
    );
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    showNotification('Image size exceeds maximum limit of 5MB.', 'error');
    return;
  }

  setUploadingImageRow(idx);

  try {
    // First try Cloudinary
    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', 'futyApp');

    let imageUrl = '';

    try {
      const cRes = await fetch(
        'https://api.cloudinary.com/v1_1/dguvkirdr/image/upload',
        {
          method: 'POST',
          body: formData
        }
      );

      const cData = await cRes.json();

      if (cData.secure_url) {
        imageUrl = cData.secure_url;
      }
    } catch (cErr) {
      console.warn(
        'Cloudinary upload failed, falling back to backend upload endpoint',
        cErr
      );
    }

    // Fallback to existing PHP upload action
    if (!imageUrl) {
      const backendFormData = new FormData();
      backendFormData.append('action', 'upload_image');
      backendFormData.append('image', file);

      const bRes = await fetch(`${apiBase}/admin/questions.php`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${localStorage.getItem('admin_token') || ''}`
        },
        body: backendFormData
      });

      const bData = await bRes.json();

      if (bData.success && bData.image_url) {
        imageUrl = bData.image_url;
      } else {
        throw new Error(bData.message || 'Image upload failed');
      }
    }

    // Save the uploaded image URL into this CSV row
    handleRowFieldChange(idx, 'image_url', imageUrl);

    showNotification('Image uploaded successfully!');
  } catch (err: any) {
    showNotification(err.message || 'Failed to upload image.', 'error');
  } finally {
    setUploadingImageRow(null);
  }
};


  const handleRowFieldChange = (idx: number, field: keyof ParsedRow, val: any) => {
    setParsedRows(prev => {
      const updated = [...prev];
      const item = { ...updated[idx], [field]: val };

      const errors: string[] = [];
      if (!String(item.question_text || '').trim()) errors.push('Question text is required');
      if (!String(item.option_a || '').trim()) errors.push('Option A is required');
      if (!String(item.option_b || '').trim()) errors.push('Option B is required');
      if (!String(item.option_c || '').trim()) errors.push('Option C is required');
      if (!String(item.option_d || '').trim()) errors.push('Option D is required');
      if (!['A', 'B', 'C', 'D'].includes(String(item.correct_answer || '').toUpperCase().trim())) {
        errors.push('Correct answer must be A, B, C, or D');
      }
      if (!['easy', 'medium', 'hard'].includes(String(item.difficulty || '').toLowerCase().trim())) {
        errors.push('Difficulty is required');
      }

      item.errors = errors;
      item.isValid = errors.length === 0;
      updated[idx] = item;
      return updated;
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Top Mode Selector Bar */}
      <div
        className="admin-card"
        style={{
          padding: '1rem 1.5rem',
          display: 'flex',
          justify: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          backgroundColor: 'var(--bg-card)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800 }}>Question Upload Mode:</h2>
        </div>

        {/* Segmented Mode Selector Buttons */}
        <div style={{ display: 'inline-flex', background: 'var(--primary-light)', padding: '4px', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
          <button
            type="button"
            disabled={pendingOptionUploadCount > 0}
            onClick={() => { if (canDiscardRows()) setCreationMode('gui'); }}
            style={{
              border: 'none',
              padding: '8px 16px',
              fontSize: '0.88rem',
              fontWeight: 800,
              borderRadius: '8px',
              cursor: 'pointer',
              backgroundColor: creationMode === 'gui' ? 'var(--accent)' : 'transparent',
              color: creationMode === 'gui' ? '#ffffff' : 'var(--text-muted)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.2s ease'
            }}
          >
            <Sparkles size={16} /> GUI Question Builder (Recommended)
          </button>

          <button
            type="button"
            onClick={() => setCreationMode('csv')}
            style={{
              border: 'none',
              padding: '8px 16px',
              fontSize: '0.88rem',
              fontWeight: 800,
              borderRadius: '8px',
              cursor: 'pointer',
              backgroundColor: creationMode === 'csv' ? 'var(--accent)' : 'transparent',
              color: creationMode === 'csv' ? '#ffffff' : 'var(--text-muted)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.2s ease'
            }}
          >
            <FileSpreadsheet size={16} /> Bulk CSV / XLSX Upload
          </button>
        </div>
      </div>

      {/* RENDER GUI QUESTION BUILDER */}
      {creationMode === 'gui' && (
        <QuestionBuilder
          apiBase={apiBase}
          dbSubjects={dbSubjects}
          dbTopics={dbTopics}
          onRefreshData={onRefreshData}
          showNotification={showNotification}
        />
      )}

      {/* RENDER LEGACY / BULK CSV WIZARD */}
      {creationMode === 'csv' && (
        <div className="admin-card" style={{ padding: '2rem' }}>
          <style>{`
            .csv-option-cell { min-width: 200px; vertical-align: top; }
            .csv-option-cell .btn { padding: 4px 8px; font-size: 0.75rem; }
            .csv-option-cell .form-input { font-size: 0.78rem; }
          `}</style>
          {pendingOptionUploadCount > 0 && (
            <div role="status" style={{ marginBottom: '1rem', color: 'var(--warning)', fontWeight: 700 }}>
              {pendingOptionUploadCount} option image upload{pendingOptionUploadCount === 1 ? '' : 's'} in progress. Wait for completion or cancel the uploads before navigating or importing.
            </div>
          )}
          {/* Wizard Progress Stepper Header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '2rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '1rem', flexWrap: 'wrap', gap: '10px' }}>
            <h2 className="card-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Upload size={20} /> Multi-Step Question Upload Wizard
            </h2>
            <div style={{ display: 'flex', gap: '6px', fontSize: '0.8rem', fontWeight: 700 }}>
              {[1, 2, 3, 4, 5, 6, 7].map(s => (
                <span
                  key={s}
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '50%',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justify: 'center',
                    backgroundColor: step === s ? 'var(--primary)' : step > s ? 'var(--success)' : 'var(--primary-light)',
                    color: step >= s ? 'white' : 'var(--text-muted)'
                  }}
                >
                  {s}
                </span>
              ))}
            </div>
          </div>

          {/* STEP 1: Select Exam Type */}
          {step === 1 && (
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '1rem' }}>Step 1: Select Exam Category</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1.5rem' }}>
                Choose the targeted exam framework for this upload batch.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
                {availableExamTypes.map(etype => (
                  <div
                    key={etype}
                    onClick={() => {
                      setSelectedExamType(etype);
                      setSelectedSubject(null);
                      setSelectedTopic(null);
                    }}
                    style={{
                      padding: '1.5rem',
                      borderRadius: '16px',
                      border: selectedExamType === etype ? '2px solid var(--primary)' : '1px solid var(--border-color)',
                      backgroundColor: selectedExamType === etype ? 'var(--primary-light)' : 'var(--bg-card)',
                      cursor: 'pointer',
                      textAlign: 'center',
                      fontWeight: 800,
                      fontSize: '1.2rem',
                      color: selectedExamType === etype ? 'var(--primary)' : 'var(--text-main)',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    {etype}
                  </div>
                ))}
              </div>
              <button
                className="btn btn-primary"
                disabled={!selectedExamType}
                onClick={() => setStep(2)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
              >
                Next: Select Subject <ArrowRight size={18} />
              </button>
            </div>
          )}

          {/* STEP 2: Select Subject */}
          {step === 2 && (
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '1rem' }}>
                Step 2: Select Subject ({selectedExamType})
              </h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1.5rem' }}>
                Choose an existing subject under category <strong>{selectedExamType}</strong>. Subject names are read-only.
              </p>
              <div className="form-group" style={{ maxWidth: '400px', marginBottom: '2rem' }}>
                <label className="form-label">Subject <span style={{ color: 'var(--danger)' }}>*</span></label>
                <select
                  className="form-input"
                  required
                  value={selectedSubject?.id || ''}
                  onChange={(e) => {
                    const sub = dbSubjects.find(s => Number(s.id) === Number(e.target.value));
                    setSelectedSubject(sub || null);
                    setSelectedTopic(null);
                  }}
                >
                  <option value="">-- Select Subject --</option>
                  {filteredSubjects.map(sub => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name} (ID: {sub.id})
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ display: 'flex', gap: '1rem' }}>
                <button className="btn btn-secondary" onClick={() => setStep(1)} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <ArrowLeft size={16} /> Back
                </button>
                <button
                  className="btn btn-primary"
                  disabled={!selectedSubject}
                  onClick={() => {
                    if (!selectedSubject) {
                      showNotification('Please select a subject first.', 'error');
                      return;
                    }
                    setStep(3);
                  }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                >
                  Next: Select/Create Topic <ArrowRight size={18} />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Select or Create Topic */}
          {step === 3 && (
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '1rem' }}>
                Step 3: Select Topic under {selectedSubject?.name}
              </h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1.5rem' }}>
                Select an existing topic or add a new topic inline.
              </p>

              <div style={{ display: 'flex', gap: '1rem', alignItems: 'flex-end', maxWidth: '500px', marginBottom: '2rem' }}>
                <div className="form-group" style={{ flex: 1, margin: 0 }}>
                  <label className="form-label">Topic <span style={{ color: 'var(--danger)' }}>*</span></label>
                  <select
                    className="form-input"
                    required
                    value={selectedTopic?.id || ''}
                    onChange={(e) => {
                      const top = dbTopics.find(t => Number(t.id) === Number(e.target.value));
                      setSelectedTopic(top || null);
                    }}
                  >
                    <option value="">-- Select Topic --</option>
                    {!filteredTopics.some(t => Number(t.id) === Number(selectedTopic?.id)) && selectedTopic && (
                      <option key={selectedTopic.id} value={selectedTopic.id}>{selectedTopic.name}</option>
                    )}
                    {filteredTopics.map(top => (
                      <option key={top.id} value={top.id}>{top.name}</option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setModalSubjectId('');
                    setShowAddTopicModal(true);
                  }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', height: '42px', whiteSpace: 'nowrap' }}
                >
                  <Plus size={16} /> Add Topic
                </button>
              </div>

              {/* Modal for adding new topic inline */}
              {showAddTopicModal && (
                <div
                  className="modal-overlay"
                  onClick={(e) => { if (e.target === e.currentTarget) setShowAddTopicModal(false); }}
                  style={{
                    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                    backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)', zIndex: 1000,
                    display: 'flex', alignItems: 'center', justifyContent: 'center'
                  }}
                >
                  <div className="admin-card" style={{ maxWidth: '680px', width: '92%', maxHeight: '88vh', overflowY: 'auto', padding: '1.75rem', position: 'relative' }}>
                    <button
                      onClick={() => setShowAddTopicModal(false)}
                      style={{ position: 'absolute', top: '16px', right: '16px', background: 'none', border: 'none', fontSize: '18px', fontWeight: 'bold', cursor: 'pointer', color: 'var(--text-muted)' }}
                    >
                      ✕
                    </button>
                    <h3 style={{ marginTop: 0, fontSize: '1.25rem', fontWeight: 800 }}>Create New Topic</h3>
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '1.2rem' }}>
                      Creating a topic under a subject automatically adds it to all exam categories (JAMB, WAEC, NECO).
                    </p>
                    <form onSubmit={handleAddTopic} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                        <div className="form-group" style={{ margin: 0 }}>
                          <label className="form-label">Subject</label>
                          <select
                            className="form-input"
                            value={modalSubjectId}
                            onChange={(e) => setModalSubjectId(Number(e.target.value) || '')}
                            required
                          >
                            <option value="">-- Select Subject --</option>
                            {distinctSubjects.map(s => (
                              <option key={s.id} value={s.id}>{s.name}</option>
                            ))}
                          </select>
                        </div>
                        <div className="form-group" style={{ margin: 0 }}>
                          <label className="form-label">Topic Name</label>
                          <input
                            type="text"
                            className="form-input"
                            placeholder="e.g. Organic Chemistry"
                            value={newTopicName}
                            onChange={(e) => setNewTopicName(e.target.value)}
                            required
                            autoFocus
                          />
                        </div>
                      </div>

                      <div className="form-group" style={{ margin: 0 }}>
                        <label className="form-label">Topic Description / Short Summary (Optional)</label>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="Brief overview or key focus of this topic..."
                          value={newTopicDescription}
                          onChange={(e) => setNewTopicDescription(e.target.value)}
                        />
                      </div>

                      <div className="form-group" style={{ margin: 0 }}>
                        <label className="form-label">Topic Study Material / Detailed Notes (Rich Text &amp; Formulas)</label>
                        <RichTextEditor
                          value={newTopicContent}
                          onChange={setNewTopicContent}
                          placeholder="Write topic notes, key formulas, or lesson content..."
                          rows={5}
                          showMathToolbar
                          showPreview
                          previewTitle="Topic Study Notes Preview"
                        />
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '0.5rem' }}>
                        <button type="button" className="btn btn-secondary" onClick={() => setShowAddTopicModal(false)}>Cancel</button>
                        <button type="submit" className="btn btn-primary" disabled={addingTopic}>
                          {addingTopic ? 'Adding...' : 'Save & Select Topic'}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', gap: '1rem' }}>
                <button className="btn btn-secondary" onClick={() => setStep(2)} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <ArrowLeft size={16} /> Back
                </button>
                <button
                  className="btn btn-primary"
                  disabled={!selectedTopic}
                  onClick={() => {
                    if (selectedTopic) {
                      setStep(4);
                    } else {
                      showNotification('Please select or add a topic first.', 'error');
                    }
                  }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                >
                  Next: Upload File <ArrowRight size={18} />
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: Upload File or Type Raw CSV */}
          {step === 4 && (
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '1rem' }}>Step 4: Upload File or Paste Raw CSV</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1.5rem' }}>
                Target: <strong>{selectedExamType}</strong> → <strong>{selectedSubject?.name}</strong> → <strong>{selectedTopic?.name}</strong>
              </p>

              <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`btn ${inputMode === 'file' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setInputMode('file')}
                >
                  <Upload size={16} /> Upload File (.csv / .xlsx)
                </button>
                <button
                  type="button"
                  className={`btn ${inputMode === 'text' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setInputMode('text')}
                >
                  <FileText size={16} /> Type / Paste Raw CSV Text
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleDownloadTemplate}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <Download size={16} /> Download Expected Template ({fileFormat.toUpperCase()})
                </button>
              </div>

              {inputMode === 'file' ? (
                <div className="form-group" style={{ maxWidth: '500px', marginBottom: '2rem' }}>
                  <label className="form-label">Select File (.csv or .xlsx)</label>
                  <input
                    type="file"
                    accept=".csv, .xlsx, .xls"
                    className="form-input"
                    onChange={handleFileChange}
                  />
                </div>
              ) : (
                <div className="form-group" style={{ marginBottom: '2rem' }}>
                  <label className="form-label">Type / Paste Raw CSV Content</label>
                  <textarea
                    className="textarea-csv"
                    placeholder={'id,exam_type,subject_id,year,topic_id,difficulty,question_type,question_text,formula,external_link,option_a,option_b,option_c,option_d,correct_answer,topic_explanation,correct_explanation,wrong_explanations'}
                    value={rawCsvText}
                    onChange={(e) => handleRawCsvTextChange(e.target.value)}
                    style={{ height: '220px' }}
                  />
                </div>
              )}

              {rawRows.length > 0 && (
                <div style={{ marginBottom: '1.5rem', background: 'var(--primary-light)', padding: '1rem', borderRadius: '12px' }}>
                  <strong>Loaded {rawRows.length} raw data rows</strong> with detected headers:
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                    {rawHeaders.join(', ')}
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', gap: '1rem' }}>
                <button className="btn btn-secondary" onClick={() => setStep(3)} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <ArrowLeft size={16} /> Back
                </button>
                <button
                  className="btn btn-primary"
                  disabled={rawRows.length === 0}
                  onClick={handleRunValidation}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                >
                  Next: Column Mapping &amp; Validation Preview <ArrowRight size={18} />
                </button>
              </div>
            </div>
          )}

          {/* STEP 5: Preview & Validate */}
          {step === 5 && (
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '1rem' }}>Step 5: Validation Preview &amp; Header Mapping (Editable)</h3>

              {/* Blank Cell Count Summary Banner */}
              <div style={{
                display: 'flex', gap: '1.5rem', marginBottom: '1.5rem', flexWrap: 'wrap',
                background: 'var(--bg-main)', padding: '1rem 1.5rem', borderRadius: '12px', border: '1px solid var(--border-color)'
              }}>
                <div>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Total Parsed Rows:</span>
                  <div style={{ fontSize: '1.2rem', fontWeight: 800 }}>{parsedRows.length}</div>
                </div>
                <div>
                  <span style={{ fontSize: '0.8rem', color: 'var(--success)' }}>Ready to Import:</span>
                  <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--success)' }}>{validCount}</div>
                </div>
                <div>
                  <span style={{ fontSize: '0.8rem', color: 'var(--danger)' }}>Rows with Errors:</span>
                  <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--danger)' }}>{errorCount}</div>
                </div>
                <div>
                  <span style={{ fontSize: '0.8rem', color: 'var(--warning)' }}>Soft Warnings:</span>
                  <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--warning)' }}>{warningCount}</div>
                </div>
              </div>

              {/* Column Mapping Section if headers differ */}
              <details style={{ marginBottom: '1.5rem', background: 'var(--primary-light)', padding: '1rem', borderRadius: '12px' }}>
                <summary style={{ fontWeight: 700, cursor: 'pointer' }}>Adjust Detected Column Mapping</summary>
                <div style={{ overflowX: 'auto', paddingBottom: '0.5rem' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', marginTop: '1rem', minWidth: '600px' }}>
                    {['id', 'exam_type', 'subject_id', 'topic_id', 'question_text', 'formula', 'external_link', 'image_url', 'option_a', 'option_b', 'option_c', 'option_d', 'correct_answer', 'year', 'difficulty', 'question_type', 'topic_explanation', 'correct_explanation', 'wrong_explanations'].map(field => (
                      <div key={field} className="form-group" style={{ margin: 0 }}>
                        <label className="form-label" style={{ fontSize: '11px' }}>{field}</label>
                        <select
                          className="form-input"
                          value={columnMapping[field] || ''}
                          onChange={(e) => {
                            const newM = { ...columnMapping, [field]: e.target.value };
                            setColumnMapping(newM);
                          }}
                        >
                          <option value="">-- Ignore / Unmapped --</option>
                          {rawHeaders.map(h => (
                            <option key={h} value={h}>{h}</option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
                <button className="btn btn-secondary" disabled={pendingOptionUploadCount > 0} onClick={handleRunValidation} style={{ marginTop: '1rem', fontSize: '0.85rem' }}>
                  Re-run Validation with New Mapping
                </button>
              </details>

              {/* Mandatory Checkbox for soft warnings */}
              {warningCount > 0 && (
                <div style={{
                  backgroundColor: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.3)',
                  padding: '1rem', borderRadius: '12px', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '12px'
                }}>
                  <input
                    type="checkbox"
                    id="ackWarnings"
                    checked={acknowledgedWarnings}
                    onChange={(e) => setAcknowledgedWarnings(e.target.checked)}
                    style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                  />
                  <label htmlFor="ackWarnings" style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--warning)', cursor: 'pointer' }}>
                    I acknowledge the soft warnings ({warningCount} rows have blank explanations or potential duplicate questions in DB).
                  </label>
                </div>
              )}

              {/* Validation Results Table with Editable Textboxes & subject [exam_category] format (no ID column) */}
              <div style={{ maxHeight: '500px', overflowY: 'auto', overflowX: 'auto', marginBottom: '2rem', border: '1px solid var(--border-color)', borderRadius: '12px' }}>
                <table style={{ fontSize: '0.8rem', width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th style={{ whiteSpace: 'nowrap' }}>Row</th>
                      <th style={{ whiteSpace: 'nowrap' }}>Status</th>
                      <th style={{ whiteSpace: 'nowrap' }}>Subject [Exam Category]</th>
                      <th style={{ whiteSpace: 'nowrap' }}>Topic</th>
                      <th style={{ whiteSpace: 'nowrap' }}>Year</th>
                      <th style={{ whiteSpace: 'nowrap' }}>Difficulty</th>
                      <th style={{ whiteSpace: 'nowrap' }}>Question Type</th>
                      <th style={{ minWidth: '220px' }}>Question Text</th>
                      <th style={{ minWidth: '140px' }}>Formula</th>
                      <th style={{ minWidth: '120px' }}>Attached Image</th>
                      <th style={{ minWidth: '140px' }}>External Link</th>
                      <th style={{ minWidth: '120px' }}>Option A</th>
                      <th style={{ minWidth: '120px' }}>Option B</th>
                      <th style={{ minWidth: '120px' }}>Option C</th>
                      <th style={{ minWidth: '120px' }}>Option D</th>
                      <th style={{ whiteSpace: 'nowrap' }}>Correct Answer</th>
                      <th style={{ minWidth: '160px' }}>Topic Explanation</th>
                      <th style={{ minWidth: '160px' }}>Correct Explanation</th>
                      <th style={{ minWidth: '160px' }}>Wrong Explanations</th>
                      <th style={{ minWidth: '180px' }}>Issues / Warnings</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsedRows.map((r, idx) => {
                      const subName = selectedSubject?.name || r.subject_name || 'Subject';
                      const catName = r.exam_type || selectedExamType || 'JAMB';
                      const subjectDisplay = `${subName} [${catName}]`;

                      return (
                        <tr key={r.row_number}>
                          <td style={{ whiteSpace: 'nowrap' }}><strong>Row {r.row_number}</strong></td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            {r.isValid ? (
                              <span className="badge badge-success" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <CheckCircle size={12} /> Ready
                              </span>
                            ) : (
                              <span className="badge badge-danger" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <XCircle size={12} /> Invalid
                              </span>
                            )}
                          </td>
                          <td style={{ whiteSpace: 'nowrap', fontWeight: 700, color: 'var(--accent)' }}>
                            {subjectDisplay}
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>{selectedTopic?.name || r.topic_name || `Topic #${r.topic_id}`}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <input
                              type="number"
                              className="form-input"
                              style={{ width: '70px', padding: '2px 4px', fontSize: '0.78rem' }}
                              value={r.year || 2024}
                              onChange={(e) => handleRowFieldChange(idx, 'year', parseInt(e.target.value) || 2024)}
                            />
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <select
                              className="form-input"
                              required
                              style={{ padding: '2px 4px', fontSize: '0.78rem' }}
                              value={r.difficulty || ''}
                              onChange={(e) => handleRowFieldChange(idx, 'difficulty', e.target.value)}
                            >
                              <option value="">-- Select --</option>
                              <option value="easy">easy</option>
                              <option value="medium">medium</option>
                              <option value="hard">hard</option>
                            </select>
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <select
                              className="form-input"
                              style={{ padding: '2px 4px', fontSize: '0.78rem' }}
                              value={r.question_type || 'normal'}
                              onChange={(e) => handleRowFieldChange(idx, 'question_type', e.target.value)}
                            >
                              <option value="normal">normal</option>
                              <option value="sample">sample</option>
                            </select>
                          </td>
                          <td>
                            <textarea
                              className="form-input"
                              style={{ width: '100%', minWidth: '220px', minHeight: '50px', fontSize: '0.78rem', resize: 'vertical' }}
                              value={r.question_text || ''}
                              onChange={(e) => handleRowFieldChange(idx, 'question_text', e.target.value)}
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              className="form-input"
                              style={{ width: '100%', minWidth: '130px', fontSize: '0.78rem' }}
                              value={r.formula || ''}
                              onChange={(e) => handleRowFieldChange(idx, 'formula', e.target.value)}
                            />
                            {r.formula && (
                              <div style={{ marginTop: '4px', fontSize: '0.75rem', background: 'var(--bg-card)', padding: '2px 4px', borderRadius: '4px' }}>
                                <MathRenderer text={r.formula} />
                              </div>
                            )}
                          </td>
                         <td style={{ minWidth: '140px' }}>
  {r.image_url ? (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'flex-start' }}>
      <img
        src={
          r.image_url.startsWith('http')
            ? r.image_url
            : `https://cbt.filloptech.com/${r.image_url}`
        }
        alt="Question Visual"
        style={{
          maxHeight: '60px',
          maxWidth: '100px',
          objectFit: 'contain',
          borderRadius: '4px'
        }}
      />

      <button
        type="button"
        className="btn btn-danger"
        style={{ padding: '3px 8px', fontSize: '0.72rem' }}
        onClick={() => handleRowFieldChange(idx, 'image_url', '')}
      >
        Remove Image
      </button>
    </div>
  ) : (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml"
        id={`csv_image_${idx}`}
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0];

          if (file) {
            handleRowImageUpload(idx, file);
          }

          // Allow selecting the same file again
          e.target.value = '';
        }}
      />

      <label
        htmlFor={`csv_image_${idx}`}
        className="btn btn-secondary"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '5px',
          cursor: 'pointer',
          fontSize: '0.75rem',
          padding: '5px 8px',
          whiteSpace: 'nowrap'
        }}
      >
        <Upload size={13} />
        {uploadingImageRow === idx ? 'Uploading...' : 'Upload Image'}
      </label>

      <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
        Max 5MB
      </span>
    </div>
  )}
</td>
                          <td>
                            <input
                              type="text"
                              className="form-input"
                              style={{ width: '100%', minWidth: '130px', fontSize: '0.78rem' }}
                              value={r.external_link || ''}
                              onChange={(e) => handleRowFieldChange(idx, 'external_link', e.target.value)}
                            />
                          </td>
                          {(['option_a', 'option_b', 'option_c', 'option_d'] as const).map(field => (
                            <td key={field} className="csv-option-cell">
                              <OptionImageInput
                                label={`Row ${r.row_number} Option ${field.slice(-1).toUpperCase()}`}
                                value={r[field] || ''}
                                onChange={value => handleRowFieldChange(idx, field, value)}
                                showNotification={showNotification}
                                onUploadStateChange={uploading => handleOptionUploadStateChange(`${idx}:${field}`, uploading)}
                              />
                            </td>
                          ))}
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <select
                              className="form-input"
                              required
                              style={{ width: '80px', padding: '2px 4px', fontSize: '0.78rem', fontWeight: 800 }}
                              value={r.correct_answer || ''}
                              onChange={(e) => handleRowFieldChange(idx, 'correct_answer', e.target.value.toUpperCase())}
                            >
                              <option value="">-- Select --</option>
                              <option value="A">A</option>
                              <option value="B">B</option>
                              <option value="C">C</option>
                              <option value="D">D</option>
                            </select>
                          </td>
                          <td>
                            <textarea
                              className="form-input"
                              style={{ width: '100%', minWidth: '160px', minHeight: '40px', fontSize: '0.78rem', resize: 'vertical' }}
                              value={r.topic_explanation || ''}
                              onChange={(e) => handleRowFieldChange(idx, 'topic_explanation', e.target.value)}
                            />
                          </td>
                          <td>
                            <textarea
                              className="form-input"
                              style={{ width: '100%', minWidth: '160px', minHeight: '40px', fontSize: '0.78rem', resize: 'vertical' }}
                              value={r.correct_explanation || ''}
                              onChange={(e) => handleRowFieldChange(idx, 'correct_explanation', e.target.value)}
                            />
                          </td>
                          <td>
                            <textarea
                              className="form-input"
                              style={{ width: '100%', minWidth: '160px', minHeight: '40px', fontSize: '0.78rem', resize: 'vertical' }}
                              value={r.wrong_explanations || ''}
                              onChange={(e) => handleRowFieldChange(idx, 'wrong_explanations', e.target.value)}
                            />
                          </td>
                          <td style={{ minWidth: '180px' }}>
                            {r.errors.length > 0 && (
                              <div style={{ color: 'var(--danger)', fontWeight: 600 }}>{r.errors.join('; ')}</div>
                            )}
                            {r.warnings.length > 0 && (
                              <div style={{ color: 'var(--warning)', fontSize: '11px' }}>{r.warnings.join('; ')}</div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div style={{
                position: 'sticky', bottom: '0', backgroundColor: 'var(--bg-card)', padding: '1rem 0 0 0',
                borderTop: '1px solid var(--border-color)', zIndex: 10, display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap'
              }}>
                <div style={{ display: 'flex', gap: '1rem' }}>
                  <button className="btn btn-secondary" disabled={pendingOptionUploadCount > 0} onClick={() => { if (canDiscardRows()) setStep(4); }} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <ArrowLeft size={16} /> Back
                  </button>
                  {errorCount > 0 && (
                    <button className="btn btn-secondary" onClick={handleDownloadErrorsCSV} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <Download size={16} /> Download Errors-Only CSV
                    </button>
                  )}
                </div>

                <button
                  className="btn btn-primary"
                  disabled={pendingOptionUploadCount > 0 || (warningCount > 0 && !acknowledgedWarnings) || validCount === 0}
                  onClick={() => { if (canDiscardRows()) setStep(6); }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                >
                  Next: Confirm &amp; Import ({validCount} valid rows) <ArrowRight size={18} />
                </button>
              </div>
            </div>
          )}

          {/* STEP 6: Confirm & Batched Import */}
          {step === 6 && (
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '1rem' }}>Step 6: Confirmation</h3>
              <div style={{ backgroundColor: 'var(--primary-light)', padding: '1.5rem', borderRadius: '16px', marginBottom: '2rem' }}>
                <h4 style={{ margin: 0, color: 'var(--primary)', fontSize: '1.1rem' }}>
                  You are about to import {validCount} questions into:
                </h4>
                <p style={{ margin: '8px 0 0 0', fontSize: '1rem', fontWeight: 700 }}>
                  {selectedExamType} → {selectedSubject?.name} → {selectedTopic?.name}
                </p>
                {errorCount > 0 && (
                  <p style={{ margin: '8px 0 0 0', fontSize: '0.85rem', color: 'var(--danger)', fontWeight: 600 }}>
                    Note: {errorCount} invalid rows will be skipped. You can separately fix and re-upload them.
                  </p>
                )}
              </div>

              {importing && (
                <div style={{ marginBottom: '2rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: 700, marginBottom: '6px' }}>
                    <span>Importing batched question payload...</span>
                    <span>{importProgress}%</span>
                  </div>
                  <div style={{ width: '100%', height: '10px', backgroundColor: 'var(--border-color)', borderRadius: '5px', overflow: 'hidden' }}>
                    <div style={{ width: `${importProgress}%`, height: '100%', backgroundColor: 'var(--success)', transition: 'width 0.3s ease' }}></div>
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', gap: '1rem' }}>
                <button className="btn btn-secondary" disabled={importing} onClick={() => setStep(5)} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <ArrowLeft size={16} /> Back
                </button>
                <button
                  className="btn btn-success"
                  disabled={importing || pendingOptionUploadCount > 0}
                  onClick={() => handleExecuteImport(true)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                >
                  <Upload size={18} /> Confirm &amp; Import Valid Rows Now
                </button>
              </div>
            </div>
          )}

          {/* STEP 7: Result Screen */}
          {step === 7 && (
            <div style={{ textAlign: 'center', padding: '2rem 1rem' }}>
              <div style={{
                width: '64px', height: '64px', borderRadius: '50%', backgroundColor: 'rgba(16, 185, 129, 0.15)',
                color: 'var(--success)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem'
              }}>
                <CheckCircle size={36} />
              </div>
              <h3 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '0.5rem' }}>Import Completed!</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', marginBottom: '2rem' }}>
                Successfully inserted <strong>{importSummary?.imported}</strong> questions into {selectedSubject?.name} ({selectedTopic?.name}).
                {importSummary?.skipped ? ` Skipped ${importSummary.skipped} duplicate questions.` : ''}
              </p>

              <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem' }}>
                <button
                  className="btn btn-primary"
                  disabled={pendingOptionUploadCount > 0}
                  onClick={() => {
                    if (!canDiscardRows()) return;
                    setStep(4);
                    setUploadedFile(null);
                    setRawRows([]);
                    setParsedRows([]);
                  }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                >
                  <RefreshCw size={16} /> Upload Another File for Same Subject/Topic
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
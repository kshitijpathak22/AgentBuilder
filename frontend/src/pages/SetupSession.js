import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getSessions,
  getRealtimeLanguages,
  createSession,
  uploadSingleDocument,
  uploadMultipleDocuments,
  combineDocuments,
  createSummary,
  deletePersona,
  getPersonas,
  prepareConversation,
  ApiError
} from '../services/api';
import useSessionStore from '../store/sessionStore';
import { AVATAR_MODELS, loadClip, preloadAvatarClips } from '../services/avatarClips';
import PersonaForm from '../components/PersonaForm';
import { INDUSTRIES, SERVICE_LINES, startersFor } from '../data/situations';
import '../styles/setup-session.css';
import '../styles/personas.css';

// Regional Indian languages (other than Hindi) are hidden for now; the backend still supports them.
const SHOW_REGIONAL_LANGUAGES = false;

// Difficulty suggestion from the user's latest evaluated sessions at the level they practise most recently.
const DIFFICULTY_LEVELS = ['Easy', 'Medium', 'Hard', 'Expert'];
const SUGGEST_STREAK = 3; // sessions needed before suggesting anything
const STEP_UP_SCORE = 75; // every one of them at least this -> suggest the next level
const STEP_DOWN_AVERAGE = 40; // their average below this -> suggest the level below

function suggestDifficulty(sessions) {
  const evaluated = (sessions || []).filter(s => (s.evaluation || s.average_score) && DIFFICULTY_LEVELS.includes(s.difficulty_level));
  if (evaluated.length === 0) return null;
  const level = evaluated[0].difficulty_level; // sessions arrive newest first
  const recent = evaluated.filter(s => s.difficulty_level === level).slice(0, SUGGEST_STREAK);
  if (recent.length < SUGGEST_STREAK) return null;
  const scores = recent.map(s => Math.round(s.average_score || 0));
  const average = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
  const index = DIFFICULTY_LEVELS.indexOf(level);
  if (scores.every(score => score >= STEP_UP_SCORE) && index < DIFFICULTY_LEVELS.length - 1) {
    const next = DIFFICULTY_LEVELS[index + 1];
    return { level: next, message: `You scored ${STEP_UP_SCORE}+ in your last ${SUGGEST_STREAK} ${level} sessions. Ready to try ${next}?` };
  }
  if (average < STEP_DOWN_AVERAGE && index > 0) {
    const easier = DIFFICULTY_LEVELS[index - 1];
    return { level: easier, message: `Your last ${SUGGEST_STREAK} ${level} sessions averaged ${average}. A round of ${easier} could help you build up.` };
  }
  return null;
}
const SetupSession = () => {
  // Download the avatar clips while the user configures the session, so the session starts smoothly.
  useEffect(() => { preloadAvatarClips(); }, []);
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const setSession = useSessionStore(state => state.setSession);
  const setDocumentData = useSessionStore(state => state.setDocumentData || ((data) => data));
  const avatarStyle = useSessionStore(state => state.avatarStyle);
  const setAvatarStyle = useSessionStore(state => state.setAvatarStyle);

  // Form state (local UI state)
  const [difficulty, setDifficulty] = useState('Easy');
  const [suggestionDismissed, setSuggestionDismissed] = useState(false);
  const { data: recentSessions } = useQuery({
    queryKey: ['difficulty-suggestion'],
    queryFn: () => getSessions({ limit: 30 }),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  });
  const suggestion = suggestDifficulty(recentSessions);
  // Languages no voice provider on the server can hear (e.g. French on Devnagri without Azure) are hidden.
  const { data: languageInfo } = useQuery({
    queryKey: ['realtime-languages'],
    queryFn: getRealtimeLanguages,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  const unavailableLanguages = new Set(languageInfo?.unavailable || []);
  const queryClient = useQueryClient();
  const { data: personas, isError: personasFailed } = useQuery({
    queryKey: ['personas'],
    queryFn: getPersonas,
    refetchOnWindowFocus: false,
  });
  const [selectedPersonaId, setSelectedPersonaId] = useState(null);
  const selectedPersona = personas?.find(p => p.persona_id === selectedPersonaId) || personas?.[0] || null;

  // With the 3D avatar chosen, start downloading the model this persona will most likely use (as on the session page).
  const likelyAvatarGender = selectedPersona?.profile?.voice_gender
    || ((difficulty === 'Medium' || difficulty === 'Expert') ? 'female' : 'male');
  useEffect(() => {
    if (avatarStyle === '3d') loadClip(AVATAR_MODELS[likelyAvatarGender]).catch(() => {});
  }, [avatarStyle, likelyAvatarGender]);
  const [personaForm, setPersonaForm] = useState(null); // null: closed, {}: new persona, { persona }: editing
  const [situation, setSituation] = useState('');
  const [objective, setObjective] = useState('');
  const [serviceLine, setServiceLine] = useState('');
  const [industry, setIndustry] = useState('');
  const [responseLanguage, setResponseLanguage] = useState('auto');
  useEffect(() => {
    if (unavailableLanguages.has(responseLanguage)) setResponseLanguage('auto');
    // eslint-disable-next-line
  }, [languageInfo]);
  
  // Document upload state (local UI state)
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [documentDataLocal, setDocumentDataLocal] = useState(null);
  const [uploadError, setUploadError] = useState(null);  
  // Session creation state
  const [sessionError, setSessionError] = useState(null);
  const [preparing, setPreparing] = useState(false);
  const [comingSoon, setComingSoon] = useState(false);
  const comingSoonTimerRef = useRef(null);

  const showComingSoon = () => {
    setComingSoon(true);
    clearTimeout(comingSoonTimerRef.current);
    comingSoonTimerRef.current = setTimeout(() => setComingSoon(false), 2000);
  };

  useEffect(() => {
    // Clear any lingering document data from previous sessions when entering setup
    setDocumentData(null);
    setDocumentDataLocal(null);
    setUploadedFiles([]);
    return () => clearTimeout(comingSoonTimerRef.current);
  }, [setDocumentData]);

  // React Query mutations for API calls
  const uploadMutation = useMutation({
    mutationFn: async (files) => {
      if (files.length === 1) {
        return uploadSingleDocument(files[0]);
      } else {
        return uploadMultipleDocuments(files);
      }
    },
    onSuccess: (data) => {
      console.log('Upload successful:', data);
    },
    onError: (error) => {
      console.error('Upload error:', error);
    }
  });

  const combineMutation = useMutation({
    mutationFn: combineDocuments,
    onSuccess: (data) => {
      console.log('Combine successful:', data);
    }
  });

  const summaryMutation = useMutation({
    mutationFn: createSummary,
    onSuccess: (data) => {
      console.log('Summary successful:', data);
    }
  });

  const createSessionMutation = useMutation({
    mutationFn: createSession,
    onSuccess: (data) => {
      console.log('Session created:', data);
    }
  });

  const difficultyOptions = [
    {
      id: 'Easy',
      name: 'Supportive',
      label: 'EASY',
      labelClass: 'difficulty-badge-easy',
      features: [
        'Open and friendly',
        'Simple questions',
        'One mild concern at most',
        'Good for a first try'
      ]
    },
    {
      id: 'Medium',
      name: 'Cautious',
      label: 'MEDIUM',
      labelClass: 'difficulty-badge-medium',
      features: [
        'Civil but careful',
        'Realistic concerns',
        'Asks for examples',
        'Good for building skill'
      ]
    },
    {
      id: 'Hard',
      name: 'Resistant',
      label: 'HARD',
      labelClass: 'difficulty-badge-hard',
      features: [
        'Guarded or defensive',
        'Returns to dodged points',
        'Wants specifics',
        'For experienced speakers'
      ]
    },
    {
      id: 'Expert',
      name: 'Most demanding',
      label: 'EXPERT',
      labelClass: 'difficulty-badge-expert',
      features: [
        'Hides the real concern',
        'Tests your consistency',
        'Politics and emotion',
        'For real mastery'
      ]
    }
  ];

  // Document upload handler using React Query mutations
  const handleFileSelect = async (event) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;
  
    // Reset states
    setUploadError(null);
    setDocumentDataLocal(null);
    setUploadedFiles(Array.from(files));

    // Use the upload mutation
    uploadMutation.mutate(Array.from(files), {
      onSuccess: async (uploadResult) => {
        try {
          // Check for upload errors even if HTTP status was OK
          if (uploadResult.error) {
            const errorMsg = typeof uploadResult.error === 'object'
              ? JSON.stringify(uploadResult.error)
              : uploadResult.error;
            throw new Error(`Upload failed: ${errorMsg}`);
          }
      
          // Extract processed files from upload result
          let processedFiles;
          if (files.length === 1) {
            processedFiles = { [files[0].name]: uploadResult.content || uploadResult };
          } else {
            processedFiles = uploadResult.processed_files || uploadResult;
            // Stop on any file that could not be read, rather than summarising its error text
            const failed = Object.entries(processedFiles).filter(([, text]) => typeof text === 'string' && text.startsWith('Error: '));
            if (failed.length > 0) {
              throw new Error(failed.map(([name, text]) => `${name}: ${text.slice('Error: '.length)}`).join(' '));
            }
          }
      
          // Step 2: Combine processed documents
          const combineResult = await combineMutation.mutateAsync(processedFiles);
          if (combineResult.error) {
            const errorMsg = typeof combineResult.error === 'object'
              ? JSON.stringify(combineResult.error)
              : combineResult.error;
            throw new Error(`Document combine failed: ${errorMsg}`);
          }
          const combinedContent = combineResult.combined_content || combineResult.content;
      
          // Step 3: Generate the summary and pre-read
          const summaryResult = await summaryMutation.mutateAsync(combinedContent);
          if (summaryResult.error) {
            const errorMsg = typeof summaryResult.error === 'object'
              ? JSON.stringify(summaryResult.error)
              : summaryResult.error;
            throw new Error(`Summary generation failed: ${errorMsg}`);
          }
          const summary = summaryResult.summary || summaryResult.text;
      
          // Update document data with all processed information
          const docData = {
            combined_content: combinedContent,
            summary,
            pre_read: summaryResult.pre_read || '',
            processed_files: processedFiles,
            files: Array.from(files)
          };
          setDocumentDataLocal(docData);
          // Save to Zustand store
          useSessionStore.getState().setDocumentData?.(docData);
        } catch (error) {
          handleUploadError(error);
        }
      },
      onError: (error) => {
        handleUploadError(error);
      }
    });
  };

  const handleUploadError = (error) => {
    setUploadedFiles([]);
    setDocumentDataLocal(null);
    setDocumentData(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    
    // Log full error to browser console for debugging
    console.error('Document processing error:', error);
    if (error instanceof ApiError) {
      console.error('API Error details:', {
        message: error.message,
        status: error.status,
        data: error.data
      });
    }
    
    let errorMessage = 'Unknown error';
    if (error instanceof ApiError) {
      if (typeof error.message === 'object') {
        errorMessage = JSON.stringify(error.message);
      } else if (error.data) {
        const data = error.data;
        errorMessage = typeof data === 'object'
          ? JSON.stringify(data)
          : (data?.detail || data?.message || error.message);
      } else {
        errorMessage = error.message || `HTTP ${error.status}`;
      }
    } else if (error instanceof Error) {
      errorMessage = error.message || 'Unknown error occurred';
    } else {
      errorMessage = typeof error === 'object'
        ? JSON.stringify(error)
        : String(error);
    }
    
    setUploadError(`Failed to process document: ${errorMessage}`);
  };

  // Handle drag and drop
  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const files = e.dataTransfer.files;
    if (files.length > 0 && fileInputRef.current) {
      // Create a new DataTransfer to set files
      const dataTransfer = new DataTransfer();
      Array.from(files).forEach(file => dataTransfer.items.add(file));
      fileInputRef.current.files = dataTransfer.files;
      handleFileSelect({ target: { files: dataTransfer.files } });
    }
  };

  const handlePersonaSaved = (saved) => {
    setSelectedPersonaId(saved.persona_id);
    setPersonaForm(null);
    queryClient.invalidateQueries({ queryKey: ['personas'] });
  };

  const handleDeletePersona = async (target) => {
    if (!window.confirm(`Delete the persona "${target.profile.name}"? Past sessions with it are kept.`)) return;
    try {
      await deletePersona(target.persona_id);
    } catch (error) {
      setSessionError(`Could not delete the persona: ${error.message}`);
    }
    queryClient.invalidateQueries({ queryKey: ['personas'] });
  };

  const applyStarter = (starter) => {
    setSituation(starter.situation);
    setObjective(starter.objective);
  };

  // Prepares the counterpart, saves the session, then opens it.
  const handleStartSession = async () => {
    if (!selectedPersona) {
      setSessionError('Create a persona first: who do you want to talk to?');
      return;
    }
    if (!situation.trim()) {
      setSessionError('Describe what the conversation is about.');
      return;
    }

    setSessionError(null);
    setPreparing(true);

    const { profile } = selectedPersona;
    const brief = { persona: profile, situation, objective, service_line: serviceLine, industry };
    let playbook = null;
    try {
      playbook = (await prepareConversation({ brief, difficulty_level: difficulty })).playbook;
    } catch (error) {
      console.warn('Preparing the counterpart failed; starting from the description alone:', error);
    }
    setPreparing(false);

    const sessionData = {
      session_id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      difficulty_level: difficulty,
      scenario_type: situation.trim().slice(0, 255),
      business_context: serviceLine || null,
      client_persona: profile.name === profile.role ? profile.name : `${profile.name} (${profile.role})`,
      industry: industry || null,
      response_language: responseLanguage,
      document_alignment: null,
      average_score: null,
      brief: { ...brief, playbook }
    };

    createSessionMutation.mutate(sessionData, {
      onSuccess: () => {
        // Store session data in Zustand store (persisted to localStorage automatically)
        setSession(sessionData, documentDataLocal);
        navigate('/session');
      },
      onError: (error) => {
        if (error instanceof ApiError) {
          setSessionError(`Failed to create session: ${error.message}`);
        } else {
          setSessionError('Could not start session. Please try again later.');
        }
      }
    });
  };

  return (
    <div className="setup-session">
      <div className="setup-header">
        <div>
          <h1>Practice Session</h1>
          <p className="setup-subtitle">Configure your practice sessions with AI to refine your skills and achieve mastery.</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
          <div className="header-actions">
            <button className="how-to-btn" onClick={showComingSoon}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10"></circle>
                <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>
                <line x1="12" y1="17" x2="12.01" y2="17"></line>
              </svg>
            How to use
          </button>
          <button className="profile-btn" onClick={showComingSoon}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
              <circle cx="12" cy="7" r="4"></circle>
            </svg>
            Profile Configure
          </button>
          </div>
        </div>
      </div>

      {comingSoon && (
        <div className="coming-soon-popup">
          Coming Soon
        </div>
      )}

      <section className="setup-step" aria-labelledby="setup-who">
        <h3 id="setup-who">1. Who do you want to talk to?</h3>
        <p className="section-subtitle">Create anyone: a client, a colleague, your manager, someone you are coaching. Start blank or from a template.</p>
        {personasFailed && <div className="state-panel-error-inline" role="alert">Your personas could not be loaded. Please refresh the page.</div>}
        <div className="persona-grid">
          {(personas || []).map((p) => (
            <div key={p.persona_id} className={`persona-card ${selectedPersona?.persona_id === p.persona_id ? 'selected' : ''}`}>
              <button type="button" className="persona-card-main" aria-pressed={selectedPersona?.persona_id === p.persona_id}
                onClick={() => setSelectedPersonaId(p.persona_id)}>
                <strong>{p.profile.name}</strong>
                {p.profile.role !== p.profile.name && <span>{p.profile.role}</span>}
                <span>They are: {p.profile.relationship}</span>
                <span>You are: {p.profile.user_role}</span>
              </button>
              <div className="persona-card-actions">
                <button type="button" aria-label={`Edit ${p.profile.name}`} onClick={() => setPersonaForm({ persona: p })}>Edit</button>
                <button type="button" aria-label={`Delete ${p.profile.name}`} onClick={() => handleDeletePersona(p)}>Delete</button>
              </div>
            </div>
          ))}
          <button type="button" className="persona-card create" onClick={() => setPersonaForm({})}>
            <b aria-hidden="true">+</b> Create a persona
          </button>
        </div>
        <div className="avatar-style" role="radiogroup" aria-labelledby="avatar-style-label">
          <span id="avatar-style-label">Avatar</span>
          {[
            ['video', 'Video', 'Realistic recorded presenter'],
            ['3d', '3D', 'Animated character with lip sync'],
          ].map(([id, name, hint]) => (
            <button key={id} type="button" role="radio" aria-checked={avatarStyle === id}
              className={`avatar-style-option ${avatarStyle === id ? 'selected' : ''}`} onClick={() => setAvatarStyle(id)}>
              <strong>{name}</strong>
              <span>{hint}</span>
            </button>
          ))}
          <small>Male or female follows the persona's voice.</small>
        </div>
      </section>

      <section className="setup-step" aria-labelledby="setup-what">
        <h3 id="setup-what">2. What is the conversation about?</h3>
        <p className="section-subtitle">Use your own words. Your goal stays hidden from the persona and is used to evaluate you.</p>
        <div className="situation-grid">
          <label className="persona-field">
            <span>Your service line</span>
            <input type="text" list="service-lines" value={serviceLine} maxLength={120} placeholder="Type or choose: Audit, Tax, Cyber…"
              onChange={(e) => setServiceLine(e.target.value)} />
            <datalist id="service-lines">{SERVICE_LINES.map((item) => <option key={item} value={item} />)}</datalist>
          </label>
          <label className="persona-field">
            <span>Industry</span>
            <input type="text" list="industries" value={industry} maxLength={120} placeholder="Type or choose an industry"
              onChange={(e) => setIndustry(e.target.value)} />
            <datalist id="industries">{INDUSTRIES.map((item) => <option key={item} value={item} />)}</datalist>
          </label>
          <label className="persona-field">
            <span>Conversation language</span>
            <select value={responseLanguage} onChange={(e) => setResponseLanguage(e.target.value)}>
              <option value="auto">Auto (match the speaker's language)</option>
              <option value="en">English</option>
              {!unavailableLanguages.has('fr') && <option value="fr">French (Français)</option>}
              {!unavailableLanguages.has('de') && <option value="de">German (Deutsch)</option>}
              {!unavailableLanguages.has('es') && <option value="es">Spanish (Español)</option>}
              {!unavailableLanguages.has('it') && <option value="it">Italian (Italiano)</option>}
              <option value="hi">Hindi / Hinglish</option>
              {SHOW_REGIONAL_LANGUAGES && (
                <>
                <option value="gu">Gujarati (ગુજરાતી)</option>
                <option value="mr">Marathi (मराठी)</option>
                <option value="ta">Tamil (தமிழ்)</option>
                <option value="te">Telugu (తెలుగు)</option>
                <option value="bn">Bengali (বাংলা)</option>
                <option value="kn">Kannada (ಕನ್ನಡ)</option>
                <option value="ml">Malayalam (മലയാളം)</option>
                <option value="pa">Punjabi (ਪੰਜਾਬੀ)</option>
                </>
              )}
            </select>
          </label>
          <div className="wide">
            <label className="persona-field">
              <span>Situation<em aria-hidden="true"> *</em></span>
              <textarea rows={3} value={situation} maxLength={1500} onChange={(e) => setSituation(e.target.value)}
                placeholder="What has happened, and why are you talking? For example: the client was told on Friday that we will miss the go-live date." />
            </label>
            <div className="starter-row" aria-label="Example situations">
              {startersFor(serviceLine).map((starter) => (
                <button key={starter.title} type="button" className="starter-chip" onClick={() => applyStarter(starter)}>{starter.title}</button>
              ))}
            </div>
          </div>
          <label className="persona-field wide">
            <span>What do you want to achieve?</span>
            <textarea rows={2} value={objective} maxLength={500} onChange={(e) => setObjective(e.target.value)}
              placeholder="Agree a recovery plan and keep their trust" />
          </label>
        </div>
      </section>

      <div className="difficulty-section">
        <h3>3. How challenging should they be?</h3>
        {suggestion && !suggestionDismissed && (
          <div role="status" style={{
            display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', margin: '0 0 16px',
            padding: '12px 16px', borderRadius: '12px', border: '1px solid var(--border-default)',
            background: 'color-mix(in srgb, var(--accent-primary) 12%, transparent)', fontSize: '14px', color: 'var(--text-primary)',
          }}>
            <span style={{ flex: '1 1 260px' }}>💡 {suggestion.message}</span>
            {difficulty !== suggestion.level && (
              <button type="button" className="btn btn-primary mini-radius" style={{ marginTop: 0, padding: '6px 14px', fontSize: '13px' }}
                onClick={() => setDifficulty(suggestion.level)}>
                Switch to {suggestion.level}
              </button>
            )}
            <button type="button" onClick={() => setSuggestionDismissed(true)}
              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '13px', padding: '4px' }}>
              Not now
            </button>
          </div>
        )}
        <div className="difficulty-grid">
          {difficultyOptions.map((option) => (
            <div 
              key={option.id}
              className={`difficulty-card ${difficulty === option.id ? 'selected' : ''}`}
              onClick={() => setDifficulty(option.id)}
            >
              <div className="difficulty-header">
                <input 
                  type="radio" 
                  name="difficulty" 
                  checked={difficulty === option.id}
                  onChange={() => setDifficulty(option.id)}
                />
                <span className="difficulty-name">{option.name}</span>
                {suggestion && !suggestionDismissed && suggestion.level === option.id && (
                  <span style={{ marginLeft: 'auto', fontSize: '11px', fontWeight: 600, color: 'var(--accent-primary)' }}>Suggested</span>
                )}
              </div>
              <span className={`difficulty-badge ${option.labelClass}`}>
                {option.label}
              </span>
              <ul className="difficulty-features">
                {option.features.map((feature, idx) => (
                  <li key={idx}>{feature}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <div className="upload-section card">
        <h3>4. Anything they have read beforehand? (optional)</h3>
        
        {uploadError && (
          <div className="error-message state-panel-error-inline" role="alert">
            {uploadError}
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.pptx,.docx,.doc"
          onChange={handleFileSelect}
          style={{ display: 'none' }}
          id="file-upload"
          multiple
        />

        <div
          className="drop-area"
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current.click()}
          role="button"
          tabIndex={0}
          aria-label="Upload supporting documents"
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current.click();
            }
          }}
        >
          <div className="drop-content">
            {uploadMutation.isPending ? (
              <>
                <div style={{
                  width: '100%',
                  height: '8px',
                  backgroundColor: 'var(--border-default)',
                  borderRadius: '4px',
                  overflow: 'hidden',
                  marginBottom: '0.75rem'
                }}>
                  <div style={{
                    height: '100%',
                    width: '60%',
                    backgroundColor: 'var(--accent-primary)',
                    transition: 'width 0.3s ease',
                    animation: 'pulse 1.5s infinite'
                  }} />
                </div>
                <p>Processing documents (uploading, combining, generating summary)...</p>
              </>
            ) : documentDataLocal ? (
              <>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                  <polyline points="17 8 12 3 7 8"></polyline>
                  <line x1="12" y1="3" x2="12" y2="15"></line>
                </svg>
                <p style={{ color: 'var(--success)' }}>
                  {documentDataLocal?.files?.length === 1 ? documentDataLocal.files[0].name : `${documentDataLocal?.files?.length} files`} processed successfully
                </p>
                <p className="file-info">✅ Document(s) ready for session</p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDocumentDataLocal(null);
                    setUploadedFiles([]);
                    setDocumentData(null);
                    if (fileInputRef.current) {
                      fileInputRef.current.value = '';
                    }
                  }}
                  className="remove-doc-btn"
                >
                  ✕ Remove document
                </button>
                {documentDataLocal?.summary && (
                  <details onClick={(e) => e.stopPropagation()} style={{ marginTop: '1rem', width: '100%', textAlign: 'left' }}>
                    <summary style={{ cursor: 'pointer', color: 'var(--accent-primary-hover)', fontSize: '0.875rem' }}>View Report Summary</summary>
                    <div style={{
                      padding: '0.75rem',
                      backgroundColor: 'var(--bg-input)',
                      borderRadius: '6px',
                      marginTop: '0.5rem',
                      fontSize: '0.875rem',
                      color: 'var(--text-secondary)',
                      maxHeight: '200px',
                      overflowY: 'auto'
                    }}>
                      {documentDataLocal.summary}
                    </div>
                  </details>
                )}
              </>
            ) : (
              <>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                  <polyline points="17 8 12 3 7 8"></polyline>
                  <line x1="12" y1="3" x2="12" y2="15"></line>
                </svg>
                <p>Drag and drop files or browse on computer</p>
                <p className="file-info">Max 1 file, max 30MB. Supported: .pptx, .pdf, .docx</p>
              </>
            )}
          </div>
        </div>
      </div>

      {sessionError && (
        <div className="state-panel-error-inline" role="alert">
          {sessionError}
        </div>
      )}

      <div className="session-start-card">
        <div className="session-info">
          <div className="session-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="white">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
            </svg>
          </div>
          <div>
            <h3>Real Time Coaching Session</h3>
            <p>Start talking, and let the AI do the rest. It actively listens and evaluates your voice to guide you toward better communication.</p>
          </div>
        </div>
        <button 
          className="start-session-btn mini-radius" 
          onClick={handleStartSession}
          disabled={preparing || createSessionMutation.isPending || uploadMutation.isPending}
          aria-disabled={preparing || createSessionMutation.isPending || uploadMutation.isPending}
        >
          {preparing ? 'Preparing your counterpart…' : createSessionMutation.isPending ? 'Starting session…' : 'Start session'}
        </button>
      </div>

      {personaForm && (
        <PersonaForm persona={personaForm.persona || null} onSaved={handlePersonaSaved} onClose={() => setPersonaForm(null)} />
      )}
    </div>
  );
};

export default SetupSession;

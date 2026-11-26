import React, { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { createPersona, getPersonaTemplates, updatePersona } from '../services/api';
import '../styles/personas.css';

const EMPTY = {
  name: '', role: '', relationship: '', user_role: '', organisation: '',
  goals: '', concerns: '', style: '', background: '', voice_gender: '',
};

// Limits match PersonaProfile in api/conversation_brief.py
const FIELDS = [
  { key: 'name', label: 'Name', max: 80, required: true, placeholder: 'Riya, or a title such as Audit Committee Chair' },
  { key: 'role', label: 'Role', max: 120, required: true, placeholder: 'Senior Associate, CFO, graduate trainee…' },
  { key: 'relationship', label: 'Who are they to you?', max: 160, required: true, placeholder: 'my direct report, my client, my partner…', suggestions: ['my direct report', 'my manager', 'a peer in another team', 'a senior leader in my firm', 'a client executive', 'a client contact', 'a supplier', 'a candidate I am interviewing', 'someone I am coaching'] },
  { key: 'user_role', label: 'Who are you to them?', max: 160, required: true, placeholder: 'their manager, their adviser, a colleague…', suggestions: ['their manager', 'their adviser', 'a colleague', 'a member of their team', 'the engagement manager', 'the project lead', 'their coach', 'the interviewer'] },
  { key: 'organisation', label: 'Where they work', max: 200, wide: true, placeholder: 'A mid-size bank, an existing audit client' },
  { key: 'goals', label: 'What they want', max: 600, area: true, placeholder: 'Keep their team’s deadline and look good to the board' },
  { key: 'concerns', label: 'What worries them', max: 800, area: true, placeholder: 'They were let down by the last project and expect it to happen again' },
  { key: 'style', label: 'How they talk and behave', max: 400, area: true, placeholder: 'Polite but guarded, short answers, warms up slowly' },
  { key: 'background', label: 'Background they know', max: 1200, area: true, placeholder: 'Facts, history or context that should come up' },
];

const groupByCategory = (templates) => templates.reduce((groups, template) => {
  (groups[template.category] = groups[template.category] || []).push(template);
  return groups;
}, {});

/** Create or edit a persona. `persona` is the saved persona being edited, or null for a new one. */
const PersonaForm = ({ persona, onSaved, onClose }) => {
  const dialogRef = useRef(null);
  const [profile, setProfile] = useState({ ...EMPTY, ...(persona?.profile || {}) });
  const [templateId, setTemplateId] = useState('');
  const { data: templates = [] } = useQuery({
    queryKey: ['persona-templates'], queryFn: getPersonaTemplates, staleTime: Infinity, enabled: !persona,
  });

  useEffect(() => { dialogRef.current?.showModal(); }, []);

  const save = useMutation({
    mutationFn: () => (persona ? updatePersona(persona.persona_id, profile) : createPersona(profile)),
    onSuccess: onSaved,
  });

  const set = (key) => (e) => setProfile((current) => ({ ...current, [key]: e.target.value }));

  const applyTemplate = (e) => {
    const template = templates.find((item) => item.id === e.target.value);
    setTemplateId(e.target.value);
    setProfile(template ? { ...EMPTY, ...template.profile } : EMPTY);
  };

  const submit = (e) => {
    e.preventDefault();
    if (!save.isPending) save.mutate();
  };

  return (
    <dialog ref={dialogRef} className="persona-dialog" onClose={onClose} aria-labelledby="persona-form-title">
      <form onSubmit={submit}>
        <div className="persona-dialog-header">
          <div>
            <h2 id="persona-form-title">{persona ? 'Edit persona' : 'Create a persona'}</h2>
            <p>Describe the person you want to talk to. The more you write, the closer they get. Only you can see your personas.</p>
          </div>
          <button type="button" className="persona-icon-btn" aria-label="Close" onClick={() => dialogRef.current.close()}>✕</button>
        </div>

        <div className="persona-dialog-body">
          {!persona && (
            <label className="persona-field wide">
              <span>Start from a template (optional)</span>
              <select value={templateId} onChange={applyTemplate}>
                <option value="">Blank persona</option>
                {Object.entries(groupByCategory(templates)).map(([category, items]) => (
                  <optgroup key={category} label={category}>
                    {items.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                  </optgroup>
                ))}
              </select>
            </label>
          )}

          {FIELDS.map(({ key, label, max, required, placeholder, area, wide, suggestions }) => (
            <label key={key} className={`persona-field ${area || wide ? 'wide' : ''}`}>
              <span>{label}{required && <em aria-hidden="true"> *</em>}</span>
              {area ? (
                <textarea rows={2} value={profile[key]} maxLength={max} placeholder={placeholder} onChange={set(key)} />
              ) : (
                <input type="text" value={profile[key]} maxLength={max} placeholder={placeholder} required={required}
                  list={suggestions ? `persona-${key}` : undefined} onChange={set(key)} />
              )}
              {suggestions && (
                <datalist id={`persona-${key}`}>{suggestions.map((item) => <option key={item} value={item} />)}</datalist>
              )}
            </label>
          ))}

          <label className="persona-field wide">
            <span>Voice and avatar</span>
            <select value={profile.voice_gender} onChange={set('voice_gender')}>
              <option value="">Either</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
            </select>
          </label>
        </div>

        {save.isError && (
          <div className="state-panel-error-inline" role="alert">
            Could not save the persona. {typeof save.error?.message === 'string' ? save.error.message : 'Please check the fields and try again.'}
          </div>
        )}

        <div className="persona-dialog-footer">
          <button type="button" className="btn btn-secondary mini-radius" onClick={() => dialogRef.current.close()}>Cancel</button>
          <button type="submit" className="btn btn-primary mini-radius" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save persona'}
          </button>
        </div>
      </form>
    </dialog>
  );
};

export default PersonaForm;

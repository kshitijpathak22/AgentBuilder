// Suggestions only: users can type any service line, industry or situation.
export const SERVICE_LINES = [
  'Consulting', 'Advisory', 'Audit', 'Tax', 'Cyber', 'Data & AI', 'People, Performance & Culture', 'Learning & Development',
];

export const INDUSTRIES = [
  'Technology', 'Financial services', 'Insurance', 'Healthcare', 'Life sciences', 'Manufacturing', 'Retail & consumer',
  'Energy & utilities', 'Telecom & media', 'Infrastructure & real estate', 'Public sector', 'Education',
];

// Starting points shown for the typed service line; those without one are offered everywhere.
const STARTERS = [
  { title: 'Performance conversation', situation: 'Their recent work has missed expectations more than once and I need to raise it.', objective: 'Agree what will change, by when, and what support they need.' },
  { title: 'Career conversation', situation: 'They want to know where they stand for promotion and what comes next.', objective: 'Be honest about the gaps and agree a development plan.' },
  { title: 'Executive briefing', situation: 'I have five minutes to brief them on where the project stands and the decision I need.', objective: 'Get a clear decision.' },
  { title: 'Winning support', situation: 'I need their team’s time for a cross-functional project and they are already busy.', objective: 'Agree people and dates without damaging the relationship.' },
  { title: 'Delivering bad news', situation: 'We are going to miss a deadline that matters to them and they do not know yet.', objective: 'Keep their trust and agree a recovery plan.' },
  { title: 'Handling a complaint', situation: 'They are unhappy with our work and have asked to speak to me.', objective: 'Understand what went wrong and agree how we put it right.' },
  { title: 'Presenting findings', lines: ['Consulting', 'Advisory'], situation: 'I am presenting our diagnostic findings and they may not like the recommendations.', objective: 'Get agreement on the first two actions.' },
  { title: 'Scope change', lines: ['Consulting', 'Advisory'], situation: 'The client keeps asking for extra work that is not in our scope.', objective: 'Agree a change order or drop the extra work.' },
  { title: 'Proposal discussion', lines: ['Consulting', 'Advisory'], situation: 'I am discussing our proposal with them for the first time.', objective: 'Understand what they need and agree next steps.' },
  { title: 'Control weakness', lines: ['Audit'], situation: 'We found a significant control weakness late in the audit and I need to discuss it.', objective: 'Agree the facts, the response and the disclosure.' },
  { title: 'Judgement disagreement', lines: ['Audit'], situation: 'We disagree with management’s provision and the accounts are due to be signed.', objective: 'Hold our position and agree how to resolve it.' },
  { title: 'Missing evidence', lines: ['Audit'], situation: 'They have not sent the audit evidence we asked for twice and the deadline is close.', objective: 'Get firm dates without souring the relationship.' },
  { title: 'Unexpected exposure', lines: ['Tax'], situation: 'Our review found a tax exposure they were not expecting.', objective: 'Explain the range, the risk and our recommendation.' },
  { title: 'Tax notice', lines: ['Tax'], situation: 'They received a notice from the tax authority and want to know how worried to be.', objective: 'Calm them and agree the response and documents needed.' },
  { title: 'Breach briefing', lines: ['Cyber'], situation: 'There has been a security incident and I am briefing them while facts are still coming in.', objective: 'Be clear about what we know, what we do not, and the next decisions.' },
  { title: 'Test findings', lines: ['Cyber'], situation: 'I am sharing penetration test findings that show several critical issues.', objective: 'Agree priorities, owners and dates.' },
  { title: 'Pilot to production', lines: ['Data & AI'], situation: 'Our AI pilot worked and I want their backing to take it into production.', objective: 'Agree the conditions for going live.' },
  { title: 'Data quality', lines: ['Data & AI'], situation: 'Their data quality is holding the project back and nobody owns it.', objective: 'Agree an owner and a fix.' },
  { title: 'Sensitive concern', lines: ['People, Performance & Culture'], situation: 'A team member has raised a concern about how they are treated and I need to discuss it.', objective: 'Listen, stay fair and agree the next step.' },
  { title: 'Learning programme', lines: ['Learning & Development'], situation: 'I am proposing a new learning programme and need their sponsorship.', objective: 'Agree the outcome, the measure and who takes part.' },
];

export function startersFor(serviceLine) {
  const typed = (serviceLine || '').trim().toLowerCase();
  const matches = typed ? STARTERS.filter((item) => item.lines?.some((line) => line.toLowerCase() === typed)) : [];
  return [...matches, ...STARTERS.filter((item) => !item.lines)].slice(0, 6);
}

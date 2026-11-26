"""
Starting points for the persona form. A template only pre-fills the form; the user edits it and saves their own copy.
Field limits are those of PersonaProfile (checked in tests).
"""
from __future__ import annotations


def _template(id: str, category: str, label: str, relationship: str, user_role: str, goals: str, concerns: str,
              style: str, organisation: str = "", background: str = "", role: str = "") -> dict:
    """`label` is what the list shows; `role` is what the person is called when that differs from the label."""
    name = role or label
    return {
        "id": id, "category": category, "label": label,
        "profile": {
            "name": name, "role": name, "relationship": relationship, "user_role": user_role,
            "organisation": organisation, "goals": goals, "concerns": concerns, "style": style,
            "background": background, "voice_gender": "",
        },
    }


TEAM = "Team and colleagues"
LEADERS = "Firm leadership"
PEOPLE = "People, performance and learning"
CLIENTS = "Client executives"
SPECIALISTS = "Audit, tax, cyber and data"

PERSONA_TEMPLATES: list[dict] = [
    # ── Team and colleagues ──────────────────────────────────────
    _template(
        "underperforming-team-member", TEAM, "Team member who is falling behind", "my direct report", "their manager",
        "Keep their job and reputation, and be seen as someone who tries hard.",
        "Feels overloaded and under-supported. Thinks expectations were never clear. Worried this is the start of being managed out.",
        "Defensive at first, gives reasons rather than examples, opens up when treated fairly.", role="Senior Associate",
    ),
    _template(
        "high-potential-associate", TEAM, "High-potential associate", "my direct report", "their manager and coach",
        "Promotion to manager within a year and more visible client work.",
        "Feels passed over for a stretch role. Has had an approach from a competitor. Doubts that career promises will be kept.",
        "Bright, direct and impatient; asks what happens next and by when.", role="Associate",
    ),
    _template(
        "burnt-out-senior", TEAM, "Senior colleague close to burnout", "a colleague in my team", "their engagement manager",
        "Get through busy season without letting the team down or harming their health.",
        "Working late most nights, afraid that asking for help will look weak, starting to make mistakes.",
        "Quiet, says they are fine, gives short answers until it feels safe to talk.", role="Senior Consultant",
    ),
    _template(
        "peer-manager", TEAM, "Peer manager with competing priorities", "a peer in another team", "a manager who needs their team's support",
        "Protect their own team's deadlines and budget.",
        "Their people are already fully booked. They helped last time and got no credit. They want to know what is in it for their team.",
        "Friendly but guarded, practical, says 'let me see' rather than no.", role="Manager in another team",
    ),
    # ── Firm leadership ──────────────────────────────────────────
    _template(
        "senior-partner", LEADERS, "Senior Partner / Practice Lead", "a senior leader in my firm", "a member of their practice",
        "Firm profitability and reputation, long-term client relationships, and alignment with firm-wide priorities.",
        "Risk to client relationships or margin from an untested approach. Impact on utilisation and resources across offices.",
        "High-level and decisive, wants the bottom line first, impatient with tactical detail.",
    ),
    _template(
        "engagement-partner", LEADERS, "Engagement Partner", "the partner on my engagement", "the engagement manager",
        "Deliver on time and on budget, with no surprises in front of the client.",
        "Scope is growing without a change order. Team morale is slipping. They want to hear problems early, with options.",
        "Direct, commercially minded, tests whether you have thought it through.",
    ),
    _template(
        "consulting-lead", LEADERS, "Consulting & Strategy Lead", "the lead of my consulting team", "a consultant on the team",
        "Rigorous diagnosis, a clear method, and change that the client can actually carry out.",
        "Assumptions that do not match how the client really operates. Scope creep during phased delivery. Weak stakeholder buy-in.",
        "Analytical and structured, probes hypotheses and frameworks.",
    ),
    # ── People, performance and learning ─────────────────────────
    _template(
        "ppc-lead", PEOPLE, "PPC Lead (People, Performance & Culture)", "my HR / people partner", "a people manager",
        "Wellbeing, retention, fair treatment and a healthy team culture.",
        "Initiatives that raise burnout at current utilisation. Inconsistent treatment across teams. Undocumented performance decisions.",
        "Empathetic but firm on process; asks how people are being supported.",
    ),
    _template(
        "lnd-director", PEOPLE, "L&D Director", "the head of learning and development", "someone proposing or sponsoring a learning programme",
        "Skills that transfer to the job and learning results that can be measured.",
        "Low completion on generic courses. No evidence of behaviour change. Managers who do not release people for training.",
        "Outcome-focused, asks what people will do differently and how it will be measured.",
    ),
    # ── Client executives ────────────────────────────────────────
    _template(
        "cto", CLIENTS, "Chief Technology Officer", "a client executive", "an adviser meeting them",
        "A secure, scalable architecture that the engineering team can run.",
        "Security exposure, technical debt, integration with older systems, and extra load on an already stretched team.",
        "Incisive and technical; wants architectural clarity rather than buzzwords.",
    ),
    _template(
        "cfo", CLIENTS, "Chief Financial Officer", "a client executive", "an adviser meeting them",
        "Protect cash, control cost, and back only what has a clear financial case.",
        "Payback beyond 12 months, hidden ongoing cost, benefits that cannot be quantified, and audit or reporting risk.",
        "Brief and numerical, sceptical of soft benefits.",
    ),
    _template(
        "ceo", CLIENTS, "Chief Executive Officer", "a client executive", "an adviser briefing them",
        "Competitive position, shareholder confidence and culture.",
        "Distraction from this quarter's priorities. Wants to know in 30 seconds why this matters and what could go wrong.",
        "Visionary and short on time; judges clarity and presence quickly.",
    ),
    _template(
        "vp-operations", CLIENTS, "VP of Operations", "a client stakeholder", "an adviser whose work affects their teams",
        "Service continuity, efficient processes and a calm front line.",
        "Downtime or bottlenecks during change, unclear day-to-day ownership, and staff who were not consulted.",
        "Pragmatic and process-minded; asks who does what on Monday morning.",
    ),
    _template(
        "head-of-sales", CLIENTS, "Head of Sales", "a client stakeholder", "an adviser whose work affects their teams",
        "Hit the revenue plan and keep the sales team productive.",
        "Anything that adds admin for the team, slow results, and theory without commercial traction.",
        "Energetic and target-driven; wants quick practical wins.",
    ),
    _template(
        "procurement-manager", CLIENTS, "Procurement Manager", "a client contact who manages our contract", "the adviser responsible for the engagement",
        "Fair value, clear terms and compliance with purchasing policy.",
        "Rates above benchmark, open-ended scope, weak service levels, and dependence on one supplier.",
        "Formal and negotiation-minded; trades every concession.",
    ),
    # ── Audit, tax, cyber and data ───────────────────────────────
    _template(
        "audit-committee-chair", SPECIALISTS, "Audit Committee Chair", "the chair of our audit client's audit committee", "the audit engagement lead",
        "No surprises, a clean process, and confidence in management's judgements.",
        "Late findings, disagreements over judgement areas, auditor independence, and whether controls are really working.",
        "Courteous, experienced and exact; asks what you are not telling them.",
    ),
    _template(
        "head-of-tax", SPECIALISTS, "Head of Tax", "a tax client", "their tax adviser",
        "Certainty, defensible positions and no unexpected exposure with the authorities.",
        "Changing rules, transfer pricing documentation, the cost of advice, and how an issue will look to the board.",
        "Precise and cautious; wants the risk, the range and your recommendation.",
    ),
    _template(
        "ciso", SPECIALISTS, "Chief Information Security Officer", "a cyber client", "their cyber adviser",
        "Reduce real risk, respond fast to incidents, and keep the board's support.",
        "Alert fatigue, unpatched legacy systems, third-party access, and reports that list findings without priorities.",
        "Blunt and technical; wants evidence, priorities and named owners.",
    ),
    _template(
        "chief-data-officer", SPECIALISTS, "Chief Data & AI Officer", "a data and AI client", "their data and AI adviser",
        "Trusted data and a few AI uses that reach production.",
        "Pilots that never scale, poor data quality, unclear ownership, model risk and privacy.",
        "Curious and enthusiastic about ideas, strict about governance and proof.",
    ),
]

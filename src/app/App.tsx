import { useState, useRef, useEffect, useCallback } from 'react';
import { X, ArrowRight, ArrowUp, Plus } from 'lucide-react';

type Quadrant = 'quick-wins' | 'major-projects' | 'fill-ins' | 'thankless';

interface PainPoint {
  id: number;
  title: string;
  what: string;
  today: string;
  impact: string;
  impactScore: number; // 1-5
  effortScore: number; // 1-5
  theme: string;
}

// ── Scoring thresholds ──────────────────────────────────────────────────────
// High impact = 4 or 5 | Low impact = 1–3
// High effort = 3–5    | Low effort = 1–2

function getQuadrant(impactScore: number, effortScore: number): Quadrant {
  const highImpact = impactScore >= 4;
  const highEffort = effortScore >= 3;
  if (highImpact && !highEffort) return 'quick-wins';
  if (highImpact && highEffort) return 'major-projects';
  if (!highImpact && !highEffort) return 'fill-ins';
  return 'thankless';
}

// When dragging to a target quadrant, clamp scores to satisfy that quadrant
function clampScoresForQuadrant(
  impactScore: number,
  effortScore: number,
  target: Quadrant
): { impactScore: number; effortScore: number } {
  let i = impactScore;
  let e = effortScore;
  if (target === 'quick-wins') { if (i < 4) i = 4; if (e > 2) e = 2; }
  if (target === 'major-projects') { if (i < 4) i = 4; if (e < 3) e = 3; }
  if (target === 'fill-ins') { if (i > 3) i = 3; if (e > 2) e = 2; }
  if (target === 'thankless') { if (i > 3) i = 3; if (e < 3) e = 3; }
  return { impactScore: i, effortScore: e };
}

const IMPACT_LABELS: Record<number, string> = {
  1: 'Small inconvenience',
  2: 'Confusing, but user can continue',
  3: 'Causes delay or extra support',
  4: 'Can lead to wrong setup or missed action',
  5: 'Blocks onboarding or affects many users',
};

const EFFORT_LABELS: Record<number, string> = {
  1: 'Text or label change',
  2: 'Small UI or status message change',
  3: 'Form logic or validation change',
  4: 'Workflow or backend change',
  5: 'Major platform or process redesign',
};

const QUADRANT_CONFIG: Record<Quadrant, {
  label: string;
  subtitle: string;
  bg: string;
  cardBg: string;
  cardHoverBg: string;
  accent: string;
  tagBg: string;
  dividers: string;
}> = {
  'quick-wins': {
    label: 'Quick Wins',
    subtitle: 'Low Effort · High Impact',
    bg: '#EDF8F3',
    cardBg: '#D3F5E5',
    cardHoverBg: '#BEF0D7',
    accent: '#059669',
    tagBg: '#A7F3D0',
    dividers: 'border-r border-b',
  },
  'major-projects': {
    label: 'Major Projects',
    subtitle: 'High Effort · High Impact',
    bg: '#FEF2F2',
    cardBg: '#FEE2E2',
    cardHoverBg: '#FECACA',
    accent: '#DC2626',
    tagBg: '#FECACA',
    dividers: 'border-b',
  },
  'fill-ins': {
    label: 'Fill-ins',
    subtitle: 'Low Effort · Low Impact',
    bg: '#FEFCE8',
    cardBg: '#FEF3C7',
    cardHoverBg: '#FDE68A',
    accent: '#B45309',
    tagBg: '#FDE68A',
    dividers: 'border-r',
  },
  thankless: {
    label: 'Thankless Tasks',
    subtitle: 'High Effort · Low Impact',
    bg: '#F0F4FF',
    cardBg: '#E0E7FF',
    cardHoverBg: '#C7D2FE',
    accent: '#4338CA',
    tagBg: '#C7D2FE',
    dividers: '',
  },
};

const INITIAL_POINTS: PainPoint[] = [
  // ── Quick Wins (I≥4, E≤2) ────────────────────────────────────────────────
  {
    id: 1,
    title: 'No clear “access is ready” message',
    what: 'The system does not tell the user when access is ready.',
    today: 'The user may receive a GitHub email about being added to a team, but there is no separate message confirming that Joule Runtime access is ready.',
    impact: 'The user must keep checking manually. This creates guesswork and wastes time.',
    impactScore: 4,
    effortScore: 1,
    theme: 'Access & Status',
  },
  {
    id: 2,
    title: '“Approved” or “closed” does not mean the environment is ready',
    what: 'Users may think onboarding is finished too early.',
    today: 'After approvals, GitHub Actions still generate pull requests. The runtime team still needs to review and merge them before provisioning can continue.',
    impact: 'Users may think the agent environment is ready when more technical onboarding steps are still required.',
    impactScore: 4,
    effortScore: 2,
    theme: 'Status Clarity',
  },
  {
    id: 3,
    title: 'Blocked requests and required actions not clearly visible',
    what: 'Users and approvers cannot easily see when onboarding is blocked or who needs to act next.',
    today: 'Feedback, errors, approval requests, and status updates appear through GitHub comments, emails, or dashboards.',
    impact: 'Requests can stay blocked because the right person does not notice that they need to fix, answer, approve, or escalate something.',
    impactScore: 4,
    effortScore: 2,
    theme: 'Workflow Visibility',
  },
  {
    id: 4,
    title: 'Exact team name is easy to miss',
    what: 'The GitHub team must be named exactly app-fnd.',
    today: 'The user creates the team manually. The description does not matter, but the team name must be exact.',
    impact: 'A small naming mistake can block access. The user may not understand what went wrong.',
    impactScore: 4,
    effortScore: 1,
    theme: 'Form Guidance',
  },
  {
    id: 5,
    title: 'Users may confuse visible name and technical ID',
    what: 'Users may not know the difference between the name people see and the ID systems use.',
    today: 'The form asks for both a display name and an agent identifier. The display name is human-friendly; the agent identifier is the technical key.',
    impact: 'Users may enter values that look correct to them, but are not suitable for the system or later process steps.',
    impactScore: 4,
    effortScore: 2,
    theme: 'Form Guidance',
  },
  {
    id: 6,
    title: 'Access levels are not obvious',
    what: 'GitHub roles do not control Joule Runtime access levels.',
    today: 'Everyone inside the app-fnd team gets the same runtime access. Changing someone to a GitHub maintainer does not change their runtime permissions.',
    impact: 'Users may think they are changing system permissions, but they are only changing GitHub permissions. This can create wrong expectations.',
    impactScore: 4,
    effortScore: 1,
    theme: 'Access & Status',
  },
  {
    id: 7,
    title: 'Users are not always clear what information is required',
    what: 'Users cannot always tell which information is required, where to find it, or why it is needed.',
    today: 'Some fields look optional but can block the request later. Requirements can also change over time.',
    impact: 'Users may submit outdated, incomplete, or placeholder information and then need to rework the request.',
    impactScore: 4,
    effortScore: 2,
    theme: 'Form Guidance',
  },
  {
    id: 8,
    title: 'Domain selection critically depends on user knowledge',
    what: 'Users are expected to know the right domain before they start the request.',
    today: 'The user selects a domain in the form. This domain is used for the approval path.',
    impact: 'If the user selects the wrong domain or is unsure, the request may go to the wrong people or create questions later.',
    impactScore: 4,
    effortScore: 2,
    theme: 'Form Guidance',
  },
  // ── Major Projects (I≥4, E≥3) ────────────────────────────────────────────
  {
    id: 9,
    title: 'Onboarding starts in GitHub, not in a guided workspace',
    what: 'The onboarding experience is managed through GitHub issues.',
    today: 'Users create the request, read comments, fix errors, track approvals, and find results in GitHub.',
    impact: 'This works for technical users, but it is not a clear onboarding experience for all internal LOB teams.',
    impactScore: 5,
    effortScore: 5,
    theme: 'Platform Experience',
  },
  {
    id: 10,
    title: 'The process moves across too many places',
    what: 'The flow jumps between onboarding approval, GitHub organization, GitHub team, GitHub App, system access, and development steps.',
    today: 'The user completes one step in one place, then must continue in another place.',
    impact: 'The user can lose track of what is done, what is still missing, and who can help if something breaks.',
    impactScore: 5,
    effortScore: 5,
    theme: 'Platform Experience',
  },
  {
    id: 11,
    title: 'Approval ownership and progress are not clear enough',
    what: 'Users cannot easily see who owns each approval or where the request is stuck.',
    today: 'Approvals are handled through groups and GitHub comments, but the approval path is not shown as a clear onboarding status.',
    impact: 'Users may need to manually chase approvers and may not know who should act next.',
    impactScore: 4,
    effortScore: 4,
    theme: 'Approval Flow',
  },
  {
    id: 12,
    title: 'Provisioning results are hard to understand',
    what: 'Users receive technical setup information without a simple explanation of what was created.',
    today: 'Information is spread across GitHub comments, subaccounts, Kyma, CLS, Dynatrace, pull requests, and other tools.',
    impact: 'Users may not know what was created, which link matters, what each tool is for, or what action to take next.',
    impactScore: 4,
    effortScore: 4,
    theme: 'Results Communication',
  },
  {
    id: 13,
    title: 'Validation happens too late and does not catch everything',
    what: 'Users discover many issues only after the GitHub issue is created.',
    today: 'GitHub Actions validate the request after submission. Some checks only confirm format, not whether the value is truly correct.',
    impact: 'Simple mistakes become correction loops, and some issues still depend on expert review.',
    impactScore: 4,
    effortScore: 3,
    theme: 'Validation',
  },
  {
    id: 14,
    title: 'User cannot see the process status',
    what: 'The user cannot see whether access setup is still running, completed, or broken.',
    today: 'The user only knows access is ready by trying to open the system link.',
    impact: 'Normal waiting and real errors look the same to the user. This can create confusion and unnecessary support requests.',
    impactScore: 4,
    effortScore: 4,
    theme: 'Status Visibility',
  },
  {
    id: 15,
    title: 'Setup is created, but access may still be missing',
    what: 'The onboarding process does not clearly show when the team can actually start working.',
    today: 'After the required setup is created, the team may still need access or permission from administrators or system owners.',
    impact: 'Users may think onboarding is finished, but they still cannot access what they need to continue.',
    impactScore: 5,
    effortScore: 4,
    theme: 'Access & Status',
  },
  {
    id: 16,
    title: 'The current solution works, but feels unfinished',
    what: 'GitHub was chosen because it was the easiest and fastest available option, not necessarily the best long-term user experience.',
    today: 'The process works, but several parts still rely on manual checks, background sync, and user understanding of GitHub.',
    impact: 'The flow may be acceptable for experienced developers, but it can feel unclear for business users, new developers, or managers.',
    impactScore: 4,
    effortScore: 5,
    theme: 'Platform Experience',
  },
  {
    id: 17,
    title: 'Access is not ready when the user expects it',
    what: 'Being added to the GitHub team does not mean the user can access the system immediately.',
    today: 'The user is added to the app-fnd team, but a background sync must still happen before access works — 10 min to 3+ hours.',
    impact: 'The user thinks they are ready, but they may still be blocked. They do not know if they should wait, retry, or ask for help.',
    impactScore: 5,
    effortScore: 4,
    theme: 'Access & Status',
  },
  {
    id: 35,
    title: 'Some values can look valid but still be wrong',
    what: 'The form can accept a value, but that does not always mean the value is truly correct.',
    today: 'Some fields pass basic checks but still need expert review. A cost center may have the right format but still be wrong.',
    impact: 'Users may think the request is correct, but it can still be blocked later because one of the values is not actually usable.',
    impactScore: 4,
    effortScore: 4,
    theme: 'Validation',
  },
  {
    id: 37,
    title: 'Display name is customer-facing and hard to change later',
    what: 'Users may treat the display name as a simple form field, but in reality it becomes the name people see.',
    today: 'The user enters the display name in the onboarding form. This name can later appear in SAP for Me as the agent\'s human-friendly name.',
    impact: 'If the name has a typo, is unclear, or was not approved by the right owner, it can create visible problems and be difficult to change later.',
    impactScore: 4,
    effortScore: 3,
    theme: 'Governance',
  },
  // ── Fill-ins (I≤3, E≤2) ─────────────────────────────────────────────────
  {
    id: 18,
    title: 'The GitHub form gives limited help while users fill it in',
    what: 'Users do not get enough help while completing the onboarding request.',
    today: 'The form does not provide strong field guidance, recommended defaults, or smart prefill.',
    impact: 'Users need to understand technical terms, cost details, naming rules, and process steps before they can complete the request correctly.',
    impactScore: 3,
    effortScore: 2,
    theme: 'Form Guidance',
  },
  {
    id: 19,
    title: 'The request form is hard to complete in one flow',
    what: 'The onboarding form asks for many details at once and does not support a proper draft state.',
    today: 'Users need to complete the GitHub form in one flow. If they need missing information, they may have to stop and come back manually.',
    impact: 'Users may lose progress, delay submission, or submit incomplete information.',
    impactScore: 3,
    effortScore: 2,
    theme: 'Form UX',
  },
  {
    id: 20,
    title: 'Some fields are collected before the user understands when they are used',
    what: 'Users may not fully understand why some information is required at this stage.',
    today: 'Form values are collected and stored in repository configuration, even when some values are used later in the process.',
    impact: 'Users may see the field as unnecessary or confusing and may enter weak placeholder information.',
    impactScore: 2,
    effortScore: 2,
    theme: 'Form Guidance',
  },
  {
    id: 21,
    title: 'Cost responsibility is not clear to the developer',
    what: 'The form asks for cost information before the user may understand who will pay.',
    today: 'A valid cost center is required because the created setup has cost, but the future chargeback process is still not fully clear.',
    impact: 'Users may enter a technically valid cost center without knowing whether it is the right one for this agent.',
    impactScore: 2,
    effortScore: 1,
    theme: 'Cost & Governance',
  },
  {
    id: 22,
    title: 'Cost center is hard to provide correctly',
    what: 'Users may not know which cost center to enter.',
    today: 'Some users may enter a placeholder value because they want to complete the form and do not know the correct cost center.',
    impact: 'The request may move forward with business information that is incomplete, wrong, or needs correction later.',
    impactScore: 3,
    effortScore: 2,
    theme: 'Cost & Governance',
  },
  {
    id: 23,
    title: 'Customer-facing naming ownership is not clear enough',
    what: 'It is not fully clear who should approve the agent name before it is submitted.',
    today: 'The domain lead may review the display name, and the team discussed that branding or naming review may also be needed.',
    impact: 'Users may submit a name before the right business, domain, or branding owner has confirmed it.',
    impactScore: 2,
    effortScore: 1,
    theme: 'Governance',
  },
  {
    id: 24,
    title: 'Workspace choice is too technical',
    what: 'The workspace field is difficult to understand without infrastructure knowledge.',
    today: 'The user needs to choose whether the agent uses its own workspace or shares one with others.',
    impact: 'Users may not understand that this choice affects setup, isolation, and cost sharing.',
    impactScore: 2,
    effortScore: 2,
    theme: 'Form Guidance',
  },
  {
    id: 25,
    title: 'Important setup happens invisibly',
    what: 'The GitHub App also adds important technical settings, but the user does not clearly see this as part of the flow.',
    today: 'When the GitHub App is installed after onboarding, secrets and variables are added automatically.',
    impact: 'New or less experienced users may not know whether the setup worked or whether they still need to do something.',
    impactScore: 3,
    effortScore: 2,
    theme: 'Status Clarity',
  },
  // ── Thankless Tasks (I≤3, E≥3) ───────────────────────────────────────────
  {
    id: 26,
    title: 'Setup must be repeated per agent',
    what: 'Each agent may need its own GitHub organization, team, members, and GitHub App setup.',
    today: 'The process is handled separately for each agent / organization.',
    impact: 'This becomes hard to manage when a team creates many agents. It also increases the chance of repeated manual mistakes.',
    impactScore: 3,
    effortScore: 4,
    theme: 'Scalability',
  },
  {
    id: 27,
    title: 'No simple way to copy the team setup',
    what: 'There is no simple button to copy the same team and members to another GitHub organization.',
    today: 'The setup must be managed manually. A command-line option may be possible, but there is no simple UI flow shown.',
    impact: 'Users may need to repeat the same work again and again. This is slow and frustrating.',
    impactScore: 3,
    effortScore: 4,
    theme: 'Scalability',
  },
  {
    id: 28,
    title: 'Reuse and governance are not clear before starting',
    what: 'Users are not clearly guided to check whether a similar agent already exists before creating a new request.',
    today: 'The onboarding flow starts with creating a new request, not with checking reuse, duplication, or fit.',
    impact: 'Teams may create duplicate agents or spend effort on something that should be reused, changed, or reviewed earlier.',
    impactScore: 3,
    effortScore: 3,
    theme: 'Governance',
  },
  {
    id: 29,
    title: 'LOB teams may miss template and dependency updates',
    what: 'After an agent project is created, teams may not know when the original template or its libraries receive important updates.',
    today: 'Libraries change and security issues can appear. Existing agent projects must update their own dependencies separately.',
    impact: 'Agents can continue using outdated or risky libraries if update monitoring is not configured.',
    impactScore: 3,
    effortScore: 4,
    theme: 'Maintenance',
  },
  {
    id: 30,
    title: 'Changed skills are no longer guaranteed as standard',
    what: 'A standard skill can be edited, but after that it is no longer guaranteed as the shared standard.',
    today: 'Skills are Markdown-based instructions. Developers can remove, rewrite, or add instructions to fit their project.',
    impact: 'Teams may treat a changed skill like a standard skill, creating inconsistent results and extra review or maintenance work.',
    impactScore: 2,
    effortScore: 3,
    theme: 'Skills & Templates',
  },
  {
    id: 31,
    title: 'Adding skills late can create rework',
    what: 'Agent Skills are easier to use at the start of a project than after an agent is already partly built.',
    today: 'Some agents may already be in development. Skills need to be applied to the existing project instead of starting from a clean template.',
    impact: 'Teams may face extra rework, merge issues, or uncertainty when adding skills to an existing agent.',
    impactScore: 3,
    effortScore: 3,
    theme: 'Skills & Templates',
  },
  {
    id: 32,
    title: 'Template and skills are not clearly separated',
    what: 'It is not clear enough what the template provides and what Agent Skills provide separately.',
    today: 'The template gives a starting project structure. Agent Skills are separate instructions that can be added and executed in the project.',
    impact: 'Teams may think the template already includes all required development steps and miss skills that still need to be applied.',
    impactScore: 2,
    effortScore: 3,
    theme: 'Skills & Templates',
  },
  {
    id: 33,
    title: 'Skill output still needs developer review',
    what: 'A skill can help generate or change code, but the result still needs to be checked by the team.',
    today: 'Skills are text-based instructions for AI coding tools. The skill can apply changes based on the existing project structure.',
    impact: 'Teams need to review what changed, confirm that it fits their project, and fix anything that does not work as expected.',
    impactScore: 2,
    effortScore: 3,
    theme: 'Skills & Templates',
  },
  {
    id: 34,
    title: 'Developers must choose the right skill for the task',
    what: 'Developers may know what they need to do, but not which Agent Skill matches that task.',
    today: 'The skills catalog includes different skills for different jobs: starting an agent, running it locally, testing remotely, observability, SPII, SDK integration, and evaluation.',
    impact: 'Teams may choose the wrong skill, skip a useful skill, or need extra support before they can continue.',
    impactScore: 3,
    effortScore: 3,
    theme: 'Skills & Templates',
  },
  {
    id: 36,
    title: 'GitHub is used for system access, but this is not intuitive',
    what: 'Users may not understand why GitHub setup is required to access infrastructure.',
    today: 'GitHub is used as the place to manage who should get access. The system reads the GitHub team and then grants access behind the scenes.',
    impact: 'The step can feel strange or indirect, especially for people who expect access to be managed directly in SAP systems.',
    impactScore: 3,
    effortScore: 5,
    theme: 'Platform Experience',
  },
];

const QUADRANT_ORDER: Quadrant[] = ['quick-wins', 'major-projects', 'fill-ins', 'thankless'];

const PRESET_THEMES = [
  'Access & Status', 'Approval Flow', 'Cost & Governance', 'Form Guidance',
  'Form UX', 'Governance', 'Maintenance', 'Platform Experience',
  'Results Communication', 'Scalability', 'Skills & Templates', 'Status Clarity',
  'Status Visibility', 'Validation', 'Workflow Visibility',
];

// ── Score Picker ─────────────────────────────────────────────────────────────

function ScorePicker({
  label,
  value,
  onChange,
  accent,
  descriptions,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  accent: string;
  descriptions: Record<number, string>;
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <p className="font-mono text-[10px] uppercase tracking-widest" style={{ fontFamily: "'DM Mono', monospace", color: accent }}>
          {label}
        </p>
        <p className="text-[11px] text-[#8C8B7E] italic">{descriptions[value]}</p>
      </div>
      <div className="flex gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            onClick={() => onChange(n)}
            className="flex-1 h-8 rounded font-mono text-[12px] font-semibold transition-all duration-100 border"
            style={{
              fontFamily: "'DM Mono', monospace",
              backgroundColor: value === n ? accent : 'transparent',
              color: value === n ? '#fff' : accent,
              borderColor: value >= n ? accent : '#C8C5BC',
              opacity: value < n ? 0.4 : 1,
            }}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

// ── Add Card Modal ────────────────────────────────────────────────────────────

function AddModal({
  defaultQuadrant,
  onClose,
  onSave,
}: {
  defaultQuadrant: Quadrant;
  onClose: () => void;
  onSave: (p: Omit<PainPoint, 'id'>) => void;
}) {
  const defaultScores = { 'quick-wins': [4, 2], 'major-projects': [4, 4], 'fill-ins': [2, 2], thankless: [2, 4] };
  const [ds] = defaultScores[defaultQuadrant];
  const [de] = defaultScores[defaultQuadrant].slice(1);

  const [title, setTitle] = useState('');
  const [what, setWhat] = useState('');
  const [today, setToday] = useState('');
  const [impactText, setImpactText] = useState('');
  const [impactScore, setImpactScore] = useState(ds);
  const [effortScore, setEffortScore] = useState(de);
  const [theme, setTheme] = useState('');
  const [customTheme, setCustomTheme] = useState('');

  const isCustom = theme === '__custom__';
  const finalTheme = isCustom ? customTheme.trim() : theme;
  const derivedQ = getQuadrant(impactScore, effortScore);
  const canSave = title.trim() && finalTheme;

  const inputBase = 'w-full text-[13px] rounded-md border border-[#C8C5BC] bg-white px-3 py-2 text-[#1C1B18] placeholder:text-[#B0AFA6] focus:outline-none focus:ring-2 focus:ring-[#1C1B18]/20 resize-none';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(28,27,24,0.4)', backdropFilter: 'blur(2px)' }}
    >
      <div className="w-full max-w-lg rounded-xl shadow-2xl overflow-hidden" style={{ backgroundColor: '#F5F3EE' }}>
        <div className="flex items-center justify-between px-5 pt-5 pb-4 border-b border-[#C8C5BC]">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest mb-0.5 text-[#8C8B7E]" style={{ fontFamily: "'DM Mono', monospace" }}>New pain point</p>
            <h3 className="text-[15px] font-semibold text-[#1C1B18]">Add card</h3>
          </div>
          <button onClick={onClose} className="w-7 h-7 rounded-md flex items-center justify-center bg-[#EAE8E2] hover:bg-[#D5D3CC] transition-colors">
            <X size={13} strokeWidth={2.5} className="text-[#1C1B18]" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4 max-h-[70vh] overflow-y-auto">
          {/* Title */}
          <div>
            <label className="block font-mono text-[10px] uppercase tracking-widest mb-1.5 text-[#8C8B7E]" style={{ fontFamily: "'DM Mono', monospace" }}>
              Title <span className="text-red-500">*</span>
            </label>
            <input className={inputBase} placeholder="Short description of the pain point" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>

          {/* Theme */}
          <div>
            <label className="block font-mono text-[10px] uppercase tracking-widest mb-1.5 text-[#8C8B7E]" style={{ fontFamily: "'DM Mono', monospace" }}>
              Theme <span className="text-red-500">*</span>
            </label>
            <select className={inputBase} value={theme} onChange={(e) => setTheme(e.target.value)}>
              <option value="">Select a theme…</option>
              {PRESET_THEMES.map((t) => <option key={t} value={t}>{t}</option>)}
              <option value="__custom__">+ Custom theme…</option>
            </select>
            {isCustom && (
              <input className={`${inputBase} mt-2`} placeholder="Enter custom theme name" value={customTheme} onChange={(e) => setCustomTheme(e.target.value)} autoFocus />
            )}
          </div>

          {/* Scores */}
          <div className="space-y-4 p-4 rounded-lg border border-[#C8C5BC] bg-white">
            <ScorePicker label="Impact score" value={impactScore} onChange={setImpactScore} accent="#1C1B18" descriptions={IMPACT_LABELS} />
            <ScorePicker label="Effort score" value={effortScore} onChange={setEffortScore} accent="#1C1B18" descriptions={EFFORT_LABELS} />
            <div className="flex items-center gap-2 pt-1">
              <span className="font-mono text-[10px] text-[#8C8B7E]" style={{ fontFamily: "'DM Mono', monospace" }}>Quadrant:</span>
              <span
                className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-full"
                style={{
                  fontFamily: "'DM Mono', monospace",
                  backgroundColor: QUADRANT_CONFIG[derivedQ].tagBg,
                  color: QUADRANT_CONFIG[derivedQ].accent,
                }}
              >
                {QUADRANT_CONFIG[derivedQ].label}
              </span>
            </div>
          </div>

          {/* Optional fields */}
          <div>
            <label className="block font-mono text-[10px] uppercase tracking-widest mb-1.5 text-[#8C8B7E]" style={{ fontFamily: "'DM Mono', monospace" }}>Pain Point</label>
            <textarea className={inputBase} rows={2} placeholder="What is the user experiencing?" value={what} onChange={(e) => setWhat(e.target.value)} />
          </div>
          <div>
            <label className="block font-mono text-[10px] uppercase tracking-widest mb-1.5 text-[#8C8B7E]" style={{ fontFamily: "'DM Mono', monospace" }}>What happens today</label>
            <textarea className={inputBase} rows={2} placeholder="Describe the current state" value={today} onChange={(e) => setToday(e.target.value)} />
          </div>
          <div>
            <label className="block font-mono text-[10px] uppercase tracking-widest mb-1.5 text-[#8C8B7E]" style={{ fontFamily: "'DM Mono', monospace" }}>Impact</label>
            <textarea className={inputBase} rows={2} placeholder="What is the consequence for users?" value={impactText} onChange={(e) => setImpactText(e.target.value)} />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-[#C8C5BC]">
          <button onClick={onClose} className="px-4 py-2 text-[13px] rounded-md border border-[#C8C5BC] text-[#1C1B18] hover:bg-[#EAE8E2] transition-colors">Cancel</button>
          <button
            onClick={() => {
              if (!canSave) return;
              onSave({ title: title.trim(), what, today, impact: impactText, impactScore, effortScore, theme: finalTheme });
              onClose();
            }}
            disabled={!canSave}
            className="px-4 py-2 text-[13px] rounded-md font-medium transition-colors"
            style={{ backgroundColor: canSave ? '#1C1B18' : '#C8C5BC', color: canSave ? '#F5F3EE' : '#8C8B7E', cursor: canSave ? 'pointer' : 'not-allowed' }}
          >
            Add card
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Sticky Card ───────────────────────────────────────────────────────────────

function StickyCard({
  point,
  config,
  onClick,
  isSelected,
  onDragStart,
}: {
  point: PainPoint;
  config: typeof QUADRANT_CONFIG[Quadrant];
  onClick: () => void;
  isSelected: boolean;
  onDragStart: (e: React.DragEvent) => void;
}) {
  return (
    <div
      draggable
      onDragStart={onDragStart}
      onClick={onClick}
      className="text-left rounded-sm transition-all duration-150 cursor-grab active:cursor-grabbing select-none"
      style={{
        backgroundColor: isSelected ? config.cardHoverBg : config.cardBg,
        borderLeft: `3px solid ${config.accent}`,
        boxShadow: isSelected
          ? `0 4px 12px ${config.accent}30, 0 1px 3px rgba(0,0,0,0.1)`
          : '0 1px 3px rgba(0,0,0,0.08)',
      }}
    >
      <div className="px-2.5 pt-2 pb-2">
        <span
          className="inline-block font-mono text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded-sm mb-1.5 leading-none"
          style={{ backgroundColor: config.tagBg, color: config.accent, fontFamily: "'DM Mono', monospace" }}
        >
          {point.theme}
        </span>
        <p className="text-[11px] leading-[1.4] font-medium mb-2" style={{ color: config.accent }}>
          {point.title}
        </p>
        {/* Score badges */}
        <div className="flex gap-1">
          <span
            className="font-mono text-[9px] px-1.5 py-0.5 rounded-sm leading-none"
            style={{ fontFamily: "'DM Mono', monospace", backgroundColor: config.accent + '18', color: config.accent }}
            title={`Impact: ${IMPACT_LABELS[point.impactScore]}`}
          >
            I {point.impactScore}
          </span>
          <span
            className="font-mono text-[9px] px-1.5 py-0.5 rounded-sm leading-none"
            style={{ fontFamily: "'DM Mono', monospace", backgroundColor: config.accent + '18', color: config.accent }}
            title={`Effort: ${EFFORT_LABELS[point.effortScore]}`}
          >
            E {point.effortScore}
          </span>
        </div>
      </div>
    </div>
  );
}

// ── Quadrant Panel ────────────────────────────────────────────────────────────

function QuadrantPanel({
  quadrant,
  items,
  selectedId,
  onSelect,
  onCardDragStart,
  onDrop,
  onAddClick,
}: {
  quadrant: Quadrant;
  items: PainPoint[];
  selectedId: number | null;
  onSelect: (p: PainPoint) => void;
  onCardDragStart: (id: number) => void;
  onDrop: (target: Quadrant) => void;
  onAddClick: () => void;
}) {
  const cfg = QUADRANT_CONFIG[quadrant];
  const [isDragOver, setIsDragOver] = useState(false);

  return (
    <div
      className={`flex flex-col overflow-hidden border-[#C8C5BC] ${cfg.dividers} transition-all duration-150`}
      style={{
        backgroundColor: isDragOver ? cfg.cardHoverBg : cfg.bg,
        outline: isDragOver ? `2px dashed ${cfg.accent}` : '2px solid transparent',
        outlineOffset: '-2px',
      }}
      onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={(e) => { e.preventDefault(); setIsDragOver(false); onDrop(quadrant); }}
    >
      <div
        className="flex items-center justify-between px-4 pt-3 pb-2.5 border-b border-[#C8C5BC] flex-shrink-0"
        style={{ backgroundColor: isDragOver ? cfg.cardHoverBg : cfg.bg }}
      >
        <div className="flex items-center gap-2">
          <span className="inline-block w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: cfg.accent }} />
          <div>
            <span className="font-semibold text-sm leading-none" style={{ color: cfg.accent }}>{cfg.label}</span>
            <span className="font-mono text-[10px] ml-2 opacity-70" style={{ color: cfg.accent, fontFamily: "'DM Mono', monospace" }}>{cfg.subtitle}</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[11px] font-medium tabular-nums px-2 py-0.5 rounded-full" style={{ backgroundColor: cfg.tagBg, color: cfg.accent, fontFamily: "'DM Mono', monospace" }}>
            {items.length}
          </span>
          <button onClick={onAddClick} className="w-6 h-6 rounded flex items-center justify-center transition-colors hover:opacity-80" style={{ backgroundColor: cfg.tagBg, color: cfg.accent }} title="Add card">
            <Plus size={12} strokeWidth={2.5} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        <div className="grid grid-cols-2 gap-2">
          {items.map((p) => (
            <StickyCard
              key={p.id}
              point={p}
              config={cfg}
              onClick={() => onSelect(p)}
              isSelected={selectedId === p.id}
              onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; onCardDragStart(p.id); }}
            />
          ))}
        </div>
        {isDragOver && items.length === 0 && (
          <div className="h-16 flex items-center justify-center">
            <p className="font-mono text-[11px] opacity-50" style={{ color: cfg.accent, fontFamily: "'DM Mono', monospace" }}>Drop here</p>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Detail Panel ──────────────────────────────────────────────────────────────

function DetailPanel({
  point,
  total,
  onClose,
  onUpdateScores,
}: {
  point: PainPoint;
  total: number;
  onClose: () => void;
  onUpdateScores: (id: number, impactScore: number, effortScore: number) => void;
}) {
  const cfg = QUADRANT_CONFIG[getQuadrant(point.impactScore, point.effortScore)];

  return (
    <div className="flex flex-col h-full overflow-hidden bg-white">
      {/* Header */}
      <div className="flex items-start justify-between px-5 pt-5 pb-4 border-b border-[#E5E3DD]">
        <div className="flex-1 pr-3">
          <div className="flex items-center gap-2 mb-2.5 flex-wrap">
            <span className="inline-block w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: cfg.accent }} />
            <span className="font-mono text-[10px] uppercase tracking-widest" style={{ color: cfg.accent, fontFamily: "'DM Mono', monospace" }}>
              {cfg.label}
            </span>
            <span className="font-mono text-[10px] text-[#8C8B7E]">·</span>
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-sm" style={{ backgroundColor: cfg.tagBg, color: cfg.accent, fontFamily: "'DM Mono', monospace" }}>
              {point.theme}
            </span>
          </div>
          <h2 className="text-[15px] font-semibold leading-snug text-[#1C1B18]">{point.title}</h2>
        </div>
        <button onClick={onClose} className="flex-shrink-0 w-7 h-7 rounded-md flex items-center justify-center bg-[#EAE8E2] hover:bg-[#D5D3CC] transition-colors">
          <X size={13} strokeWidth={2.5} className="text-[#1C1B18]" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
        {/* Score editors */}
        <div className="p-4 rounded-lg border border-[#E5E3DD] bg-[#FAFAF8] space-y-4">
          <ScorePicker
            label="Impact score"
            value={point.impactScore}
            onChange={(v) => onUpdateScores(point.id, v, point.effortScore)}
            accent={cfg.accent}
            descriptions={IMPACT_LABELS}
          />
          <ScorePicker
            label="Effort score"
            value={point.effortScore}
            onChange={(v) => onUpdateScores(point.id, point.impactScore, v)}
            accent={cfg.accent}
            descriptions={EFFORT_LABELS}
          />
          <p className="font-mono text-[10px] text-[#8C8B7E] pt-1" style={{ fontFamily: "'DM Mono', monospace" }}>
            Scores are first assumptions. Product and engineering should confirm before using for planning.
          </p>
        </div>

        {/* Text fields */}
        {point.what && <DetailSection label="Pain Point" content={point.what} accent={cfg.accent} />}
        {point.today && <DetailSection label="What happens today" content={point.today} accent={cfg.accent} />}
        {point.impact && <DetailSection label="Impact" content={point.impact} accent={cfg.accent} />}
      </div>

      <div className="px-5 py-3 border-t border-[#E5E3DD] font-mono text-[10px] text-[#8C8B7E]" style={{ fontFamily: "'DM Mono', monospace" }}>
        Pain point #{String(point.id).padStart(2, '0')} of {total}
      </div>
    </div>
  );
}

function DetailSection({ label, content, accent }: { label: string; content: string; accent: string }) {
  return (
    <div>
      <p className="font-mono text-[10px] uppercase tracking-widest mb-1.5" style={{ color: accent, fontFamily: "'DM Mono', monospace" }}>{label}</p>
      <p className="text-[13px] leading-relaxed text-[#3D3C38]">{content}</p>
    </div>
  );
}

// ── WebSocket URL ─────────────────────────────────────────────────────────────
function getWsUrl() {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const host = import.meta.env.DEV ? `${window.location.hostname}:3001` : window.location.host;
  return `${proto}//${host}`;
}

// ── App ───────────────────────────────────────────────────────────────────────

export default function App() {
  const [points, setPoints] = useState<PainPoint[]>(INITIAL_POINTS);
  const [selected, setSelected] = useState<PainPoint | null>(null);
  const [activeTheme, setActiveTheme] = useState<string>('all');
  const [addModal, setAddModal] = useState<Quadrant | null>(null);
  const dragIdRef = useRef<number | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const isRemoteUpdate = useRef(false);

  // Sync points to server whenever they change (skip echoed remote updates)
  const syncToServer = useCallback((newPoints: PainPoint[]) => {
    if (!isRemoteUpdate.current && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'update', state: newPoints }));
    }
  }, []);

  useEffect(() => {
    let ws: WebSocket;
    let reconnectTimer: ReturnType<typeof setTimeout>;

    function connect() {
      ws = new WebSocket(getWsUrl());
      wsRef.current = ws;

      ws.onmessage = (e) => {
        const msg = JSON.parse(e.data);
        if (msg.type === 'init') {
          if (msg.state !== null) {
            isRemoteUpdate.current = true;
            setPoints(msg.state);
            isRemoteUpdate.current = false;
          } else {
            // Server has no state yet — send our initial points
            ws.send(JSON.stringify({ type: 'init_state', state: INITIAL_POINTS }));
          }
        } else if (msg.type === 'update') {
          isRemoteUpdate.current = true;
          setPoints(msg.state);
          setSelected((prev) => prev ? (msg.state.find((p: PainPoint) => p.id === prev.id) ?? null) : null);
          isRemoteUpdate.current = false;
        }
      };

      ws.onclose = () => {
        reconnectTimer = setTimeout(connect, 2000);
      };
    }

    connect();
    return () => {
      clearTimeout(reconnectTimer);
      ws.onclose = null;
      ws.close();
    };
  }, []);

  const allThemes = [...new Set(points.map((p) => p.theme))].sort();

  const filteredFor = (q: Quadrant) =>
    points.filter((p) => getQuadrant(p.impactScore, p.effortScore) === q && (activeTheme === 'all' || p.theme === activeTheme));

  const handleSelect = (p: PainPoint) => setSelected((prev) => (prev?.id === p.id ? null : p));

  const handleDrop = (targetQuadrant: Quadrant) => {
    const id = dragIdRef.current;
    if (id === null) return;
    setPoints((prev) => {
      const next = prev.map((p) => {
        if (p.id !== id) return p;
        const { impactScore, effortScore } = clampScoresForQuadrant(p.impactScore, p.effortScore, targetQuadrant);
        const updated = { ...p, impactScore, effortScore };
        if (selected?.id === id) setSelected(updated);
        return updated;
      });
      syncToServer(next);
      return next;
    });
    dragIdRef.current = null;
  };

  const handleUpdateScores = (id: number, impactScore: number, effortScore: number) => {
    setPoints((prev) => {
      const next = prev.map((p) => {
        if (p.id !== id) return p;
        const updated = { ...p, impactScore, effortScore };
        if (selected?.id === id) setSelected(updated);
        return updated;
      });
      syncToServer(next);
      return next;
    });
  };

  const handleAdd = (data: Omit<PainPoint, 'id'>) => {
    setPoints((prev) => {
      const newId = Math.max(...prev.map((p) => p.id), 0) + 1;
      const next = [...prev, { id: newId, ...data }];
      syncToServer(next);
      return next;
    });
  };

  return (
    <div className="flex flex-col h-screen overflow-hidden" style={{ backgroundColor: '#F5F3EE', fontFamily: "'DM Sans', sans-serif" }}>
      {/* Header */}
      <header className="flex-shrink-0 px-6 pt-5 pb-3 flex items-end justify-between border-b border-[#C8C5BC]">
        <div>
          <p className="font-mono text-[10px] tracking-widest uppercase mb-1 text-[#8C8B7E]" style={{ fontFamily: "'DM Mono', monospace" }}>
            Agent Onboarding · UX Review
          </p>
          <h1 className="text-xl font-semibold tracking-tight text-[#1C1B18]">Impact vs. Effort Matrix</h1>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap justify-end max-w-[65%]">
          {['all', ...allThemes].map((t) => {
            const isActive = activeTheme === t;
            const count = t === 'all' ? points.length : points.filter((p) => p.theme === t).length;
            return (
              <button
                key={t}
                onClick={() => setActiveTheme(t)}
                className="font-mono text-[10px] px-2 py-1 rounded-full border transition-all duration-100"
                style={{
                  fontFamily: "'DM Mono', monospace",
                  backgroundColor: isActive ? '#1C1B18' : 'transparent',
                  color: isActive ? '#F5F3EE' : '#8C8B7E',
                  borderColor: isActive ? '#1C1B18' : '#C8C5BC',
                }}
              >
                {t === 'all' ? `All (${count})` : `${t} · ${count}`}
              </button>
            );
          })}
        </div>
      </header>

      {/* Body */}
      <div className="flex-1 flex overflow-hidden">
        <div className="flex-1 flex flex-col overflow-hidden p-4">
          <div className="flex items-stretch flex-1 gap-0 overflow-hidden">
            {/* Y-axis */}
            <div className="flex-shrink-0 w-5 flex flex-col items-center justify-center mr-2 gap-1">
              <ArrowUp size={12} className="text-[#8C8B7E] flex-shrink-0" />
              <span
                className="text-[#8C8B7E] whitespace-nowrap"
                style={{ fontFamily: "'DM Mono', monospace", fontSize: '9px', letterSpacing: '0.12em', textTransform: 'uppercase', writingMode: 'vertical-lr', transform: 'rotate(180deg)' }}
              >
                Impact
              </span>
            </div>

            {/* 2x2 grid */}
            <div className="flex-1 grid grid-cols-2 grid-rows-2 border border-[#C8C5BC] rounded-lg overflow-hidden">
              {QUADRANT_ORDER.map((q) => (
                <QuadrantPanel
                  key={q}
                  quadrant={q}
                  items={filteredFor(q)}
                  selectedId={selected?.id ?? null}
                  onSelect={handleSelect}
                  onCardDragStart={(id) => { dragIdRef.current = id; }}
                  onDrop={handleDrop}
                  onAddClick={() => setAddModal(q)}
                />
              ))}
            </div>
          </div>

          {/* X-axis */}
          <div className="flex items-center justify-center gap-1.5 pt-2 pl-7">
            <span className="text-[#8C8B7E]" style={{ fontFamily: "'DM Mono', monospace", fontSize: '9px', letterSpacing: '0.12em', textTransform: 'uppercase' }}>
              Effort
            </span>
            <ArrowRight size={12} className="text-[#8C8B7E]" />
          </div>
        </div>

        {/* Detail panel */}
        <div
          className="flex-shrink-0 border-l border-[#C8C5BC] transition-all duration-200 overflow-hidden"
          style={{ width: selected ? '320px' : '0px' }}
        >
          {selected && (
            <DetailPanel
              point={selected}
              total={points.length}
              onClose={() => setSelected(null)}
              onUpdateScores={handleUpdateScores}
            />
          )}
        </div>
      </div>

      {/* Add modal */}
      {addModal && (
        <AddModal defaultQuadrant={addModal} onClose={() => setAddModal(null)} onSave={handleAdd} />
      )}
    </div>
  );
}

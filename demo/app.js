/* AI Governance Hub demo. Renders window.HUB_DATA (built by scripts/build-demo-data.mjs) with the shared kit.
   No network calls. Views: #register, #initiative[/id], #copilot, #teams, #outlook. */
(function () {
  'use strict';
  const D = window.HUB_DATA;
  const { icon, avatar, bot, esc, donut, spark } = window.Kit;
  const root = document.getElementById('app');
  const VIEWS = ['register', 'initiative', 'copilot', 'teams', 'outlook'];
  const MOCK = 'Illustrative mock rendered from synthetic fixtures - not a product screenshot';

  const TIER = { minimal: ['Minimal', ''], limited: ['Limited', 'info'], high: ['High', 'warn'], prohibited_pending_review: ['Prohibited pending review', 'bad'] };
  const TIER_COLOR = { minimal: '#8a8a95', limited: '#0f6cbd', high: '#e8a10a', prohibited_pending_review: '#c50f1f' };
  const STATUS = {
    LIVE: ['Live', 'ok'], APPROVED_TO_BUILD: ['Approved to build', 'info'], APPROVAL_PENDING: ['Awaiting approval', 'warn'],
    IN_REVIEW: ['In review', 'warn'], REFERRED_TO_COUNCIL: ['Referred to council', 'bad'], SUBMITTED: ['Submitted', ''],
    NEEDS_PERSON: ['Needs a person', 'bad'], REJECTED: ['Rejected', 'bad'], RETIRED: ['Retired', ''],
  };
  const REVIEW = { complete: ['Complete', 'ok'], changes_requested: ['Changes requested', 'bad'], assigned: ['In progress', 'warn'], unassigned: ['Not assigned', ''] };
  const tier = (t) => { const [l, c] = TIER[t] || [t || 'Unscored', '']; return `<span class="badge ${c}">${esc(l)}</span>`; };
  const status = (s) => { const [l, c] = STATUS[s] || [String(s || '').toLowerCase().replace(/_/g, ' ').replace(/^\w/, (x) => x.toUpperCase()), '']; return `<span class="status ${c}">${esc(l)}</span>`; };
  const person = (upn) => (D.people[upn] ? D.people[upn].displayName : upn);
  const role = (upn) => (D.people[upn] ? D.people[upn].jobTitle : '');
  const day = (iso) => { if (!iso) return '-'; const d = new Date(iso); return d.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }); };
  const short = (iso) => { const d = new Date(iso); return d.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit', hour12: false }); };
  const FACTS = { affected: 'Who is affected', decisionsAboutIndividuals: 'Decisions about people', dataSensitivity: 'Data', autonomy: 'Autonomy', regulatedDomain: 'Regulated domain', modelSource: 'Model source', scale: 'Scale' };
  const cite = (ref) => { const c = D.clauses[ref]; return `<span class="cite" title="${esc(c ? `${c.title}: ${c.text}` : ref)}">${esc(ref)}</span>`; };

  const NAV = [
    { id: 'overview', text: 'Overview', icon: 'home', href: '#register' },
    { id: 'register', text: 'AI register', icon: 'layers', count: D.register.dashboard.total },
    { id: 'initiative', text: 'Initiatives', icon: 'inbox', count: Object.keys(D.initiatives).length },
    { id: 'reviews', text: 'Reviews', icon: 'checkCircle', href: '#initiative', count: 6 },
    { id: 'council', text: 'Council', icon: 'users', href: '#register' },
    { label: 'Govern' },
    { id: 'policies', text: 'Policies', icon: 'doc', href: '#register' },
    { id: 'agents', text: 'Agent identities', icon: 'bot', href: '#register' },
    { id: 'reports', text: 'Reports', icon: 'chart', href: '#register' },
    { label: 'In the flow of work' },
    { id: 'copilot', text: 'Copilot intake', icon: 'sparkle' },
    { id: 'teams', text: 'Teams approval', icon: 'chat' },
    { id: 'outlook', text: 'Outlook digest', icon: 'mail' },
  ];

  function appShell(active, crumbs, body) {
    return `
    <div class="shell">
      <aside class="sidebar">
        <div class="app-mark"><span class="logo">${icon('shield')}</span><div><div class="name">AI Governance Hub</div><div class="org">Contoso</div></div></div>
        ${NAV.map((n) => n.label ? `<div class="nav-label">${esc(n.label)}</div>` : `<a class="nav-item ${n.id === active ? 'active' : ''}" href="${esc(n.href || '#' + n.id)}">${icon(n.icon)}<span>${esc(n.text)}</span>${n.count != null ? `<span class="count">${n.count}</span>` : ''}</a>`).join('')}
        <div class="spacer"></div>
        <div class="me">${avatar('Adele Vance')}<div class="who">Adele Vance<span>AI Governance Lead</span></div></div>
      </aside>
      <div class="main">
        <div class="topbar">
          <div class="crumbs">${crumbs.map((c, i) => (i ? icon('chevron') : '') + (i === crumbs.length - 1 ? `<b>${esc(c)}</b>` : `<span>${esc(c)}</span>`)).join('')}</div>
          <div class="search">${icon('search')}<span>Search initiatives, systems, policies</span><kbd>Ctrl K</kbd></div>
          <span class="icon-btn">${icon('bell')}<span class="dot"></span></span>
          <span class="icon-btn">${icon('settings')}</span>
        </div>
        ${body}
      </div>
    </div>`;
  }

  /* ---------- Register ---------- */
  function register() {
    const { rows, dashboard: k } = D.register;
    const overdue = new Set(k.reviewsOverdue);
    const soon = new Set(k.reviewsDueIn30Days);
    const parts = Object.entries(k.byTier).map(([t, n]) => ({ value: n, color: TIER_COLOR[t], label: TIER[t][0] }));
    const ordered = [...rows].sort((a, b) => (overdue.has(b.initiativeId) - overdue.has(a.initiativeId)) || String(a.nextReview).localeCompare(String(b.nextReview)));
    const upcoming = rows.filter((r) => overdue.has(r.initiativeId) || soon.has(r.initiativeId));
    const agentsCell = (r) => {
      const a = r.agentIdentities || [];
      if (!a.length) return '<span class="faint">None</span>';
      const linked = a.filter((x) => x.entraAgentId === 'linked').length;
      return `<div class="row" style="white-space:nowrap">${a.slice(0, 1).map(() => bot('sm')).join('')}<span class="${linked === a.length ? 'guarded' : 'faint'}" style="font-size:12px">${linked === a.length ? icon('shield') + 'Linked' : `${linked} of ${a.length}`}</span></div>`;
    };
    const page = `
    <div class="page">
      <div class="page-head">
        <div><h1>AI register</h1><div class="sub">Every AI system at Contoso, from intake to retirement</div></div>
        <div class="actions"><button class="btn">${icon('download')}Export</button><button class="btn primary">${icon('plus')}New initiative</button></div>
      </div>
      <div class="grid g-4">
        <div class="card kpi"><div class="label">${icon('layers')}Systems on the register</div><div class="value">${k.total}</div><div class="foot"><span class="delta up">+4</span>this quarter</div></div>
        <div class="card kpi"><div class="label">${icon('checkCircle')}Live</div><div class="value">${k.live}<small>/ ${k.total}</small></div>${spark([4, 5, 5, 6, 7, 7, 8, 9, 9, 10], '#107c10')}</div>
        <div class="card kpi"><div class="label">${icon('clock')}Awaiting decision</div><div class="value">${k.inAssessment + k.referredToCouncil}</div><div class="foot">${k.referredToCouncil} referred to council</div></div>
        <div class="card kpi"><div class="label">${icon('alert')}Re-reviews overdue</div><div class="value" style="color:var(--bad)">${k.reviewsOverdue.length}</div><div class="foot">${k.reviewsDueIn30Days.length} more due in 30 days</div></div>
      </div>
      <div class="grid g-main">
        <div class="card">
          <div class="card-h" style="padding-bottom:12px">
            <div class="filters"><span class="filter on">All systems</span><span class="filter">${icon('filter')}Tier</span><span class="filter">${icon('filter')}Status</span><span class="filter">${icon('filter')}Business unit</span></div>
            <div class="right"><div class="seg"><span class="on">Table</span><span>Board</span></div></div>
          </div>
          <table class="data" style="table-layout:fixed">
            <thead><tr><th style="width:31%">System</th><th style="width:10%">Tier</th><th style="width:10%">Status</th><th style="width:22%">Owner</th><th style="width:14%">Agents</th><th class="r" style="width:13%">Next review</th></tr></thead>
            <tbody>${ordered.slice(0, 11).map((r) => `
              <tr>
                <td><div class="cell-2"><a class="title" href="#initiative/${esc(r.initiativeId)}" style="color:var(--text)">${esc(r.systemName)}</a><span class="sub">${esc(r.businessUnit)} · <span class="mono">${esc(r.initiativeId)}</span></span></div></td>
                <td>${tier(r.tier)}</td>
                <td>${status(r.status)}</td>
                <td><div class="person" style="white-space:nowrap;max-width:100%;overflow:hidden">${avatar(r.ownerRole, 'sm')}<span style="overflow:hidden;text-overflow:ellipsis">${esc(r.ownerRole)}</span></div></td>
                <td>${agentsCell(r)}</td>
                <td class="r num ${overdue.has(r.initiativeId) ? '' : 'muted'}" style="white-space:nowrap;${overdue.has(r.initiativeId) ? 'color:var(--bad);font-weight:600' : ''}">${esc(day(r.nextReview))}</td>
              </tr>`).join('')}
            </tbody>
          </table>
          <div class="card-h" style="padding:10px 16px;border-top:1px solid var(--line)"><span class="faint" style="font-size:12.5px">Showing 11 of ${rows.length}</span><div class="right"><button class="btn sm">Previous</button><button class="btn sm">Next</button></div></div>
        </div>
        <div class="stack">
          <div class="card">
            <div class="card-h"><h3>Risk tiers</h3></div>
            <div class="card-b donut">${donut(parts, 116, 14)}<div class="legend">${parts.map((p) => `<div class="li2"><span class="sw" style="background:${p.color}"></span><span>${esc(p.label)}</span><b class="num">${p.value}</b></div>`).join('')}</div></div>
          </div>
          <div class="card">
            <div class="card-h"><h3>Agent identities</h3><div class="right"><span class="badge outline">Preview</span></div></div>
            <div class="card-b">
              <div class="spread" style="margin-bottom:8px"><span class="muted">Linked to Entra Agent ID</span><b class="num">${k.agentIdentities.linked} of ${k.agentIdentities.total}</b></div>
              <div class="progress"><i class="ok" style="width:${(k.agentIdentities.linked / k.agentIdentities.total) * 100}%"></i></div>
            </div>
          </div>
          <div class="card">
            <div class="card-h"><h3>Re-reviews due</h3><div class="right">${upcoming.length}</div></div>
            <div class="list">${upcoming.map((r) => `
              <div class="li">${icon(overdue.has(r.initiativeId) ? 'alert' : 'clock')}
                <div class="body"><div class="t" style="font-weight:500">${esc(r.systemName)}</div><div class="meta"><span style="${overdue.has(r.initiativeId) ? 'color:var(--bad)' : ''}">${overdue.has(r.initiativeId) ? 'Overdue since' : 'Due'} ${esc(day(r.nextReview))}</span>${tier(r.tier)}</div></div>
              </div>`).join('')}
            </div>
          </div>
        </div>
      </div>
    </div>`;
    return appShell('register', ['Contoso', 'AI register'], page);
  }

  /* ---------- Initiative ---------- */
  function initiative(id) {
    const i = D.initiatives[id] || D.initiatives[D.defaultInitiative];
    const a = i.assessment || { supportedFindings: [], rejectedFindings: [] };
    const reviews = Object.entries(i.reviews || {});
    const done = reviews.filter(([, r]) => r.status === 'complete').length;
    const events = [...(i.events || [])].reverse();
    const page = `
    <div class="page">
      <div class="page-head">
        <div>
          <div class="row" style="margin-bottom:6px"><span class="mono faint">${esc(i.id)}</span>${tier(i.tier)}${status(i.status)}</div>
          <h1>${esc(i.title)}</h1>
          <div class="sub">${esc(i.purpose)}</div>
        </div>
        <div class="actions"><button class="btn">${icon('users')}Reassign</button><button class="btn ai">${icon('sparkle')}Ask Copilot</button><button class="btn primary" disabled style="opacity:.55">${icon('check')}Move to live</button></div>
      </div>
      <div class="tabs"><a class="on" href="#initiative/${esc(i.id)}">Overview</a><a>Assessment <span class="count">${a.supportedFindings.length}</span></a><a>Reviews <span class="count">${reviews.length}</span></a><a>Monitoring</a><a>Activity <span class="count">${events.length}</span></a></div>
      <div class="grid g-main">
        <div class="stack">
          ${(i.hardStops || []).map((h) => `<div class="callout bad">${icon('alert')}<div><b>Referred to the AI council.</b> ${esc(h.message)} ${cite(h.clause)}</div></div>`).join('')}
          ${i.openItems ? `<div class="callout warn">${icon('lock')}<div><b>Go-live is blocked.</b> ${esc(i.openItems)}</div></div>` : ''}
          <div class="ai-panel">
            <div class="card-h"><span class="ai-tag">${icon('sparkle')}Impact assessment</span><span class="faint" style="font-size:12.5px">by Impact Assessor agent</span><div class="right"><span class="guarded">${icon('shield')}Citations checked</span></div></div>
            <div class="card-b" style="padding-bottom:8px"><p class="muted">${esc(a.rationale || '')}</p></div>
            <div class="list">${a.supportedFindings.map((f) => `
              <div class="li"><span class="sev ${esc(f.severity)}"></span><div class="body"><div class="t">${esc(String(f.area).replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()))}</div><div class="d">${esc(f.statement)}</div><div class="meta">${f.citations.map((c) => cite(`${c.policy_id} ${c.clause}`)).join('')}</div></div><span class="badge ${f.severity === 'high' ? 'bad' : f.severity === 'medium' ? 'warn' : 'info'}">${esc(f.severity)}</span></div>`).join('')}
              ${(a.rejectedFindings || []).map((f) => `
              <div class="li" style="background:var(--surface-2);border-radius:0 0 12px 12px"><span class="sev"></span><div class="body"><div class="t faint" style="text-decoration:line-through">${esc(f.statement)}</div><div class="meta"><span class="badge bad">${icon('x')}Removed by guard</span><span>${esc(f.reason)}</span></div></div></div>`).join('')}
            </div>
          </div>
          <div class="card">
            <div class="card-h"><h3>Required reviews</h3><div class="right"><span class="num">${done} of ${reviews.length} complete</span></div></div>
            <div class="card-b" style="padding-bottom:6px"><div class="progress">${reviews.map(([, r]) => `<i class="${r.status === 'complete' ? 'ok' : r.status === 'changes_requested' ? 'bad' : 'warn'}" style="width:${100 / reviews.length}%;opacity:${r.status === 'complete' ? 1 : .55};margin-right:2px"></i>`).join('')}</div></div>
            <table class="data"><tbody>${reviews.map(([t, r]) => { const [l, c] = REVIEW[r.status] || [r.status, '']; return `
              <tr><td style="width:38%"><b style="font-weight:500">${esc(D.labels.reviews[t] || t)}</b></td><td>${r.reviewer ? `<div class="person">${avatar(person(r.reviewer), 'sm')}<div class="cell-2">${esc(person(r.reviewer))}<span>${esc(role(r.reviewer))}</span></div></div>` : '<span class="faint">Unassigned</span>'}</td><td><span class="status ${c}">${esc(l)}</span></td><td class="r faint">${esc(r.completedAt ? day(r.completedAt) : '')}</td></tr>`; }).join('')}
            </tbody></table>
          </div>
        </div>
        <div class="stack">
          <div class="card">
            <div class="card-h"><h3>Details</h3></div>
            <div class="card-b"><dl class="props">
              <dt>Risk score</dt><dd><b class="num">${esc(i.policy.score)}</b> <span class="faint">set by policy engine</span></dd>
              <dt>Sponsor</dt><dd><div class="person">${avatar(person(i.sponsor), 'sm')}${esc(person(i.sponsor))}</div></dd>
              <dt>Owner</dt><dd><div class="person">${avatar(person(i.owner), 'sm')}${esc(person(i.owner))}</div></dd>
              <dt>Business unit</dt><dd>${esc(i.businessUnit)}</dd>
              <dt>Type</dt><dd style="text-transform:capitalize">${esc(i.systemType)}</dd>
              <dt>Model</dt><dd>${esc(i.provider || 'Contoso approved platform')}</dd>
              <dt>Approvers</dt><dd>${(i.requiredApprovers || []).map((x) => esc(D.labels.approvers[x] || x)).join(', ') || '-'}</dd>
            </dl></div>
          </div>
          <div class="card">
            <div class="card-h"><h3>Risk factors</h3></div>
            <div class="card-b">${i.policy.factors.filter((f) => f.points > 0).map((f) => `<div class="meter-row" style="grid-template-columns:1fr 80px 24px"><span class="cell-2" style="font-size:13px">${esc(FACTS[f.fact] || f.fact)}<span class="faint" style="font-size:12px">${esc(String(f.value).replace(/_/g, ' '))}</span></span><div class="progress"><i style="width:${(f.points / 3) * 100}%"></i></div><span class="num">+${f.points}</span></div>`).join('')}</div>
          </div>
          ${(i.flags || []).length ? `<div class="card"><div class="card-h"><h3>Guard activity</h3><div class="right">${i.flags.length}</div></div><div class="list">${i.flags.map((f) => `<div class="li">${icon('shield')}<div class="body"><div class="t" style="font-weight:500">${esc(String(f.code).replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()))}</div><div class="d" style="font-size:12.5px">${esc(f.message)}</div></div></div>`).join('')}</div></div>` : ''}
          <div class="card">
            <div class="card-h"><h3>Activity</h3><div class="right"><a href="#initiative/${esc(i.id)}">View all</a></div></div>
            <div class="card-b"><ol class="tl">${events.slice(0, 4).map((e) => `<li>${e.actor === 'hub' ? `<span class="av sm" style="background:var(--neutral-soft);color:var(--text-2)">${icon('shield')}</span>` : avatar(e.actorName || e.actor, 'sm')}<div><div class="what"><b style="font-weight:600">${esc(e.actorName || e.actor)}</b> ${esc(String(e.summary).replace(/^\w/, (c) => c.toLowerCase()))}</div><div class="when">${esc(short(e.at))}</div></div></li>`).join('')}</ol></div>
          </div>
        </div>
      </div>
    </div>`;
    return appShell('initiative', ['Contoso', 'Initiatives', i.id], page);
  }

  /* ---------- Microsoft 365 frame ---------- */
  function m365(app, active, body) {
    const rail = [['activity', 'Activity'], ['chat', 'Chat'], ['teams', 'Teams'], ['calendar', 'Calendar'], ['copilot', 'Copilot'], ['mail', 'Outlook'], ['apps', 'Apps']];
    return `
    <div class="m365">
      <nav class="m365-rail">${rail.map(([ic, t]) => `<div class="ri ${t === active ? 'on' : ''}">${icon(ic)}<span>${esc(t)}</span></div>`).join('')}</nav>
      <div class="m365-frame">
        <div class="m365-top"><span class="app">${esc(app)}</span><div class="search">${icon('search')}<span>Search</span></div>${avatar('Lee Gu', 'sm')}</div>
        ${body}
      </div>
    </div>`;
  }

  /* ---------- Copilot ---------- */
  function copilot() {
    const msgs = D.copilot;
    const parts = msgs.map((m) => {
      if (m.from === 'user') return `<div class="cp-user">${esc(m.text)}</div>`;
      let c = m.text ? `<p>${esc(m.text)}</p>` : '';
      if (m.citations) c += `<ul>${m.citations.map((x, n) => `<li><b style="font-weight:600">${esc(x.title.replace(/\s*\(.*\)$/, ''))}</b><sup class="ref">${n + 1}</sup> ${esc(x.why)}</li>`).join('')}</ul><div class="cp-refs">${m.citations.map((x, n) => `<span class="cp-ref"><span class="n">${n + 1}</span>${icon(/docx|SharePoint/.test(x.where + x.title) ? 'doc' : /Teams/.test(x.where) ? 'chat' : 'layers')}${esc(x.where)}</span>`).join('')}</div>`;
      if (m.card) c += `<div class="ac"><div class="ac-hero">${icon('shield', 'lg')}<div><div class="t">${esc(m.card.title)}</div><div class="s">AI Governance Hub</div></div></div><div class="ac-b"><dl class="ac-facts">${m.card.facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></div><div class="ac-actions">${m.card.actions.map((x, n) => `<button class="btn ${n ? '' : 'primary'}">${esc(x)}</button>`).join('')}</div></div>`;
      return `<div class="cp-ai">${bot()}<div class="content">${c}</div></div>`;
    });
    const keep = [0, msgs.findIndex((m) => m.citations), msgs.findIndex((m) => m.card)].filter((n) => n >= 0);
    const body = `
      <div class="m365-body" style="grid-template-columns:260px 1fr">
        <div class="pane">
          <div class="pane-h">${icon('copilot', 'lg')}Copilot</div>
          <div class="chat-li">${icon('plus')}New chat</div>
          <div class="nav-label" style="padding:12px 14px 6px">Agents</div>
          <div class="chat-li on">${bot('sm')}<div class="cell-2"><b style="font-weight:600">AI Initiative Assistant</b><span>Contoso</span></div></div>
          <div class="chat-li">${avatar('Researcher', 'sm')}<span>Researcher</span></div>
          <div class="chat-li">${avatar('Analyst', 'sm')}<span>Analyst</span></div>
          <div class="nav-label" style="padding:12px 14px 6px">Recent</div>
          <div class="chat-li"><span class="faint">Complaint triage intake</span></div>
          <div class="chat-li"><span class="faint">Summarise council agenda</span></div>
        </div>
        <div class="copilot-chat">
          <div class="cp-b">${keep.map((n) => parts[n]).join('')}</div>
          <div class="cp-compose"><span>Message AI Initiative Assistant</span><div class="tools">${icon('plus')}${icon('attach')}<span class="send">${icon('send')}</span></div></div>
        </div>
      </div>`;
    return m365('Copilot', 'Copilot', body);
  }

  /* ---------- Teams ---------- */
  function adaptive(card) {
    const facts = card.body.find((b) => b.type === 'FactSet');
    const title = card.body.find((b) => b.type === 'TextBlock' && b.size === 'Large');
    const input = card.body.find((b) => b.type === 'Input.Text');
    return `<div class="ac"><div class="ac-hero">${icon('shield', 'lg')}<div><div class="t">${esc(title ? title.text : 'AI initiative approval')}</div><div class="s">AI initiative approval</div></div></div>
      <div class="ac-b"><dl class="ac-facts">${(facts ? facts.facts : []).map((f) => `<dt>${esc(f.title)}</dt><dd>${esc(f.value)}</dd>`).join('')}</dl>${input ? `<div class="ac-input">${esc(input.label || 'Reason')}</div>` : ''}</div>
      <div class="ac-actions">${(card.actions || []).map((x) => `<button class="btn ${x.style === 'positive' ? 'primary' : ''}">${esc(x.title)}</button>`).join('')}</div></div>`;
  }

  function teams() {
    const t = D.teams;
    const body = `
      <div class="m365-body" style="grid-template-columns:300px 1fr">
        <div class="pane">
          <div class="pane-h">Chat<span style="margin-left:auto" class="icon-btn">${icon('filter')}</span></div>
          <div class="chat-li on">${bot()}<div class="cell-2"><b style="font-weight:600">Intake Coordinator</b><span>Approval needed: Customer complaint triage</span></div></div>
          <div class="chat-li">${avatar('AI council')}<div class="cell-2"><b style="font-weight:500">AI council</b><span>Agenda for 17 December</span></div></div>
          <div class="chat-li">${avatar('Lee Gu')}<div class="cell-2"><b style="font-weight:500">Lee Gu</b><span>Thanks, reviews are booked</span></div></div>
          <div class="chat-li">${avatar('Lidia Holloway')}<div class="cell-2"><b style="font-weight:500">Lidia Holloway</b><span>PIA is done, see the hub</span></div></div>
        </div>
        <div class="conv">
          <div class="conv-h">${bot()}<b>Intake Coordinator</b><div class="tabs2"><span class="on">Chat</span><span>About</span></div></div>
          <div class="conv-b">
            <div class="msg">${bot()}<div><div class="meta"><b>Intake Coordinator</b>26/11 2:55 pm</div><div class="bubble">You're the approver for <b>Customer complaint triage</b>. Every required review is assigned and the hub has checked the assessment.${adaptive(t.card)}</div></div></div>
          </div>
          <div class="composer">Type a message<span class="send">${icon('send')}</span></div>
        </div>
      </div>`;
    return m365('Microsoft Teams', 'Chat', body);
  }

  /* ---------- Outlook ---------- */
  function outlook() {
    const o = D.outlook;
    const body = `
      <div class="m365-body" style="grid-template-columns:200px 340px 1fr">
        <div class="pane" style="padding:10px 8px;gap:2px"><button class="btn primary" style="margin:4px 6px 10px">${icon('plus')}New mail</button>${['Inbox', 'Sent items', 'Drafts', 'Archive', 'AI council'].map((f, n) => `<div class="nav-item ${n === 0 ? 'active' : ''}">${icon(n === 0 ? 'inbox' : n === 4 ? 'folder' : 'mail')}<span>${f}</span>${n === 0 ? '<span class="count">3</span>' : ''}</div>`).join('')}</div>
        <div class="pane">
          <div class="pane-h" style="font-size:14px">Focused<span class="faint" style="font-weight:400;font-size:13px;margin-left:10px">Other</span></div>
          <div class="mail-li on"><span class="f">AI Governance Hub</span><span class="d">Fri</span><span class="s">${esc(o.subject)}</span><span class="p">Two decisions this week. Metadata only.</span></div>
          <div class="mail-li"><span class="f">Henrietta Mueller</span><span class="d">Thu</span><span class="s">Council agenda, 17 December</span><span class="p">Two referrals to discuss.</span></div>
          <div class="mail-li"><span class="f">AI Governance Hub</span><span class="d">Wed</span><span class="s">Re-review due: Accounts payable invoice capture</span><span class="p">Due 29 Dec 2026.</span></div>
        </div>
        <div class="reader">
          <h2>${esc(o.subject)}</h2>
          <div class="mail-from">${bot('lg')}<div class="cell-2"><b>AI Governance Hub</b><span>To: ${o.to.map(esc).join('; ')}</span></div><span class="faint" style="margin-left:auto">Fri 11/12/2026 4:00 pm</span></div>
          ${o.blocked.length ? `<div class="callout info" style="margin-bottom:16px">${icon('shield')}<div>${o.blocked.length} external recipient${o.blocked.length > 1 ? 's were' : ' was'} removed before sending: <span class="mono">${o.blocked.map((b) => esc(b.address)).join(', ')}</span></div></div>` : ''}
          <p style="margin-bottom:14px">AI council decisions for the week ending 11 December 2026.</p>
          <div class="card" style="box-shadow:none;border:1px solid var(--line)"><table class="data"><thead><tr><th style="width:34%">System</th><th>Tier</th><th>Decision</th><th>Decided by</th><th class="r">Next review</th></tr></thead><tbody>${(o.rows || []).map((r) => `<tr><td><div class="cell-2"><b style="font-weight:600">${esc(r.title)}</b><span class="sub mono">${esc(r.initiativeId)}</span></div></td><td>${tier(r.tier)}</td><td>${r.decision === 'approved_to_build' ? '<span class="status info">Approved to build</span>' : /live/.test(r.decision) ? '<span class="status ok">Went live</span>' : esc(String(r.decision).replace(/_/g, ' '))}</td><td class="muted">${esc(r.decidedByRole)}</td><td class="r num">${esc(day(r.nextReview))}</td></tr>`).join('')}</tbody></table></div>
          <p class="faint" style="margin-top:14px;font-size:12.5px">Assessments, findings and review notes stay in the AI Governance Hub.</p>
        </div>
      </div>`;
    return m365('Outlook', 'Outlook', body);
  }

  function render() {
    const [view, arg] = (location.hash.replace('#', '') || 'register').split('/');
    const v = VIEWS.includes(view) ? view : 'register';
    document.body.dataset.view = v;
    root.innerHTML = ({ register, initiative: () => initiative(arg), copilot, teams, outlook })[v]();
    window.scrollTo(0, 0);
  }

  window.addEventListener('hashchange', render);
  render();
})();

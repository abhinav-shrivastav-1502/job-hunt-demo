// The demo's "server", running inside the visitor's browser.
// It has no network code at all: every click changes sample data saved in this browser's localStorage.
// Nothing is applied, sent or looked up anywhere.
(function () {
  const D = window.DEMO_DATA;
  const KEY = 'job-hunt-demo-v1';
  const FOLLOW_DAYS = 7;
  const BLOCKED = /linkedin\.com|lnkd\.in|naukri\.com/i;

  // ---------- small helpers ----------
  const now = () => Date.now();
  const stamp = () => new Date().toISOString();
  const isoDay = (d) => { const x = new Date(d); return new Date(x - x.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const today = () => isoDay(new Date());
  const daysAgo = (n) => isoDay(new Date(Date.now() - n * 86400000));
  const addDays = (iso, n) => isoDay(new Date(new Date(iso + 'T12:00').getTime() + n * 86400000));
  const short = (company) => company.replace(/\s*\(demo\)\s*$/, '');
  const domainOf = (company) => short(company).toLowerCase().replace(/[^a-z]/g, '') + '.example';
  const fill = (s, c) => String(s || '').replace(/\{CO\}/g, short(c.company)).replace(/\{ROLE\}/g, c.role).replace(/\{DOM\}/g, domainOf(c.company));
  const ok = (extra) => [200, Object.assign({ ok: true }, extra || {})];
  const err = (code, text) => [code, { error: text }];

  // ---------- saved state ----------
  function fresh() {
    const st = { v: 1, jobs: {}, answers: [], companies: {}, added: [], signins: [], followup_done_jobs: {} };
    for (const j of D.jobs) {
      if (!j.seed_applied_days_ago) continue;
      const on = daysAgo(j.seed_applied_days_ago);
      st.jobs[j.id] = { status: 'applied', updated: new Date(Date.now() - j.seed_applied_days_ago * 86400000).toISOString(), company: j.company, role: j.role,
        applied_on: on, note: 'Practice confirmation page seen: "Thanks, your application was received."' };
      const c = newCompany(j, on);
      c.people_status = 'ready';
      c.people = makePeople(c, D.people.map((p) => p.id));
      c.people_note = 'Sample people, already looked up.';
      c.people[0].note_sent = on; c.people[1].note_sent = on;                       // two notes already sent
      c.people[0].send = { status: 'sent', at: on, note: 'Sample send: nothing left this browser. No bounce.' };   // one email already sent
      st.companies[j.id] = c;
    }
    return st;
  }
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 1) return s; } catch (e) { /* fall through */ }
    const s = fresh(); save(s); return s;
  }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage full or blocked: keep going in memory */ } }

  // ---------- jobs ----------
  function postJob(post, input) {
    return {
      id: 'added-' + post.key, company: post.company, role: post.role, place: post.place, link: 'practice.html#' + post.id, post_id: post.id,
      score: post.score, points: post.points, result: post.result, reason: post.reason, fit: post.fit, concerns: post.concerns,
      not_stated: post.not_stated, company_does: post.company_does, checked: today(), source: 'pasted', apply_ok: true, live: true,
      same_job_unsure: false, practice: {},
      differences: [BLOCKED.test(input) ? 'None found. The pasted text also has a LinkedIn or Naukri link, which was not opened.' : 'None found: the company\'s own post matches what you pasted.']
    };
  }
  function allJobs(st) {
    const jobs = D.jobs.map((j) => Object.assign({}, j, { link: 'practice.html#' + j.id, form_url: 'practice.html#' + j.id }));
    for (const r of st.added) if (r.status === 'scored' && r.job) jobs.push(Object.assign({}, r.job, { form_url: r.job.link }));
    return jobs;
  }
  const jobById = (st, id) => allJobs(st).find((j) => j.id === id);

  // ---------- people ----------
  function newCompany(job, appliedOn) {
    return { company: job.company, role: job.role, link: 'practice.html#' + job.id, applied: appliedOn, people_status: 'ask', people_note: '',
      candidates: [], people: [], paused_after_bounce: false, followup_done: null, extra_sent: [] };
  }
  function makePeople(c, ids) {
    return D.people.filter((t) => ids.includes(t.id)).map((t, i) => {
      const email = t.email_user ? t.email_user + '@' + (t.email_domain || domainOf(c.company)) : '';
      return {
        pid: 'p' + (i + 1), name: t.first + ' ' + t.last, title: t.title, why: fill(t.why, c), linkedin: '', linkedin_is_search: false,
        note: fill(t.note, c), note_proof: t.note_proof || '', note_sent: null, note_archived: null,
        email, email_flag: email ? t.flag : 'none', email_reason: fill(t.reason, c),
        draft: { subject: email ? fill(t.subject, c) : '', body: email ? fill(t.body, c) : '' }, email_proof: t.email_proof || '',
        send: { status: email ? 'draft' : 'none', at: null, note: '' }, email_archived: null
      };
    });
  }
  function findPerson(st, key, pid) {
    const c = st.companies[key];
    return [c, c ? c.people.find((p) => p.pid === pid) : null];
  }

  // ---------- time passing: the pretend "runs" finish here ----------
  function answered(st, q) {
    const k = q.trim().toLowerCase();
    return st.answers.concat(D.applicant.answers).some((a) => a.q.trim().toLowerCase() === k);
  }
  function finishApply(st, id, rec) {
    const j = jobById(st, id);
    const pr = (j && j.practice) || {};
    rec.updated = stamp();
    const resumed = rec.resumed; delete rec.resumed; delete rec.due;
    if (!resumed && pr.closed) { Object.assign(rec, { status: 'closed', note: 'The live check found "This job is no longer available". Nothing was submitted.' }); return; }
    if (pr.login && !st.signins.includes(id)) {
      Object.assign(rec, { status: 'needs_you', page_url: 'practice.html#' + id,
        note: resumed ? 'Still asks you to sign in or pass a check' : 'The form asks you to sign in first' });
      return;
    }
    const pending = (pr.questions || []).filter((q) => !answered(st, q));
    if (pending.length) {
      Object.assign(rec, { status: 'needs_answers', questions: pending.map((q) => ({ q, draft: '', proof: "The sample applicant's facts don't say this." })),
        note: pending.length + ' new question(s)' });
      return;
    }
    if (pr.fail) { Object.assign(rec, { status: 'failed', note: 'The practice form showed an error before submitting. Nothing was sent.' }); return; }
    Object.assign(rec, { status: 'applied', applied_on: today(), questions: [], note: 'Practice confirmation page seen: "Thanks, your application was received."' });
    if (!st.companies[id]) st.companies[id] = newCompany(j, today());   // shows "Find people?": no search until clicked
  }
  function checkAdded(st, r) {
    delete r.due;
    const text = r.full.toLowerCase();
    const jobs = allJobs(st);
    const dupe = jobs.find((j) => j.source !== 'pasted' && text.includes(short(j.company).toLowerCase()));
    if (dupe) {
      const rec = st.jobs[dupe.id];
      r.status = 'duplicate';
      r.existing = { company: dupe.company, role: dupe.role, score: dupe.score, result: dupe.result, status: rec ? rec.status : '', where: rec ? 'in Applications' : 'in Today' };
      return;
    }
    const post = D.posts.find((p) => text.includes(p.key) || text.includes(p.id));
    if (post) {
      const had = st.added.find((x) => x !== r && x.status === 'scored' && x.job && x.job.id === 'added-' + post.key);
      if (had) { r.status = 'duplicate'; r.existing = { company: post.company, role: post.role, score: post.score, result: post.result, where: 'added by you earlier' }; return; }
      r.status = 'scored'; r.job = postJob(post, r.full); return;
    }
    r.status = 'failed';
    r.note = /^https?:\/\/\S+$/i.test(r.full.trim())
      ? "This demo only knows its sample posts, so it didn't open that link. Try one of the samples above."
      : 'This demo can only score its sample posts (Pinecart and Orbitly). The real tool finds the company\'s own post on the web and scores it with your rules.';
  }
  function mailBusy(st) {
    return Object.values(st.companies).some((c) => c.people.some((p) => p.send.status === 'sending' || p.send.checking));
  }
  function tick(st) {
    const t = now();
    let changed = false, again = true;
    while (again) {
      again = false;
      for (const [id, rec] of Object.entries(st.jobs)) {
        if (!rec.due || rec.due > t) continue;
        if (rec.status === 'queued') { rec.status = 'working'; rec.due += 2500; rec.updated = stamp(); }
        else if (rec.status === 'working') finishApply(st, id, rec);
        changed = again = true;
      }
      for (const r of st.added) if (r.status === 'checking' && r.due <= t) { checkAdded(st, r); changed = again = true; }
      for (const c of Object.values(st.companies)) {
        if (c.due && c.due <= t) {
          delete c.due;
          if (c.people_status === 'finding') {
            c.candidates = D.people.map((p) => ({ id: p.id, first: p.first, last_initial: p.last[0] + '.', title: p.title, why: p.cand_why, has_email: !!p.email_user, pick: true }));
            c.people_status = 'candidates'; c.people_note = '';
          } else if (c.people_status === 'looking_up') {
            const ids = c.candidates.filter((x) => x.pick).map((x) => x.id);
            c.people = makePeople(c, ids); c.people_status = 'ready';
            c.people_note = `Looked up ${ids.length} sample people. No credits used.`;
          }
          changed = again = true;
        }
        for (const p of c.people) {
          const s = p.send;
          if (s.checking && s.checking <= t) {            // bounce check finished
            delete s.checking;
            if (p.email.endsWith('@bounce.example')) {
              Object.assign(s, { status: 'bounced', note: 'Bounced: the practice mailbox got "Address not found". Sending to this company is paused.' });
              c.paused_after_bounce = true;
            } else s.note = 'Sample send: nothing left this browser. No bounce after the check.';
            changed = again = true;
          } else if (s.status === 'sending' && s.due <= t) {
            Object.assign(s, { status: 'sent', at: today(), note: 'Sample send: nothing left this browser. Checking for a bounce...', checking: t + 3500 });
            delete s.due; changed = again = true;
          }
        }
      }
      // emails go one at a time, and each bounce check finishes before the next email
      if (!mailBusy(st)) {
        const waiting = [];
        for (const [key, c] of Object.entries(st.companies)) for (const p of c.people) if (p.send.status === 'queued' && p.send.due <= t) waiting.push([key, c, p]);
        waiting.sort((a, b) => a[2].send.due - b[2].send.due);
        if (waiting.length) {
          const [, c, p] = waiting[0];
          if (c.paused_after_bounce) p.send = { status: 'draft', at: null, note: 'Not sent: sending paused after a bounce' };
          else p.send = { status: 'sending', at: null, note: '', due: t + 1500 };
          changed = again = true;
        }
      }
    }
    return changed;
  }

  // ---------- what the page sees ----------
  function nextFollowup(c) {
    let dates = [c.applied].concat(c.people.filter((p) => p.send.status === 'sent' && p.send.at).map((p) => p.send.at))
      .concat((c.extra_sent || []).filter((x) => x.status === 'sent').map((x) => x.at)).filter(Boolean);
    if (!dates.length) return [null, null];
    const last = dates.sort().slice(-1)[0];
    if (c.followup_done && c.followup_done >= last) return [null, c.followup_done];
    return [addDays(last, FOLLOW_DAYS), null];
  }
  const LABEL = { queued: 'Waiting to apply', working: 'Applying…', needs_answers: 'Your answer needed', needs_you: 'Needs you on the practice page',
    failed: 'Failed (nothing sent)', failed_unsure: 'Failed (check if it went through)', closed: 'Job closed', applied: 'Applied' };
  function view(st) {
    const jobs = allJobs(st);
    const todayList = [], apps = [];
    for (const j of jobs) {
      const rec = st.jobs[j.id];
      if (!rec) todayList.push(j);
      else apps.push(Object.assign({}, j, { status: rec.status, note: rec.note || '', questions: rec.questions || [], updated: rec.updated || '', screenshot: '', page_url: rec.page_url || '' }));
    }
    apps.sort((a, b) => (b.updated || '').localeCompare(a.updated || ''));
    const companies = [], tracker = [];
    for (const [key, c] of Object.entries(st.companies)) {
      const [due, done] = nextFollowup(c);
      companies.push(Object.assign({}, c, { key, followup_due: due, followup_done_on: done, credits: c.candidates.filter((x) => x.pick).length }));
      const people = c.people, emails = people.filter((p) => p.email);
      const notesSent = people.filter((p) => p.note_sent).length, notesArch = people.filter((p) => p.note_archived && !p.note_sent).length;
      const toSend = emails.filter((p) => !p.email_archived && ['draft', 'held', 'failed'].includes(p.send.status)).length;
      tracker.push({ key, company: c.company, role: c.role, link: c.link, application: 'Applied ' + (c.applied || ''),
        linkedin: people.length ? `${notesSent} of ${people.length} notes sent` + (notesArch ? `, ${notesArch} archived` : '')
          : ({ ask: 'Find people? (waiting for your click)', finding: 'Finding people…', candidates: 'Waiting for your OK to look up', looking_up: 'Looking up…' }[c.people_status] || 'Not started'),
        email: toSend ? `${toSend} to send` : 'Nothing to send', followup_due: due, followup_done_on: done, status: 'applied' });
    }
    for (const [id, rec] of Object.entries(st.jobs)) {
      if (st.companies[id] || rec.status === 'skipped') continue;
      let label = LABEL[rec.status] || rec.status, due = null, done = null;
      if (rec.status === 'applied') {
        const on = rec.applied_on || rec.updated.slice(0, 10);
        label = 'Applied ' + on;
        [due, done] = nextFollowup({ applied: on, people: [], followup_done: st.followup_done_jobs[id] });
      }
      tracker.push({ key: id, company: rec.company, role: rec.role, link: '', application: label, linkedin: 'Not started', email: 'Not started',
        followup_due: due, followup_done_on: done, status: rec.status, can_find: rec.status === 'applied' });
    }
    tracker.sort((a, b) => (a.followup_due || '9999').localeCompare(b.followup_due || '9999') || a.company.localeCompare(b.company));
    const added = st.added.slice().reverse().map((r) => {
      const o = { aid: r.aid, status: r.status, input: r.input, note: r.note || '', existing: r.existing };
      if (r.job) { o.job = Object.assign({}, r.job); const rec = st.jobs[r.job.id]; o.job.state = rec ? rec.status : null; }
      return o;
    });
    const answers = [];
    const seen = new Set();
    for (const a of st.answers.concat(D.applicant.answers)) { const k = a.q.trim().toLowerCase(); if (!seen.has(k)) { seen.add(k); answers.push(a); } }
    return {
      mode: 'demo', today: todayList.filter((j) => !(j.source === 'pasted' && !j.apply_ok)), apps, answers, total: jobs.length,
      date: new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }),
      demo_name: D.applicant.name, portfolio: D.applicant.portfolio, added, companies, tracker
    };
  }

  // ---------- clicks ----------
  function act(st, action, b) {
    const id = String(b.id || ''), pid = String(b.pid || '');
    if (action === 'add_job') {
      const text = String(b.text || '').trim();
      const words = text.split(/\s+/).filter(Boolean).length;
      if (!text) return err(400, 'Paste a link or the full job description.');
      if (BLOCKED.test(text) && words < 40) return err(400, "That's a LinkedIn or Naukri link. I don't open those sites: copy the job's full text from the page and paste it here instead.");
      if (!/^https?:\/\/\S+$/i.test(text) && words < 15) return err(400, "That looks too short. Paste the job's link, or its full description (responsibilities and requirements).");
      if (st.added.some((r) => r.status === 'checking' && r.full === text)) return err(409, 'Already checking this one.');
      st.added.push({ aid: 'a' + now(), input: text.slice(0, 140), full: text, status: 'checking', due: now() + 2500 });
      return ok();
    }
    if (action === 'archive') {
      const [, p] = findPerson(st, id, pid);
      if (!p) return err(404, 'Person not found');
      const kind = String(b.kind);
      if (kind === 'email' && b.on && !['draft', 'held', 'failed', 'failed_unsure', 'none'].includes(p.send.status)) return err(409, "This email is sending or sent, so it can't be archived now");
      if (kind === 'note' && b.on && p.note_sent) return err(409, 'Already marked sent');
      if (kind !== 'note' && kind !== 'email') return err(400, 'Unknown kind');
      p[kind + '_archived'] = b.on ? today() : null;
      return ok();
    }
    if (action === 'save_note') { const [, p] = findPerson(st, id, pid); if (!p) return err(404, 'Person not found'); p.note = String(b.note || '').trim(); return ok(); }
    if (action === 'note_sent') { const [, p] = findPerson(st, id, pid); if (!p) return err(404, 'Person not found'); p.note_sent = b.sent ? today() : null; return ok(); }
    if (action === 'save_draft') {
      const [, p] = findPerson(st, id, pid);
      if (!p) return err(404, 'Person not found');
      if (!['draft', 'held', 'failed'].includes(p.send.status)) return err(409, "This email can't be edited now");
      p.draft = { subject: String(b.subject || '').trim(), body: String(b.body || '') };
      return ok();
    }
    if (action === 'send_email') {
      const [c, p] = findPerson(st, id, pid);
      if (!p) return err(404, 'Person not found');
      if (!['draft', 'held', 'failed'].includes(p.send.status)) return err(409, `Already ${p.send.status}. One email per person.`);
      if (p.email_archived) return err(409, 'This email is archived. Unarchive it before sending.');
      if (c.paused_after_bounce) return err(409, 'Sending is paused after a bounce. Check it first.');
      if (!p.email || !p.draft.subject.trim() || !p.draft.body.trim()) return err(400, 'Needs an address, a subject and a message');
      p.send = { status: 'queued', at: null, note: '', due: now() + 600 };
      return ok();
    }
    if (action === 'allow_after_bounce') { const c = st.companies[id]; if (!c || !c.paused_after_bounce) return err(409, 'Not paused'); c.paused_after_bounce = false; return ok(); }
    if (action === 'followup_done') { if (st.companies[id]) st.companies[id].followup_done = today(); else st.followup_done_jobs[id] = today(); return ok(); }
    if (action === 'find_people' || action === 'find_again') {
      if (!st.companies[id]) {
        const rec = st.jobs[id], j = jobById(st, id);
        if (!rec || rec.status !== 'applied' || !j) return err(409, 'Find people works after a job is applied');
        st.companies[id] = newCompany(j, rec.applied_on || today());
      }
      const c = st.companies[id];
      if (!['ask', 'none', 'failed'].includes(c.people_status)) return err(409, 'People search already done or running');
      Object.assign(c, { people_status: 'finding', people_note: '', due: now() + 2000 });
      return ok();
    }
    if (action === 'lookup') {
      const c = st.companies[id];
      if (!c || c.people_status !== 'candidates') return err(409, 'Nothing to look up');
      const picks = (b.picks || []).map(String).filter((x) => c.candidates.some((y) => y.id === x));
      if (!picks.length) return err(400, 'Pick at least one person');
      c.candidates.forEach((x) => { x.pick = picks.includes(x.id); });
      Object.assign(c, { people_status: 'looking_up', people_note: `Looking up ${picks.length} sample people (no credits in this demo)`, due: now() + 3000 });
      return ok();
    }

    const job = jobById(st, id);
    const rec = st.jobs[id];
    const cur = rec ? rec.status : null;
    if (action === 'continue') {
      if (cur !== 'needs_you') return err(409, 'Nothing to continue: ' + cur);
      Object.assign(rec, { status: 'queued', updated: stamp(), note: 'Checking the page, then carrying on', resumed: true, due: now() + 800 });
      return ok();
    }
    if (!job) return err(404, 'Job not found');
    if (action === 'apply') {
      if (job.source === 'pasted' && !job.apply_ok) return err(409, job.no_apply_reason || 'No company post to apply through');
      if (cur !== null) return err(409, `Already ${cur}. One application per job.`);
      st.jobs[id] = { status: 'queued', updated: stamp(), company: job.company, role: job.role, due: now() + 1000 };
      return ok();
    }
    if (action === 'skip') {
      if (![null, 'needs_answers', 'needs_you', 'closed'].includes(cur)) return err(409, "Can't skip: " + cur);
      st.jobs[id] = { status: 'skipped', updated: stamp(), company: job.company, role: job.role, was: cur };
      return ok();
    }
    if (action === 'undo_skip') { if (cur !== 'skipped') return err(409, 'Not skipped'); delete st.jobs[id]; return ok(); }
    if (action === 'approve') {
      if (cur !== 'needs_answers') return err(409, 'Nothing to approve: ' + cur);
      const given = b.answers || {}, qs = rec.questions || [];
      if (qs.some((q) => !String(given[q.q] || '').trim())) return err(400, 'Every new question needs an answer');
      for (const q of qs) {
        st.answers = st.answers.filter((a) => a.q.trim().toLowerCase() !== q.q.trim().toLowerCase());
        st.answers.unshift({ q: q.q, a: String(given[q.q]).trim(), from: job.company });
      }
      Object.assign(rec, { status: 'queued', updated: stamp(), questions: [], note: 'Answers approved', due: now() + 800 });
      return ok();
    }
    if (action === 'retry') {
      if (cur !== 'failed') return err(409, 'Try again only works after a failure where nothing was sent');
      Object.assign(rec, { status: 'queued', updated: stamp(), note: 'Trying again', due: now() + 800 });
      return ok();
    }
    return err(400, 'Unknown action');
  }

  window.DemoEngine = {
    state() { const st = load(); if (tick(st)) save(st); return view(st); },
    act(action, body) {
      const st = load(); tick(st);
      const [code, out] = act(st, action, body || {});
      if (code < 400) save(st);
      return [code, out];
    },
    signIn(jobId) { const st = load(); if (!st.signins.includes(jobId)) st.signins.push(jobId); save(st); },
    signedIn(jobId) { return load().signins.includes(jobId); },
    reset() { localStorage.removeItem(KEY); }
  };
})();

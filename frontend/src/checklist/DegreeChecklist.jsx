import { useEffect, useMemo, useState } from 'react';
import CourseCombobox from './CourseCombobox.jsx';
import {
  EVERY_SLOT,
  SECTIONS,
  alternativesFor,
  codeOf,
  placeCourses,
  ruleFor,
  sectionSlots,
} from './requirements.js';

// End-to-end demo page: the BCS checklist. Every course change goes through
// the existing checklist endpoints (R8 mark completed, R9 add/update/remove),
// so the sidebar features see the same data. Only the student's planning choices (which slot a
// course sits in, elective group, depth subject) are
// kept in the browser (localStorage), since the schema has no column for them.
// Grade/average, failure and term-count constraints are out of scope and are
// not shown.

export const CHECKLIST_STATUSES = {
  completed: 'Completed',
  in_progress: 'In Progress',
  planned: 'Planned',
};

const EMPTY_PREFS = { assign: {}, electiveGroup: 1, depthSubject: '' };
const prefsKey = (userId) => `bcs-checklist:v2:${userId}`;

function loadPrefs(userId) {
  try {
    return { ...EMPTY_PREFS, ...JSON.parse(localStorage.getItem(prefsKey(userId)) || '{}') };
  } catch {
    return EMPTY_PREFS;
  }
}

function savePrefs(userId, prefs) {
  try {
    localStorage.setItem(prefsKey(userId), JSON.stringify(prefs));
  } catch {
    // storage unavailable: placements just won't survive a reload
  }
}

async function postJson(url, body) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  return { ok: response.ok, data };
}

const formatUnits = (units) => units.toFixed(2).replace(/0$/, '');

function StatusSelect({ value, onChange, disabled, allowEmpty = false }) {
  return (
    <select
      className={`status-select status-${value || 'none'}`}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      aria-label="Status"
    >
      {allowEmpty && <option value="">Not taken</option>}
      {Object.entries(CHECKLIST_STATUSES).map(([status, label]) => (
        <option key={status} value={status}>
          {label}
        </option>
      ))}
    </select>
  );
}

// Progress in units, or in courses for sections like PD (countOnly).
function SectionProgress({ rows, required, countOnly }) {
  const totals = { completed: 0, in_progress: 0, planned: 0 };
  for (const row of rows) totals[row.status] += countOnly ? 1 : row.units;
  const show = (n) => (countOnly ? String(n) : formatUnits(n));
  const noun = countOnly ? ' courses' : '';
  return (
    <div className="section-progress">
      <span className={`progress-main ${totals.completed >= required ? 'done' : ''}`}>
        {show(totals.completed)} / {show(required)}
        {noun} completed
      </span>
      {totals.in_progress > 0 && <span className="chip chip-in_progress">{show(totals.in_progress)} in progress</span>}
      {totals.planned > 0 && <span className="chip chip-planned">{show(totals.planned)} planned</span>}
    </div>
  );
}

// The selected student (userId) lives in App, so the sidebar's Feature 5 uses
// the same student as the checklist.
export default function DegreeChecklist({ users, userId, onUserChange, dataVersion, onDataChange }) {
  const [checklist, setChecklist] = useState([]);
  const [prefs, setPrefs] = useState(() => loadPrefs(userId));
  const [options, setOptions] = useState({});
  const [pendingStatus, setPendingStatus] = useState({});
  const [errors, setErrors] = useState({});
  const [busySlot, setBusySlot] = useState(null);
  const [loadError, setLoadError] = useState('');
  // Pop-up confirmation after a course is added, updated, completed or deleted.
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  const showToast = (message) => setToast({ id: Date.now(), message });
  const [depthSubjects, setDepthSubjects] = useState([]);
  const [alternatives, setAlternatives] = useState({});

  // Reload when the user changes or any feature (including the sidebar) edits the checklist.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(`/api/e2e/checklist?user_id=${userId}`);
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!cancelled) {
          setChecklist(data.checklist);
          setLoadError('');
        }
      } catch {
        if (!cancelled) setLoadError('Could not read a response from the backend.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, dataVersion]);

  // Dropdown slots: fetch each distinct course list once (the three
  // "CS 340-398; 440-489" slots share one request).
  useEffect(() => {
    const slotsByQuery = new Map();
    for (const slot of EVERY_SLOT.filter((s) => s.picker === 'options')) {
      const params = new URLSearchParams();
      if (slot.options.subject) params.set('subject', slot.options.subject);
      if (slot.options.ranges) params.set('ranges', slot.options.ranges.map((r) => r.join('-')).join(','));
      if (slot.options.codes?.length) params.set('codes', slot.options.codes.join(','));
      const query = params.toString();
      slotsByQuery.set(query, [...(slotsByQuery.get(query) || []), slot.id]);
    }
    for (const [query, slotIds] of slotsByQuery) {
      fetch(`/api/e2e/courses/options?${query}`)
        .then((response) => (response.ok ? response.json() : { courses: [] }))
        .then((data) =>
          setOptions((current) => ({ ...current, ...Object.fromEntries(slotIds.map((id) => [id, data.courses])) })),
        )
        .catch(() => {});
    }
    // Enriched alternatives of every course a line names (CS 241 -> CS 241E).
    const named = [...new Set(EVERY_SLOT.flatMap((slot) => slot.acceptsCodes || []))];
    fetch(`/api/e2e/courses/enriched?${new URLSearchParams({ codes: named.join(',') })}`)
      .then((response) => (response.ok ? response.json() : { alternatives: {} }))
      .then((data) => setAlternatives(data.alternatives))
      .catch(() => {});
    fetch('/api/e2e/subjects/depth')
      .then((response) => (response.ok ? response.json() : { subjects: [] }))
      .then((data) => setDepthSubjects(data.subjects))
      .catch(() => {});
  }, []);

  function updatePrefs(change) {
    setPrefs((current) => {
      const next = change(current);
      savePrefs(userId, next);
      return next;
    });
  }

  function switchUser(id) {
    setPrefs(loadPrefs(id));
    setErrors({});
    setPendingStatus({});
    onUserChange(id);
  }

  const { assignment } = useMemo(
    () => placeCourses(checklist, prefs, alternatives),
    [checklist, prefs, alternatives],
  );
  const slotOfCourse = useMemo(() => {
    const map = new Map();
    for (const [slotId, row] of Object.entries(assignment)) map.set(row.course_id, slotId);
    return map;
  }, [assignment]);

  const setError = (slotId, message) => setErrors((current) => ({ ...current, [slotId]: message }));

  // Returns the red error message for a course in a slot, or '' if it fits.
  async function checkRule(slot, course, slotPrefs = prefs) {
    const check = ruleFor(slot, slotPrefs);
    if (!check) return '';
    const params = new URLSearchParams({
      subject: course.subject,
      catalog_number: course.catalog_number,
      rule: check.rule,
    });
    if (check.subject) params.set('expected_subject', check.subject);
    const response = await fetch(`/api/e2e/courses/validate?${params}`);
    const data = await response.json();
    return data.valid ? '' : data.message || 'This course does not fit this requirement.';
  }

  // Put a course in a slot. An empty slot adds it (R9's add endpoint, with
  // the chosen status); a filled slot swaps the old course for the new one in
  // the same checklist row (e2e replace endpoint, status kept). Either way the
  // course is validated against the slot's rule first and pinned to the slot.
  async function placeInSlot(slot, course, status, current) {
    const code = `${course.subject} ${course.catalog_number}`.toUpperCase();
    if (current && codeOf(current) === code) return;
    setBusySlot(slot.id);
    setError(slot.id, '');
    try {
      const ruleError = await checkRule(slot, course);
      if (ruleError) {
        setError(slot.id, ruleError);
        return;
      }

      const existing = checklist.find((row) => codeOf(row) === code);
      const otherSlot = existing && slotOfCourse.get(existing.course_id);
      if (otherSlot && otherSlot !== slot.id) {
        const label = EVERY_SLOT.find((s) => s.id === otherSlot).label;
        setError(slot.id, `${code} is already on your checklist.`);
        return;
      }

      let result = { ok: true, data: {} };
      if (existing) {
        // Already on the checklist but not filling a requirement: use that
        // row here, and drop the course this slot held.
        if (current) {
          result = await postJson('/api/checklist/remove', {
            user_id: userId,
            subject: current.subject,
            catalog_number: current.catalog_number,
          });
        } else if (existing.status !== status) {
          result = await postJson('/api/checklist/update', { user_id: userId, course_id: existing.course_id, status });
        }
      } else if (current) {
        result = await postJson('/api/e2e/checklist/replace', {
          user_id: userId,
          course_id: current.course_id,
          subject: course.subject,
          catalog_number: course.catalog_number,
        });
      } else {
        result = await postJson('/api/checklist/add', {
          user_id: userId,
          subject: course.subject,
          catalog_number: course.catalog_number,
          status,
        });
      }
      if (!result.ok) {
        setError(slot.id, result.data.message || result.data.error || 'Could not save this course.');
        return;
      }

      updatePrefs((prev) => {
        const assign = Object.fromEntries(Object.entries(prev.assign).filter(([, c]) => c !== code));
        return { ...prev, assign: { ...assign, [slot.id]: code } };
      });
      if (!existing && !current) showToast(`Course added successfully (${code})`);
      else if (current) showToast(`Course updated successfully (${code})`);
      onDataChange();
    } catch {
      setError(slot.id, 'Could not read a response from the backend.');
    } finally {
      setBusySlot(null);
    }
  }

  async function changeStatus(slot, row, status) {
    setBusySlot(slot.id);
    setError(slot.id, '');
    try {
      // "Completed" goes through Feature 3 (R8, mark a course completed);
      // other statuses through Feature 4's (R9) update.
      const { ok } =
        status === 'completed'
          ? await postJson('/api/checklist/complete', {
              user_id: userId,
              subject: row.subject,
              catalog_number: row.catalog_number,
            })
          : await postJson('/api/checklist/update', { user_id: userId, course_id: row.course_id, status });
      if (!ok) setError(slot.id, 'Could not update the status.');
      else if (status === 'completed') showToast(`Course completed successfully (${codeOf(row)})`);
      onDataChange();
    } finally {
      setBusySlot(null);
    }
  }

  async function clearSlot(slot, row) {
    const code = codeOf(row);
    if (!window.confirm(`Remove ${code} from your checklist?`)) return;
    setBusySlot(slot.id);
    setError(slot.id, '');
    try {
      const { ok, data } = await postJson('/api/checklist/remove', {
        user_id: userId,
        subject: row.subject,
        catalog_number: row.catalog_number,
      });
      if (!ok) setError(slot.id, data.message || 'Could not remove this course.');
      else showToast(`Course deleted successfully (${code})`);
      updatePrefs((current) => {
        const assign = { ...current.assign };
        delete assign[slot.id];
        return { ...current, assign };
      });
      onDataChange();
    } finally {
      setBusySlot(null);
    }
  }

  // Every slot with alternatives keeps its picker, showing the course that
  // is on the checklist now, so it can be switched to another option at any
  // time; fixed slots (CS 240) only have a status.
  function renderControl(slot, row) {
    const busy = busySlot === slot.id;
    const clearButton = row && (
      <button
        type="button"
        className="clear-slot"
        aria-label={`Remove ${codeOf(row)}`}
        title="Remove from checklist"
        disabled={busy}
        onClick={() => clearSlot(slot, row)}
      >
        ×
      </button>
    );
    const statusSelect = row ? (
      <StatusSelect value={row.status} disabled={busy} onChange={(value) => changeStatus(slot, row, value)} />
    ) : (
      <StatusSelect
        value={pendingStatus[slot.id] || 'planned'}
        disabled={busy}
        onChange={(value) => setPendingStatus((current) => ({ ...current, [slot.id]: value }))}
      />
    );
    const pick = (course) => placeInSlot(slot, course, pendingStatus[slot.id] || 'planned', row);

    const enriched = alternativesFor(slot, alternatives);

    if (slot.picker === 'fixed' && enriched.length === 0) {
      const [subject, catalog_number] = slot.codes[0].split(' ');
      if (row) {
        return (
          <>
            <span className="slot-course">
              <span className="code">{codeOf(row)}</span>
              <span className="slot-title">{row.title}</span>
            </span>
            {statusSelect}
            {clearButton}
          </>
        );
      }
      return (
        <>
          <span className="slot-course muted">{slot.codes[0]}</span>
          <StatusSelect
            value=""
            allowEmpty
            disabled={busy}
            onChange={(value) => value && placeInSlot(slot, { subject, catalog_number }, value)}
          />
        </>
      );
    }

    if (slot.picker === 'options' || slot.picker === 'fixed') {
      // A fixed line with an enriched version offers both (CS 241 / CS 241E).
      const base = slot.picker === 'fixed' ? alternatives[slot.codes[0]].slice(0, 1) : options[slot.id];
      const list = base && [...base, ...enriched.filter((alt) => !base.some((c) => c.course_id === alt.course_id))];
      const choices = row && list && !list.some((c) => c.course_id === row.course_id) ? [row, ...list] : list;
      return (
        <>
          <select
            className="slot-select"
            value={row ? String(row.course_id) : ''}
            disabled={busy || !list}
            title={row?.title}
            onChange={(event) => {
              const course = choices.find((c) => String(c.course_id) === event.target.value);
              if (course) pick(course);
            }}
          >
            {!row && <option value="">{list ? `Choose a course (${list.length})` : 'Loading...'}</option>}
            {choices?.map((course) => (
              <option key={course.course_id} value={course.course_id}>
                {course.subject} {course.catalog_number} - {course.title}
              </option>
            ))}
          </select>
          {statusSelect}
          {clearButton}
        </>
      );
    }

    return (
      <>
        <div className="combobox-wrap" title={row?.title}>
          <CourseCombobox value={row ? codeOf(row) : ''} disabled={busy} onPick={pick} />
          {row && <span className="combobox-current">{row.title}</span>}
        </div>
        {statusSelect}
        {clearButton}
      </>
    );
  }

  // A choice that changes a slot's rule (the depth subject):
  // save it, then re-check the courses already in the affected slots so a
  // course that no longer fits is flagged in red.
  function changeChoice(change, slots) {
    const next = change(prefs);
    updatePrefs(change);
    // Courses that were only placed automatically may move to other lines
    // under the new choice, so check what each line will hold afterwards.
    const nextAssignment = placeCourses(checklist, next, alternatives).assignment;
    for (const slot of slots) {
      setError(slot.id, '');
      const row = nextAssignment[slot.id];
      if (row) {
        checkRule(slot, row, next)
          .then((message) => message && setError(slot.id, message))
          .catch(() => {});
      }
    }
  }

  function renderSlot(slot) {
    const row = assignment[slot.id];
    const error = errors[slot.id];
    return (
      <li key={slot.id} className={`slot ${row ? `filled status-row-${row.status}` : 'empty'} ${error ? 'has-error' : ''}`}>
        <div className="slot-label">
          <span>{slot.depthBlank && prefs.depthSubject ? `${prefs.depthSubject} (depth)` : slot.label}</span>
        </div>
        <div className="slot-control">{renderControl(slot, row)}</div>
        {slot.hint && <p className="slot-hint">{slot.hint}</p>}
        {error && (
          <p className="slot-error" role="alert">
            {error}
          </p>
        )}
      </li>
    );
  }

  const nonMathSection = SECTIONS.find((s) => s.id === 'non-math');
  const depthBlankSlots = nonMathSection.slots.filter((slot) => slot.depthBlank);

  function renderSection(section) {
    const slots = sectionSlots(section, prefs);
    const rows = slots.map((slot) => assignment[slot.id]).filter(Boolean);
    const required = section.countOnly ? section.slots.length : section.requiredUnits;
    const group = section.groups?.[prefs.electiveGroup || 1];
    return (
      <section key={section.id} className="req-section">
        <header className="req-header">
          <h3>
            {!section.countOnly && `${formatUnits(section.requiredUnits)} `}
            {section.title}
            {section.subtitle && <span className="req-subtitle"> {section.subtitle}</span>}
          </h3>
          <SectionProgress rows={rows} required={required} countOnly={section.countOnly} />
        </header>
        {section.id === 'non-math' && (
          <label className="section-choice">
            Breadth and Depth subject
            <select
              value={prefs.depthSubject}
              onChange={(event) => {
                const subject = event.target.value;
                changeChoice((current) => ({ ...current, depthSubject: subject }), depthBlankSlots);
              }}
            >
              <option value="">Choose a subject</option>
              {depthSubjects.map((s) => (
                <option key={s.subject} value={s.subject}>
                  {s.subject}
                </option>
              ))}
            </select>
          </label>
        )}
        <ul className="slot-list">{section.slots.map(renderSlot)}</ul>
        {group && (
          <>
            <label className="section-choice">
              Choose either
              <select
                value={prefs.electiveGroup || 1}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  updatePrefs((current) => ({ ...current, electiveGroup: value }));
                }}
              >
                {Object.entries(section.groups).map(([id, g]) => (
                  <option key={id} value={id}>
                    {g.label}: {g.summary}
                  </option>
                ))}
              </select>
            </label>
            <ul className="slot-list">{group.slots.map(renderSlot)}</ul>
          </>
        )}
      </section>
    );
  }

  const countedSlots = SECTIONS.filter((section) => !section.optional).flatMap((section) =>
    sectionSlots(section, prefs),
  );
  const filledSlots = countedSlots.filter((slot) => assignment[slot.id]).length;
  const completedSlots = countedSlots.filter((slot) => assignment[slot.id]?.status === 'completed').length;

  return (
    <div className="degree-checklist">
      {toast && (
        <div key={toast.id} className="toast" role="status" aria-live="polite">
          {toast.message}
        </div>
      )}
      <header className="checklist-header">
        <div>
          <h1 className="checklist-heading">2023-2024 Bachelor of Computer Science Checklist</h1>
        </div>
        <div className="checklist-summary">
          <label>
            Student
            <select value={userId} onChange={(event) => switchUser(Number(event.target.value))}>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.username}
                </option>
              ))}
            </select>
          </label>
          <p>
            <strong>{completedSlots}</strong> of {countedSlots.length} requirements completed
            <br />
            <span className="muted">{filledSlots} filled in total</span>
          </p>
        </div>
      </header>
      {loadError && (
        <p className="slot-error" role="alert">
          {loadError}
        </p>
      )}

      <div className="checklist-columns">
        <div className="checklist-column">
          <h2 className="column-title">Required Courses</h2>
          {SECTIONS.filter((s) => s.column === 'required').map(renderSection)}
        </div>
        <div className="checklist-column">
          <h2 className="column-title">Electives</h2>
          {SECTIONS.filter((s) => s.column === 'electives').map(renderSection)}
        </div>
      </div>
    </div>
  );
}

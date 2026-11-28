import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

// Feature R6: search a course by subject and catalog number.
function CourseSearchFeature() {
  const [subject, setSubject] = useState('CS');
  const [catalogNumber, setCatalogNumber] = useState('348');
  const [course, setCourse] = useState(null);
  const [message, setMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  async function handleSearch(event) {
    event.preventDefault();
    setIsLoading(true);
    setMessage('');
    setCourse(null);

    const params = new URLSearchParams({
      subject: subject.trim(),
      catalog_number: catalogNumber.trim(),
    });

    try {
      const response = await fetch(`/api/courses/search?${params}`);

      if (response.status === 404) {
        setMessage('Course not found');
        return;
      }

      if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
      }

      const data = await response.json();
      setCourse(data.course);
    } catch {
      setMessage('Could not read a response from the backend.');
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <section className="feature" aria-labelledby="feature-1">
      <p className="eyebrow">Feature 1 · R6</p>
      <h2 id="feature-1" className="feature-title">Search a course</h2>
      <form className="search-form" onSubmit={handleSearch}>
        <label>
          Subject
          <input
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            autoCapitalize="characters"
            required
          />
        </label>
        <label>
          Catalog number
          <input
            value={catalogNumber}
            onChange={(event) => setCatalogNumber(event.target.value)}
            required
          />
        </label>
        <button type="submit" disabled={isLoading}>
          {isLoading ? 'Searching...' : 'Search'}
        </button>
      </form>
      <p className="status" role="status" aria-live="polite">
        {message}
      </p>
      {course && (
        <article className="course-result">
          <h3>
            {course.subject} {course.catalog_number}
          </h3>
          <p className="course-title">{course.title}</p>
          <dl>
            <div>
              <dt>Description</dt>
              <dd>{course.description ?? 'None'}</dd>
            </div>
            <div>
              <dt>Units</dt>
              <dd>{Number(course.units).toFixed(2)}</dd>
            </div>
            <div>
              <dt>Minimum term</dt>
              <dd>{course.min_term ?? 'None'}</dd>
            </div>
          </dl>
        </article>
      )}
    </section>
  );
}

// Feature R7: fetch the prerequisites and anti-requisites of a course.
// Quick-pick presets, each one exercising a test case from the report.
const REQUISITE_PRESETS = [
  { subject: 'CS', catalogNumber: '246', hint: 'has prereqs and anti-reqs' },
  { subject: 'CS', catalogNumber: '246E', hint: 'anti-req stored on the other side' },
  { subject: 'CS', catalogNumber: '349', hint: 'alternative prereqs' },
  { subject: 'COMMST', catalogNumber: '223', hint: 'no requisites' },
  { subject: 'CS', catalogNumber: '999', hint: 'does not exist' },
];

function CourseList({ courses, emptyText }) {
  if (courses.length === 0) {
    return <p className="empty">{emptyText}</p>;
  }
  return (
    <ul className="course-list">
      {courses.map((c) => (
        <li key={c.course_id}>
          <span className="code">
            {c.subject} {c.catalog_number}
          </span>
          {c.title}
        </li>
      ))}
    </ul>
  );
}

function RequisitesFeature() {
  const [subject, setSubject] = useState('CS');
  const [catalogNumber, setCatalogNumber] = useState('246');
  const [result, setResult] = useState(null);
  const [message, setMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  async function fetchRequisites(subjectValue, catalogValue) {
    setIsLoading(true);
    setMessage('');
    setResult(null);

    const params = new URLSearchParams({
      subject: subjectValue.trim(),
      catalog_number: catalogValue.trim(),
    });

    try {
      const response = await fetch(`/api/courses/requisites?${params}`);

      if (response.status === 404) {
        setMessage('Course not found');
        return;
      }

      if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
      }

      setResult(await response.json());
    } catch {
      setMessage('Could not read a response from the backend.');
    } finally {
      setIsLoading(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    fetchRequisites(subject, catalogNumber);
  }

  function handlePreset(preset) {
    setSubject(preset.subject);
    setCatalogNumber(preset.catalogNumber);
    fetchRequisites(preset.subject, preset.catalogNumber);
  }

  return (
    <section className="feature" aria-labelledby="feature-2">
      <p className="eyebrow">Feature 2 · R7</p>
      <h2 id="feature-2" className="feature-title">Prerequisites &amp; anti-requisites</h2>
      <form className="search-form" onSubmit={handleSubmit}>
        <label>
          Subject
          <input
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            autoCapitalize="characters"
            required
          />
        </label>
        <label>
          Catalog number
          <input
            value={catalogNumber}
            onChange={(event) => setCatalogNumber(event.target.value)}
            required
          />
        </label>
        <button type="submit" disabled={isLoading}>
          {isLoading ? 'Loading...' : 'Fetch requisites'}
        </button>
      </form>
      <div className="presets">
        <span>Try:</span>
        {REQUISITE_PRESETS.map((preset) => (
          <button
            key={`${preset.subject}${preset.catalogNumber}`}
            type="button"
            className="preset"
            title={preset.hint}
            disabled={isLoading}
            onClick={() => handlePreset(preset)}
          >
            {preset.subject} {preset.catalogNumber}
          </button>
        ))}
      </div>
      <p className="status" role="status" aria-live="polite">
        {message}
      </p>
      {result && (
        <article className="course-result">
          <h3>
            {result.course.subject} {result.course.catalog_number}
          </h3>
          <p className="course-title">{result.course.title}</p>
          <dl>
            <div>
              <dt>Prerequisites</dt>
              <dd>
                <CourseList courses={result.prereqs} emptyText="None" />
              </dd>
            </div>
            <div>
              <dt>Anti-requisites</dt>
              <dd>
                <CourseList courses={result.antireqs} emptyText="No anti-requisites" />
              </dd>
            </div>
          </dl>
        </article>
      )}
    </section>
  );
}

// Feature R8: mark a course on a user's checklist as completed.
// The two users in the database, hard-coded for the demo.
const USERS = [
  { id: 1, username: 'y84huang' },
  { id: 2, username: 'j45smith' },
];

// Quick-pick presets, each one exercising a test case from the report.
const COMPLETE_PRESETS = [
  { userId: 1, subject: 'CS', catalogNumber: '349', hint: 'planned -> completed' },
  { userId: 1, subject: 'CS', catalogNumber: '350', hint: 'already completed' },
  { userId: 2, subject: 'CS', catalogNumber: '136', hint: 'in progress -> completed' },
  { userId: 2, subject: 'CS', catalogNumber: '348', hint: 'not on checklist' },
];

const STATUS_LABELS = {
  planned: 'Planned',
  in_progress: 'In progress',
  completed: 'Completed',
};

function CompleteCourseFeature({ dataVersion, onDataChange }) {
  const [userId, setUserId] = useState(1);
  const [subject, setSubject] = useState('CS');
  const [catalogNumber, setCatalogNumber] = useState('349');
  const [checklist, setChecklist] = useState([]);
  const [highlight, setHighlight] = useState('');
  const [message, setMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  async function loadChecklist(id) {
    try {
      const response = await fetch(`/api/checklist?user_id=${id}`);
      if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
      }
      const data = await response.json();
      setChecklist(data.checklist);
    } catch {
      setMessage('Could not read a response from the backend.');
    }
  }

  // Reload when the user changes, or when another feature edits the checklist.
  useEffect(() => {
    loadChecklist(userId);
  }, [userId, dataVersion]);

  async function markCompleted(id, subjectValue, catalogValue) {
    setIsLoading(true);
    setMessage('');
    setHighlight(`${subjectValue.trim().toUpperCase()} ${catalogValue.trim().toUpperCase()}`);

    try {
      const response = await fetch('/api/checklist/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: id,
          subject: subjectValue,
          catalog_number: catalogValue,
        }),
      });
      const data = await response.json();
      if (!response.ok && response.status !== 404) {
        throw new Error(`Request failed with status ${response.status}`);
      }
      setMessage(data.message);
      await loadChecklist(id);
      if (data.outcome === 'completed') {
        onDataChange();
      }
    } catch {
      setMessage('Could not read a response from the backend.');
    } finally {
      setIsLoading(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    markCompleted(userId, subject, catalogNumber);
  }

  function handlePreset(preset) {
    setUserId(preset.userId);
    setSubject(preset.subject);
    setCatalogNumber(preset.catalogNumber);
    markCompleted(preset.userId, preset.subject, preset.catalogNumber);
  }

  const username = USERS.find((user) => user.id === userId)?.username;

  return (
    <section className="feature" aria-labelledby="feature-3">
      <p className="eyebrow">Feature 3 · R8</p>
      <h2 id="feature-3" className="feature-title">Mark a checklist course as completed</h2>
      <form className="search-form" onSubmit={handleSubmit}>
        <label>
          User
          <select
            value={userId}
            onChange={(event) => {
              setUserId(Number(event.target.value));
              setMessage('');
              setHighlight('');
            }}
          >
            {USERS.map((user) => (
              <option key={user.id} value={user.id}>
                {user.username}
              </option>
            ))}
          </select>
        </label>
        <label>
          Subject
          <input
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            autoCapitalize="characters"
            required
          />
        </label>
        <label>
          Catalog number
          <input
            value={catalogNumber}
            onChange={(event) => setCatalogNumber(event.target.value)}
            required
          />
        </label>
        <button type="submit" disabled={isLoading}>
          {isLoading ? 'Saving...' : 'Mark completed'}
        </button>
      </form>
      <div className="presets">
        <span>Try:</span>
        {COMPLETE_PRESETS.map((preset) => (
          <button
            key={`${preset.userId}${preset.subject}${preset.catalogNumber}`}
            type="button"
            className="preset"
            title={preset.hint}
            disabled={isLoading}
            onClick={() => handlePreset(preset)}
          >
            {USERS.find((user) => user.id === preset.userId).username} · {preset.subject}{' '}
            {preset.catalogNumber}
          </button>
        ))}
      </div>
      <p className="status" role="status" aria-live="polite">
        {message}
      </p>
      <article className="course-result">
        <h3>
          {username}&apos;s checklist ({checklist.length} courses)
        </h3>
        <div className="checklist-scroll">
          <table className="checklist">
            <thead>
              <tr>
                <th>Course</th>
                <th>Title</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {checklist.map((row) => {
                const code = `${row.subject} ${row.catalog_number}`;
                return (
                  <tr key={row.course_id} className={code === highlight ? 'highlight' : ''}>
                    <td className="code">{code}</td>
                    <td>{row.title}</td>
                    <td>
                      <span className={`badge badge-${row.status}`}>
                        {STATUS_LABELS[row.status] ?? row.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </article>
    </section>
  );
}

async function postJson(url, body) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  return { ok: response.ok, status: response.status, data };
}

function UserSelect({ value, onChange }) {
  return (
    <label>
      User
      <select value={value} onChange={(event) => onChange(Number(event.target.value))}>
        {USERS.map((user) => (
          <option key={user.id} value={user.id}>
            {user.username}
          </option>
        ))}
      </select>
    </label>
  );
}

// Feature R9: add, update, or remove a course on a user's checklist.
// Quick-pick presets for the "add" form, each one a test case from the report.
const ADD_PRESETS = [
  { userId: 2, subject: 'CS', catalogNumber: '245', status: 'in_progress', hint: 'added' },
  { userId: 2, subject: 'CS', catalogNumber: '136', status: 'planned', hint: 'already on checklist' },
  { userId: 2, subject: 'CS', catalogNumber: '999', status: 'planned', hint: 'course not found' },
];

function ManageChecklistFeature({ dataVersion, onDataChange }) {
  const [userId, setUserId] = useState(2);
  const [subject, setSubject] = useState('CS');
  const [catalogNumber, setCatalogNumber] = useState('245');
  const [status, setStatus] = useState('planned');
  const [checklist, setChecklist] = useState([]);
  const [message, setMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  async function loadChecklist(id) {
    try {
      const response = await fetch(`/api/checklist?user_id=${id}`);
      if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
      }
      const data = await response.json();
      setChecklist(data.checklist);
    } catch {
      setMessage('Could not read a response from the backend.');
    }
  }

  useEffect(() => {
    loadChecklist(userId);
  }, [userId, dataVersion]);

  // Runs one checklist change, shows the backend's message, and tells the other
  // features to reload if anything changed.
  async function runChange(url, body) {
    setIsLoading(true);
    setMessage('');
    try {
      const { ok, status: code, data } = await postJson(url, body);
      if (!ok && ![404, 409].includes(code)) {
        throw new Error(`Request failed with status ${code}`);
      }
      setMessage(data.message);
      if (ok) {
        onDataChange();
      }
    } catch {
      setMessage('Could not read a response from the backend.');
    } finally {
      setIsLoading(false);
    }
  }

  function addCourse(id, subjectValue, catalogValue, statusValue) {
    runChange('/api/checklist/add', {
      user_id: id,
      subject: subjectValue,
      catalog_number: catalogValue,
      status: statusValue,
    });
  }

  function handleSubmit(event) {
    event.preventDefault();
    addCourse(userId, subject, catalogNumber, status);
  }

  function handlePreset(preset) {
    setUserId(preset.userId);
    setSubject(preset.subject);
    setCatalogNumber(preset.catalogNumber);
    setStatus(preset.status);
    addCourse(preset.userId, preset.subject, preset.catalogNumber, preset.status);
  }

  function updateStatus(row, newStatus) {
    runChange('/api/checklist/update', {
      user_id: userId,
      course_id: row.course_id,
      status: newStatus,
    });
  }

  function removeCourse(row) {
    const code = `${row.subject} ${row.catalog_number}`;
    if (!window.confirm(`Remove ${code} from your checklist?`)) {
      return;
    }
    runChange('/api/checklist/remove', {
      user_id: userId,
      subject: row.subject,
      catalog_number: row.catalog_number,
    });
  }

  const username = USERS.find((user) => user.id === userId)?.username;

  return (
    <section className="feature" aria-labelledby="feature-4">
      <p className="eyebrow">Feature 4 · R9</p>
      <h2 id="feature-4" className="feature-title">Add, update, or remove checklist courses</h2>
      <form className="search-form" onSubmit={handleSubmit}>
        <UserSelect
          value={userId}
          onChange={(id) => {
            setUserId(id);
            setMessage('');
          }}
        />
        <label>
          Subject
          <input
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            autoCapitalize="characters"
            required
          />
        </label>
        <label>
          Catalog number
          <input
            value={catalogNumber}
            onChange={(event) => setCatalogNumber(event.target.value)}
            required
          />
        </label>
        <label>
          Status
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={isLoading}>
          {isLoading ? 'Saving...' : 'Add course'}
        </button>
      </form>
      <div className="presets">
        <span>Try:</span>
        {ADD_PRESETS.map((preset) => (
          <button
            key={`${preset.userId}${preset.subject}${preset.catalogNumber}`}
            type="button"
            className="preset"
            title={preset.hint}
            disabled={isLoading}
            onClick={() => handlePreset(preset)}
          >
            {USERS.find((user) => user.id === preset.userId).username} · add {preset.subject}{' '}
            {preset.catalogNumber}
          </button>
        ))}
      </div>
      <p className="status" role="status" aria-live="polite">
        {message}
      </p>
      <article className="course-result">
        <h3>
          {username}&apos;s checklist ({checklist.length} courses)
        </h3>
        <div className="checklist-scroll">
          <table className="checklist">
            <thead>
              <tr>
                <th>Course</th>
                <th>Title</th>
                <th>Status</th>
                <th aria-label="Remove" />
              </tr>
            </thead>
            <tbody>
              {checklist.map((row) => (
                <tr key={row.course_id}>
                  <td className="code">
                    {row.subject} {row.catalog_number}
                  </td>
                  <td>{row.title}</td>
                  <td>
                    <select
                      className="status-select"
                      value={row.status}
                      disabled={isLoading}
                      onChange={(event) => updateStatus(row, event.target.value)}
                    >
                      {Object.entries(STATUS_LABELS).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="remove"
                      disabled={isLoading}
                      onClick={() => removeCourse(row)}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>
    </section>
  );
}

// Feature R10: fetch the courses a user is eligible to take.
function EligibleCoursesFeature({ dataVersion }) {
  const [userId, setUserId] = useState(2);
  const [courses, setCourses] = useState(null);
  const [message, setMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  async function loadEligible(id) {
    setIsLoading(true);
    setMessage('');
    try {
      const response = await fetch(`/api/eligible?user_id=${id}`);
      if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
      }
      const data = await response.json();
      setCourses(data.courses);
    } catch {
      setMessage('Could not read a response from the backend.');
    } finally {
      setIsLoading(false);
    }
  }

  // Once results are showing, keep them current when another feature edits the checklist.
  useEffect(() => {
    if (courses !== null) {
      loadEligible(userId);
    }
  }, [dataVersion]);

  function handleSubmit(event) {
    event.preventDefault();
    loadEligible(userId);
  }

  return (
    <section className="feature" aria-labelledby="feature-5">
      <p className="eyebrow">Feature 5 · R10</p>
      <h2 id="feature-5" className="feature-title">Courses I am eligible to take</h2>
      <form className="search-form" onSubmit={handleSubmit}>
        <UserSelect
          value={userId}
          onChange={(id) => {
            setUserId(id);
            setCourses(null);
            setMessage('');
          }}
        />
        <button type="submit" disabled={isLoading}>
          {isLoading ? 'Loading...' : 'Find eligible courses'}
        </button>
      </form>
      <p className="status" role="status" aria-live="polite">
        {message}
      </p>
      {courses && (
        <article className="course-result">
          <h3>
            {courses.length} eligible course{courses.length === 1 ? '' : 's'}
          </h3>
          {courses.length === 0 ? (
            <p className="empty">No courses are currently eligible.</p>
          ) : (
            <div className="checklist-scroll">
              <table className="checklist">
                <thead>
                  <tr>
                    <th>Course</th>
                    <th>Title</th>
                    <th>Units</th>
                    <th>Min term</th>
                  </tr>
                </thead>
                <tbody>
                  {courses.map((row) => (
                    <tr key={row.course_id}>
                      <td className="code">
                        {row.subject} {row.catalog_number}
                      </td>
                      <td>{row.title}</td>
                      <td>{Number(row.units).toFixed(2)}</td>
                      <td>{row.min_term ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </article>
      )}
    </section>
  );
}

function App() {
  // Bumped whenever a feature changes checklist data, so the other checklist
  // features reload and stay in sync.
  const [dataVersion, setDataVersion] = useState(0);
  const onDataChange = () => setDataVersion((version) => version + 1);

  return (
    <main className="page-shell">
      <section className="welcome-panel" aria-labelledby="page-title">
        <p className="eyebrow">CS 348</p>
        <h1 id="page-title">Course planner</h1>
        <p className="intro">Each row below demonstrates one feature against the database.</p>
        <CourseSearchFeature />
        <RequisitesFeature />
        <CompleteCourseFeature dataVersion={dataVersion} onDataChange={onDataChange} />
        <ManageChecklistFeature dataVersion={dataVersion} onDataChange={onDataChange} />
        <EligibleCoursesFeature dataVersion={dataVersion} />
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import DegreeChecklist from './checklist/DegreeChecklist.jsx';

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
      {message && (
        <p className="status error" role="alert">
          {message}
        </p>
      )}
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
      {message && (
        <p className="status error" role="alert">
          {message}
        </p>
      )}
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

// The two users in the database, hard-coded for the demo.
const USERS = [
  { id: 1, username: 'y84huang' },
  { id: 2, username: 'j45smith' },
];

// Feature R10: fetch the courses a user is eligible to take. The student is
// the one selected on the checklist (the "Student" dropdown in the main view).
function EligibleCoursesFeature({ userId, dataVersion }) {
  const [courses, setCourses] = useState(null);
  // Search within the eligible list (filters the R10 results in the browser).
  const [subjectFilter, setSubjectFilter] = useState('');
  const [catalogFilter, setCatalogFilter] = useState('');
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

  // Once results are showing, keep them current when the student changes or
  // the checklist is edited.
  useEffect(() => {
    if (courses !== null) {
      loadEligible(userId);
    }
  }, [userId, dataVersion]);

  function handleSubmit(event) {
    event.preventDefault();
    loadEligible(userId);
  }

  // Subject and catalog number match from the start, ignoring case, so
  // "cs" + "3" lists CS 3xx courses.
  const subjectQuery = subjectFilter.trim().toUpperCase();
  const catalogQuery = catalogFilter.trim().toUpperCase();
  const isFiltering = subjectQuery !== '' || catalogQuery !== '';
  const shownCourses = (courses || []).filter(
    (row) =>
      row.subject.toUpperCase().startsWith(subjectQuery) &&
      row.catalog_number.toUpperCase().startsWith(catalogQuery),
  );

  return (
    <section className="feature" aria-labelledby="feature-5">
      <h2 id="feature-5" className="feature-title">Courses I am eligible to take</h2>
      <form className="search-form" onSubmit={handleSubmit}>
        <p className="feature-student">
          Student: <strong>{USERS.find((user) => user.id === userId)?.username}</strong>
        </p>
        <button type="submit" disabled={isLoading}>
          {isLoading ? 'Loading...' : 'Find eligible courses'}
        </button>
      </form>
      {message && (
        <p className="status error" role="alert">
          {message}
        </p>
      )}
      {courses && (
        <article className="course-result">
          <h3>
            {isFiltering ? `${shownCourses.length} of ` : ''}
            {courses.length} eligible course{courses.length === 1 ? '' : 's'}
          </h3>
          {courses.length > 0 && (
            <form className="search-form eligible-search" onSubmit={(event) => event.preventDefault()}>
              <label>
                Subject
                <input
                  value={subjectFilter}
                  onChange={(event) => setSubjectFilter(event.target.value)}
                  placeholder="e.g. CS"
                  autoCapitalize="characters"
                />
              </label>
              <label>
                Catalog number
                <input
                  value={catalogFilter}
                  onChange={(event) => setCatalogFilter(event.target.value)}
                  placeholder="e.g. 3"
                />
              </label>
            </form>
          )}
          {courses.length === 0 ? (
            <p className="empty">No courses are currently eligible.</p>
          ) : shownCourses.length === 0 ? (
            <p className="empty">No eligible courses match this search.</p>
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
                  {shownCourses.map((row) => (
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
  // The student picked in the checklist's "Student" dropdown; Feature 5 uses it too.
  const [userId, setUserId] = useState(USERS[0].id);

  // The BCS checklist is the main view. Features 3 (R8) and 4 (R9) are used
  // by the checklist itself; the other feature demos stay in the sidebar.
  return (
    <div className="app-layout">
      <main className="checklist-main">
        <DegreeChecklist
          users={USERS}
          userId={userId}
          onUserChange={setUserId}
          dataVersion={dataVersion}
          onDataChange={onDataChange}
        />
      </main>
      <aside className="welcome-panel planner-sidebar" aria-label="Course planner features">
        <CourseSearchFeature />
        <RequisitesFeature />
        <EligibleCoursesFeature userId={userId} dataVersion={dataVersion} />
      </aside>
    </div>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

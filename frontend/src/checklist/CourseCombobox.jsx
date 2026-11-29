import { useEffect, useId, useRef, useState } from 'react';

// Type-ahead course picker. Suggestions come from GET /api/e2e/courses/suggest
// (debounced; stale requests are aborted so a slow response never overwrites
// a newer one). Enter picks the highlighted suggestion, or, if there are no
// suggestions, the typed text as a course code so the backend can report
// "not found". `value` is the course currently in the slot (e.g. "ENGL 109"):
// the box shows it and can be retyped to swap it for another course.
export default function CourseCombobox({ value = '', onPick, disabled, placeholder = 'Type a course, e.g. PSYCH 101' }) {
  const [text, setText] = useState(value);
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const skipNextFetch = useRef(false);

  // Set the box's text without searching for it (it is a known course).
  function showText(next) {
    if (next !== text) {
      skipNextFetch.current = true;
      setText(next);
    }
  }

  // The slot's course changed (swap saved, user switched, data reloaded).
  useEffect(() => {
    showText(value);
    setResults([]);
  }, [value]);

  useEffect(() => {
    if (skipNextFetch.current) {
      skipNextFetch.current = false;
      return undefined;
    }
    const query = text.trim();
    if (!query) {
      setResults([]);
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/e2e/courses/suggest?${new URLSearchParams({ q: query })}`, {
          signal: controller.signal,
        });
        if (!response.ok) return;
        const data = await response.json();
        setResults(data.courses);
        setActive(0);
        setOpen(true);
      } catch {
        // aborted or backend unreachable: keep the previous list
      }
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text]);

  function pick(course) {
    showText(`${course.subject} ${course.catalog_number}`);
    setOpen(false);
    onPick(course);
  }

  function pickTyped() {
    const match = text.trim().match(/^([A-Za-z]+)\s*([0-9][0-9A-Za-z]*)$/);
    if (match) {
      pick({ subject: match[1].toUpperCase(), catalog_number: match[2].toUpperCase() });
    }
  }

  function handleKeyDown(event) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, results.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (open && results[active]) {
        pick(results[active]);
      } else {
        pickTyped();
      }
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  }

  const showList = open && text.trim() !== '';

  return (
    <div className="combobox">
      <input
        type="text"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        value={text}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(event) => {
          setText(event.target.value);
          setOpen(true);
        }}
        onFocus={(event) => {
          event.target.select();
          setOpen(true);
        }}
        onBlur={() => {
          setOpen(false);
          // Typed but never picked: show the slot's course again.
          if (value && !results.some((c) => `${c.subject} ${c.catalog_number}` === text)) {
            showText(value);
          }
        }}
        onKeyDown={handleKeyDown}
      />
      {showList && (
        <ul className="combobox-list" id={listId} role="listbox">
          {results.length === 0 ? (
            <li className="combobox-empty">No matching courses</li>
          ) : (
            results.map((course, index) => (
              <li
                key={course.course_id}
                role="option"
                aria-selected={index === active}
                className={index === active ? 'active' : ''}
                // mousedown, not click, so the input's blur doesn't close the list first
                onMouseDown={(event) => {
                  event.preventDefault();
                  pick(course);
                }}
                onMouseEnter={() => setActive(index)}
              >
                <span className="code">
                  {course.subject} {course.catalog_number}
                </span>
                <span className="combobox-title">{course.title}</span>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

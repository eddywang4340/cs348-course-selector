-- ============================================================
-- E2E (not graded): is a course in the student's Breadth and Depth subject?
-- Used for the two blank lines under "5.0 Non-Math Elective Units" once the
-- student has picked a depth subject on the checklist page.
-- Returns one row with ok = 1/0, or no row if the course does not exist.
-- is_math tells the app to show the "math course" error instead (non-math
-- lines cannot use the math subject codes).
--
-- Query template:
--   SELECT c.course_id, c.subject, c.catalog_number,
--          c.subject = ? AS ok,         -- the chosen depth subject
--          c.subject IN ('ACTSC', 'AMATH', 'CO', 'CS', 'MATBUS', 'MATH', 'PMATH', 'STAT') AS is_math
--   FROM Course c
--   WHERE c.subject = ?
--     AND c.catalog_number = ?
-- ============================================================
USE CoursePlanner;

-- Depth subject PSYCH, course PSYCH 207: ok = 1
SELECT c.course_id, c.subject, c.catalog_number,
       c.subject = 'PSYCH' AS ok,
       c.subject IN ('ACTSC', 'AMATH', 'CO', 'CS', 'MATBUS', 'MATH', 'PMATH', 'STAT') AS is_math
FROM Course c
WHERE c.subject = 'PSYCH'
  AND c.catalog_number = '207';

-- Depth subject PSYCH, course ECON 101: ok = 0
SELECT c.course_id, c.subject, c.catalog_number,
       c.subject = 'PSYCH' AS ok,
       c.subject IN ('ACTSC', 'AMATH', 'CO', 'CS', 'MATBUS', 'MATH', 'PMATH', 'STAT') AS is_math
FROM Course c
WHERE c.subject = 'ECON'
  AND c.catalog_number = '101';

-- ============================================================
-- E2E (not graded): is a course a non-math course?
-- Every line under "5.0 Non-Math Elective Units" must NOT have one of these
-- math subject codes:
--   ACTSC, AMATH, CO, CS, MATBUS, MATH, PMATH, STAT
-- Used for the Non-Math line of elective group 2 and for the two depth lines
-- before a Breadth and Depth subject is chosen (validate-subject.sql covers
-- them after). Returns one row with ok = 1/0, or no row if the course does
-- not exist.
--
-- Query template:
--   SELECT c.course_id, c.subject, c.catalog_number,
--          c.subject NOT IN ('ACTSC', 'AMATH', 'CO', 'CS', 'MATBUS', 'MATH', 'PMATH', 'STAT') AS ok
--   FROM Course c
--   WHERE c.subject = ?
--     AND c.catalog_number = ?
-- ============================================================
USE CoursePlanner;

-- ECON 101 in a non-math line: ok = 1
SELECT c.course_id, c.subject, c.catalog_number,
       c.subject NOT IN ('ACTSC', 'AMATH', 'CO', 'CS', 'MATBUS', 'MATH', 'PMATH', 'STAT') AS ok
FROM Course c
WHERE c.subject = 'ECON'
  AND c.catalog_number = '101';

-- STAT 230 in a non-math line: ok = 0
SELECT c.course_id, c.subject, c.catalog_number,
       c.subject NOT IN ('ACTSC', 'AMATH', 'CO', 'CS', 'MATBUS', 'MATH', 'PMATH', 'STAT') AS ok
FROM Course c
WHERE c.subject = 'STAT'
  AND c.catalog_number = '230';

-- ============================================================
-- E2E (not graded): does a course fit a breadth slot (Humanities, Social
-- Science, Pure Science, Pure or Applied Science)?
-- Returns one row with ok = 1 if the course's subject is in the category,
-- ok = 0 if it is not, and no row if the course does not exist.
--
-- Query template:
--   SELECT c.course_id, c.subject, c.catalog_number,
--          EXISTS (SELECT 1 FROM SubjectCategory sc
--                  WHERE sc.subject = c.subject
--                    AND sc.category_id = ?) AS ok
--   FROM Course c
--   WHERE c.subject = ?
--     AND c.catalog_number = ?
-- ============================================================
USE CoursePlanner;

-- ENGL 109 in the Humanities slot: ok = 1
SELECT c.course_id, c.subject, c.catalog_number,
       EXISTS (SELECT 1 FROM SubjectCategory sc
               WHERE sc.subject = c.subject
                 AND sc.category_id = 'HUMANITIES') AS ok
FROM Course c
WHERE c.subject = 'ENGL'
  AND c.catalog_number = '109';

-- PSYCH 101 in the Humanities slot: ok = 0 (PSYCH is a Social Science)
SELECT c.course_id, c.subject, c.catalog_number,
       EXISTS (SELECT 1 FROM SubjectCategory sc
               WHERE sc.subject = c.subject
                 AND sc.category_id = 'HUMANITIES') AS ok
FROM Course c
WHERE c.subject = 'PSYCH'
  AND c.catalog_number = '101';

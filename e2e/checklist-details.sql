-- ============================================================
-- E2E (not graded): a user's checklist with what the checklist page needs
-- to place each course in a slot: units, whether the subject is a math
-- subject, and the breadth categories (comma-separated) of its subject.
--
-- Query template:
--   SELECT c.course_id, c.subject, c.catalog_number, c.title, c.units, ch.status,
--          c.subject IN ('ACTSC', 'AMATH', 'CO', 'CS', 'MATBUS', 'MATH', 'PMATH', 'STAT') AS is_math,
--          GROUP_CONCAT(sc.category_id ORDER BY sc.category_id) AS categories
--   FROM Checklist ch
--   JOIN Course c ON c.course_id = ch.course_id
--   LEFT JOIN SubjectCategory sc ON sc.subject = c.subject
--   WHERE ch.user_id = ?
--   GROUP BY c.course_id, c.subject, c.catalog_number, c.title, c.units, ch.status
--   ORDER BY c.subject, c.catalog_number
-- ============================================================
USE CoursePlanner;

SELECT c.course_id, c.subject, c.catalog_number, c.title, c.units, ch.status,
       c.subject IN ('ACTSC', 'AMATH', 'CO', 'CS', 'MATBUS', 'MATH', 'PMATH', 'STAT') AS is_math,
       GROUP_CONCAT(sc.category_id ORDER BY sc.category_id) AS categories
FROM Checklist ch
JOIN Course c ON c.course_id = ch.course_id
LEFT JOIN SubjectCategory sc ON sc.subject = c.subject
WHERE ch.user_id = 1
GROUP BY c.course_id, c.subject, c.catalog_number, c.title, c.units, ch.status
ORDER BY c.subject, c.catalog_number;

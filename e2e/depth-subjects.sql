-- ============================================================
-- E2E (not graded): subjects a student can choose as their Breadth and
-- Depth subject. Every non-math subject that has courses, except co-op and
-- administrative ones (PD, COOP, WKRPT, MISC), with its course count and the
-- breadth categories it belongs to (comma-separated, may be NULL).
-- ============================================================
USE CoursePlanner;

SELECT c.subject,
       COUNT(DISTINCT c.course_id) AS course_count,
       GROUP_CONCAT(DISTINCT sc.category_id ORDER BY sc.category_id) AS categories
FROM Course c
LEFT JOIN SubjectCategory sc ON sc.subject = c.subject
WHERE c.subject NOT IN ('ACTSC', 'AMATH', 'CO', 'CS', 'MATBUS', 'MATH', 'PMATH', 'STAT')
  AND c.subject NOT IN ('PD', 'COOP', 'WKRPT', 'MISC')
GROUP BY c.subject
ORDER BY c.subject;

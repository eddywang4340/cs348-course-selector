-- ============================================================
-- E2E (not graded): courses for one checklist dropdown slot.
-- A slot is a catalog-number range in one subject and/or a list of explicit
-- course codes. Only the leading digits of catalog_number are compared, so
-- '499T' counts as 499 and '3XX' as 3 (outside every range).
--
-- The backend builds the WHERE clause from the slot, OR-ing together one
-- range condition per range and one IN list for the explicit codes.
--
-- Query template:
--   SELECT course_id, subject, catalog_number, title, units
--   FROM Course
--   WHERE {conditions}
--   ORDER BY subject, CAST(REGEXP_SUBSTR(catalog_number, '^[0-9]+') AS UNSIGNED), catalog_number
--
-- Range condition:
--   (subject = ? AND CAST(REGEXP_SUBSTR(catalog_number, '^[0-9]+') AS UNSIGNED) BETWEEN ? AND ?)
-- ============================================================
USE CoursePlanner;

-- "CS 340-398; 440-489"
SELECT course_id, subject, catalog_number, title, units
FROM Course
WHERE (subject = 'CS' AND CAST(REGEXP_SUBSTR(catalog_number, '^[0-9]+') AS UNSIGNED) BETWEEN 340 AND 398)
   OR (subject = 'CS' AND CAST(REGEXP_SUBSTR(catalog_number, '^[0-9]+') AS UNSIGNED) BETWEEN 440 AND 489)
ORDER BY subject, CAST(REGEXP_SUBSTR(catalog_number, '^[0-9]+') AS UNSIGNED), catalog_number;

-- "CS 440-498 or CS 499T or CS 6xx or CS 7xx or CO 487 or STAT 440"
SELECT course_id, subject, catalog_number, title, units
FROM Course
WHERE (subject = 'CS' AND CAST(REGEXP_SUBSTR(catalog_number, '^[0-9]+') AS UNSIGNED) BETWEEN 440 AND 498)
   OR (subject = 'CS' AND CAST(REGEXP_SUBSTR(catalog_number, '^[0-9]+') AS UNSIGNED) BETWEEN 600 AND 799)
   OR (subject, catalog_number) IN (('CS', '499T'), ('CO', '487'), ('STAT', '440'))
ORDER BY subject, CAST(REGEXP_SUBSTR(catalog_number, '^[0-9]+') AS UNSIGNED), catalog_number;

-- "CS 1[134]5"
SELECT course_id, subject, catalog_number, title, units
FROM Course
WHERE (subject, catalog_number) IN (('CS', '115'), ('CS', '135'), ('CS', '145'))
ORDER BY subject, CAST(REGEXP_SUBSTR(catalog_number, '^[0-9]+') AS UNSIGNED), catalog_number;

-- ============================================================
-- E2E (not graded): type-ahead course search for typed checklist slots.
-- The typed text, upper-cased with spaces removed, is matched as a prefix of
-- the course code (so 'psych 10' and 'PSYCH10' both match PSYCH 101). From 3
-- characters on, it is also matched anywhere in the title. Exact code
-- matches rank first, then code-prefix matches, then title-only matches.
-- The backend escapes % and _ in the typed text before building the LIKE
-- patterns, and caps the list at 12 rows.
--
-- Query template:
--   SELECT course_id, subject, catalog_number, title, units,
--          CASE WHEN CONCAT(subject, catalog_number) = ? THEN 0
--               WHEN CONCAT(subject, catalog_number) LIKE ? THEN 1
--               ELSE 2 END AS match_rank
--   FROM Course
--   WHERE CONCAT(subject, catalog_number) LIKE ?
--      OR (? AND title LIKE ?)
--   ORDER BY match_rank, subject, LENGTH(catalog_number), catalog_number
--   LIMIT 12
-- ============================================================
USE CoursePlanner;

-- User typed "psych 10"
SELECT course_id, subject, catalog_number, title, units,
       CASE WHEN CONCAT(subject, catalog_number) = 'PSYCH10' THEN 0
            WHEN CONCAT(subject, catalog_number) LIKE 'PSYCH10%' THEN 1
            ELSE 2 END AS match_rank
FROM Course
WHERE CONCAT(subject, catalog_number) LIKE 'PSYCH10%'
   OR (TRUE AND title LIKE '%psych 10%')
ORDER BY match_rank, subject, LENGTH(catalog_number), catalog_number
LIMIT 12;

-- User typed "music" (matches MUSIC codes and titles containing "music")
SELECT course_id, subject, catalog_number, title, units,
       CASE WHEN CONCAT(subject, catalog_number) = 'MUSIC' THEN 0
            WHEN CONCAT(subject, catalog_number) LIKE 'MUSIC%' THEN 1
            ELSE 2 END AS match_rank
FROM Course
WHERE CONCAT(subject, catalog_number) LIKE 'MUSIC%'
   OR (TRUE AND title LIKE '%music%')
ORDER BY match_rank, subject, LENGTH(catalog_number), catalog_number
LIMIT 12;

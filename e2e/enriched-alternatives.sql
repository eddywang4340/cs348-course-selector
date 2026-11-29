-- ============================================================
-- E2E (not graded): enriched alternatives of checklist courses.
-- Many required courses have an enriched version that satisfies the same
-- checklist line (CS 241 or CS 241E). Given the checklist's course codes,
-- return each one that has an enriched version (same subject, catalog number
-- + 'E') together with that version. Courses without one return no row, so
-- the checklist only offers a choice where the alternative exists.
--
-- The backend fills {codes_in} with one (?, ?) pair per checklist course code.
--
-- Query template:
--   SELECT base.course_id AS base_course_id, base.subject, base.catalog_number AS base_catalog_number,
--          base.title AS base_title, base.units AS base_units,
--          alt.course_id, alt.catalog_number, alt.title, alt.units
--   FROM Course base
--   JOIN Course alt ON alt.subject = base.subject
--                  AND alt.catalog_number = CONCAT(base.catalog_number, 'E')
--   WHERE {codes_in}
--   ORDER BY base.subject, base.catalog_number
-- ============================================================
USE CoursePlanner;

-- The checklist's fixed CS courses: CS 240, 241, 245, 246 and 251 have an
-- enriched version; CS 136L, 341 and 350 do not.
SELECT base.course_id AS base_course_id, base.subject, base.catalog_number AS base_catalog_number,
       base.title AS base_title, base.units AS base_units,
       alt.course_id, alt.catalog_number, alt.title, alt.units
FROM Course base
JOIN Course alt ON alt.subject = base.subject
               AND alt.catalog_number = CONCAT(base.catalog_number, 'E')
WHERE (base.subject, base.catalog_number) IN
      (('CS', '136L'), ('CS', '240'), ('CS', '241'), ('CS', '245'),
       ('CS', '246'), ('CS', '251'), ('CS', '341'), ('CS', '350'))
ORDER BY base.subject, base.catalog_number;

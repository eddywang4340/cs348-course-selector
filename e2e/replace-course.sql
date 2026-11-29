-- ============================================================
-- E2E (not graded): swap the course in one checklist row for another,
-- keeping its status. Used when a user changes a filled checklist slot,
-- e.g. "CS 1[134]5" from CS 145 to CS 135, or the Humanities slot from
-- ENGL 109 to MUSIC 140.
-- A single UPDATE, so the checklist never holds neither or both courses.
-- If the new course is already on the checklist, the primary key
-- (user_id, course_id) rejects it (error 1062) and nothing changes.
--
-- Query template:
--   UPDATE Checklist ch
--   JOIN Course new_c ON new_c.subject = ?
--                    AND new_c.catalog_number = ?
--   SET ch.course_id = new_c.course_id
--   WHERE ch.user_id = ?
--     AND ch.course_id = ?
-- ============================================================
USE CoursePlanner;

START TRANSACTION;

-- Before: y84huang (user 1) has CS 145 in the CS 1[134]5 slot.
SELECT c.subject, c.catalog_number, ch.status
FROM Checklist ch
JOIN Course c ON c.course_id = ch.course_id
WHERE ch.user_id = 1
  AND c.subject = 'CS' AND c.catalog_number IN ('115', '135', '145');

-- Swap CS 145 for CS 135.
UPDATE Checklist ch
JOIN Course new_c ON new_c.subject = 'CS'
                 AND new_c.catalog_number = '135'
SET ch.course_id = new_c.course_id
WHERE ch.user_id = 1
  AND ch.course_id = (SELECT course_id FROM Course WHERE subject = 'CS' AND catalog_number = '145');

-- After: CS 135, with CS 145's status.
SELECT c.subject, c.catalog_number, ch.status
FROM Checklist ch
JOIN Course c ON c.course_id = ch.course_id
WHERE ch.user_id = 1
  AND c.subject = 'CS' AND c.catalog_number IN ('115', '135', '145');

ROLLBACK;

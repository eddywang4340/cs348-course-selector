DROP DATABASE IF EXISTS CoursePlannerEdge;
CREATE DATABASE CoursePlannerEdge;
USE CoursePlannerEdge;

CREATE TABLE Course (
    course_id INT PRIMARY KEY,
    subject VARCHAR(10) NOT NULL,
    catalog_number VARCHAR(10) NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    units DECIMAL(3,2) NOT NULL,
    min_term CHAR(2),
    UNIQUE (subject, catalog_number)
);

CREATE TABLE Prereq (
    course_id INT NOT NULL,
    prereq_course_id INT NOT NULL,
    alt_group INT NULL,
    PRIMARY KEY (course_id, prereq_course_id),
    FOREIGN KEY (course_id) REFERENCES Course(course_id),
    FOREIGN KEY (prereq_course_id) REFERENCES Course(course_id)
);

CREATE TABLE Antireq (
    course_id INT NOT NULL,
    antireq_course_id INT NOT NULL,
    PRIMARY KEY (course_id, antireq_course_id),
    FOREIGN KEY (course_id) REFERENCES Course(course_id),
    FOREIGN KEY (antireq_course_id) REFERENCES Course(course_id),
    CHECK (course_id < antireq_course_id)
);

CREATE TABLE `User` (
    user_id INT PRIMARY KEY,
    username VARCHAR(20) NOT NULL UNIQUE,
    next_study_term CHAR(2) NOT NULL
);

CREATE TABLE Checklist (
    user_id INT NOT NULL,
    course_id INT NOT NULL,
    status VARCHAR(20) NOT NULL,
    PRIMARY KEY (user_id, course_id),
    FOREIGN KEY (user_id) REFERENCES `User`(user_id),
    FOREIGN KEY (course_id) REFERENCES Course(course_id)
);

INSERT INTO Course (course_id, subject, catalog_number, title, units, min_term) VALUES
    (1, 'CS', '135',  'Designing Functional Programs', 0.50, NULL),
    (2, 'MATH', '135', 'Algebra for Honours Mathematics', 0.50, NULL),
    (3, 'CS', '246',  'Object-Oriented Software Development', 0.50, NULL),
    (4, 'CS', '246E', 'Object-Oriented Software Development (Enriched)', 0.50, NULL),
    (5, 'CS', '490',  'Edge Eligibility Target', 0.50, NULL);

INSERT INTO Antireq (course_id, antireq_course_id) VALUES
    (3, 4);

INSERT INTO Prereq (course_id, prereq_course_id, alt_group) VALUES
    (5, 1, 1),
    (5, 2, 1);

INSERT INTO `User` (user_id, username, next_study_term) VALUES
    (1, 'edgeuser', '2B');

INSERT INTO Checklist (user_id, course_id, status) VALUES
    (1, 1, 'completed');

SELECT '========== Instance (all rows) ==========' AS section;
SELECT 'Course' AS t, course_id AS id, CONCAT(subject, ' ', catalog_number) AS info, title AS detail FROM Course
UNION ALL
SELECT 'Antireq', course_id, CAST(antireq_course_id AS CHAR), 'pair' FROM Antireq
UNION ALL
SELECT 'Prereq', course_id, CAST(prereq_course_id AS CHAR), CONCAT('alt_group=', alt_group) FROM Prereq
UNION ALL
SELECT 'User', user_id, username, next_study_term FROM `User`
UNION ALL
SELECT 'Checklist', user_id, CAST(course_id AS CHAR), status FROM Checklist;

SELECT '========== R14 Feature R7: anti-requisites of CS 246E ==========' AS section;

SELECT '--- Correct query (both sides of Antireq) ---' AS label;
SELECT c.course_id, c.subject, c.catalog_number, c.title
FROM Course c0
JOIN Antireq a ON a.course_id = c0.course_id
JOIN Course c ON c.course_id = a.antireq_course_id
WHERE c0.subject = 'CS' AND c0.catalog_number = '246E'
UNION ALL
SELECT c.course_id, c.subject, c.catalog_number, c.title
FROM Course c0
JOIN Antireq a ON a.antireq_course_id = c0.course_id
JOIN Course c ON c.course_id = a.course_id
WHERE c0.subject = 'CS' AND c0.catalog_number = '246E';

SELECT '--- Plausible wrong query (only a.course_id = c0.course_id) ---' AS label;
SELECT c.course_id, c.subject, c.catalog_number, c.title
FROM Course c0
JOIN Antireq a ON a.course_id = c0.course_id
JOIN Course c ON c.course_id = a.antireq_course_id
WHERE c0.subject = 'CS' AND c0.catalog_number = '246E';

SELECT '========== R14 Feature R10: is CS 490 eligible for edgeuser? ==========' AS section;

SELECT '--- Correct query (alt_group aware) ---' AS label;
SELECT c.course_id, c.subject, c.catalog_number, c.title, c.units, c.min_term
FROM Course c
JOIN `User` u ON u.user_id = 1
WHERE c.course_id = 5
  AND (c.min_term IS NULL OR c.min_term <= u.next_study_term)
  AND NOT EXISTS (
      SELECT 1 FROM Prereq p
      WHERE p.course_id = c.course_id
        AND NOT EXISTS (
            SELECT 1 FROM Prereq alt
            JOIN Checklist done ON done.user_id = u.user_id
                               AND done.course_id = alt.prereq_course_id
                               AND done.status IN ('completed', 'in_progress')
            WHERE alt.course_id = p.course_id
              AND alt.alt_group = p.alt_group
        )
  )
  AND NOT EXISTS (
      SELECT 1 FROM Checklist mine
      WHERE mine.user_id = u.user_id
        AND mine.course_id = c.course_id
        AND mine.status IN ('completed', 'in_progress')
  )
  AND NOT EXISTS (
      SELECT 1 FROM Antireq a
      JOIN Checklist taken ON taken.user_id = u.user_id
                          AND taken.course_id = a.antireq_course_id
                          AND taken.status IN ('completed', 'in_progress')
      WHERE a.course_id = c.course_id
  )
  AND NOT EXISTS (
      SELECT 1 FROM Antireq a
      JOIN Checklist taken ON taken.user_id = u.user_id
                          AND taken.course_id = a.course_id
                          AND taken.status IN ('completed', 'in_progress')
      WHERE a.antireq_course_id = c.course_id
  );

SELECT '--- Plausible wrong query (every Prereq row mandatory) ---' AS label;
SELECT c.course_id, c.subject, c.catalog_number, c.title, c.units, c.min_term
FROM Course c
JOIN `User` u ON u.user_id = 1
WHERE c.course_id = 5
  AND (c.min_term IS NULL OR c.min_term <= u.next_study_term)
  AND NOT EXISTS (
      SELECT 1 FROM Prereq p
      WHERE p.course_id = c.course_id
        AND NOT EXISTS (
            SELECT 1 FROM Checklist done
            WHERE done.user_id = u.user_id
              AND done.course_id = p.prereq_course_id
              AND done.status IN ('completed', 'in_progress')
        )
  )
  AND NOT EXISTS (
      SELECT 1 FROM Checklist mine
      WHERE mine.user_id = u.user_id
        AND mine.course_id = c.course_id
        AND mine.status IN ('completed', 'in_progress')
  );

SELECT '--- Plausible wrong query 2 (NULL handling: drops NULL min_term) ---' AS label;
SELECT c.course_id, c.subject, c.catalog_number, c.title, c.units, c.min_term
FROM Course c
JOIN `User` u ON u.user_id = 1
WHERE c.course_id = 5
  AND c.min_term <= u.next_study_term
  AND NOT EXISTS (
      SELECT 1 FROM Prereq p
      WHERE p.course_id = c.course_id
        AND NOT EXISTS (
            SELECT 1 FROM Prereq alt
            JOIN Checklist done ON done.user_id = u.user_id
                               AND done.course_id = alt.prereq_course_id
                               AND done.status IN ('completed', 'in_progress')
            WHERE alt.course_id = p.course_id
              AND alt.alt_group = p.alt_group
        )
  )
  AND NOT EXISTS (
      SELECT 1 FROM Checklist mine
      WHERE mine.user_id = u.user_id
        AND mine.course_id = c.course_id
        AND mine.status IN ('completed', 'in_progress')
  )
  AND NOT EXISTS (
      SELECT 1 FROM Antireq a
      JOIN Checklist taken ON taken.user_id = u.user_id
                          AND taken.course_id = a.antireq_course_id
                          AND taken.status IN ('completed', 'in_progress')
      WHERE a.course_id = c.course_id
  )
  AND NOT EXISTS (
      SELECT 1 FROM Antireq a
      JOIN Checklist taken ON taken.user_id = u.user_id
                          AND taken.course_id = a.course_id
                          AND taken.status IN ('completed', 'in_progress')
      WHERE a.antireq_course_id = c.course_id
  );

SELECT '========== done ==========' AS section;

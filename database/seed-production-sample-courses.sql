-- Replaces the hand-written descriptions and requisites of the 11 sample
-- courses (course_id 1-11) with the 2026-2027 UW Undergraduate Calendar.
-- Grade minimums, program enrollment, and high-school requirements are not
-- modelled. Coreq has no alt_group, so CS 348's "CS 240 or CS 240E" coreq is
-- left out.
-- A course can list a prerequisite only once, so "CS 138, or CS 136L with
-- CS 136/146" (CS 241, CS 246) is stored as CS 136L AND (CS 136/138/146).

USE CoursePlanner;

UPDATE Course c
JOIN (
    SELECT 'CS' AS subject, '135' AS catalog_number, 'An introduction to the fundamentals of computer science through the application of elementary programming patterns in the functional style of programming. Syntax and semantics of a functional programming language. Tracing via substitution. Design, testing, and documentation. Linear and nonlinear data structures. Recursive data definitions. Abstraction and encapsulation. Generative and structural recursion. Historical context.' AS description
    UNION ALL SELECT 'CS', '136', 'This course builds on the techniques and patterns learned in CS135 while making the transition to use an imperative language. It introduces the design and analysis of algorithms, the management of information, and the programming mechanisms and methodologies required in implementations. Topics discussed include iterative and recursive sorting algorithms; lists, stacks, queues, trees, and their application; abstract data types and their implementations.'
    UNION ALL SELECT 'CS', '245', 'Logic as a tool for representation, reasoning, and computation. Propositional and predicate logic. Formalizing the notions of correct and incorrect reasoning, defining what is computable, and exploring the limits of computation. Godel''s Incompleteness Theorem. Applications of logic to computer science.'
    UNION ALL SELECT 'CS', '246', 'Introduction to object-oriented programming and to tools and techniques for software development. Designing, coding, debugging, testing, and documenting medium-sized programs: reading specifications and designing software to implement them; selecting appropriate data structures and control structures; writing reusable code; reusing existing code; basic performance issues; debuggers; test suites.'
    UNION ALL SELECT 'CS', '241', 'The relationship between high-level languages and the computer architecture that underlies their implementation, including basic machine architecture, assemblers, specification and translation of programming languages, linkers and loaders, block-structured languages, parameter passing mechanisms, and comparison of programming languages.'
    UNION ALL SELECT 'CS', '341', 'The study of efficient algorithms and effective algorithm design techniques. Program design with emphasis on pragmatic and mathematical aspects of program efficiency. Topics include divide and conquer algorithms, recurrences, greedy algorithms, dynamic programming, graph search and backtrack, problems without algorithms, NP-completeness and its implications.'
    UNION ALL SELECT 'CS', '348', 'The main objective of this course is to introduce students to fundamentals of database technology by studying databases from three viewpoints: those of the database user, the database designer, and the database administrator. It teaches the use of a database management system (DBMS) by treating it as a black box, focusing only on its functionality and its interfaces. Topics include introduction to database systems, relational database systems, database design methodology, SQL and interfaces, database application development, concept of transactions, ODBC, JDBC, database tuning, database administration, and current topics (distributed databases, data warehouses, data mining).'
    UNION ALL SELECT 'CS', '350', 'An introduction to the fundamentals of operating system function, design, and implementation. Topics include concurrency, synchronization, processes, threads, scheduling, memory management, file systems, device management, and security.'
    UNION ALL SELECT 'MATH', '135', 'An introduction to the language of mathematics and proof techniques through a study of the basic algebraic systems of mathematics: the integers, the integers modulo n, the rational numbers, the real numbers, the complex numbers and polynomials.'
    UNION ALL SELECT 'COMMST', '223', 'Theory and practice of public speaking. A workshop course involving design and delivery of various kinds of speeches, and the development of organizational, vocal, listening, and critical skills.'
    UNION ALL SELECT 'CS', '246E', 'Enriched version of CS246.'
) d ON d.subject = c.subject AND d.catalog_number = c.catalog_number
SET c.description = d.description;

DELETE FROM Prereq WHERE course_id BETWEEN 1 AND 11;

INSERT INTO Prereq (course_id, prereq_course_id, alt_group)
SELECT target.course_id, req.course_id, r.alt_group
FROM (
    SELECT 'CS' AS t_subject, '136' AS t_catalog, 1 AS alt_group, 'CS' AS subject, '135' AS catalog_number
    UNION ALL SELECT 'CS', '136', 1, 'CS', '145'
    UNION ALL SELECT 'CS', '136', 1, 'CS', '115'
    UNION ALL SELECT 'CS', '136', 1, 'CS', '116'

    UNION ALL SELECT 'CS', '245', 1, 'CS', '136'
    UNION ALL SELECT 'CS', '245', 1, 'CS', '138'
    UNION ALL SELECT 'CS', '245', 1, 'CS', '146'
    UNION ALL SELECT 'CS', '245', 2, 'MATH', '135'
    UNION ALL SELECT 'CS', '245', 2, 'MATH', '145'

    UNION ALL SELECT 'CS', '246', 1, 'CS', '136L'
    UNION ALL SELECT 'CS', '246', 2, 'CS', '136'
    UNION ALL SELECT 'CS', '246', 2, 'CS', '138'
    UNION ALL SELECT 'CS', '246', 2, 'CS', '146'

    UNION ALL SELECT 'CS', '246E', 1, 'CS', '136L'
    UNION ALL SELECT 'CS', '246E', 2, 'CS', '136'
    UNION ALL SELECT 'CS', '246E', 2, 'CS', '146'

    UNION ALL SELECT 'CS', '241', 1, 'CS', '136L'
    UNION ALL SELECT 'CS', '241', 2, 'CS', '136'
    UNION ALL SELECT 'CS', '241', 2, 'CS', '138'
    UNION ALL SELECT 'CS', '241', 2, 'CS', '146'
    UNION ALL SELECT 'CS', '241', 2, 'CS', '246'
    UNION ALL SELECT 'CS', '241', 2, 'CS', '246E'

    UNION ALL SELECT 'CS', '341', 1, 'CS', '240'
    UNION ALL SELECT 'CS', '341', 1, 'CS', '240E'
    UNION ALL SELECT 'CS', '341', 2, 'CS', '245'
    UNION ALL SELECT 'CS', '341', 2, 'CS', '245E'
    UNION ALL SELECT 'CS', '341', 2, 'SE', '212'
    UNION ALL SELECT 'CS', '341', 3, 'MATH', '239'
    UNION ALL SELECT 'CS', '341', 3, 'MATH', '249'
    UNION ALL SELECT 'CS', '341', 4, 'STAT', '206'
    UNION ALL SELECT 'CS', '341', 4, 'STAT', '230'
    UNION ALL SELECT 'CS', '341', 4, 'STAT', '240'

    UNION ALL SELECT 'CS', '350', 1, 'CS', '240'
    UNION ALL SELECT 'CS', '350', 1, 'CS', '240E'
    UNION ALL SELECT 'CS', '350', 2, 'CS', '241'
    UNION ALL SELECT 'CS', '350', 2, 'CS', '241E'
    UNION ALL SELECT 'CS', '350', 3, 'CS', '246'
    UNION ALL SELECT 'CS', '350', 3, 'CS', '246E'
    UNION ALL SELECT 'CS', '350', 4, 'CS', '251'
    UNION ALL SELECT 'CS', '350', 4, 'CS', '251E'
    UNION ALL SELECT 'CS', '350', 4, 'ECE', '222'
) r
JOIN Course target ON target.subject = r.t_subject AND target.catalog_number = r.t_catalog
JOIN Course req ON req.subject = r.subject AND req.catalog_number = r.catalog_number;

DELETE FROM Coreq WHERE course_id BETWEEN 1 AND 11;

INSERT IGNORE INTO Coreq (course_id, coreq_course_id)
SELECT c.course_id, co.course_id
FROM Course c
JOIN Course co ON co.subject = 'CS' AND co.catalog_number = '136L'
WHERE c.subject = 'CS' AND c.catalog_number = '136';

import os
import re
import textwrap
from pathlib import Path
import pymysql
from pymysql.cursors import DictCursor
from dotenv import load_dotenv
from flask import Flask, jsonify, request

load_dotenv()
app = Flask(__name__)

# Milestone 0: toy table used only to test the database connection.
# See schema.sql / seed.sql in this folder. This is NOT the final schema.
TABLE_NAME = "courses"


def get_connection():
    return pymysql.connect(
        host=os.environ.get("MYSQL_HOST", "127.0.0.1"),
        port=int(os.environ.get("MYSQL_PORT", 3306)),
        user=os.environ.get("MYSQL_USER", "root"),
        password=os.environ.get("MYSQL_PASSWORD", ""),
        database=os.environ["MYSQL_DATABASE"],
        cursorclass=DictCursor,
    )


@app.get("/api/hello")
def hello():
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(f"SELECT * FROM `{TABLE_NAME}`")
            rows = cur.fetchall()
    finally:
        conn.close()

    return jsonify({"courses": rows})


@app.get("/api/courses/search")
def search_course():
    subject = (request.args.get("subject") or "").strip().upper()
    catalog_number = (request.args.get("catalog_number") or "").strip().upper()
    if not subject or not catalog_number:
        return jsonify({"error": "Subject and catalog number are required."}), 400

    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT course_id, subject, catalog_number, title, description, units, min_term
                FROM Course
                WHERE subject = %s
                  AND catalog_number = %s
                """,
                (subject, catalog_number),
            )
            row = cur.fetchone()
    finally:
        conn.close()

    if row is None:
        return jsonify({"course": None}), 404

    if row["units"] is not None:
        row["units"] = float(row["units"])
    return jsonify({"course": row})


# Feature R7: fetch the prerequisites and anti-requisites of a course.
# Queries match the report: the prereq query from R7-b, and the optimized
# UNION ALL anti-requisite query from R7-c ("after"). Anti-reqs are stored once
# per pair (course_id < antireq_course_id), so each branch covers one side.
PREREQ_SQL = """
    SELECT p.prereq_course_id AS course_id, c.subject, c.catalog_number, c.title
    FROM Course c0
    JOIN Prereq p ON p.course_id = c0.course_id
    JOIN Course c ON c.course_id = p.prereq_course_id
    WHERE c0.subject = %s
      AND c0.catalog_number = %s
"""

ANTIREQ_SQL = """
    SELECT c.course_id, c.subject, c.catalog_number, c.title
    FROM Course c0
    JOIN Antireq a ON a.course_id = c0.course_id
    JOIN Course c ON c.course_id = a.antireq_course_id
    WHERE c0.subject = %s AND c0.catalog_number = %s
    UNION ALL
    SELECT c.course_id, c.subject, c.catalog_number, c.title
    FROM Course c0
    JOIN Antireq a ON a.antireq_course_id = c0.course_id
    JOIN Course c ON c.course_id = a.course_id
    WHERE c0.subject = %s AND c0.catalog_number = %s
"""


@app.get("/api/courses/requisites")
def course_requisites():
    subject = (request.args.get("subject") or "").strip().upper()
    catalog_number = (request.args.get("catalog_number") or "").strip().upper()
    if not subject or not catalog_number:
        return jsonify({"error": "Subject and catalog number are required."}), 400

    conn = get_connection()
    try:
        with conn.cursor() as cur:
            # Both requisite queries return empty for an unknown course, so check
            # existence first to tell "not found" apart from "no requisites".
            cur.execute(
                "SELECT course_id, subject, catalog_number, title FROM Course "
                "WHERE subject = %s AND catalog_number = %s",
                (subject, catalog_number),
            )
            course = cur.fetchone()
            if course is None:
                return jsonify({"course": None}), 404

            cur.execute(PREREQ_SQL, (subject, catalog_number))
            prereqs = cur.fetchall()
            cur.execute(ANTIREQ_SQL, (subject, catalog_number) * 2)
            antireqs = cur.fetchall()
    finally:
        conn.close()

    return jsonify({"course": course, "prereqs": prereqs, "antireqs": antireqs})


# Feature R8: mark a course on a user's checklist as completed.
# The UPDATE is the query template from R8-b in the report.
COMPLETE_SQL = """
    UPDATE Checklist ch
    NATURAL JOIN Course c
    SET ch.status = 'completed'
    WHERE ch.user_id = %s
      AND c.subject = %s
      AND c.catalog_number = %s
"""

CHECKLIST_SQL = """
    SELECT c.course_id, c.subject, c.catalog_number, c.title, ch.status
    FROM Checklist ch
    JOIN Course c ON c.course_id = ch.course_id
    WHERE ch.user_id = %s
    ORDER BY c.subject, c.catalog_number
"""


@app.get("/api/checklist")
def get_checklist():
    user_id = request.args.get("user_id", type=int)
    if user_id is None:
        return jsonify({"error": "user_id is required."}), 400

    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(CHECKLIST_SQL, (user_id,))
            rows = cur.fetchall()
    finally:
        conn.close()

    return jsonify({"checklist": rows})


@app.post("/api/checklist/complete")
def complete_course():
    body = request.get_json(silent=True) or {}
    try:
        user_id = int(body.get("user_id"))
    except (TypeError, ValueError):
        user_id = None
    subject = str(body.get("subject") or "").strip().upper()
    catalog_number = str(body.get("catalog_number") or "").strip().upper()
    if user_id is None or not subject or not catalog_number:
        return jsonify({"error": "user_id, subject and catalog number are required."}), 400

    conn = get_connection()
    try:
        with conn.cursor() as cur:
            # rowcount is the number of rows actually changed (MySQL's default).
            changed = cur.execute(COMPLETE_SQL, (user_id, subject, catalog_number))
            conn.commit()

            if changed == 1:
                outcome = "completed"
            else:
                # 0 changed: either the row is already completed, or the course
                # is not on this user's checklist. Look it up to tell them apart.
                cur.execute(
                    "SELECT ch.status FROM Checklist ch "
                    "JOIN Course c ON c.course_id = ch.course_id "
                    "WHERE ch.user_id = %s AND c.subject = %s AND c.catalog_number = %s",
                    (user_id, subject, catalog_number),
                )
                outcome = "already_completed" if cur.fetchone() else "not_on_checklist"
    finally:
        conn.close()

    messages = {
        "completed": "This course has been successfully completed.",
        "already_completed": "This course is already completed.",
        "not_on_checklist": "Error: this course is not on your checklist.",
    }
    status_code = 404 if outcome == "not_on_checklist" else 200
    return jsonify({"outcome": outcome, "message": messages[outcome]}), status_code


# Feature R9: add, update, or remove a course on a user's checklist.
# The three statements are the query templates from R9-b in the report.
VALID_STATUSES = ("planned", "in_progress", "completed")

ADD_SQL = """
    INSERT INTO Checklist (user_id, course_id, status)
    SELECT %s, c.course_id, %s
    FROM Course c
    WHERE c.subject = %s
      AND c.catalog_number = %s
"""

LOCK_USER_SQL = "SELECT user_id FROM `User` WHERE user_id = %s FOR UPDATE"

ANTIREQ_CONFLICT_SQL = """
    SELECT c_anti.subject, c_anti.catalog_number
    FROM Course c
    JOIN Antireq a ON a.course_id = c.course_id
    JOIN Checklist ch ON ch.user_id = %s
      AND ch.course_id = a.antireq_course_id
      AND ch.status IN ('in_progress', 'completed')
    JOIN Course c_anti ON c_anti.course_id = ch.course_id
    WHERE c.subject = %s AND c.catalog_number = %s
    UNION ALL
    SELECT c_anti.subject, c_anti.catalog_number
    FROM Course c
    JOIN Antireq a ON a.antireq_course_id = c.course_id
    JOIN Checklist ch ON ch.user_id = %s
      AND ch.course_id = a.course_id
      AND ch.status IN ('in_progress', 'completed')
    JOIN Course c_anti ON c_anti.course_id = ch.course_id
    WHERE c.subject = %s AND c.catalog_number = %s
    LIMIT 1
"""

UPDATE_STATUS_SQL = """
    UPDATE Checklist
    SET status = %s
    WHERE user_id = %s
      AND course_id = %s
"""

REMOVE_SQL = """
    DELETE FROM Checklist
    WHERE user_id = %s
      AND course_id = (SELECT course_id
                       FROM Course
                       WHERE subject = %s
                         AND catalog_number = %s)
"""


def read_body(*fields):
    """Pull the named fields from the JSON body; user_id/course_id become ints,
    subject/catalog_number are trimmed and upper-cased. Returns None if any
    field is missing or malformed."""
    body = request.get_json(silent=True) or {}
    values = {}
    for field in fields:
        raw = body.get(field)
        if field in ("user_id", "course_id"):
            try:
                values[field] = int(raw)
            except (TypeError, ValueError):
                return None
        else:
            value = str(raw or "").strip()
            if field in ("subject", "catalog_number"):
                value = value.upper()
            if not value:
                return None
            values[field] = value
    if "status" in values and values["status"] not in VALID_STATUSES:
        return None
    return values


@app.post("/api/checklist/add")
def add_to_checklist():
    values = read_body("user_id", "subject", "catalog_number", "status")
    if values is None:
        return jsonify({"error": "user_id, subject, catalog number and a valid status are required."}), 400

    conn = get_connection()
    try:
        with conn.cursor() as cur:
            try:
                if values["status"] in ("in_progress", "completed"):
                    # Lock the user's row to serialize concurrent checklist writes
                    # for this user and prevent anti-requisite write skew.
                    cur.execute(LOCK_USER_SQL, (values["user_id"],))
                    cur.execute(
                        ANTIREQ_CONFLICT_SQL,
                        (
                            values["user_id"],
                            values["subject"],
                            values["catalog_number"],
                            values["user_id"],
                            values["subject"],
                            values["catalog_number"],
                        ),
                    )
                    conflict = cur.fetchone()
                    if conflict is not None:
                        conn.rollback()
                        return jsonify(
                            {
                                "message": (
                                    f"Cannot add {values['subject']} {values['catalog_number']}: "
                                    f"anti-requisite {conflict['subject']} {conflict['catalog_number']} "
                                    "is already completed or in progress."
                                )
                            }
                        ), 409

                inserted = cur.execute(
                    ADD_SQL,
                    (values["user_id"], values["status"], values["subject"], values["catalog_number"]),
                )
                conn.commit()
            except pymysql.err.IntegrityError as err:
                conn.rollback()
                # 1062 = duplicate primary key (user_id, course_id): already on the checklist.
                if err.args[0] == 1062:
                    return jsonify({"message": "This course is already on your checklist."}), 409
                raise
    finally:
        conn.close()

    if inserted == 0:
        # INSERT ... SELECT found no matching course.
        return jsonify({"message": "Course not found"}), 404
    return jsonify({"message": "Course added to your checklist."})


@app.post("/api/checklist/update")
def update_checklist_status():
    values = read_body("user_id", "course_id", "status")
    if values is None:
        return jsonify({"error": "user_id, course_id and a valid status are required."}), 400

    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(UPDATE_STATUS_SQL, (values["status"], values["user_id"], values["course_id"]))
            conn.commit()
    finally:
        conn.close()

    return jsonify({"message": "Status updated."})


@app.post("/api/checklist/remove")
def remove_from_checklist():
    values = read_body("user_id", "subject", "catalog_number")
    if values is None:
        return jsonify({"error": "user_id, subject and catalog number are required."}), 400

    conn = get_connection()
    try:
        with conn.cursor() as cur:
            removed = cur.execute(
                REMOVE_SQL, (values["user_id"], values["subject"], values["catalog_number"])
            )
            conn.commit()
    finally:
        conn.close()

    if removed == 0:
        return jsonify({"message": "This course is not on your checklist."}), 404
    return jsonify({"message": "Course removed from your checklist."})


# Feature R10: fetch the courses a user is eligible to take.
# This is the R10-b query template from the report (the optimized "after"
# version from R10-c, with one NOT EXISTS per side of each anti-req pair).
ELIGIBLE_SQL = """
    SELECT c.course_id, c.subject, c.catalog_number, c.title, c.units, c.min_term
    FROM Course c
    JOIN `User` u ON u.user_id = %s
    WHERE (c.min_term IS NULL OR c.min_term <= u.next_study_term)
      AND NOT EXISTS (SELECT 1 FROM Prereq p
                      WHERE p.course_id = c.course_id
                        AND NOT EXISTS (SELECT 1 FROM Prereq alt
                                        JOIN Checklist done ON done.user_id = u.user_id
                                                           AND done.course_id = alt.prereq_course_id
                                                           AND done.status IN ('completed', 'in_progress')
                                        WHERE alt.course_id = p.course_id
                                          AND alt.alt_group = p.alt_group))
      AND NOT EXISTS (SELECT 1 FROM Checklist mine
                      WHERE mine.user_id = u.user_id
                        AND mine.course_id = c.course_id
                        AND mine.status IN ('completed', 'in_progress'))
      AND NOT EXISTS (SELECT 1 FROM Antireq a
                      JOIN Checklist taken ON taken.user_id = u.user_id
                                          AND taken.course_id = a.antireq_course_id
                                          AND taken.status IN ('completed', 'in_progress')
                      WHERE a.course_id = c.course_id)
      AND NOT EXISTS (SELECT 1 FROM Antireq a
                      JOIN Checklist taken ON taken.user_id = u.user_id
                                          AND taken.course_id = a.course_id
                                          AND taken.status IN ('completed', 'in_progress')
                      WHERE a.antireq_course_id = c.course_id)
    ORDER BY c.subject, c.catalog_number
"""


@app.get("/api/eligible")
def eligible_courses():
    user_id = request.args.get("user_id", type=int)
    if user_id is None:
        return jsonify({"error": "user_id is required."}), 400

    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(ELIGIBLE_SQL, (user_id,))
            rows = cur.fetchall()
    finally:
        conn.close()

    for row in rows:
        row["units"] = float(row["units"])
    return jsonify({"courses": rows})


# ---------------------------------------------------------------------------
# End-to-end demo endpoints (NOT graded features).
# These power the BCS checklist page. Each query template lives in e2e/*.sql
# (the "Query template" comment); the rest of the file is a runnable example.
# ---------------------------------------------------------------------------

E2E_SQL_DIR = Path(__file__).resolve().parents[1] / "e2e"


def e2e_sql(filename, label="Query template"):
    """
    Load a query from e2e/<filename>. A labeled comment block is the template
    the app runs; ? placeholders become %s for pymysql. A file with no such
    block (no parameters) contributes the statement after its header.
    """
    lines = (E2E_SQL_DIR / filename).read_text().splitlines()
    marker = f"-- {label}:"
    start = next((i + 1 for i, line in enumerate(lines) if line.startswith(marker)), None)
    if start is None:
        body = []
        for line in lines:
            if not body and (not line.strip() or line.startswith("--") or line.startswith("USE ")):
                continue
            body.append(line)
        return "\n".join(body).strip()

    collected = []
    for line in lines[start:]:
        if line.startswith("-- ===") or re.match(r"-- [A-Z][^:]{0,40}:\s*$", line):
            break
        if line.startswith("--"):
            collected.append(line[2:])
        elif not line.strip():
            collected.append("")
        else:
            break
    return textwrap.dedent("\n".join(collected)).strip().replace("?", "%s")


# e2e/course-options.sql: courses for one checklist slot, given numeric
# catalog ranges in one subject (e.g. CS 340-398; 440-489) and/or explicit
# course codes (e.g. CS 115, CS 135, CS 145). The leading digits of
# catalog_number are compared, so "499T" counts as 499 and "3XX" as 3.
OPTIONS_SELECT_SQL = e2e_sql("course-options.sql")
RANGE_CONDITION_SQL = e2e_sql("course-options.sql", "Range condition")


def parse_code(code):
    """
    'cs 135' / 'CS135' -> ('CS', '135'); None if it does not look like a code.
    """
    match = re.fullmatch(r"\s*([A-Za-z]+)\s*([0-9][0-9A-Za-z]*)\s*", code or "")
    if not match:
        return None
    return match.group(1).upper(), match.group(2).upper()


@app.get("/api/e2e/courses/options")
def e2e_course_options():
    subject = (request.args.get("subject") or "").strip().upper()
    conditions, params = [], []

    for part in (request.args.get("ranges") or "").split(","):
        bounds = part.strip().split("-")
        if len(bounds) != 2 or not subject:
            continue
        try:
            low, high = int(bounds[0]), int(bounds[1])
        except ValueError:
            continue
        conditions.append(RANGE_CONDITION_SQL)
        params += [subject, low, high]

    codes = [parse_code(c) for c in (request.args.get("codes") or "").split(",")]
    codes = [c for c in codes if c]
    if codes:
        conditions.append(
            "(subject, catalog_number) IN (" + ", ".join(["(%s, %s)"] * len(codes)) + ")"
        )
        for code in codes:
            params += list(code)

    if not conditions:
        return jsonify({"error": "Give at least one range (with subject) or course code."}), 400

    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(OPTIONS_SELECT_SQL.format(conditions=" OR ".join(conditions)), params)
            rows = cur.fetchall()
    finally:
        conn.close()

    for row in rows:
        row["units"] = float(row["units"])
    return jsonify({"courses": rows})


# e2e/course-suggest.sql: type-ahead search. The typed text is compared
# against the course code with spaces removed ("psych10" matches PSYCH 101)
# and, for 3+ characters, against the title. Exact code matches rank first,
# then code-prefix matches, then title matches; shorter codes first within a
# rank so "CS 1" lists CS 115 before CS 115xx-style variants.
SUGGEST_SQL = e2e_sql("course-suggest.sql")


def escape_like(text):
    return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


@app.get("/api/e2e/courses/suggest")
def e2e_course_suggest():
    query = (request.args.get("q") or "").strip()
    if not query:
        return jsonify({"courses": []})

    code = "".join(query.split()).upper()
    prefix = escape_like(code) + "%"
    # Placeholders follow course-suggest.sql: exact code, code prefix,
    # code prefix again, whether to search titles, title pattern.
    params = (code, prefix, prefix, len(query) >= 3, "%" + escape_like(query) + "%")

    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(SUGGEST_SQL, params)
            rows = cur.fetchall()
    finally:
        conn.close()

    for row in rows:
        row["units"] = float(row["units"])
        del row["match_rank"]
    return jsonify({"courses": rows})


# e2e/validate-category.sql and e2e/validate-non-math.sql: check that a chosen
# course fits a checklist slot. Each query returns one row (the course) with
# an `ok` flag, or no row if the course does not exist.
VALIDATE_CATEGORY_SQL = e2e_sql("validate-category.sql")
VALIDATE_NON_MATH_SQL = e2e_sql("validate-non-math.sql")

# e2e/validate-subject.sql: the two blank non-math lines must be in the
# student's chosen Breadth and Depth subject (is_math picks the error message).
VALIDATE_SUBJECT_SQL = e2e_sql("validate-subject.sql")

# rule -> (query, error message for a course that does not fit).
CATEGORY_NAMES = {
    "HUMANITIES": "Humanities",
    "SOCIAL_SCI": "Social Science",
    "PURE_SCI": "Pure Science",
    "PURE_APPLIED_SCI": "Pure or Applied Science",
}
NON_MATH_ERROR = (
    "{code} is a math course. Non-math electives cannot be ACTSC, AMATH, CO, CS, "
    "MATBUS, MATH, PMATH or STAT."
)
OTHER_RULES = {
    "NON_MATH": (VALIDATE_NON_MATH_SQL, NON_MATH_ERROR),
}


@app.get("/api/e2e/courses/validate")
def e2e_validate_course():
    subject = (request.args.get("subject") or "").strip().upper()
    catalog_number = (request.args.get("catalog_number") or "").strip().upper()
    rule = (request.args.get("rule") or "").strip().upper()
    expected = (request.args.get("expected_subject") or "").strip().upper()
    known = rule in CATEGORY_NAMES or rule in OTHER_RULES or (rule == "SUBJECT" and expected)
    if not subject or not catalog_number or not known:
        return jsonify({"error": "subject, catalog_number and a known rule are required."}), 400

    if rule == "SUBJECT":
        sql, params = VALIDATE_SUBJECT_SQL, (expected, subject, catalog_number)
        error = (
            f"{{code}} is not a {expected} course (Breadth and Depth)"
        )
    elif rule in CATEGORY_NAMES:
        name = CATEGORY_NAMES[rule]
        sql, params = VALIDATE_CATEGORY_SQL, (rule, subject, catalog_number)
        error = f"{{code}} is not a {name} course ({{subject}} is not on the {name} subject list)."
    else:
        sql, error = OTHER_RULES[rule]
        params = (subject, catalog_number)

    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(sql, params)
            row = cur.fetchone()
    finally:
        conn.close()

    if row is None:
        return jsonify({"valid": False, "message": f"{subject} {catalog_number} was not found."}), 404
    if row["ok"]:
        return jsonify({"valid": True, "message": ""})
    code = f"{subject} {catalog_number}"
    if row.get("is_math"):
        error = NON_MATH_ERROR
    return jsonify({"valid": False, "message": error.format(code=code, subject=subject)})


# e2e/depth-subjects.sql: subjects a student can pick as their Breadth and
# Depth subject: every non-math subject with courses, minus co-op/admin ones,
# with the breadth categories each belongs to.
DEPTH_SUBJECTS_SQL = e2e_sql("depth-subjects.sql")


@app.get("/api/e2e/subjects/depth")
def e2e_depth_subjects():
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(DEPTH_SUBJECTS_SQL)
            rows = cur.fetchall()
    finally:
        conn.close()

    for row in rows:
        row["categories"] = row["categories"].split(",") if row["categories"] else []
    return jsonify({"subjects": rows})


# e2e/checklist-details.sql: the checklist with what the checklist page needs
# to place each course in a slot: units, whether the subject is a math
# subject, and the breadth categories its subject belongs to.
CHECKLIST_DETAILS_SQL = e2e_sql("checklist-details.sql")


@app.get("/api/e2e/checklist")
def e2e_checklist_details():
    user_id = request.args.get("user_id", type=int)
    if user_id is None:
        return jsonify({"error": "user_id is required."}), 400

    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(CHECKLIST_DETAILS_SQL, (user_id,))
            rows = cur.fetchall()
    finally:
        conn.close()

    for row in rows:
        row["units"] = float(row["units"])
        row["is_math"] = bool(row["is_math"])
        row["categories"] = row["categories"].split(",") if row["categories"] else []
    return jsonify({"checklist": rows})


# e2e/enriched-alternatives.sql: for checklist courses like CS 241, find the
# enriched alternative (CS 241E) when it exists, so the checklist can offer
# either. One row per pair, with both courses' details.
ENRICHED_SQL = e2e_sql("enriched-alternatives.sql")


@app.get("/api/e2e/courses/enriched")
def e2e_enriched_alternatives():
    codes = [parse_code(c) for c in (request.args.get("codes") or "").split(",")]
    codes = [c for c in codes if c]
    if not codes:
        return jsonify({"alternatives": {}})

    codes_in = "(base.subject, base.catalog_number) IN (" + ", ".join(["(%s, %s)"] * len(codes)) + ")"
    params = [part for code in codes for part in code]

    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(ENRICHED_SQL.format(codes_in=codes_in), params)
            rows = cur.fetchall()
    finally:
        conn.close()

    # base code -> [base course, enriched course(s)]
    alternatives = {}
    for row in rows:
        base_code = f"{row['subject']} {row['base_catalog_number']}"
        group = alternatives.setdefault(base_code, [{
            "course_id": row["base_course_id"],
            "subject": row["subject"],
            "catalog_number": row["base_catalog_number"],
            "title": row["base_title"],
            "units": float(row["base_units"]),
        }])
        group.append({
            "course_id": row["course_id"],
            "subject": row["subject"],
            "catalog_number": row["catalog_number"],
            "title": row["title"],
            "units": float(row["units"]),
        })
    return jsonify({"alternatives": alternatives})


# e2e/replace-course.sql: swap the course in one checklist row for another
# (e.g. CS 145 -> CS 135 in the "CS 1[134]5" slot), keeping its status.
# One UPDATE, so the user never has neither or both courses on the checklist.
REPLACE_COURSE_SQL = e2e_sql("replace-course.sql")


@app.post("/api/e2e/checklist/replace")
def e2e_replace_course():
    values = read_body("user_id", "course_id", "subject", "catalog_number")
    if values is None:
        return jsonify({"error": "user_id, course_id, subject and catalog number are required."}), 400

    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT course_id FROM Course WHERE subject = %s AND catalog_number = %s",
                (values["subject"], values["catalog_number"]),
            )
            if cur.fetchone() is None:
                return jsonify({"message": "Course not found"}), 404
            try:
                changed = cur.execute(
                    REPLACE_COURSE_SQL,
                    (values["subject"], values["catalog_number"], values["user_id"], values["course_id"]),
                )
                conn.commit()
            except pymysql.err.IntegrityError as err:
                conn.rollback()
                if err.args[0] == 1062:
                    return jsonify({"message": "This course is already on your checklist."}), 409
                raise
    finally:
        conn.close()

    if changed == 0:
        return jsonify({"message": "The course being replaced is not on your checklist."}), 404
    return jsonify({"message": "Course replaced."})


if __name__ == "__main__":
    app.run(port=5000, debug=True)

import os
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


if __name__ == "__main__":
    app.run(port=5000, debug=True)

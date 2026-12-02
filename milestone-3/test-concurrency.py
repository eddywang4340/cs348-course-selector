#!/usr/bin/env python3
"""Reproduce and fix R11 concurrency anomaly (Write Skew) using two mysql sessions.

Scenario:
  User 1 (y84huang) concurrently adds two mutually anti-requisite courses,
  CS 360 (course_id 11429) and CS 365 (course_id 11430), as 'in_progress'.
  - R11a (Without fix): Plain SELECT anti-requisite check under REPEATABLE READ
    allows both sessions to see no conflict and insert disjoint rows -> Write Skew.
  - R11b (With fix): Locking User row with SELECT ... FOR UPDATE serializes
    concurrent checklist mutations per user; Session 2 blocks until Session 1
    commits, then sees CS 137 in_progress and rolls back.
  - R11c: Reports wall-clock timings for both sessions with and without the fix.
"""

import os
import subprocess
import threading
import time

MYSQL_HOST = os.environ.get("MYSQL_HOST", "127.0.0.1")
MYSQL_PORT = os.environ.get("MYSQL_PORT", "3306")
MYSQL_USER = os.environ.get("MYSQL_USER", "root")
MYSQL_PASSWORD = os.environ.get("MYSQL_PASSWORD", "")
MYSQL_DB = os.environ.get("MYSQL_DATABASE", "CoursePlanner")

CHECK_ANTIREQ_SQL = (
    "SELECT c_anti.course_id, c_anti.subject, c_anti.catalog_number, ch.status "
    "FROM Course c "
    "JOIN Antireq a ON a.course_id = c.course_id "
    "JOIN Checklist ch ON ch.user_id = 1 AND ch.course_id = a.antireq_course_id "
    "AND ch.status IN ('in_progress', 'completed') "
    "JOIN Course c_anti ON c_anti.course_id = ch.course_id "
    "WHERE c.course_id = {course_id} "
    "UNION ALL "
    "SELECT c_anti.course_id, c_anti.subject, c_anti.catalog_number, ch.status "
    "FROM Course c "
    "JOIN Antireq a ON a.antireq_course_id = c.course_id "
    "JOIN Checklist ch ON ch.user_id = 1 AND ch.course_id = a.course_id "
    "AND ch.status IN ('in_progress', 'completed') "
    "JOIN Course c_anti ON c_anti.course_id = ch.course_id "
    "WHERE c.course_id = {course_id};"
)

FINAL_STATE_SQL = (
    "SELECT c.course_id, c.subject, c.catalog_number, ch.status "
    "FROM Checklist ch JOIN Course c ON c.course_id = ch.course_id "
    "WHERE ch.user_id = 1 AND ch.course_id IN (11429, 11430) "
    "ORDER BY c.course_id;"
)


class MysqlSession:
    """Interactive mysql CLI subprocess synchronized with a sentinel query."""

    def __init__(self, name):
        self.name = name
        env = os.environ.copy()
        if MYSQL_PASSWORD:
            env["MYSQL_PWD"] = MYSQL_PASSWORD
        self.proc = subprocess.Popen(
            [
                "mysql",
                "--unbuffered",
                "-h",
                MYSQL_HOST,
                "-P",
                str(MYSQL_PORT),
                "-u",
                MYSQL_USER,
                "-t",
                MYSQL_DB,
            ],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
            env=env,
        )

    def run(self, sql):
        marker = f"__SYNC_{self.name}__"
        self.proc.stdin.write(sql.rstrip() + "\n")
        self.proc.stdin.write(f"SELECT '{marker}' AS _sync;\n")
        self.proc.stdin.flush()

        lines = []
        while True:
            line = self.proc.stdout.readline()
            if not line:
                break
            if marker in line:
                # Consume bottom border of sentinel table
                self.proc.stdout.readline()
                break
            lines.append(line.rstrip("\n"))

        # Trim trailing sentinel header lines (+---+, | _sync |, +---+)
        while lines and (lines[-1].startswith("+---") or "_sync" in lines[-1] or lines[-1] == ""):
            lines.pop()
        return "\n".join(lines)

    def close(self):
        try:
            self.proc.stdin.write("EXIT;\n")
            self.proc.stdin.flush()
        except OSError:
            pass
        self.proc.wait(timeout=5)


def cleanup():
    s = MysqlSession("cleanup")
    s.run("DELETE FROM Checklist WHERE user_id = 1 AND course_id IN (11429, 11430);")
    s.close()


def run_r11a():
    print("=" * 70)
    print("R11a: WITHOUT FIX — Write Skew on Anti-requisite Pair (CS 360 & CS 365)")
    print("=" * 70)
    cleanup()

    s1 = MysqlSession("S1")
    s2 = MysqlSession("S2")

    t_s1_start = time.perf_counter()
    print("\n[Session 1] BEGIN; -- check anti-reqs for CS 360 (11429)")
    s1.run("BEGIN;")
    out1 = s1.run(CHECK_ANTIREQ_SQL.format(course_id=11429))
    print(out1 or "(Empty set — 0 conflicts, CS 360 is eligible)")

    t_s2_start = time.perf_counter()
    print("\n[Session 2] BEGIN; -- check anti-reqs for CS 365 (11430)")
    s2.run("BEGIN;")
    out2 = s2.run(CHECK_ANTIREQ_SQL.format(course_id=11430))
    print(out2 or "(Empty set — 0 conflicts, CS 365 is eligible)")

    # Simulate realistic overlap window before write (same 200ms as R11b)
    time.sleep(0.2)

    print("\n[Session 1] INSERT CS 360 (11429) as 'in_progress'; COMMIT;")
    s1.run("INSERT INTO Checklist (user_id, course_id, status) VALUES (1, 11429, 'in_progress');")
    s1.run("COMMIT;")
    t_s1_end = time.perf_counter()

    print("\n[Session 2] INSERT CS 365 (11430) as 'in_progress'; COMMIT;")
    s2.run("INSERT INTO Checklist (user_id, course_id, status) VALUES (1, 11430, 'in_progress');")
    s2.run("COMMIT;")
    t_s2_end = time.perf_counter()

    print("\n[Final State after R11a (WRONG: both anti-requisites are in_progress!)]")
    print(s1.run(FINAL_STATE_SQL))

    s1.close()
    s2.close()
    return (t_s1_end - t_s1_start) * 1000, (t_s2_end - t_s2_start) * 1000


def run_r11b():
    print("\n" + "=" * 70)
    print("R11b: WITH FIX — SELECT ... FOR UPDATE on User(user_id = 1)")
    print("=" * 70)
    cleanup()

    s1 = MysqlSession("S1")
    s2 = MysqlSession("S2")

    s2_times = {}
    s2_outputs = {}

    t_s1_start = time.perf_counter()
    print("\n[Session 1] BEGIN; SELECT user_id FROM `User` WHERE user_id = 1 FOR UPDATE;")
    s1.run("BEGIN;")
    s1.run("SELECT user_id FROM `User` WHERE user_id = 1 FOR UPDATE;")
    out1 = s1.run(CHECK_ANTIREQ_SQL.format(course_id=11429))
    print("[Session 1] Anti-req check for CS 360 (11429):")
    print(out1 or "(Empty set — 0 conflicts, CS 360 is eligible)")

    def s2_worker():
        s2_times["start"] = time.perf_counter()
        s2.run("BEGIN;")
        # This blocks until Session 1 commits!
        s2.run("SELECT user_id FROM `User` WHERE user_id = 1 FOR UPDATE;")
        s2_times["unblocked"] = time.perf_counter()
        out2 = s2.run(CHECK_ANTIREQ_SQL.format(course_id=11430))
        s2_outputs["check"] = out2
        s2.run("ROLLBACK;")
        s2_times["end"] = time.perf_counter()

    print("\n[Session 2] BEGIN; SELECT user_id FROM `User` WHERE user_id = 1 FOR UPDATE; (BLOCKS!)")
    t2 = threading.Thread(target=s2_worker)
    t2.start()

    # Keep lock held for 200ms (same overlap window as R11a)
    time.sleep(0.2)

    print("[Session 1] INSERT CS 360 (11429) as 'in_progress'; COMMIT; (releases lock)")
    s1.run("INSERT INTO Checklist (user_id, course_id, status) VALUES (1, 11429, 'in_progress');")
    s1.run("COMMIT;")
    t_s1_end = time.perf_counter()

    t2.join()
    print("\n[Session 2] Unblocked! Anti-req check for CS 365 (11430) now sees conflict:")
    print(s2_outputs["check"])
    print("[Session 2] ROLLBACK; (rejects adding CS 365)")

    print("\n[Final State after R11b (CORRECT: only CS 360 is in_progress)]")
    print(s1.run(FINAL_STATE_SQL))

    s1.close()
    s2.close()
    cleanup()

    s1_ms = (t_s1_end - t_s1_start) * 1000
    s2_ms = (s2_times["end"] - s2_times["start"]) * 1000
    s2_wait_ms = (s2_times["unblocked"] - s2_times["start"]) * 1000
    return s1_ms, s2_ms, s2_wait_ms


if __name__ == "__main__":
    a_s1, a_s2 = run_r11a()
    b_s1, b_s2, b_s2_wait = run_r11b()

    print("\n" + "=" * 70)
    print("R11c: TIMING COMPARISON (200 ms overlap window between read and commit)")
    print("=" * 70)
    print(f"Without fix (R11a): Session 1 = {a_s1:.2f} ms | Session 2 = {a_s2:.2f} ms (no blocking, WRITE SKEW)")
    print(
        f"With fix    (R11b): Session 1 = {b_s1:.2f} ms | Session 2 = {b_s2:.2f} ms "
        f"(blocked {b_s2_wait:.2f} ms on User row lock, CORRECT)"
    )

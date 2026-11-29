# e2e: demo-only queries (not graded)

These queries power the end-to-end experience for our BCS checklist application. They are **not** part of any milestone submission. 

```
mysql -u root CoursePlanner < e2e/course-options.sql
```

| File | Endpoint | What it does |
|---|---|---|
| `course-options.sql` | `GET /api/e2e/courses/options` | Generates dropdown options for courses. This includes catalog-number ranges  (e.g. CS 340-398; 440-489), and explicit checklist alternatives (e.g. CS 115/135/145) |
| `course-suggest.sql` | `GET /api/e2e/courses/suggest` | Generate suggestions based on user-typed input |
| `validate-category.sql` | `GET /api/e2e/courses/validate?rule=HUMANITIES\|SOCIAL_SCI\|PURE_SCI\|PURE_APPLIED_SCI` | Fetch courses matching specified subject category |
| `validate-non-math.sql` | `GET /api/e2e/courses/validate?rule=NON_MATH` | Verifies that a course is a valid non-math elective |
| `checklist-details.sql` | `GET /api/e2e/checklist` | Generate 2023-2024 BCS Checklist boilerplate |
| `replace-course.sql` | `POST /api/e2e/checklist/replace` | Enable users to update a selected course to another |
| `validate-subject.sql` | `GET /api/e2e/courses/validate?rule=SUBJECT&expected_subject=` | Is the course in the student's Breadth and Depth subject? (the two blank non-math lines) |
| `depth-subjects.sql` | `GET /api/e2e/subjects/depth` | Verify selected courses match user's Breadth-and-Depth category |
| `enriched-alternatives.sql` | `GET /api/e2e/courses/enriched` | Fetched enriched alternatives for courses (e.g. CS241E for CS241) |

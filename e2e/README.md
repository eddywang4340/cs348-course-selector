# e2e: demo-only queries (not graded)

These queries power the end-to-end experience for our BCS checklist application. They are **not** part of any milestone submission. 

```
mysql -u root CoursePlanner < e2e/course-options.sql
```

| File | Endpoint | What it does |
|---|---|---|
| `course-options.sql` | `GET /api/e2e/courses/options` | Generates dropdown options for courses. This includes catalog-number ranges (e.g. CS 340-398; 440-489), and explicit checklist alternatives (e.g. CS 115/135/145) |
| `course-suggest.sql` | `GET /api/e2e/courses/suggest` | Generates suggestions based on user-typed input |
| `validate-category.sql` | `GET /api/e2e/courses/validate?rule=HUMANITIES\|SOCIAL_SCI\|PURE_SCI\|PURE_APPLIED_SCI` | Checks whether one chosen course's subject is in the specified breadth category |
| `validate-non-math.sql` | `GET /api/e2e/courses/validate?rule=NON_MATH` | Verifies that a course is a valid non-math elective |
| `checklist-details.sql` | `GET /api/e2e/checklist` | Loads the student's checklist courses |
| `replace-course.sql` | `POST /api/e2e/checklist/replace` | Enables users to update a selected course to another |
| `validate-subject.sql` | `GET /api/e2e/courses/validate?rule=SUBJECT&expected_subject=` | Validates whether a course matches specified Breadth and Depth subject |
| `depth-subjects.sql` | `GET /api/e2e/subjects/depth` | Lists the subjects offered in the Breadth and Depth subject dropdown |
| `enriched-alternatives.sql` | `GET /api/e2e/courses/enriched` | Fetch enriched alternatives for courses (e.g. CS241E for CS241) |

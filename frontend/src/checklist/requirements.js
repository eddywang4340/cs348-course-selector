// The 2023-2024 Bachelor of Computer Science checklist, as data.
//
// Each slot is one checkbox line on the paper checklist. `picker` says how a
// course is chosen for it:
//   fixed   - exactly one course (CS 240); only the status is picked
//   options - a dropdown, filled from GET /api/e2e/courses/options
//   typed   - a type-ahead box, filled from GET /api/e2e/courses/suggest
// `rule` (typed slots) is checked with GET /api/e2e/courses/validate before
// the course is added. `fits(row)` is used to place courses that are already
// on the user's checklist into slots when the page loads.

// Subjects that never count toward the 40 courses (co-op, work reports).
const NON_DEGREE_SUBJECTS = ['PD', 'COOP', 'WKRPT', 'MISC'];

export const codeOf = (row) => `${row.subject} ${row.catalog_number}`;
const leadingNumber = (catalog) => parseInt(catalog, 10);

function fixed(id, code, units = 0.5) {
  return { id, label: code, picker: 'fixed', codes: [code], acceptsCodes: [code], units, fits: (row) => codeOf(row) === code };
}

function oneOf(id, label, codes) {
  return { id, label, picker: 'options', options: { codes }, acceptsCodes: codes, fits: (row) => codes.includes(codeOf(row)) };
}

function csRange(id, label, ranges, extraCodes = []) {
  return {
    id,
    label,
    picker: 'options',
    options: { subject: 'CS', ranges, codes: extraCodes },
    fits: (row) =>
      extraCodes.includes(codeOf(row)) ||
      (row.subject === 'CS' &&
        ranges.some(([low, high]) => {
          const n = leadingNumber(row.catalog_number);
          return n >= low && n <= high;
        })),
  };
}

function typed(id, label, rule, fits, extra = {}) {
  return { id, label, picker: 'typed', rule, fits, ...extra };
}

function pdOther(id) {
  return {
    id,
    label: 'Other PD course',
    picker: 'options',
    options: { subject: 'PD', ranges: [[2, 9], [12, 99]] },
    fits: (row) => row.subject === 'PD' && !['1', '10', '11'].includes(row.catalog_number),
  };
}

const inCategory = (category) => (row) => row.categories.includes(category);
const isNonMath = (row) => !row.is_math && !NON_DEGREE_SUBJECTS.includes(row.subject);

// Footnotes 1 and 2 of the 2023-2024 checklist.
const COMM_LIST_1 = ['COMMST 100', 'COMMST 223', 'EMLS 101R', 'EMLS 102R', 'EMLS 129R', 'ENGL 129R', 'ENGL 109'];
const COMM_LIST_2 = [
  'COMMST 225', 'COMMST 227', 'COMMST 228', 'EMLS 103R', 'EMLS 104R', 'EMLS 110R',
  'ENGL 101B', 'ENGL 108B', 'ENGL 108D', 'ENGL 119', 'ENGL 208B', 'ENGL 209',
  'ENGL 210E', 'ENGL 210F', 'ENGL 378', 'MTHEL 300',
];
const COMM_LIST_2_COMMST_ENGL = COMM_LIST_2.filter((code) => /^(COMMST|ENGL) /.test(code));

const COMM_1_HINT = 'At least 60% in one of COMMST 100, COMMST 223, EMLS 101R, EMLS 102R, EMLS/ENGL 129R, ENGL 109.';

const CS_UPPER = [[340, 398], [440, 489]];

export const SECTIONS = [
  {
    id: 'cs',
    title: 'CS Units',
    column: 'required',
    requiredUnits: 7.75,
    slots: [
      oneOf('cs-1x5', 'CS 1[134]5', ['CS 115', 'CS 135', 'CS 145']),
      oneOf('cs-1x6', 'CS 1[34]6', ['CS 136', 'CS 146']),
      fixed('cs-136l', 'CS 136L', 0.25),
      fixed('cs-240', 'CS 240'),
      fixed('cs-241', 'CS 241'),
      fixed('cs-245', 'CS 245'),
      fixed('cs-246', 'CS 246'),
      fixed('cs-251', 'CS 251'),
      fixed('cs-341', 'CS 341'),
      fixed('cs-350', 'CS 350'),
      csRange('cs-upper-1', 'CS 340-398; 440-489', CS_UPPER),
      csRange('cs-upper-2', 'CS 340-398; 440-489', CS_UPPER),
      csRange('cs-upper-3', 'CS 340-398; 440-489', CS_UPPER),
      csRange('cs-4xx-1', 'CS 440-489', [[440, 489]]),
      csRange('cs-4xx-2', 'CS 440-489', [[440, 489]]),
      csRange(
        'cs-4xx-3',
        'One of CS 440-498, CS 499T, CS 6XX, CS 7XX, CO 487, or STAT 440',
        [[440, 498], [600, 799]],
        ['CS 499T', 'CO 487', 'STAT 440'],
      ),
    ],
  },
  {
    id: 'math',
    title: 'Math Units',
    column: 'required',
    requiredUnits: 3.5,
    slots: [
      oneOf('math-1x5', 'MATH 1[34]5', ['MATH 135', 'MATH 145']),
      oneOf('math-1x6', 'MATH 1[34]6', ['MATH 136', 'MATH 146']),
      oneOf('math-1x7', 'MATH 1[234]7', ['MATH 127', 'MATH 137', 'MATH 147']),
      oneOf('math-1x8', 'MATH 1[234]8', ['MATH 128', 'MATH 138', 'MATH 148']),
      oneOf('math-2x9', 'MATH 2[34]9', ['MATH 239', 'MATH 249']),
      oneOf('stat-2x0', 'STAT 2[34]0', ['STAT 230', 'STAT 240']),
      oneOf('stat-2x1', 'STAT 2[34]1', ['STAT 231', 'STAT 241']),
    ],
  },
  {
    id: 'non-math',
    title: 'Non-Math Elective Units',
    subtitle: 'including Breadth and Depth',
    column: 'electives',
    requiredUnits: 5.0,
    slots: [
      typed('social-1', 'Social Science', 'SOCIAL_SCI', inCategory('SOCIAL_SCI')),
      typed('social-2', 'Social Science', 'SOCIAL_SCI', inCategory('SOCIAL_SCI')),
      typed('pure-sci', 'Pure Science', 'PURE_SCI', inCategory('PURE_SCI')),
      typed('pure-applied-sci', 'Pure/Applied Science', 'PURE_APPLIED_SCI', inCategory('PURE_APPLIED_SCI')),
      // The two blank lines: courses in the student's Breadth and Depth subject.
      typed('depth-elective-1', 'Depth subject', 'NON_MATH', isNonMath, { depthBlank: true }),
      typed('depth-elective-2', 'Depth subject', 'NON_MATH', isNonMath, { depthBlank: true }),
    ],
    // "Choose either: ... OR ...": the student picks one group of four.
    groups: {
      1: {
        label: 'Elective group 1',
        summary: 'Comm. list I, Comm. list I or II, Humanities, Humanities',
        slots: [
          { ...oneOf('g1-comm-1', 'Comm. list I', COMM_LIST_1), hint: COMM_1_HINT },
          oneOf('g1-comm-1-or-2', 'Comm. list I or II', [...COMM_LIST_1, ...COMM_LIST_2]),
          typed('g1-humanities-1', 'Humanities', 'HUMANITIES', inCategory('HUMANITIES')),
          typed('g1-humanities-2', 'Humanities', 'HUMANITIES', inCategory('HUMANITIES')),
        ],
      },
      2: {
        label: 'Elective group 2',
        summary: 'Comm. list I, COMMST or ENGL from Comm. list II, Humanities, Non-Math',
        slots: [
          { ...oneOf('g2-comm-1', 'Comm. list I', COMM_LIST_1), hint: COMM_1_HINT },
          oneOf('g2-comm-2', 'COMMST or ENGL from Comm. list II', COMM_LIST_2_COMMST_ENGL),
          typed('g2-humanities', 'Humanities', 'HUMANITIES', inCategory('HUMANITIES')),
          typed('g2-non-math', 'Non-Math', 'NON_MATH', isNonMath),
        ],
      },
    },
  },
  {
    id: 'additional',
    title: 'Additional Math or Non-Math Elective Units',
    column: 'electives',
    requiredUnits: 3.75,
    // Any course counts here, so there is no check.
    slots: Array.from({ length: 8 }, (_, i) =>
      typed(`elective-${i + 1}`, 'Elective', null, (row) => !NON_DEGREE_SUBJECTS.includes(row.subject)),
    ),
  },
  {
    id: 'pd',
    title: 'Co-op PD Courses',
    subtitle: '(co-op students only)',
    column: 'electives',
    optional: true,
    countOnly: true,
    slots: [
      fixed('pd-1', 'PD 1'),
      fixed('pd-10', 'PD 10'),
      fixed('pd-11', 'PD 11'),
      // "a minimum of two other PD courses": any PD course except 1, 10, 11.
      { ...pdOther('pd-other-1') },
      { ...pdOther('pd-other-2') },
    ],
  },
];



export const ELECTIVE_GROUPS = SECTIONS.find((s) => s.groups).groups;

// Every slot on either version of the checklist (used to fetch dropdown
// lists and look up labels).
export const EVERY_SLOT = SECTIONS.flatMap((section) => [
  ...section.slots,
  ...Object.values(section.groups || {}).flatMap((group) => group.slots),
]);

// The slots of a section the student currently sees (their elective group).
export function sectionSlots(section, prefs) {
  return section.groups ? [...section.slots, ...section.groups[prefs.electiveGroup || 1].slots] : section.slots;
}

export function activeSlots(prefs) {
  return SECTIONS.flatMap((section) => sectionSlots(section, prefs));
}

// Enriched alternatives (GET /api/e2e/courses/enriched): base code -> [base
// course, enriched course]. A line naming CS 241 also accepts CS 241E.
export function alternativesFor(slot, alternatives) {
  return (slot.acceptsCodes || []).flatMap((code) => (alternatives[code] || []).slice(1));
}

// The validation rule for a slot, given the student's choices:
// { rule, subject } for GET /api/e2e/courses/validate, or null for no check.
export function ruleFor(slot, prefs) {
  if (slot.depthBlank && prefs.depthSubject) {
    return { rule: 'SUBJECT', subject: prefs.depthSubject };
  }
  return slot.rule ? { rule: slot.rule } : null;
}

export function slotFits(slot, row, prefs, alternatives = {}) {
  if (alternativesFor(slot, alternatives).some((alt) => alt.course_id === row.course_id)) return true;
  if (slot.depthBlank && prefs.depthSubject) {
    return row.subject === prefs.depthSubject;
  }
  return slot.fits(row);
}

// Order in which already-taken courses are placed: the most specific slots
// first, so a course is not used up by a looser slot that another course
// could fill instead.
const placementRank = (slot, prefs) => {
  if (slot.picker === 'fixed') return 0;
  if (slot.picker === 'options' && !slot.options.ranges) return 1;
  if (slot.picker === 'options') return slot.options.codes?.length ? 4 : slot.options.ranges.length === 1 ? 2 : 3;
  // Depth lines only come before breadth lines once they are tied to a subject.
  if (slot.depthBlank) return prefs.depthSubject ? 5 : 7;
  if (slot.rule && slot.rule !== 'NON_MATH') return 6;
  if (slot.rule === 'NON_MATH') return 7;
  return 8;
};

// Keep saved placements (slot id -> course code) whose course is still on the
// checklist, then place every other checklist course into the first free slot
// it fits. Returns slot id -> checklist row, plus the courses that fit nowhere.
export function placeCourses(checklist, prefs, alternatives = {}) {
  const slots = activeSlots(prefs);
  const byCode = new Map(checklist.map((row) => [codeOf(row), row]));
  const assignment = {};
  const used = new Set();

  for (const slot of slots) {
    const row = byCode.get(prefs.assign[slot.id]);
    if (row && !used.has(row.course_id)) {
      assignment[slot.id] = row;
      used.add(row.course_id);
    }
  }

  const order = slots
    .map((slot, index) => ({ slot, index }))
    .sort((a, b) => placementRank(a.slot, prefs) - placementRank(b.slot, prefs) || a.index - b.index)
    .map(({ slot }) => slot);
  for (const slot of order) {
    if (assignment[slot.id]) continue;
    const row = checklist.find((r) => !used.has(r.course_id) && slotFits(slot, r, prefs, alternatives));
    if (row) {
      assignment[slot.id] = row;
      used.add(row.course_id);
    }
  }

  const unplaced = checklist.filter((row) => !used.has(row.course_id));
  return { assignment, unplaced };
}

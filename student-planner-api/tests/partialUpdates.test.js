import test from "node:test";
import assert from "node:assert/strict";
import { updateAssignmentSchema } from "../src/modules/assignments/assignments.validation.js";
import { createCourseSchema, updateCourseSchema } from "../src/modules/courses/courses.validation.js";
import { createExamSchema, updateExamSchema } from "../src/modules/exams/exams.validation.js";
import { saveSchema } from "../src/modules/onboarding/onboarding.validation.js";
import { updateEventSchema, updateTaskSchema } from "../src/modules/planner/planner.validation.js";
import { updateProfileSchema } from "../src/modules/profile/profile.validation.js";
import { updateReminderSchema } from "../src/modules/reminders/reminders.validation.js";
import { updateScheduleSchema } from "../src/modules/schedule/schedule.validation.js";

const id = crypto.randomUUID();
// One valid value for every field each PATCH endpoint accepts.
const endpoints = {
  "PATCH /api/tasks/:id": [updateTaskSchema, { text: "Read", date: "2027-01-10", completed: true, category: "Exam", color: "#ef4444", courseId: id }],
  "PATCH /api/events/:id": [updateEventSchema, { text: "Fair", date: "2027-01-10", completed: true, courseId: id }],
  "PATCH /api/courses/:id": [updateCourseSchema, { name: "Math", code: "MA1", instructor: "Dr A", room: "B1", credits: 3, semester: "S1", academicYear: "2027", color: "#dc3f45", icon: "math" }],
  "PATCH /api/assignments/:id": [updateAssignmentSchema, { courseId: id, title: "Essay", description: "Notes", dueDate: "2027-01-10", priority: "HIGH", status: "IN_PROGRESS", completed: false }],
  "PATCH /api/exams/:id": [updateExamSchema, { courseId: id, title: "Final", examDate: "2027-01-10", startTime: "09:00", endTime: "10:00", room: "B1", topics: ["a"], notes: "n" }],
  "PATCH /api/schedule/:id": [updateScheduleSchema, { courseId: id, dayOfWeek: "MONDAY", startTime: "09:00", endTime: "10:00", room: "B1" }],
  "PATCH /api/reminders/:id": [updateReminderSchema, { remindAt: "2027-01-10T09:00:00.000Z", dismissed: true }],
  "PATCH /api/users/me": [updateProfileSchema, { name: "Student" }],
};
for (const [endpoint, [schema, fields]] of Object.entries(endpoints)) {
  test(`${endpoint} changes only the submitted fields`, () => {
    assert.deepEqual(Object.keys(fields).sort(), Object.keys(schema.shape).sort(), "Add new fields to this test");
    for (const [field, value] of Object.entries(fields)) {
      assert.deepEqual(Object.keys(schema.parse({ [field]: value })), [field]);
    }
    assert(!schema.safeParse({}).success, "An empty update must be rejected");
  });
}
test("PATCH /api/onboarding replaces the whole draft and rejects a partial one", () => {
  const draft = { step: 1, semester: "", academicYear: "", program: "", yearOfStudy: "", courses: [], classes: [], goals: [] };
  assert(saveSchema.safeParse({ revision: 0, draft }).success);
  for (const field of Object.keys(draft)) {
    const { [field]: _omitted, ...partial } = draft;
    assert(!saveSchema.safeParse({ revision: 0, draft: partial }).success, `${field} must be required`);
  }
});
test("defaults still apply when creating courses and exams", () => {
  const course = createCourseSchema.parse({ name: "Math", code: "ma1" });
  assert.deepEqual([course.color, course.icon], ["#64748b", "book"]);
  assert.deepEqual(createExamSchema.parse({ courseId: id, title: "Final", examDate: "2027-01-10", startTime: "09:00" }).topics, []);
});

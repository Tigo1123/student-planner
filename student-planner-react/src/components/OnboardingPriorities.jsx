import { Link } from "react-router-dom";
const destinations = {
  "Stay organized": "/app/courses",
  "Never miss deadlines": "/app/deadlines",
  "Improve productivity": "/app",
  "Track academic progress": "/app/assignments",
  "Manage my weekly schedule": "/app/timetable",
};
export default function OnboardingPriorities({ profile }) {
  if (!profile || (!profile.program && !profile.semester && !profile.yearOfStudy && !profile.academicYear && !profile.goals?.length)) return null;
  const goals = profile.goals?.filter(goal => destinations[goal]) ?? [];
  return <section className="dashboard-section" aria-label="Your academic priorities"><h2>Your academic priorities</h2><p>{[profile.program, /^\d+$/.test(profile.yearOfStudy) ? `Year ${profile.yearOfStudy}` : profile.yearOfStudy, profile.semester, profile.academicYear].filter(Boolean).join(" · ")}</p>{goals.length > 0 && <div className="onboarding-actions">{goals.map(goal => <Link className="outline-button" key={goal} to={destinations[goal]} state={goal === "Improve productivity" ? { quickAdd: "task" } : undefined}>{goal}</Link>)}</div>}</section>;
}

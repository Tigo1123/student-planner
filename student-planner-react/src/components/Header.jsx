import { useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { getDateDisplay } from "../utils/dateUtils.js";
import Logo from "./Logo.jsx";
import ReminderBell from "./reminders/ReminderBell.jsx";
import ReminderPanel from "./reminders/ReminderPanel.jsx";
import DueReminderBanner from "./reminders/DueReminderBanner.jsx";
import { useReminders } from "../reminders/reminderContext.js";
import { LOGOUT_FAILED_MESSAGE } from "../auth/authApi.js";
import { useAuth } from "../auth/authContext.js";
import EditProfileDialog from "./profile/EditProfileDialog.jsx";
import ProfileHeader from "./profile/ProfileHeader.jsx";
import AccountMenu from "./profile/AccountMenu.jsx";

function Header({ todayKey, user, onLogout }) {
  const todayDisplay = getDateDisplay(todayKey);
  const location = useLocation();
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const { updateUser } = useAuth();
  const { panelOpen } = useReminders();

  async function handleLogout() {
    setLoggingOut(true);
    setLogoutError("");
    try {
      await onLogout();
    } catch {
      setLogoutError(LOGOUT_FAILED_MESSAGE);
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <header className="app-header">
      <Link className="brand" to="/app" aria-label="Student Planner home">
        <Logo size={34} />
        <span>Student Planner</span>
      </Link>

      <div className="header-center">
        <nav className="desktop-app-navigation" aria-label="Primary navigation">
          <Link to="/app#dashboard" aria-current={location.pathname === "/app" && location.hash !== "#calendar" ? "page" : undefined}>Dashboard</Link>
          <Link to="/app#calendar" aria-current={location.pathname === "/app" && location.hash === "#calendar" ? "page" : undefined}>Calendar</Link>
          <NavLink to="/app/courses">Courses</NavLink>
          <NavLink to="/app/assignments">Assignments</NavLink>
          <NavLink to="/app/exams">Exams</NavLink>
          <NavLink to="/app/timetable">Timetable</NavLink>
          <NavLink to="/app/deadlines">Deadlines</NavLink>
        </nav>
        <div className="header-message"><p className="eyebrow">{todayDisplay.accessibleLabel}</p><p>Make today count, one task at a time.</p></div>
      </div>

      <div className="user-menu">
        <ReminderBell />
        <button className="settings-button" type="button" onClick={() => { setLogoutError(""); setAccountOpen(true); }} aria-label="Open account settings"><span aria-hidden="true">⚙</span></button>
      </div>
      <DueReminderBanner />
      {panelOpen && <ReminderPanel />}
      <ProfileHeader user={user} onEdit={() => setProfileOpen(true)} />
      <span className="sr-only" aria-live="polite">{announcement}</span>
      {profileOpen && <EditProfileDialog user={user} onUserChange={updateUser} onClose={(message) => { setProfileOpen(false); if (message) setAnnouncement(message); }} />}
      {accountOpen && <AccountMenu user={user} loggingOut={loggingOut} logoutError={logoutError} onClose={() => setAccountOpen(false)} onEdit={() => { setAccountOpen(false); setProfileOpen(true); }} onLogout={handleLogout} />}
    </header>
  );
}

export default Header;

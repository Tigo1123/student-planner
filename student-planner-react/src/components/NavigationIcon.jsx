const PATHS = {
  home: "M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z",
  calendar: "M5 6.5h14a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7.5a1 1 0 0 1 1-1zM4 11h16M8.5 4v4M15.5 4v4",
  add: "M12 5v14M5 12h14",
  academics: "M12 7c-2-1.5-4.7-2-8-2v13c3.3 0 6 .5 8 2 2-1.5 4.7-2 8-2V5c-3.3 0-6 .5-8 2zm0 0v13",
  more: "M6 12h.01M12 12h.01M18 12h.01",
};

function NavigationIcon({ name }) {
  return (
    <svg className={`navigation-icon navigation-icon--${name}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
export default NavigationIcon;

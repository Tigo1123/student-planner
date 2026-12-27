// The same mark as public/icons/app-icon.svg: an open book whose pages form a check mark.
function Logo({ size = 40 }) {
  return (
    <svg className="logo" viewBox="0 0 512 512" width={size} height={size} aria-hidden="true">
      <rect width="512" height="512" rx="116" fill="#174f5c" />
      <g strokeLinejoin="round" strokeWidth="26">
        <path d="M100 210q72 0 142 60v146q-70-60-142-60z" fill="#fff" stroke="#fff" />
        <path d="M270 270q53-102 146-164v146q-93 62-146 164z" fill="#f5a63f" stroke="#f5a63f" />
      </g>
    </svg>
  );
}
export default Logo;

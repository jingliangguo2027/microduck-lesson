// Inline SVG icons (no icon font, no network). All inherit currentColor.
const S = ({ children, size = 24, sw = 2.6, ...rest }) => (
  <svg
    width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}
  >
    {children}
  </svg>
);

export const IconCheck = (p) => <S {...p}><path d="M5 12.5l4.5 4.5L19 7.5" /></S>;
export const IconCross = (p) => <S {...p}><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></S>;
export const IconArrowRight = (p) => <S {...p}><path d="M5 12h14M13 6l6 6-6 6" /></S>;
export const IconUndo = (p) => <S {...p}><path d="M9 7L4.5 11.5 9 16" /><path d="M5 11.5h9a5.5 5.5 0 010 11h-2" transform="translate(0 -3)" /></S>;
export const IconReset = (p) => <S {...p}><path d="M4.5 12a7.5 7.5 0 102.4-5.5" /><path d="M4.5 4.5v4.2h4.2" /></S>;
export const IconLock = (p) => <S {...p}><rect x="5.5" y="11" width="13" height="9" rx="2.2" /><path d="M8.5 11V8a3.5 3.5 0 017 0v3" /></S>;
export const IconImage = (p) => <S {...p} sw={2}><rect x="3.5" y="5" width="17" height="14" rx="2.5" /><circle cx="9" cy="10" r="1.6" /><path d="M5 17l4.5-4 3 2.5 3-3L20 16" /></S>;
export const IconSoundOn = (p) => <S {...p}><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" /><path d="M15.5 9a4 4 0 010 6M18 6.5a7.5 7.5 0 010 11" /></S>;
export const IconSoundOff = (p) => <S {...p}><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" /><path d="M16 9.5l5 5M21 9.5l-5 5" /></S>;
export const IconSearch = (p) => <S {...p}><circle cx="10.5" cy="10.5" r="6" /><path d="M15 15l5 5" /></S>;
export const IconPlay = (p) => <S {...p}><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" /></S>;
export const IconStar = (p) => <S {...p}><path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.7L12 16.8 6.9 19.5l1-5.7-4.1-4 5.7-.8z" fill="currentColor" /></S>;
export const IconClose = (p) => <S {...p}><path d="M6 6l12 12M18 6L6 18" /></S>;
export const IconBulb = (p) => <S {...p}><path d="M9 17.5h6M10 20.5h4" /><path d="M12 3.5a6 6 0 00-3.6 10.8c.6.5 1 1.2 1 2v.2h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0012 3.5z" /></S>;
export const IconHand = (p) => <S {...p}><path d="M9 11V5.5a1.5 1.5 0 013 0V10m0-.5V4.8a1.5 1.5 0 013 0V10m0-3a1.5 1.5 0 013 0v6.5a6.5 6.5 0 01-6.5 6.5h-.6a6 6 0 01-4.6-2.2L5 13.6a1.6 1.6 0 012.4-2L9 13" /></S>;

export const IconFast = (p) => <S {...p}><path d="M4.5 6v12l8-6zM12.5 6v12l8-6z" fill="currentColor" /></S>;
export const IconSwap = (p) => <S {...p}><path d="M4 8.5h14M14.5 5l3.5 3.5-3.5 3.5" /><path d="M20 15.5H6M9.5 12L6 15.5 9.5 19" /></S>;
export const IconIdea = (p) => <S {...p}><path d="M9.2 16.6c0-1.5-.7-2.2-1.6-3.3a5.8 5.8 0 118.8 0c-.9 1.1-1.6 1.8-1.6 3.3z" fill="#ffc93c" /><path d="M9.6 20.4h4.8" /></S>;

// D-pad arrows: chunky filled triangles read better than strokes at a glance.
export const IconTri = ({ dir = "up", size = 30 }) => {
  const rot = { up: 0, right: 90, down: 180, left: 270 }[dir];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ transform: `rotate(${rot}deg)` }}>
      <path d="M12 5.2l7.4 11.3a1 1 0 01-.84 1.55H5.44a1 1 0 01-.84-1.55z" fill="currentColor" />
    </svg>
  );
};
// Turn arrows (left / right keys rotate the duck, they don't strafe).
export const IconTurn = ({ dir = "left", size = 30 }) => (
  <svg
    width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
    style={dir === "right" ? { transform: "scaleX(-1)" } : undefined}
  >
    <path d="M19 18.5v-4a6.5 6.5 0 00-6.5-6.5H6" />
    <path d="M10 3.5L5.5 8l4.5 4.5" />
  </svg>
);

// The maze, drawn. `face(i)`: what lies on square i. `onTap(i)`: squares are
// buttons. `duck`: { at, pose, flip, ms } (ms = how long a step takes).
import { IconTri } from "../../lesson/ui/icons.jsx";
import { DuckPic } from "../parts.jsx";

export const Arrow = ({ dir, size = "58%" }) => <span className="marrow" style={{ width: size, rotate: `${dir * 90}deg` }}><IconTri size="100%" /></span>;
export const Fish = () => (
  <svg viewBox="0 0 60 40" className="mfish" aria-hidden="true"><path d="M6 20C14 6 34 4 44 18l11-9v22l-11-9C34 36 14 34 6 20z" fill="#ff9a4a" stroke="#4a2a12" strokeWidth="3" strokeLinejoin="round" /><circle cx="18" cy="17" r="2.8" fill="#4a2a12" /></svg>
);
const Waves = () => (
  <svg viewBox="0 0 100 100" className="mwaves" aria-hidden="true">{[34, 56, 78].map((y) => <path key={y} d={`M16 ${y}q8.5 -9 17 0t17 0t17 0t17 0`} />)}</svg>
);

export default function Board({ map, face, onTap, duck, hot, label, tags = {} }) {
  return (
    <div className="maze" style={{ "--w": map.w, "--h": map.h }}>
      <div className="maze-grid">
        {map.cells.map((c, i) => {
          const at = { gridColumn: (i % map.w) + 1, gridRow: Math.floor(i / map.w) + 1 };
          if (c === "#") return <div key={i} className="mcell is-hedge" style={at}><i /><i /><i /></div>;
          const end = i === map.pond ? "pond" : i === map.fish ? "fish" : null;
          const cls = `mcell${end ? ` is-${end}` : " is-path"}${hot?.(i) ?? ""}${duck?.at === i ? " has-duck" : ""}`;
          const inside = <>{end === "pond" && <Waves />}{end === "fish" && <Fish />}{face?.(i)}{tags[i] && <b className="mtag">{tags[i]}</b>}</>;
          return onTap && !end
            ? <button key={i} type="button" className={cls} style={at} onClick={() => onTap(i)} aria-label={label?.(i)} data-cell={i}>{inside}</button>
            : <div key={i} className={cls} style={at} data-cell={i}>{inside}</div>;
        })}
        {duck && duck.at !== null && (
          <div className="mduck" style={{ "--x": duck.at % map.w, "--y": Math.floor(duck.at / map.w), "--ms": `${duck.ms ?? 300}ms` }}>
            <span key={duck.hop} className={duck.hop ? `is-hop${duck.bump ? " is-bump" : ""}` : ""}><DuckPic pose={duck.pose ?? "stand"} style={duck.flip ? { transform: "scaleX(-1)" } : undefined} /></span>
          </div>
        )}
      </div>
    </div>
  );
}

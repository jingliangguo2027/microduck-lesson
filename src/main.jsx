import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { ThemeProvider } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import { theme } from "./theme.js";
import { useGame } from "./store.js";

// Entry points:
//   (default)       the walking lesson ("小鸭子闯关", src/lesson); ?s=0..3 is its
//                   debug start
//   ?sandbox=1      the original Microduck simulator, untouched (for A/B debugging)
//   ?observe=1      every trained policy, to look at (internal tool)
//   ?lab=1          prototypes of the lessons to come, to choose from (src/lab)
//   ?soundboard=1   standalone audio A/B experiment page
//
// The map of the three stations and stations 1 and 2 (src/stages) are hidden
// until they are ready: every address of theirs opens the walking lesson. To
// work on them: VITE_STATIONS=1 npm run dev. Then the map is the default page,
// and the walking lesson is at ?stage=walk.
const STATIONS_ON = import.meta.env.VITE_STATIONS === "1";
const params = new URLSearchParams(location.search);
const entry = params.get("soundboard") === "1" ? "soundboard"
  : params.get("sandbox") === "1" ? "sandbox"
  : params.get("observe") === "1" ? "observe"
  : params.has("lab") ? "lab"
  : STATIONS_ON && params.get("stage") !== "walk" && !params.has("s") ? "stages"
  : "lesson";

// Latched BEFORE the game core boots: game.js reads it once at boot.
const light = entry === "lesson" || entry === "observe" || entry === "lab" || entry === "stages";
if (light) useGame.setState({ lessonMode: true });

const App = entry === "soundboard" ? lazy(() => import("./ui/Soundboard.jsx"))
  : entry === "sandbox" ? lazy(() => import("./App.jsx"))
  : entry === "observe" ? lazy(() => import("./lesson/observe/ObservePage.jsx"))
  : entry === "lab" ? lazy(() => import("./lab/LabApp.jsx"))
  : entry === "stages" ? lazy(() => import("./stages/StagesApp.jsx"))
  : lazy(() => import("./lesson/LessonApp.jsx"));

// Build tag: bump to change the bundle's content hash, e.g. to bust a stale
// edge-cached asset URL on the HF Space.
const BUILD_TAG = "2026-12-10-lesson";
console.info(`Microduck build ${BUILD_TAG}`);

// No StrictMode: the game core is a heavyweight singleton (MuJoCo WASM,
// ONNX sessions) and dev double-mounting would double-boot it.
createRoot(document.getElementById("root")).render(
  light ? (
    // The lesson carries its own light look (lesson.css), no MUI dark theme.
    <Suspense fallback={null}>
      <App />
    </Suspense>
  ) : (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Suspense fallback={null}>
        <App />
      </Suspense>
    </ThemeProvider>
  ),
);

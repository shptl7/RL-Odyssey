import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { assertGridInvariants } from "./src/data/grid";
import { prerenderChapters } from "./scripts/prerender";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Figure 1's layout has four properties the design depends on — teaching order walkable, chapters
 * never adjacent, walls never disconnecting the graph, start and goal on opposite corners. They are
 * checked here rather than only in the unit suite because a broken layout is not a failing feature,
 * it is a navigation surface that renders confidently and means nothing: the heat would still be a
 * value function, just of a different course.
 *
 * `buildStart` runs for `vite build` and for the dev server, so an unwalkable grid stops both.
 */
function gridworldInvariants(): Plugin {
  return {
    name: "gridworld-invariants",
    buildStart() {
      assertGridInvariants();
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), gridworldInvariants(), prerenderChapters()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  build: {
    // The interactive labs are lazy-loaded per module, so let Rollup split them out. Grouping
    // by module keeps the number of requests low while still deferring the bulk of the code
    // until a reader actually opens that module.
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            if (id.includes("katex")) return "katex";
            if (id.includes("react")) return "react";
            return "vendor";
          }
          return undefined;
        },
      },
    },
  },
});

import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { assertGridInvariants } from "./src/data/grid";
import { prerenderChapters } from "./scripts/prerender";
import { assertHouseStyle } from "./scripts/houseStyle";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Figure 1's layout has four properties the design depends on — teaching order walkable, chapters
 * never adjacent, walls never disconnecting the graph, start and goal on opposite corners. They are
 * checked here rather than only in the unit suite because a broken layout is not a failing feature,
 * it is a navigation surface that renders confidently and means nothing: the heat would still be a
 * value function, just of a different course.
 *
 * `buildStart` runs for `vite build` and for the dev server, so an unwalkable grid stops both. The
 * house rules ride along for the same reason: a test says a rule held when someone ran the suite,
 * and a build check says it holds in the artefact being shipped.
 */
function gridworldInvariants(): Plugin {
  return {
    name: "gridworld-invariants",
    buildStart() {
      assertGridInvariants();
      assertHouseStyle();
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  /**
   * Where the built site will live, which is not always the root of a domain.
   *
   * Left unset, Vite writes `/assets/...` into `index.html`, and that is broken the moment the site
   * is served from a subpath — a GitHub Pages project site is `user.github.io/repo/`, and every
   * asset request would go to the wrong place. The prerendered chapter pages already used relative
   * paths and would have survived, so the two halves of the same build disagreed about where they
   * were: the shell absolute, the chapters relative.
   *
   * Set `VITE_BASE` at build time to deploy under a subpath:
   *
   *     VITE_BASE=/interactive-rl-learning-platform/ npm run build
   *
   * The default is the root, which is what `npm run preview` and a file:// open both want.
   */
  base: process.env.VITE_BASE ?? "/",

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

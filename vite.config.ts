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

/**
 * Makes the shell's social metadata absolute, once there is a domain to be absolute about.
 *
 * `index.html` ships `og:image="og.png"` — relative, because for most of this project's life there
 * was no deploy target and a hard-coded origin would have been a guess that went stale the moment
 * one existed. Relative works for some crawlers and not others; the Open Graph specification asks
 * for an absolute URL and several of the big consumers enforce it.
 *
 * So the origin arrives at build time or not at all. `VITE_SITE_URL` is set by the Pages workflow,
 * which computes it from the repository rather than storing it, and a local `npm run build` sets
 * nothing and gets exactly the file it has today. That means the deployed artefact is the only one
 * carrying an origin, which is the only artefact that knows one.
 *
 * `canonical` is added here for the same reason and only here. The prerendered chapter pages are
 * left alone deliberately: each is a real, distinct, indexable URL with its own content, so each is
 * its own canonical, and pointing them at the shell would ask a search engine to drop the only
 * version of a chapter it can actually read.
 */
function absoluteSocialUrls(): Plugin {
  return {
    name: "absolute-social-urls",
    transformIndexHtml: {
      order: "post",
      handler(html) {
        const site = process.env.VITE_SITE_URL?.replace(/\/+$/, "");
        if (!site) return html;

        return html
          .replace(/(property="og:image"\s+content=")og\.png(")/, `$1${site}/og.png$2`)
          .replace(/(name="twitter:image"\s+content=")og\.png(")/, `$1${site}/og.png$2`)
          .replace(
            /(<meta property="og:type" content="website" \/>)/,
            `$1\n    <link rel="canonical" href="${site}/" />\n    <meta property="og:url" content="${site}/" />`
          );
      },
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

  plugins: [
    react(),
    tailwindcss(),
    gridworldInvariants(),
    absoluteSocialUrls(),
    prerenderChapters(),
  ],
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

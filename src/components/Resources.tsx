import { resources } from '../data/curriculum';

interface Props {
  onOpenCheatSheet: () => void;
}

/**
 * Everything worth reading that is not on this site.
 *
 * Set as a reference list rather than as cards: mono kind, sans title, sans note, hairlines between.
 * The little circular badge each row used to carry was an icon, and the design has no icon set — it
 * also measured 1.9:1, the worst contrast on the page.
 */
export default function Resources({ onOpenCheatSheet }: Props) {
  return (
    <section className="defer-layout px-6 pb-24 scroll-mt-8" id="resources">
      <div className="max-w-[960px] mx-auto">
        <div className="border-b border-rule pb-3 mb-8 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1">
          <h2 className="t-caption">further reading</h2>
          <p className="t-caption">lectures, code, libraries, papers</p>
        </div>

        {/* The one reference that is not a link off the site. It used to sit in the roadmap's
            toolbar, which Figure 1 replaced; nothing about the sheet itself changed. */}
        <div className="mb-11 flex flex-wrap items-baseline gap-x-5 gap-y-1">
          <button
            onClick={onOpenCheatSheet}
            className="tap t-label text-accent-deep underline underline-offset-4 decoration-rule hover:decoration-current transition-colors cursor-pointer"
          >
            open the cheat sheet
          </button>
          <span className="t-caption">every equation on the site, on one page</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-11 gap-y-11">
          {resources.map((category, ci) => (
            <section key={ci}>
              <h3 className="t-caption border-b border-rule pb-3 mb-2">{category.category}</h3>
              <ul className="list-none">
                {category.items.map((item, i) => (
                  <li key={i} className="border-b border-rule last:border-b-0">
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block py-3 group"
                    >
                      <span className="t-body group-hover:text-accent-deep transition-colors">
                        {item.title}
                        {/* These leave the site, and a link that does that without saying so is a
                            surprise for anyone who cannot see the tab change. */}
                        <span className="sr-only"> (opens in a new tab)</span>
                      </span>
                      <span className="t-caption block mt-1">{item.desc}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </section>
  );
}

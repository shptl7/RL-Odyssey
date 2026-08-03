import { resources } from '../data/curriculum';

export default function Resources() {
  return (
    <section className="py-24 px-6 scroll-mt-20" id="resources">
      <div className="max-w-7xl mx-auto">
        <div className="text-center mb-16">
          <h2 className="text-4xl sm:text-5xl font-black mb-4">
            <span className="gradient-text">Curated Resources</span>
          </h2>
          <p className="text-slate-400 text-lg max-w-2xl mx-auto">
            The best lectures, code repositories, libraries, and papers to supplement your RL journey.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {resources.map((category, ci) => (
            <div key={ci} className="glass-card rounded-2xl p-6">
              <h3 className="text-lg font-bold text-white mb-5">{category.category}</h3>
              <div className="space-y-4">
                {category.items.map((item, i) => (
                  <a
                    key={i}
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block group"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-6 h-6 rounded-lg bg-dark-600 flex items-center justify-center flex-shrink-0 mt-0.5 group-hover:bg-accent-cyan/20 transition-colors">
                        <span className="text-xs text-slate-500 group-hover:text-accent-cyan transition-colors">↗</span>
                      </div>
                      <div>
                        <div className="text-sm font-medium text-slate-300 group-hover:text-white transition-colors">
                          {item.title}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">{item.desc}</div>
                      </div>
                    </div>
                  </a>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

import type { TheorySection } from './types';

export const tracesTheory: readonly TheorySection[] = [
  {
    heading: 'The span between one step and the whole episode',
    body: `The previous chapter closed by naming a family it did not build: wait n transitions, then bootstrap off the state you land in, with n dialing the method between TD, which waits one step, and Monte Carlo, which waits for the whole episode. Intermediate n usually beats both ends — more real reward than one-step TD carries, less variance than a full return carries.

But an n-step method still waits. It cannot form its target until n transitions have happened, which reopens the delay temporal-difference learning was built to close. The question this chapter answers is whether the averaging that makes intermediate n useful can be had without committing to one n and waiting for it — whether every n-step return can be folded into a single update available the moment one transition completes.`,
  },
  {
    heading: 'The lambda-return',
    body: `Take every n-step return, from the one-step return to the full return, and combine them with weights that shrink geometrically: the one-step return weighted by one, the two-step return by lambda, the three-step return by lambda squared, and so on. A factor of one minus lambda in front rescales the sum so the weights total exactly one, making the result an average rather than an arbitrary blend.

The endpoints recover what you already had. Lambda at zero collapses the sum onto the one-step return, which is TD(0). Lambda at one shifts all the weight onto the limit of the n-step return as n grows without bound, the Monte Carlo return. Everything between is not a compromise chosen by fiat — it is what the geometric weighting produces — so lambda is one dial sweeping continuously across the spectrum the previous section named.

Call this the forward view: computing it at time t means looking ahead at returns that have not happened yet. That is precise, but it is also why the lambda-return as stated cannot run online — the rest of the episode has to happen before the first update can be computed.`,
    formula: {
      name: 'The lambda-return',
      latex: 'G_t^\\lambda = (1 - \\lambda) \\sum_{n=1}^{\\infty} \\lambda^{n-1} G_t^{(n)}',
    },
  },
  {
    heading: 'Traces: the same thing computed backwards',
    note: 'eligibility trace — one number per state, decayed each step and bumped on a visit',
    body: `Here is a way to get the same average without looking ahead. For every state, keep one extra number: its eligibility trace, decayed by a fixed fraction each step and incremented by one on a visit, so a recently visited state carries a trace near one and a long-past one has decayed toward zero. Run ordinary one-step TD, but apply the single TD error already in hand to every state in proportion to its trace, instead of only to the state just left.

This is the backward view: it needs nothing but what has already happened, so it updates after every transition exactly as TD(0) does. It is more than a plausible heuristic — hold its updates back and apply them together at the end of an episode, and for each state the sum of them equals what the forward lambda-return would have produced had you waited for the future. The agreement is between those sums, not between the individual updates, which differ step by step. That equivalence is the chapter’s central result, the reason the trick is principled rather than convenient.

The lab’s chain runs at a discount of 0.95, and because the chain is small and deterministic its correct values are known exactly, so what you watch is the estimate converging toward a value already known, not merely settling somewhere stable.`,
    formula: {
      name: 'Accumulating trace',
      latex: 'e_t(s) = \\gamma\\lambda\\, e_{t-1}(s) + \\mathbb{1}[S_t = s]',
    },
    lab: {
      moduleId: 'traces',
      note: 'The lab shows the trace of every state as a height, and the values updating in proportion to it.',
    },
    cites: [{ name: 'CHAIN_GAMMA', value: '0.95' }],
  },
  {
    heading: 'Traces for control',
    body: `Nothing here is specific to state values. Keep a trace per state-action pair instead of per state, increment the trace of the pair just taken, decay all of them by the same fraction each step, and apply the single SARSA error to every pair in proportion to its trace — control by the same mechanism, an eligibility trace over actions rather than states.

The payoff is how far credit travels. One-step SARSA moves information one state per episode — reaching the goal improves the last state visited, and it takes many episodes for that to seep backward to the states that led there. A trace already spans the path just taken, so one episode that reaches the goal updates every state-action pair along it, in proportion to how recently each was visited.

On Cliff Walking, where the optimal route earns a return of -13, this shows up as speed, not a different destination: longer traces reach a policy near that optimum in fewer episodes than the one-step baseline, without changing what the optimal policy is.`,
    formula: {
      name: 'SARSA(lambda)',
      latex: 'Q(s,a) \\leftarrow Q(s,a) + \\alpha\\, \\delta_t\\, e_t(s,a)',
    },
    lab: {
      moduleId: 'traces',
      figure: 2,
      note: 'The control lab runs three trace lengths on Cliff Walking against the one-step baseline from the previous chapter.',
    },
    cites: [{ name: 'OPTIMAL_RETURN', value: '-13' }],
  },
  {
    heading: 'What this costs you',
    body: `None of this is free. Lambda is a new parameter, and unlike the discount, which the environment usually fixes, its best setting is problem-dependent and has to be found by search. Every state, or every state-action pair, now needs a trace held in memory beside its value — affordable here, but a problem large enough to need function approximation instead of a table may not afford a second structure the size of the one it already keeps.

There is a sharper failure than memory. The trace used here accumulates: a state or pair visited twice in quick succession is credited twice, and its trace can climb past one. On a task where a misstep sends the agent back to the start rather than ending the episode, a state near the misstep can be revisited many times before the episode ends, building a trace that a later TD error then multiplies into an outsized update. Replacing traces, which cap the count at one instead of adding to it, fix this, and this module does not implement them.

The equivalence claimed earlier holds only if the backward view is kept offline as well, its updates applied at the episode’s end. Run it online — bootstrapping on values still changing — and it becomes an approximation rather than an identity. True online TD(lambda) closes that gap.`,
  },
];

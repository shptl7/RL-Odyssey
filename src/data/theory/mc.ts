import type { TheorySection } from './types';

export const mcTheory: readonly TheorySection[] = [
  {
    heading: 'Learning without a model',
    body: `Dynamic programming needed the transition probabilities, and the previous chapter ended by admitting you rarely have them. But there is usually something you do have: the ability to act and see what happens. You can play the game even if nobody hands you its rules.

That is enough, because of what a value function is. The value of a state is an expectation, and an expectation is exactly the kind of thing you can estimate by averaging samples of it. A sample of the return from a state is not hard to obtain either — start there, follow your policy until the episode ends, and add up the discounted rewards you actually received.

So the method is almost embarrassingly direct. Play episodes. For each state you passed through, record the return that followed it. Average those returns. No transition probabilities, no equations to solve, no model of any kind.`,
  },
  {
    heading: 'Averaging complete returns',
    note: 'Monte Carlo — estimating a value by averaging the returns actually observed, never bootstrapping',
    // The section never says the name; it says what the name means.
    noteAnchor: 'Each recorded return is a genuine sample',
    body: `This estimator is unbiased. Each recorded return is a genuine sample of the quantity you want, so the average converges to the true value as episodes accumulate, and it does so without assuming anything about the environment beyond that episodes end.

It also has a property worth appreciating by contrast with the last chapter: it never bootstraps. Every estimate rests on observed rewards alone, never on another estimate. That makes each state’s estimate independent of the others, so an error in one cannot propagate into its neighbours — which is a real advantage when your state representation is imperfect, because a badly-chosen state cannot contaminate the rest of the table.

The cost is that you must wait. Nothing can be learned from a partial episode, because the return is not known until the episode is over. That rules out continuing tasks entirely, and it makes long episodes slow to learn from, since one episode of a thousand steps yields the same single sample per state as one of ten. A minor variant concerns states visited more than once in an episode: first-visit methods count only the first occurrence, every-visit methods count them all, and the two converge to the same values by slightly different routes.`,
    formula: {
      name: 'Monte Carlo estimate',
      latex: 'V(s) \\approx \\frac{1}{N(s)} \\sum_{i=1}^{N(s)} G_i(s)',
    },
  },
  {
    heading: 'You can only average what you visit',
    body: `An average needs samples, and a state you never reach supplies none. This is a sharper constraint than it sounds, because the policy you most want to evaluate is the greedy one, and a greedy policy is exactly the kind that visits a narrow slice of the state space and ignores the rest. Worse, the states it ignores are the ones whose values would tell you whether ignoring them is a mistake.

So the behaviour that generates episodes has to keep exploring, and there are two ways to arrange that. Keep the exploration inside the policy you are evaluating, accepting that you will converge to the best policy among those that still explore. Or generate episodes with one policy while learning about a different one.

The second is more useful — it lets you learn about the greedy policy from exploratory data, and reuse data gathered by any policy at all — and considerably more delicate, because the returns you collected are now samples of the wrong thing.`,
    lab: {
      moduleId: 'mc',
      note: 'The lab learns blackjack from played hands alone, with no model of the dealer, and leaves the states play never reaches visibly blank.',
    },
  },
  {
    heading: 'Correcting for the policy you did not follow',
    body: `If episodes come from a behaviour policy but you want the value under a target policy, the returns you observe are drawn from the wrong distribution. The fix is to reweight them. An episode that the target policy would have produced often, but the behaviour policy produced rarely, should count for more; one the behaviour policy produced often but the target policy would avoid should count for less.

The correct weight is the ratio of the probabilities the two policies assign to the actions actually taken. Notice what it does not contain: the environment’s transition probabilities cancel, because both policies faced the same environment. That cancellation is what makes the correction computable without a model.

The trouble is that the weight is a product over every remaining step of the episode. Products of many factors are unstable — one action the target policy considers unlikely drives the whole weight toward zero, and a run of actions it favours can drive it very large. The ordinary estimator that averages these weighted returns is unbiased but its variance can be unbounded, which is not a merely theoretical concern. Dividing by the sum of the weights rather than the count gives the weighted estimator: slightly biased, dramatically lower variance, and almost always the better choice in practice.`,
    formula: {
      name: 'Importance sampling ratio',
      latex:
        '\\rho_{t:T-1} = \\prod_{k=t}^{T-1} \\frac{\\pi(A_k \\mid S_k)}{b(A_k \\mid S_k)}',
    },
  },
  {
    heading: 'What this costs you',
    body: `Monte Carlo buys independence from a model, and pays for it three times. You cannot learn until an episode terminates, so continuing tasks are out of reach. Estimates carry the full variance of complete returns, since a single episode’s outcome may hinge on events far from the state you are evaluating. And off-policy, the importance ratios compound over the episode length in a way that can make the variance impractical.

Every one of those costs traces to the same decision: using the complete observed return as the target, and nothing else. The next chapter changes only that. Replace the remainder of the episode with your current estimate of where you landed, and the wait disappears, the variance drops, and the ratios stop compounding over long horizons — at the price of reintroducing the bootstrapping this chapter was careful to avoid.`,
  },
];

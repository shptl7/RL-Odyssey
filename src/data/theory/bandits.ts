import type { TheorySection } from './types';

export const banditsTheory: readonly TheorySection[] = [
  {
    heading: 'Why start without states',
    body: `Reinforcement learning is about choosing actions whose consequences unfold over time. The bandit problem strips that down to its smallest interesting form: there is one situation, k available actions, and each action pays a numerical reward drawn from a distribution you cannot see. Nothing you do changes what happens next. There is no sequence to plan.

What remains when you remove sequence is the part of the problem that never goes away. You have to estimate how good each action is, and you can only learn that by trying them — which costs you the reward you would have earned by taking the action you already believe is best. Every method in the rest of the subject inherits this tension, so it is worth understanding where it lives in isolation before states, transitions and long-run consequences are layered on top.`,
  },
  {
    heading: 'The value of an action',
    note: 'action value — the mean reward an action returns, which is the only thing there is to learn here',
    // The prose defines the term without naming it.
    noteAnchor: 'the value of an action',
    body: `Define the value of an action as the reward you expect from it. This is the object every bandit method estimates, and writing it down makes clear why the problem is hard: the expectation is taken over a distribution you have no access to. You never observe this quantity. You only ever observe individual rewards drawn from it.

So the goal is not to compute the value of an action but to estimate it from samples, and to do so while the estimates themselves are steering which action you sample next. An action you have not tried has no samples, and an action you have tried once has a very poor estimate — but you cannot tell which case you are in by looking at the estimate alone.`,
    formula: { name: 'Action value', latex: 'q_*(a) = \\mathbb{E}[R_t \\mid A_t = a]' },
  },
  {
    heading: 'Estimating from samples',
    body: `The obvious estimator is the average of the rewards you have received from an action so far. It is unbiased, and by the law of large numbers it converges to the true value as the number of samples grows.

Stored naively, that average needs every past reward. It does not have to. Rewriting the sample average recursively gives an update that carries only the current estimate and a count: move the estimate a fraction of the way toward the reward you just saw. With that fraction set to one over the number of samples, this is exactly the sample average. Set it to a constant instead and you get an exponentially weighted average that keeps tracking a target that moves — which is what you want when the payoffs drift over time, and the reason the constant-step form is the one that survives into every later chapter.`,
    formula: { name: 'Incremental update', latex: 'Q_{n+1} = Q_n + \\alpha\\,[R_n - Q_n]' },
  },
  {
    heading: 'Spending samples on purpose',
    body: `A method that always takes the action with the highest current estimate can lock onto a bad action forever: one unlucky early sample from the best action is enough to stop it ever being tried again. Some deliberate exploration is required.

The cheapest fix is to act greedily most of the time and pick uniformly at random the rest of the time. This is what the epsilon-greedy rule does, and at the value of 0.1 that the site’s other tabular labs use, a tenth of all steps go to exploring. It works, and it never stops working, but it is indiscriminate: it is as likely to re-sample an action it has already established is poor as one it knows nothing about.

Upper-confidence-bound selection spends exploration more carefully. It adds a bonus that grows with how long an action has gone untried and shrinks as evidence accumulates, then acts greedily with respect to the sum. The effect is that uncertainty itself becomes attractive, so exploration concentrates where the estimates are weakest and fades where they are firm.`,
    formula: {
      name: 'UCB action selection',
      latex: 'A_t = \\arg\\max_a\\left[Q_t(a) + c\\sqrt{\\frac{\\ln t}{N_t(a)}}\\right]',
    },
    cites: [{ name: 'CLIFF_EPSILON', value: '0.1' }],
  },
  {
    heading: 'What this costs you',
    body: `Every one of these methods has a knob, and none of the knobs has a setting that is right in general. The exploration rate that finds the best action quickly also keeps paying for exploration long after the answer is settled. The step size that tracks a drifting payoff also refuses to converge on a stationary one. The confidence bonus that works well for rewards spread over a wide range is badly scaled for rewards confined to a narrow one — the constant in front of it is not dimensionless, and a value tuned for one reward scale misbehaves on another.

This is the honest shape of the result: bandit algorithms do not remove the exploration problem, they let you choose how to pay for it. Keep that in mind through the later chapters, where the same knobs reappear with the added difficulty that an action’s consequences now arrive many steps after you take it.`,
    lab: {
      moduleId: 'bandits',
      note: 'The lab runs these strategies side by side and plots how much reward each one gives up over time.',
    },
  },
];

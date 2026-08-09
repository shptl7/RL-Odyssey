import type { TheorySection } from './types';

export const dpTheory: readonly TheorySection[] = [
  {
    heading: 'When you already know the rules',
    note: 'dynamic programming — planning with the transition probabilities already in hand',
    body: `The previous chapter ended with a system of equations relating the values of states to each other, and no way to solve it. Dynamic programming solves it, under one assumption: you have the transition probabilities and rewards in hand. You know, for every state and action, where you might land and what you would earn.

That assumption almost never holds, which makes it fair to ask why the chapter matters. It matters because the algorithms here are the shape every later method takes. Temporal-difference learning, Dyna, and deep RL are all recognisable as this chapter’s updates with the parts you cannot compute replaced by parts you can sample. Read this as the specification that the rest of the subject approximates.

The site’s gridworld makes the trade-off concrete. Every step costs a reward of -0.04 and reaching the goal pays 1, so an optimal policy is not simply the one that arrives — it is the one that balances arriving against how long it spends doing so. Change the step cost and the optimal route changes with it.`,
    cites: [
      { name: 'GRIDWORLD_STEP_REWARD', value: '-0.04' },
      { name: 'GRIDWORLD_GOAL_REWARD', value: '1' },
    ],
  },
  {
    heading: 'Turning an equation into an update',
    body: `The Bellman equation for a policy is a statement of fact: these values are consistent with each other. Read the equality as an assignment instead, and it becomes something you can run. Take your current estimates, compute the right-hand side for every state, and let the results be your new estimates. Repeat.

Each sweep computes estimates from other estimates rather than from any ground truth, which is the idea called bootstrapping. It sounds circular and is not, because the immediate rewards entering each update are real. Every sweep injects a little genuine information and propagates it one step further backward, and because discounting shrinks the contribution of the estimated part, repeated sweeps contract toward the true values regardless of what you started from.

The site’s lab does not run this to convergence. It performs 10 evaluation sweeps and then moves on, which is a deliberate truncation — and the next two sections are about why stopping early costs you nothing important.`,
    formula: {
      name: 'Iterative policy evaluation',
      latex:
        "v_{k+1}(s) = \\sum_a \\pi(a \\mid s) \\sum_{s',r} p(s',r \\mid s,a)\\,[\\,r + \\gamma v_k(s')\\,]",
    },
    cites: [{ name: 'EVAL_SWEEPS', value: '10' }],
  },
  {
    heading: 'Improving a policy you can evaluate',
    body: `Suppose you know the values of a policy accurately. Consider changing it at a single state to take whichever action now looks best, then following the old policy afterwards. If that action’s expected value exceeds the old policy’s value at that state, the changed policy is better there — and, less obviously, no worse anywhere else.

Applying that reasoning at every state at once gives the greedy policy with respect to those values, and the same guarantee holds: it is at least as good everywhere, and strictly better somewhere unless the original policy was already optimal. That is the policy improvement theorem, and it is the engine of everything that follows.

It also gives you a termination argument. Alternate evaluation and improvement, and each round produces a strictly better policy or none at all. Because there are finitely many policies, the process cannot improve forever; it must reach a policy that is greedy with respect to its own values. A policy in that position satisfies the Bellman optimality equation, which means it is optimal.`,
    formula: {
      name: 'Policy improvement',
      latex:
        "\\pi'(s) = \\arg\\max_a \\sum_{s',r} p(s',r \\mid s,a)\\,[\\,r + \\gamma v_\\pi(s')\\,]",
    },
  },
  {
    heading: 'Cutting the middle out',
    body: `Nothing in the improvement argument required the values to be exact — only accurate enough that the greedy action is right. So there is no reason to evaluate a policy to convergence before improving it, and the lab’s truncation to a fixed number of sweeps is not a shortcut so much as a recognition of that.

Push the idea to its limit and evaluate for a single sweep before improving. Then the separate improvement step disappears entirely: taking the maximum inside the sweep is the same as evaluating once and then acting greedily. What remains is one update applied repeatedly, with no explicit policy at all until you read one off at the end.

Both schemes reach the same optimal values. Which reaches them in less work depends on the problem rather than on one being better: policy iteration takes few, expensive iterations, value iteration takes many cheap ones, and the balance turns on how quickly the greedy policy stops changing.`,
    formula: {
      name: 'Value iteration',
      latex: "v_{k+1}(s) = \\max_a \\sum_{s',r} p(s',r \\mid s,a)\\,[\\,r + \\gamma v_k(s')\\,]",
    },
    lab: {
      moduleId: 'dp',
      note: 'The lab runs both schemes on the same gridworld so you can watch the values and the arrows settle at different rates.',
    },
  },
  {
    heading: 'Why this does not scale',
    body: `Look at the cost of a single sweep. It visits every state, and at each one it sums over every action and every possible successor. For the small gridworld here that is trivial. For a problem whose state is described by a dozen variables, the number of states is the product of their ranges, and a single sweep becomes impossible — not slow, impossible. This is the curse of dimensionality, and it rules out exact sweeps for essentially everything of interest.

Two independent escapes follow, and the rest of the curriculum is built from them. Stop enumerating successors and sample them instead: that is the next chapter. Stop storing one number per state and fit a function with far fewer parameters instead: that is the function approximation chapter. They compose, and modern methods use both.

The deeper limitation is the one stated at the start. Every update on this page reads the transition probabilities directly, and you rarely have them. Sampling does not merely make these methods cheaper — it removes their central requirement, which is why it is the more important idea of the two.`,
  },
];

import type { TheorySection } from './types';

export const mdpsTheory: readonly TheorySection[] = [
  {
    heading: 'What a state has to be',
    body: `The bandit problem had one situation, so there was nothing to describe. Once actions change what happens next, you need something that says where you are — and the requirement on that something is sharper than it first appears. A state must summarise the past well enough that nothing else about the past would improve your prediction of the future.

That requirement is the Markov property. It is worth being precise about what kind of claim it is: not a fact about the world, but a property of the representation you chose. A card game where you track only the visible cards is not Markov; the same game where you track the full count is. The world did not change, your state did.

This matters because failure here is quiet. If your state omits something that matters, every method in the following chapters still runs, still converges to something, and reports no error. It simply converges to the wrong thing, because two situations you have merged into one state genuinely require different actions and the agent has no way to tell them apart.`,
  },
  {
    heading: 'Returns, and why discounting is not a trick',
    note: 'discounting — weighting a reward by how many steps away it is, so an unbounded sum still converges',
    body: `The agent's objective is cumulative reward, not immediate reward. That distinction is the entire reason this subject is harder than supervised learning: the action that looks best now may lead somewhere you cannot recover from, and the signal that tells you so arrives much later.

Summing reward over an unbounded future creates a problem, though. For a task that never terminates, the sum need not converge, and comparing two infinite sums is not meaningful. Weighting each future reward by a factor raised to the number of steps until it arrives fixes this: with a factor below one and bounded rewards the sum is finite, so returns become comparable.

Discounting is usually introduced as that mathematical convenience, but it is doing something substantive as well — it encodes how far ahead you care. At zero the agent is purely myopic and optimises immediate reward alone. As the factor approaches one it weighs distant reward almost equally with immediate reward, and becomes correspondingly harder to train, because credit has to travel further. The site's gridworld uses 0.9 and its Dyna maze uses 0.95, and those are choices about the problem rather than the algorithm.`,
    formula: {
      name: 'Discounted return',
      latex: 'G_t = \\sum_{k=0}^{\\infty} \\gamma^k R_{t+k+1}',
    },
    cites: [
      { name: 'GRIDWORLD_GAMMA', value: '0.9' },
      { name: 'MAZE_GAMMA', value: '0.95' },
    ],
  },
  {
    heading: 'Value functions',
    body: `A policy is a rule for acting: for each state, a probability over actions. Fixing a policy makes the agent-environment pair a well-defined random process, and the value of a state under that policy is the expected return starting from it.

Written directly, that expectation ranges over every possible future — every action the policy might take, every state the environment might produce, forever. What makes it tractable is that it decomposes. The return from a state is the immediate reward plus the discounted return from wherever you land, so the value of a state is the expected immediate reward plus the discounted expected value of its successor.

The consequence is worth stating plainly, because everything downstream depends on it: an expectation over infinitely long futures has become a system of equations relating the values of finitely many states to each other. That system is what the next chapter solves and what every chapter after it approximates.`,
    formula: {
      name: 'Bellman equation for v_pi',
      latex:
        "v_\\pi(s) = \\sum_a \\pi(a \\mid s) \\sum_{s',r} p(s',r \\mid s,a)\\,[\\,r + \\gamma v_\\pi(s')\\,]",
    },
  },
  {
    heading: 'Optimality',
    body: `Among all policies there is always at least one that is at least as good as every other from every state simultaneously. That is not obvious — you might expect a trade-off, where a policy good from one state is poor from another — and the fact that no such trade-off exists is what makes "solve the MDP" a coherent goal rather than a negotiation.

The optimal value function satisfies the same decomposition as before, with one change: instead of averaging over the actions a policy would take, take the best action. That single substitution has a large consequence. Averaging is linear, so the earlier system could in principle be solved by linear algebra. A maximum is not linear, so the optimality equations cannot be, and iterative methods become the only practical route.

In exchange you get something valuable. If you know the optimal values, you do not need to be told the optimal policy: acting greedily with respect to them is optimal, because the values already account for everything that follows. The control problem collapses into a prediction problem, and finding those numbers is the whole task.`,
    formula: {
      name: 'Bellman optimality for v*',
      latex:
        "v_*(s) = \\max_a \\sum_{s',r} p(s',r \\mid s,a)\\,[\\,r + \\gamma v_*(s')\\,]",
    },
  },
  {
    heading: 'What this assumes',
    body: `This framework buys its tractability with three assumptions, and it is worth knowing which one you are violating. The state is Markov. The transition law is stationary, so the rules do not change while you learn. And a single scalar reward captures everything you want, including how you trade competing objectives against each other.

All three are routinely false in practice. Real states are partial, real environments drift, and reducing what you want to one number is a design decision that quietly encodes priorities you may not have examined.

There is also a more immediate problem. The transition probabilities appear in every equation on this page, and you almost never have them. That single gap organises the rest of the subject: the next chapter is what you can do when you do have them, and every chapter after it is a different answer to what you do when you do not.`,
    lab: {
      moduleId: 'mdps',
      note: 'The lab lets you build a small MDP and watch how transition probabilities and the discount change what is worth doing.',
    },
  },
];

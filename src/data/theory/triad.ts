import type { TheorySection } from './types';

export const triadTheory: readonly TheorySection[] = [
  {
    heading: 'Three ingredients, and why you want all of them',
    note: 'the deadly triad — bootstrapping, off-policy learning and function approximation, together',
    body: `Function approximation, bootstrapping, and off-policy learning are not three ways to make a mistake. Each solves a real problem on its own. Function approximation lets a method work once the state space is too large to store one number per state, which is almost every problem worth controlling. Bootstrapping lets an update use an estimate of what comes next instead of waiting for an episode to end, which is what makes learning happen online rather than only in hindsight. Off-policy learning lets you evaluate or improve one policy from experience a different policy produced, instead of discarding everything not generated under the policy you currently hold.

Combine any two and the result is well understood and safe. Combine all three — approximate values, bootstrap the target, and train on another policy's data — and the guarantees that held for every pair disappear together. That combination is the deadly triad: not a list of mistakes to avoid, but a description of the methods you actually want, with a warning that using all three together is where safety stops.`,
  },
  {
    heading: 'A problem that should be easy',
    body: `Baird's counterexample is built to remove every excuse. It has seven states and two actions available from each one. One action, taken always by the target policy — the policy whose values you are trying to learn — leads to a single fixed state. The other leads to one of the remaining states chosen at random, and the behaviour policy, the one actually generating the data, takes it on almost every step, reaching the target's action only rarely. Every reward on every transition, regardless of state or action, is zero.

The states are not given independent weights. Their feature vectors are built so several states share a weight, so an update triggered from one state moves the value assigned to states that were not even visited.

None of that should matter, because the answer is trivial. Since every reward is zero, the true value of every state is zero, and the all-zero weight vector expresses that exactly within the given features. The approximator is not the bottleneck and the answer is not out of reach. If the method fails here, it will not be because the problem was hard.`,
    lab: { moduleId: 'triad', note: 'The lab runs this MDP and plots every weight as it moves.' },
  },
  {
    heading: 'What the update does instead',
    body: `The update is the semi-gradient rule from the previous chapter, with one addition. Each transition still contributes its TD error times the gradient of the value at the visited state, but that contribution is now scaled by an importance sampling ratio: the probability the target policy assigns the action taken, divided by the probability the behaviour policy assigned it. On this problem that ratio takes one of two values — seven, when the behaviour policy takes the action the target policy always takes, and zero otherwise, since the target policy would never have taken the other one.

The ratio itself is not the flaw; it is what keeps the update unbiased in expectation. The trouble is where the update comes from. It distributes credit through weights shared across states, using visits drawn from the behaviour policy's distribution over states — a distribution the target policy would never produce, and the very thing the on-policy convergence argument for semi-gradient TD depends on. One weight sits in every state's feature vector, valued at one in the states the behaviour policy occupies six-sevenths of the time and at two in the one it rarely reaches, so most applied updates push that shared weight the same way and the rare correction cannot outweigh them. That same weight enters the bootstrapped target — the value of the state the shared action always leads to — at that doubled coefficient, while it enters the estimate the update is correcting at only the single one, so a push that raises the shared weight raises the target by nearly twice what it raises the estimate being corrected. The next error is larger, not smaller. Nothing pulls the weights back toward the answer merely because the answer happens to be correct, and each push does not merely accumulate — it compounds. Run long enough under these conditions and the outcome is not slow or imperfect convergence. It is growth without bound.`,
    formula: {
      name: 'Off-policy semi-gradient TD(0)',
      latex: '\\mathbf{w} \\leftarrow \\mathbf{w} + \\alpha\\, \\rho_t\\, \\delta_t\\, \\nabla \\hat{v}(S_t,\\mathbf{w})',
    },
  },
  {
    heading: 'Turning one ingredient off',
    body: `Each leg of the triad can be removed on this same problem, and removing any single one is enough to stop the growth. Giving every state its own private weight, instead of a feature vector shared with others, removes function approximation: an update to one state's weight can no longer move another state's value, so whatever instability the shared weights were transmitting has nowhere left to travel.

Replacing the behaviour policy with the target policy removes the off-policy leg. The importance ratio becomes one on every transition, and the states the update samples from become the states the target policy would visit — the mismatch the previous section relied on is gone.

Setting the discount to zero removes bootstrapping: the target for each update becomes the immediate reward alone, with no dependence on the weights being adjusted. Here is the honest complication: doing this by zeroing the discount does not, in general, remove bootstrapping without also changing the problem, since a discount of zero makes the agent myopic, blind to anything beyond a single step. On this problem that change costs nothing, because every reward is zero and the correct value function is zero under any discount — the myopic agent and the far-sighted one are learning the identical answer.

The general way to remove bootstrapping without going myopic is to learn from a complete return instead of another estimate — what Monte Carlo methods, and n-step methods with a long enough n, both do. Neither option exists on this problem. Baird's is a continuing task with no terminal state, so there is no episode boundary to take a return over in the first place. An n-step return would be the natural substitute, but it is inert here under off-policy sampling: the importance ratio is zero on every action the target policy would never have taken, so an n-step update only survives a run in which the behaviour policy happens to choose the target policy's action many times in a row — which is exactly the outcome the behaviour policy is built to make rare.`,
    lab: {
      moduleId: 'triad',
      note: 'Each switch in the lab removes one leg, and any one of them is enough to stop the growth.',
    },
  },
  {
    heading: 'What this costs you',
    body: `None of this makes the triad avoidable in ordinary practice. Function approximation, bootstrapping, and off-policy learning are close to a definition of what makes reinforcement learning useful outside small examples, so giving one of them up is rarely on the table.

What the field does instead is manage the risk rather than remove an ingredient. Target networks and large replay buffers in deep reinforcement learning are, among other things they do, ways of weakening the bootstrapping and off-policy legs enough to keep training stable without giving either one up. There are also methods with genuine convergence guarantees under all three ingredients at once — gradient-TD and emphatic TD are the standard examples — and they form the second half of this chapter, not implemented in this lab.

The practical lesson is that a diverging run is not necessarily a bug in your code. It can be the algorithm doing exactly what the theory says it will.`,
  },
];

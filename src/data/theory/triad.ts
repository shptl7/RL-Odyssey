import type { TheorySection } from './types';

export const triadTheory: readonly TheorySection[] = [
  {
    heading: 'Three ingredients, and why you want all of them',
    note: 'the deadly triad — bootstrapping, off-policy learning and function approximation, together',
    body: `Function approximation, bootstrapping, and off-policy learning are not three ways to make a mistake. Each solves a real problem on its own. Function approximation lets a method work once the state space is too large to store one number per state, which is almost every problem worth controlling. Bootstrapping lets an update use an estimate of what comes next instead of waiting for an episode to end, which is what makes learning happen online rather than only in hindsight. Off-policy learning lets you evaluate or improve one policy from experience a different policy produced, instead of discarding everything not generated under the policy you currently hold.

Combine any two and the result is well understood and safe. Combine all three — approximate values, bootstrap the target, and train on another policy’s data — and the guarantees that held for every pair disappear together. That combination is the deadly triad: not a list of mistakes to avoid, but a description of the methods you actually want, with a warning that using all three together is where safety stops.`,
  },
  {
    heading: 'A problem that should be easy',
    body: `Baird’s counterexample is built to remove every excuse. It has seven states and two actions available from each one. One action, taken always by the target policy — the policy whose values you are trying to learn — leads to a single fixed state. The other leads to one of the remaining states chosen at random, and the behaviour policy, the one actually generating the data, takes it on almost every step, reaching the target’s action only rarely. Every reward on every transition, regardless of state or action, is zero.

The states are not given independent weights. Their feature vectors are built so several states share a weight, so an update triggered from one state moves the value assigned to states that were not even visited.

None of that should matter, because the answer is trivial. Since every reward is zero, the true value of every state is zero, and the all-zero weight vector expresses that exactly within the given features. The approximator is not the bottleneck and the answer is not out of reach. If the method fails here, it will not be because the problem was hard.`,
    lab: { moduleId: 'triad', note: 'The lab runs this MDP and plots every weight as it moves.' },
  },
  {
    heading: 'What the update does instead',
    body: `The update is the semi-gradient rule from the previous chapter, with one addition. Each transition still contributes its TD error times the gradient of the value at the visited state, but that contribution is now scaled by an importance sampling ratio: the probability the target policy assigns the action taken, divided by the probability the behaviour policy assigned it. On this problem that ratio takes one of two values — seven, when the behaviour policy takes the action the target policy always takes, and zero otherwise, since the target policy would never have taken the other one.

The ratio itself is not the flaw; it is what keeps the update unbiased in expectation. The trouble is where the update comes from. It distributes credit through weights shared across states, using visits drawn from the behaviour policy’s distribution over states — a distribution the target policy would never produce, and the very thing the on-policy convergence argument for semi-gradient TD depends on. One weight sits in every state’s feature vector, valued at one in the states the behaviour policy occupies six-sevenths of the time and at two in the one it rarely reaches, so most applied updates push that shared weight the same way and the rare correction cannot outweigh them. That same weight enters the bootstrapped target — the value of the state the shared action always leads to — at that doubled coefficient, while it enters the estimate the update is correcting at only the single one, so a push that raises the shared weight raises the target by nearly twice what it raises the estimate being corrected. The next error is larger, not smaller. Nothing pulls the weights back toward the answer merely because the answer happens to be correct, and each push does not merely accumulate — it compounds. Run long enough under these conditions and the outcome is not slow or imperfect convergence. It is growth without bound.`,
    formula: {
      name: 'Off-policy semi-gradient TD(0)',
      latex: '\\mathbf{w} \\leftarrow \\mathbf{w} + \\alpha\\, \\rho_t\\, \\delta_t\\, \\nabla \\hat{v}(S_t,\\mathbf{w})',
    },
  },
  {
    heading: 'Turning one ingredient off',
    body: `Each leg of the triad can be removed on this same problem, and removing any single one is enough to stop the growth. Giving every state its own private weight, instead of a feature vector shared with others, removes function approximation: an update to one state’s weight can no longer move another state’s value, so whatever instability the shared weights were transmitting has nowhere left to travel.

Replacing the behaviour policy with the target policy removes the off-policy leg. The importance ratio becomes one on every transition, and the states the update samples from become the states the target policy would visit — the mismatch the previous section relied on is gone.

Setting the discount to zero removes bootstrapping: the target for each update becomes the immediate reward alone, with no dependence on the weights being adjusted. Here is the honest complication: doing this by zeroing the discount does not, in general, remove bootstrapping without also changing the problem, since a discount of zero makes the agent myopic, blind to anything beyond a single step. On this problem that change costs nothing, because every reward is zero and the correct value function is zero under any discount — the myopic agent and the far-sighted one are learning the identical answer.

The general way to remove bootstrapping without going myopic is to learn from a complete return instead of another estimate — what Monte Carlo methods, and n-step methods with a long enough n, both do. Neither option exists on this problem. Baird’s is a continuing task with no terminal state, so there is no episode boundary to take a return over in the first place. An n-step return would be the natural substitute, but it is inert here under off-policy sampling: the importance ratio is zero on every action the target policy would never have taken, so an n-step update only survives a run in which the behaviour policy happens to choose the target policy’s action many times in a row — which is exactly the outcome the behaviour policy is built to make rare.`,
    lab: {
      moduleId: 'triad',
      note: 'Each switch in the lab removes one leg, and any one of them is enough to stop the growth.',
    },
  },
  {
    heading: 'The error nobody was minimising',
    note: 'semi-gradient — an update that follows only part of the gradient of the error it names',
    body: `Before there can be a fix there has to be an admission, and it is in the name. The semi-gradient rule is called semi-gradient because it is not the gradient of anything. The obvious objective — the squared difference between your estimate and the bootstrapped target — has a gradient with two terms, since the weights appear on both sides of that difference. The rule keeps the term for the estimate and drops the term for the target. That is a choice, not an oversight; it is what makes the update cheap and what makes it work on-policy. But an update that is not a gradient has no objective descending underneath it to guarantee it stops anywhere, which is what the previous section watched happen.

So pick an objective and descend it properly. The natural candidate is the Bellman error: how far the value function is from satisfying its own Bellman equation, across the states you actually visit. Descending that honestly does converge. It is also, on close inspection, not learnable — two problems can produce identical data streams and have different Bellman errors, so no algorithm reading only the data can tell which one it is in. An objective the data cannot distinguish is not an objective you can minimise from data.

What is left is the projected Bellman error. Apply the Bellman operator, then project the result back onto the space of functions your features can actually represent, and measure the gap there. Anything outside that space was never reachable, so the part of the error that lies outside it is not a mistake the weights can correct. Zero projected error is exactly the fixed point the on-policy methods were converging to all along — the difference is that now it is something being minimised rather than something being stumbled into.`,
  },
  {
    heading: 'Putting the missing term back',
    body: `The gradient-TD methods do the obvious thing with that objective: they descend it, keeping all three legs of the triad in place. The update comes out as the semi-gradient rule plus the term it dropped, so it is the same arithmetic with a correction added rather than a different algorithm.

There is one obstacle, and getting around it is the whole idea. The dropped term contains an expectation over the next state multiplied by another expectation involving the same next state — a product of two expectations, which a single sampled transition cannot give you an unbiased estimate of. Sampling both from the same transition would correlate them and bias the result.

So the correction is not computed, it is learned. A second weight vector is kept alongside the first, updated to track the part of the TD error the features can explain, at its own step size. Whatever it has learned so far is used to build the correction term, and the main weights descend using that. Two vectors, two step sizes, one of them doing nothing but supplying a quantity the other cannot sample.

On Baird’s counterexample this holds. No weight climbs above 10 — where the run started — against six orders of magnitude for the semi-gradient rule on the same features, the same bootstrapped target, and the same behaviour policy. What it does not do is arrive quickly: the values sit near 1.9 for the length of a five-thousand-step run and only approach zero after millions of updates. That is worth being exact about, because bounded and correct are different claims and this method is making only the first one on this timescale.`,
    formula: {
      name: 'TDC, with the correction its helper vector supplies',
      latex:
        '\\mathbf{w} \\leftarrow \\mathbf{w} + \\alpha\\, \\rho_t\\, \\bigl(\\delta_t \\mathbf{x}_t - \\gamma\\, \\mathbf{x}_{t+1}\\, (\\mathbf{x}_t^{\\top} \\mathbf{v})\\bigr)',
    },
    lab: {
      moduleId: 'triad',
      note: 'The figure offers the update rule as a fourth control, and it removes none of the three legs.',
    },
    cites: [
      { name: 'BAIRD_W6_INITIAL', value: '10' },
      { name: 'TDC_VALUE_AT_5000', value: '1.9' },
    ],
  },
  {
    heading: 'Fixing the distribution instead of the update',
    body: `Emphatic TD attacks the same failure from the other side. The on-policy convergence argument needs updates distributed the way the target policy would distribute them, and off-policy learning breaks that by drawing states from the behaviour policy instead. Rather than correcting the update, correct how much each update counts.

Every state carries a running quantity called the followon: how much the target policy would have led here, accumulated from the ratios along the way. Weight each update by it and the distribution the argument requires is restored without touching where the data came from — the semi-gradient rule underneath is left completely alone.

In expectation this converges on Baird’s counterexample, with all three legs present, and it needs no second weight vector. The trouble is in the sampling. On this problem the followon multiplies by about seven every time the behaviour policy happens to take the target policy’s action, and runs of those are rare in exactly the proportion that makes the average finite and the spread not. A single sampled run therefore leaves anyway — later than the semi-gradient rule and from a lower altitude, but it leaves, and that is a reported property of the method rather than something wrong with one implementation. It is the reason the figure does not offer it as a control: a reader would take away that the method fails, and what is actually true is that a provably convergent method can be unusable from samples, which is a more useful thing to know and a worse thing to demonstrate with a chart.`,
    formula: {
      name: 'The followon trace, and the update it weights',
      latex:
        'F_t = I_t + \\gamma \\rho_{t-1} F_{t-1}, \\qquad \\mathbf{w} \\leftarrow \\mathbf{w} + \\alpha\\, F_t\\, \\rho_t\\, \\delta_t\\, \\nabla \\hat{v}(S_t,\\mathbf{w})',
    },
  },
  {
    heading: 'What this costs you',
    body: `None of this makes the triad avoidable in ordinary practice. Function approximation, bootstrapping, and off-policy learning are close to a definition of what makes reinforcement learning useful outside small examples, so giving one of them up is rarely on the table.

What the field does instead is manage the risk rather than remove an ingredient. Target networks and large replay buffers in deep reinforcement learning are, among other things they do, ways of weakening the bootstrapping and off-policy legs enough to keep training stable without giving either one up. The two sections above are the other answer: methods with genuine guarantees under all three ingredients at once, bought with a second weight vector in one case and a reweighting of every update in the other.

The practical lesson is that a diverging run is not necessarily a bug in your code. It can be the algorithm doing exactly what the theory says it will.`,
  },
];

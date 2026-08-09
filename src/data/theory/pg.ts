import type { TheorySection } from './types';

export const pgTheory: readonly TheorySection[] = [
  {
    heading: 'Optimising the policy directly',
    note: 'policy gradient — adjusting the policy’s own parameters instead of reading a value table',
    // The turn the whole chapter rests on, three paragraphs in.
    noteAnchor: 'parameterise the policy itself',
    body: `Every method up to now has learned values and derived behaviour from them, by taking the action with the highest estimate. That indirection has three costs, and they are not small.

The resulting policy is deterministic. Sometimes the best policy is not: in a game where you must be unpredictable, or a partially observed problem where two situations look identical but need different actions, the optimal behaviour is genuinely stochastic and a greedy rule cannot express it. Second, the policy changes discontinuously. A tiny revision to two close estimates can flip which action is best, so a small learning step produces a large behavioural jump — which is a poor foundation for stable improvement. Third, the maximisation itself is awkward. Over a handful of discrete actions it is a scan; over a continuous action space it is an optimisation problem you have to solve at every single step.

So parameterise the policy itself and adjust its parameters to increase expected return. The policy can then be stochastic by construction, it changes smoothly as the parameters move, and choosing an action means sampling from a distribution rather than searching for a maximum.`,
  },
  {
    heading: 'The gradient you can estimate',
    body: `Ascending expected return requires its gradient with respect to the policy parameters, and at first that looks out of reach. Performance depends on the parameters twice over: through which actions the policy picks, and through the distribution of states the agent consequently visits. The second dependence runs through the environment, so computing it would seem to require exactly the model this whole line of work is trying to avoid.

The policy gradient theorem says it drops out. The gradient can be written as an expectation, under the policy’s own state distribution, involving only action values and the gradient of the policy — with no term for how the state distribution shifts. That is the entire reason any of this is possible: the awkward part is not approximated or bounded, it genuinely vanishes.

What remains is an expectation, and expectations can be estimated by sampling. Follow the policy, and the states you visit are already drawn from the distribution the theorem needs.`,
    formula: {
      name: 'Policy gradient theorem',
      latex:
        '\\nabla J(\\theta) = \\mathbb{E}_\\pi\\!\\left[\\sum_a q_\\pi(s,a)\\, \\nabla \\pi(a \\mid s,\\theta)\\right]',
    },
  },
  {
    heading: 'REINFORCE',
    body: `To turn the theorem into an algorithm, the sum over actions has to become something samplable. Dividing the policy’s gradient by the policy’s probability converts the sum into an expectation over the action actually taken, and that ratio is the gradient of the log probability. Replace the action value with the observed return and you have an algorithm requiring nothing but episodes.

The result is intuitive: for every action taken, push its log probability up in proportion to the return that followed. Good outcomes make the actions that preceded them more likely; bad outcomes make them less likely. No model, no value function, no maximisation.

It is unbiased and it works, and its variance is severe. The whole episode’s return is credited to every action in it, including the ones that had nothing to do with the outcome. An action can be excellent and be punished because something unrelated went wrong twenty steps later, and only averaging over many episodes separates signal from noise.`,
    formula: {
      name: 'REINFORCE update',
      latex:
        '\\theta_{t+1} = \\theta_t + \\alpha\\, G_t \\nabla \\ln \\pi(A_t \\mid S_t,\\theta)',
    },
  },
  {
    heading: 'Baselines and advantage',
    body: `Subtract any quantity that does not depend on the action from the return, and the gradient estimate stays unbiased — the subtracted term has zero expectation, because the policy’s probabilities sum to one regardless of it. The variance, however, changes, and can change a great deal.

The reason is what the number then means. A raw return answers “was this good in absolute terms”, which in a task where all returns are large and positive is nearly the same answer every time and carries little information about the action. Subtracting a reference answers “was this better than expected”, which is the question that actually distinguishes one action from another. The site’s lab uses a running average of past reward as that reference, and turning it off makes the ascent visibly noisier while ending up in the same place — variance, not direction.

Use an estimate of the current state’s value as the reference and the difference becomes the advantage: how much better this action was than the policy’s typical performance from that state. Learning a value function alongside the policy to supply it is what makes a method actor-critic. Worth being clear about the critic’s job: it does not choose actions. It exists to reduce the variance of the actor’s gradient estimate, which is a different role from the value functions in every earlier chapter.`,
    formula: { name: 'Advantage', latex: 'A_\\pi(s,a) = q_\\pi(s,a) - v_\\pi(s)' },
    lab: {
      moduleId: 'pg',
      note: 'The lab ascends a one-parameter policy and lets you remove the baseline, so the change in how noisy the climb is can be seen directly.',
    },
  },
  {
    heading: 'What this costs you',
    body: `Policy gradients are on-policy by construction. The theorem’s expectation is taken under the current policy’s state distribution, so data collected by an older policy is not directly valid, and the usual practice of discarding it after one update makes these methods expensive in samples compared with methods that replay old experience.

They also ascend a non-convex surface, so they find a local optimum rather than the best policy. And their sensitivity to step size has a character worth understanding, because it is not the ordinary kind. In supervised learning an overlarge step produces a bad model that the next batch of data can correct. Here, an overlarge step produces a bad policy, and that policy then generates the data the next update learns from. A single destructive step can collapse the action distribution to something that never visits the states it would need to recover, and there is no correcting batch coming.

That failure mode is what modern methods are built to prevent. Limiting how far the policy may move in a single update — by clipping the ratio between new and old action probabilities, so an update that would change behaviour too much has its incentive removed — is the essential idea, and it is why these methods are stable enough to use on hard problems rather than merely elegant on paper.`,
  },
];

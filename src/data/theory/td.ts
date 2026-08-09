import type { TheorySection } from './types';

export const tdTheory: readonly TheorySection[] = [
  {
    heading: 'Bootstrapping without a model',
    note: 'bootstrapping — updating an estimate from another estimate, rather than from a finished return',
    body: `The last two chapters each gave up something. Dynamic programming bootstrapped — it built estimates from other estimates, propagating information backward efficiently — but it needed the transition probabilities. Monte Carlo needed no model, but it could only learn from complete returns, so it waited for episodes to end and inherited their full variance.

Temporal-difference learning takes both. Sample a single transition from the environment, as Monte Carlo does. Then, instead of waiting to see how the episode turns out, substitute your current estimate of the state you landed in for the entire remaining return.

That one substitution is the central idea of the subject, and it is worth being clear about why it is not obviously legitimate. You are updating an estimate using another estimate, both of which are wrong. What rescues it is that the reward in between is real. Every update injects a genuine piece of information, and repeated application spreads it backward through the states that lead there.`,
  },
  {
    heading: 'The TD error',
    body: `The quantity in brackets is the temporal-difference error: the gap between a one-step estimate of the return and what you currently believe. Positive means the transition went better than expected, negative means worse, and the update moves your estimate a fraction of the way to close the gap.

Two properties follow. The error is available the moment a single transition completes, so learning is online — no waiting for termination, and continuing tasks are back in scope. And its variance is far lower than a complete return's, because it depends on one reward and one successor rather than on everything that happens for the rest of the episode. In exchange the target is biased, since it leans on an estimate that is itself still wrong.

One detail matters more than its size suggests. On a transition into a terminal state there is no successor to bootstrap from — the value of a terminal state is defined to be zero — so the target is the reward alone and the discounted term disappears. Leaving it in is a quiet bug: the agent trains against a target that credits a nonexistent future, and the run does not crash, it just learns the wrong values near the end of every episode.`,
    formula: {
      name: 'TD(0) update',
      latex:
        'V(S_t) \\leftarrow V(S_t) + \\alpha\\,[\\,R_{t+1} + \\gamma V(S_{t+1}) - V(S_t)\\,]',
    },
  },
  {
    heading: 'From values to control',
    body: `State values alone do not tell you how to act unless you can look ahead, and looking ahead needs a model. Without one, learn the value of state-action pairs instead: then choosing an action is reading off the best entry for the state you are in.

SARSA is the same update over pairs. Its name comes from the five things one update touches — the state, the action, the reward, the next state, and the next action — and that last item is what characterises it. The target uses the value of the action the policy actually selected next, exploratory choices included.

That makes SARSA on-policy: it converges to the values of the policy you are following, not the values of the greedy policy. If the behaviour explores, the values it learns account for the cost of exploring.`,
    formula: {
      name: 'SARSA',
      latex:
        'Q(S_t,A_t) \\leftarrow Q(S_t,A_t) + \\alpha\\,[\\,R_{t+1} + \\gamma Q(S_{t+1},A_{t+1}) - Q(S_t,A_t)\\,]',
    },
  },
  {
    heading: 'Learning about a policy you do not follow',
    body: `Change one thing in that update. Instead of the value of the action actually taken next, use the best value available in the next state. The update now describes the greedy policy no matter what the behaviour policy did, which makes Q-learning off-policy — and it achieves this with none of the importance-sampling machinery the previous chapter needed, because the max does not depend on how the action was chosen.

The two are easiest to tell apart on Cliff Walking, where a row of cliff cells sits between the start and the goal. The optimal route runs directly along the cliff edge and earns a return of -13. Q-learning learns exactly that, because its target always assumes the best action will be taken next. SARSA does not: its target includes the exploratory steps that occasionally push the agent off the edge, so the values along the edge come out worse than the values of a longer route further away, and it settles on the safer detour.

Which is better depends on what you are asking. Q-learning finds the better final policy. SARSA earns more reward while learning, because it is optimising the policy it is actually executing, exploration and all. That is not a defect in either one — it is the difference between evaluating what you would do and evaluating what you are doing.`,
    formula: {
      name: 'Q-learning',
      latex:
        'Q(S_t,A_t) \\leftarrow Q(S_t,A_t) + \\alpha\\,[\\,R_{t+1} + \\gamma \\max_a Q(S_{t+1},a) - Q(S_t,A_t)\\,]',
    },
    lab: {
      moduleId: 'td',
      note: 'The lab runs both on Cliff Walking, where the difference shows up in the route each one settles on and in how much reward each earns along the way.',
    },
    cites: [{ name: 'OPTIMAL_RETURN', value: '-13' }],
  },
  {
    heading: 'Reducing the maximisation bias',
    body: `Q-learning's max has a systematic flaw. Estimates carry noise, and the maximum over several noisy estimates is biased upward — whichever action happened to be overestimated is the one the max selects. So the target is inflated, consistently, and the inflation feeds back into future targets.

Double Q-learning breaks the loop by separating two roles the single max was performing at once. Keep two tables. Use one to decide which action looks best, then take that action's value from the other. The noise that made an action look good in the first table is independent of the second table's estimate of it, so the selection no longer inflates the evaluation.

Expected SARSA attacks a different noise source. Rather than sampling the next action and using its value, average over all next actions weighted by the probability the policy assigns them. That removes the variance contributed by the sampled choice entirely, at the cost of touching every action each step instead of one. With a greedy target policy the average collapses to a max and you have Q-learning again, which shows how narrow the space between these methods really is.`,
  },
  {
    heading: 'Between one step and the whole episode',
    body: `TD and Monte Carlo look like rivals but they are the endpoints of one dial. One-step TD bootstraps after a single transition. Monte Carlo never bootstraps and uses the whole return. Nothing stops you from bootstrapping after two transitions, or ten.

Those n-step methods interpolate, and in practice the interior of the range usually beats both ends: enough real reward to keep the bias down, enough bootstrapping to keep the variance down and the credit moving backward quickly. The catch is that an n-step return needs n steps of waiting, which reintroduces a little of what TD was meant to remove.

Eligibility traces achieve the same averaging without the delay. Keep a decaying record of how recently each state was visited, and apply every TD error to all of them in proportion. One online update then adjusts a whole trail of recent states at once, giving you an average over all n simultaneously. The decay rate is the dial, and it is usually the parameter worth tuning before the others.`,
    lab: {
      moduleId: 'traces',
      note: 'Chapter 12 builds this out: the lambda-return, traces, and the same idea applied to control.',
    },
  },
];

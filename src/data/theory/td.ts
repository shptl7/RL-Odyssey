import type { TheorySection } from './types';

export const tdTheory: readonly TheorySection[] = [
  {
    heading: 'Bootstrapping without a model',
    note: 'bootstrapping — updating an estimate from another estimate, rather than from a finished return',
    // The prose has the verb, not the noun.
    noteAnchor: 'bootstrapped',
    body: `The last two chapters each gave up something. Dynamic programming bootstrapped — it built estimates from other estimates, propagating information backward efficiently — but it needed the transition probabilities. Monte Carlo needed no model, but it could only learn from complete returns, so it waited for episodes to end and inherited their full variance.

Temporal-difference learning takes both. Sample a single transition from the environment, as Monte Carlo does. Then, instead of waiting to see how the episode turns out, substitute your current estimate of the state you landed in for the entire remaining return.

That one substitution is the central idea of the subject, and it is worth being clear about why it is not obviously legitimate. You are updating an estimate using another estimate, both of which are wrong. What rescues it is that the reward in between is real. Every update injects a genuine piece of information, and repeated application spreads it backward through the states that lead there.`,
  },
  {
    heading: 'The TD error',
    body: `The quantity in brackets is the temporal-difference error: the gap between a one-step estimate of the return and what you currently believe. Positive means the transition went better than expected, negative means worse, and the update moves your estimate a fraction of the way to close the gap.

Two properties follow. The error is available the moment a single transition completes, so learning is online — no waiting for termination, and continuing tasks are back in scope. And its variance is far lower than a complete return’s, because it depends on one reward and one successor rather than on everything that happens for the rest of the episode. In exchange the target is biased, since it leans on an estimate that is itself still wrong.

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
    body: `Q-learning’s max has a systematic flaw. Estimates carry noise, and the maximum over several noisy estimates is biased upward — whichever action happened to be overestimated is the one the max selects. So the target is inflated, consistently, and the inflation feeds back into future targets.

Double Q-learning breaks the loop by separating two roles the single max was performing at once. Keep two tables. Use one to decide which action looks best, then take that action’s value from the other. The noise that made an action look good in the first table is independent of the second table’s estimate of it, so the selection no longer inflates the evaluation.

Expected SARSA attacks a different noise source. Rather than sampling the next action and using its value, average over all next actions weighted by the probability the policy assigns them. That removes the variance contributed by the sampled choice entirely, at the cost of touching every action each step instead of one. With a greedy target policy the average collapses to a max and you have Q-learning again, which shows how narrow the space between these methods really is.`,
  },
  {
    heading: 'Between one step and the whole episode',
    note: 'the n-step return — n real rewards, then a bootstrap from the state you reached',
    body: `TD and Monte Carlo look like rivals but they are the endpoints of one dial. One-step TD bootstraps after a single transition. Monte Carlo never bootstraps and uses the whole return. Nothing stops you from bootstrapping after two transitions, or ten.

The quantity that says this precisely is the n-step return: take the next n rewards as they actually arrived, then substitute your current estimate for everything after that. At n equal to one it is the TD target. At an n longer than any episode the bootstrap term never applies and it is the full return, which is Monte Carlo’s target. Every value in between is a legitimate target in its own right, and each one is a different answer to the same question — how much of what really happened to trust before falling back on what you currently believe.

Two things move together as n grows. More real reward enters the target, so it leans less on estimates that are still wrong and the bias falls. And more of the episode’s randomness enters it too, so the variance rises. Neither end of that trade is obviously right, which is exactly why the dial exists.`,
    formula: {
      name: 'The n-step return',
      latex:
        'G_{t:t+n} = R_{t+1} + \\gamma R_{t+2} + \\cdots + \\gamma^{n-1} R_{t+n} + \\gamma^{n} V_{t+n-1}(S_{t+n})',
    },
  },
  {
    heading: 'What it costs to wait',
    body: `There is a price that the return itself does not show. The n-step return for the state at time t is not available until time t plus n, because the first n rewards in it have not happened yet. So an n-step method updates on a delay: it walks n steps, and only then adjusts the state it left behind. Nothing can be learned about the last n states of an episode until the episode ends and the remaining targets are filled in from what is left.

That is a genuine reintroduction of what one-step TD was for. The reason TD beat Monte Carlo on continuing tasks was that it never had to wait for an ending; an n-step method waits for a shorter one, but it does wait. The implementation makes this visible rather than hiding it — the update index trails the current step by exactly n, and no amount of collecting the episode first changes what the method is, only when you notice the cost.

It is worth being precise about the boundary, because it is the same quiet bug the one-step case has. If the episode ends inside the window, the return is whatever rewards actually arrived and no bootstrap term at all. Leaving the bootstrap in credits a state that does not exist, and the run does not fail — it learns slightly wrong values at the end of every episode, forever.`,
    formula: {
      name: 'n-step TD',
      latex:
        'V_{t+n}(S_t) \\leftarrow V_{t+n-1}(S_t) + \\alpha\\,[\\,G_{t:t+n} - V_{t+n-1}(S_t)\\,]',
    },
  },
  {
    heading: 'Where the dial actually wants to sit',
    body: `The claim that the interior beats both ends is a claim about a measurement, so it needs a problem where the answer is known exactly and nothing varies but n. The standard one is a random walk on 19 states: a coin flip at each step, terminals on either side paying -1 and +1, and every reward in between zero. Its true values are a straight line from -0.9 to +0.9 — not an estimate of the answer but the answer, since for a fair walk on a line the value of a state is just how far along it sits.

Sweep n against the step size and the picture is consistent. Neither end wins. One-step TD only does well at a large step size and still does not reach the accuracy that two or four steps do; the longest returns are worse again at every step size they are given. And the best step size falls as n grows, which is the variance showing up as a constraint rather than as an error: a target carrying more of the episode’s noise cannot be trusted as far in a single update.

This is also the honest reason the interior is not a free lunch. A method that needs a smaller step size needs more experience to use it, so the n that wins over ten episodes is not automatically the n that wins over a thousand — which the figure will show you directly if you give it the longer budget.`,
    lab: {
      moduleId: 'td',
      figure: 3,
      note: 'The figure sweeps every n against every step size, and marks where each one does best.',
    },
    cites: [
      { name: 'WALK_STATES', value: '19' },
      { name: 'WALK_LEFT_REWARD', value: '-1' },
      { name: 'WALK_RIGHT_REWARD', value: '1' },
      { name: 'WALK_LOW_VALUE', value: '-0.9' },
      { name: 'WALK_EDGE_VALUE', value: '0.9' },
    ],
  },
  {
    heading: 'The same dial, for control',
    body: `Everything above was prediction. Moving it to control needs no new idea: keep values for state-action pairs instead of states, and let the return run over n rewards before bootstrapping from a pair rather than from a state. That is n-step SARSA, and one-step SARSA is the case n equal to one, exactly as before.

The gain in control is easier to see than in prediction. When a long episode ends in a single success, one-step SARSA moves the value of one pair — the last one — and the credit has to seep backward one episode at a time. An n-step update moves the last n pairs on the same episode, so a single lucky trajectory teaches a whole tail of the path at once instead of only its final step.

Off-policy is where n-step methods get expensive. A one-step off-policy target could avoid importance sampling entirely, because Q-learning’s max does not care how the action was chosen. Over n steps there is no such escape: every action in the window had to be taken by the behaviour policy, and the correction is the product of n ratios. A product of ratios is a high-variance object — one improbable action anywhere in the window can zero the whole update or blow it up — which is what motivates the tree-backup methods that reach the same n-step target without ever forming that product.`,
    formula: {
      name: 'n-step SARSA',
      latex:
        'Q_{t+n}(S_t,A_t) \\leftarrow Q_{t+n-1}(S_t,A_t) + \\alpha\\,[\\,G_{t:t+n} - Q_{t+n-1}(S_t,A_t)\\,]',
    },
  },
  {
    heading: 'Averaging over every n at once',
    body: `Those n-step methods interpolate, and in practice the interior of the range usually beats both ends: enough real reward to keep the bias down, enough bootstrapping to keep the variance down and the credit moving backward quickly. The catch is the one above — an n-step return needs n steps of waiting, which reintroduces a little of what TD was meant to remove.

Eligibility traces achieve the same averaging without the delay. Keep a decaying record of how recently each state was visited, and apply every TD error to all of them in proportion. One online update then adjusts a whole trail of recent states at once, giving you an average over all n simultaneously. The decay rate is the dial, and it is usually the parameter worth tuning before the others.`,
    lab: {
      moduleId: 'traces',
      note: 'Chapter 12 builds this out: the lambda-return, traces, and the same idea applied to control.',
    },
  },
];

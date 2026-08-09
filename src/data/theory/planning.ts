import type { TheorySection } from './types';

export const planningTheory: readonly TheorySection[] = [
  {
    heading: 'A model is a thing you can query',
    note: 'model — anything that answers "if I took this action here, what would happen"',
    body: `Dynamic programming was handed a model and used it. The two chapters after it threw models away and learned from experience alone. There is an obvious third option that neither took: learn a model from experience, then use it.

A model, for this purpose, is anything that answers the question "if I took this action here, what would happen". The useful distinction is what it returns. A distribution model gives you every possible outcome with its probability, which is what dynamic programming's sweeps required. A sample model gives you one outcome drawn from that distribution, which is far cheaper to learn and, as it turns out, enough.

Enough for what, specifically: enough to manufacture transitions. And a transition is the only thing the previous chapter's update needed.`,
  },
  {
    heading: 'Simulated experience is still experience',
    body: `In a deterministic environment, learning a model is almost trivial. Each time you take an action somewhere, record the reward and the state you landed in. That record is a complete model of everywhere you have been — not an approximation of one.

Query it and you get back a reward and a successor state: exactly the shape of a real transition, and indistinguishable from one as far as a temporal-difference update is concerned. So the same update that learns from experience can consume remembered experience without modification.

That is the observation the chapter turns on. Planning and learning stop being two different activities. They become one update, applied to two sources — the environment, and your memory of it.`,
    formula: {
      name: 'Learned model (deterministic)',
      latex: '\\text{Model}(S_t, A_t) \\leftarrow (R_{t+1}, S_{t+1})',
    },
  },
  {
    heading: 'Dyna: interleaving the two',
    body: `Dyna puts the pieces in a specific order, and the order matters. Take one real step and learn from it. Record what happened in the model. Then run some number of extra updates drawn from remembered transitions. Because the model is updated before planning runs, the transition you just took is already available to replay — planning is never a step behind reality.

The reason this is worth doing is an asymmetry in cost. Real steps are expensive: they take wall-clock time, they wear out hardware, they risk damage. Updates against a stored model are nearly free. Dyna spends the cheap resource to reduce consumption of the expensive one, converting computation into sample efficiency.

The effect on learning speed is dramatic and easy to see. The maze here has an optimal path of 14 steps. With no planning, each real step moves information backward by exactly one state, so it takes many episodes for the goal's value to reach the start. With planning, each real step also replays a scatter of remembered transitions, and value propagates backward through many of them at once. The same task is solved in a small fraction of the episodes.`,
    formula: {
      name: 'Planning backup',
      latex:
        "Q(S,A) \\leftarrow Q(S,A) + \\alpha\\left[\\,R + \\gamma \\max_a Q(S',a) - Q(S,A)\\,\\right]",
    },
    lab: {
      moduleId: 'planning',
      note: 'The lab varies how many planning updates run per real step and plots the effect on how quickly the maze is solved.',
    },
    cites: [{ name: 'DYNA_PATH', value: '14' }],
  },
  {
    heading: 'When the model is wrong',
    body: `A learned model records what was true when it was recorded. If the environment changes, the model does not notice, and planning will faithfully reproduce a world that no longer exists — confidently, and more of it the more you plan.

There are two versions of this problem and they are not equally hard. Block the short route and the maze's optimal path lengthens from 10 steps to 16: the agent's plan now walks into a wall, it collects the disappointment immediately, and it corrects. Open a new shortcut instead, so the optimum drops from 16 steps back to 10, and nothing forces the agent to notice anything. Its existing route still works. Its model has no entry for the newly opened cell because it has never been there. A greedy agent has no reason to look, and will happily keep taking the long way indefinitely.

Dyna-Q+ addresses this by making staleness itself attractive. Track how long it has been since each state-action pair was actually tried, and add a bonus growing with that age to the reward used in planning backups. Long-neglected regions gradually become appealing to re-check. Two details make it work: the bonus applies only to simulated updates and never inflates a real reward, and untried actions from visited states are seeded into the model as self-loops so that planning can draw them at all — without that, the bonus could only ever re-verify transitions the agent had already taken, and the shortcut would stay invisible.`,
    formula: {
      name: 'Dyna-Q+ exploration bonus',
      latex: 'R + \\kappa\\sqrt{\\tau(S,A)}',
    },
    lab: {
      moduleId: 'planning',
      figure: 2,
      note: 'The lab changes the walls mid-run so you can watch one agent notice and the other keep planning against a memory.',
    },
    cites: [
      { name: 'BLOCKING_BEFORE', value: '10' },
      { name: 'BLOCKING_AFTER', value: '16' },
      { name: 'SHORTCUT_BEFORE', value: '16' },
      { name: 'SHORTCUT_AFTER', value: '10' },
    ],
  },
  {
    heading: 'What this costs you',
    body: `Model-based methods add a second place for error to live. A model-free agent can be wrong about values; a model-based agent can also be wrong about the world, and that error is worse because planning amplifies it. More planning against a bad model produces more confidently wrong values, so the knob that usually helps now hurts.

The exploration bonus has its own price. It spends real reward re-checking things that were probably fine, and its scale interacts with the step size in a way that is easy to get wrong. The weight of 0.001 comes from the book's own treatment, but the step size and planning-step count these labs use were established by measurement on these specific scenarios — most reproductions of these figures converge on similar values, which is corroboration by convention rather than anything the text states. Treat all three as tuned together, not independently chosen.

Finally, the sampling here is the crudest available: planning draws uniformly from everything remembered, spending as much effort on transitions whose values are settled as on those about to change. Prioritising updates by how much they would actually move an estimate, or planning only forward from the state you currently occupy rather than uniformly over the past, are both large improvements and both belong to the rest of this chapter.`,
    cites: [{ name: 'DYNA_PLUS_KAPPA', value: '0.001' }],
  },
];

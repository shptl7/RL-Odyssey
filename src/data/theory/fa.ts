import type { TheorySection } from './types';

export const faTheory: readonly TheorySection[] = [
  {
    heading: 'When you cannot store a table',
    body: `Every method so far has kept one number per state, or per state-action pair. That works for a gridworld and fails for almost everything else. The CartPole task on this site has a state made of four continuous quantities — position, velocity, angle, angular velocity — and the episode ends if the pole tips past 12 degrees or the cart drifts more than 2.4 units from centre. There is no table over four real numbers, because there is no finite set of states to index.

Discretising is the obvious response and it disappoints quickly. Fine bins give you back the state explosion; coarse bins throw away the distinctions that matter. Neither addresses the deeper problem, which is not storage.

The deeper problem is that a table cannot generalise. Two nearly identical states are separate entries, learned separately, and experience in one teaches nothing about the other. When states outnumber the visits you can afford — which is always, for anything interesting — most of them will never be visited at all, and a method that can only report what it has directly seen has nothing to say about them.`,
    cites: [
      { name: 'CARTPOLE_ANGLE_DEG', value: '12' },
      { name: 'CARTPOLE_X_LIMIT', value: '2.4' },
    ],
  },
  {
    heading: 'Values as a parameterised function',
    note: 'generalisation — one weight moves every state whose features touch it, so states share what they learn',
    body: `Replace the table with a function: a vector of weights, far shorter than the number of states, and a rule for turning a state and those weights into a value. Learning becomes adjusting the weights rather than filling in cells.

The simplest useful form is linear. Represent each state as a fixed vector of features, and let the value be a weighted sum of them. The weights are learned; the features are not. Updating a weight moves the value of every state whose feature vector touches it, which is generalisation — arriving as a direct consequence of the representation rather than as a mechanism you added.

That cuts both ways, and it is the central design fact of this chapter. Two states with similar features must receive similar values, whether or not that is appropriate. If your features fail to distinguish two states that genuinely require different actions, no amount of training will separate them. So the real work moves from choosing a learning rule to choosing features, and tile codings, polynomials, Fourier bases and radial basis functions are competing answers to that question rather than to any question about learning.`,
    formula: {
      name: 'Linear value approximation',
      latex: '\\hat{v}(s,\\mathbf{w}) = \\mathbf{w}^\\top \\mathbf{x}(s)',
    },
  },
  {
    heading: 'Gradient descent on an error you cannot see',
    body: `With a table you assigned a cell directly. With weights there is no cell to assign, so instead adjust the weights in the direction that most reduces the error at the state you just visited — gradient descent, with the feature vector supplying the gradient.

Something is quietly wrong with calling it that, though. The target you are moving toward is itself computed from the current weights, since bootstrapping means the estimate of the next state depends on the same parameters you are updating. A true gradient would have to account for that dependence. These methods ignore it and treat the target as fixed, which is why they are called semi-gradient.

This is not fussiness about naming. Ignoring that term means the update is not descending any objective function, so the convergence guarantees from the tabular chapters do not carry over — they were never guarantees about this algorithm. What survives is weaker and conditional: for on-policy learning with linear features, the weights converge to a region near the best representable answer, with the size of that region depending on how well the features suit the problem.`,
    formula: {
      name: 'Semi-gradient TD(0)',
      latex: '\\mathbf{w} \\leftarrow \\mathbf{w} + \\alpha\\,\\delta_t \\nabla \\hat{v}(S_t,\\mathbf{w})',
    },
  },
  {
    heading: 'What breaks',
    body: `Three ingredients together are dangerous: function approximation, bootstrapping, and training on data from a different policy than the one you are evaluating. Any two are safe. All three, and the weights can grow without bound — not converge slowly, but leave every sensible range and never return. This is the deadly triad, and because those three ingredients describe most methods worth using, avoiding it entirely is not an option.

Instability has a more mundane source too, and it is the one this site’s lab measures. Fitting a fixed target function by gradient descent, with the step size at the top of the slider, a Fourier basis diverges within a couple of hundred steps while a polynomial basis on the same problem, at the same step size, stays bounded and merely fits poorly. Radial basis functions tolerate that step size best of the three. Every basis is stable at the default step size.

The lesson is about scaling rather than about one basis being better. A Fourier basis produces features that oscillate across the whole input range, so each weight update moves the prediction everywhere at once, and a step size that is safe for gently varying features overshoots badly. Which step size is too large is a property of the features you chose, not a number you can look up.`,
    lab: {
      moduleId: 'fa',
      note: 'The lab fits the same target with different feature families and step sizes, and flags any run whose weights leave a sensible range.',
    },
  },
  {
    heading: 'When discounting stops saying anything',
    note: 'a continuing task — no episodes, no terminal state, no natural place to stop the sum',
    body: `Everything so far has quietly assumed episodes. A discount factor is what makes an infinite sum of rewards finite, and a discount is easy to justify when there is an ending somewhere and the discount only decides how much of it you care about. On a task that genuinely never ends, and where the approximator cannot give each state its own value, that justification comes apart in a way that is easy to miss.

Here is the problem. In a continuing task with function approximation there is no start state and no episode boundary, so the thing being optimised has to be an average over the states the policy actually spends its time in. Work out what the discounted return averages to under that distribution and the discount factor comes out as a constant multiplier on the whole objective. A constant multiplier changes no ordering. Which means that with function approximation on a continuing task, the discount is not selecting a different policy at all — it is scaling the same one, and the number you spent an afternoon tuning was rescaling your objective rather than changing which behaviour it prefers.

That is not an argument against discounting everywhere. In an episodic task, or in a tabular continuing one where the policy can be improved at each state independently, the discount does real work. It is an argument that on this particular combination the discount has stopped meaning what it is usually taken to mean, and something else has to carry the idea of caring about the future.`,
  },
  {
    heading: 'Average reward, and what is left after you subtract it',
    body: `The replacement is to optimise the rate directly: the average reward per step under the policy, in the long run, from the state distribution that policy settles into. No discount appears, because nothing needs to be made finite — a rate is finite already. A better policy is one that collects more per step, which is what you meant in the first place.

Values do not disappear, they change what they measure. Once the rate is the objective, the useful thing to know about a state is not how much reward follows it — that is infinite for every state, and equally so — but how much better or worse the immediate future is than the going rate. Subtract the average from every reward and sum what is left, and the sum converges. That is the differential return, and the values built from it are differential values: not totals but excesses, a statement about a state relative to the average rather than in isolation.

The learning rule barely changes. The TD error takes the same shape with the discount gone and the current estimate of the average reward subtracted from the reward, and the average itself is estimated the same way as everything else here — an incremental update toward the errors it is being used to compute. The result is Differential SARSA, which is the ordinary algorithm with two edits and no new machinery.`,
    formula: {
      name: 'The differential TD error',
      latex:
        '\\delta_t = R_{t+1} - \\bar{R}_t + \\hat{q}(S_{t+1},A_{t+1},\\mathbf{w}) - \\hat{q}(S_t,A_t,\\mathbf{w})',
    },
  },
  {
    heading: 'What this costs you',
    body: `You trade guarantees for reach. Tabular methods converged to the right answer and could not be applied to anything large; these methods apply to almost anything and promise much less.

The failure modes also become harder to notice. Divergence is loud — the weights blow up and the prediction is visibly nonsense. Poor generalisation is quiet: the agent trains without complaint, the error settles at some unremarkable value, and nothing indicates that your features have merged two situations requiring different actions. The second failure is far more common than the first, and the only reliable way to find it is to look at what the learned function actually does across the state space rather than at whether training completed.

There is also a shift in where effort goes. The error a method converges to is now mostly a property of the features, so tuning the learning rule matters less than designing the representation. Deep reinforcement learning is the natural next step — learn the features too, instead of hand-designing them — but it is worth seeing clearly that this does not solve the problem so much as relocate it. The representation still determines what can be generalised; it is now shaped by optimisation rather than by you, and correspondingly harder to inspect when it goes wrong.`,
    lab: {
      moduleId: 'triad',
      note: 'Chapter 11 makes this concrete: a problem whose answer is representable, where the weights leave anyway.',
    },
  },
];

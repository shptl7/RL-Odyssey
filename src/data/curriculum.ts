import { ACCENT } from '../utils/palette';

export interface Module {
  id: string;
  chapter: string;
  title: string;
  subtitle: string;
  /** One sentence, under twenty words, saying something true about the technique. */
  blurb: string;
  colorAccent: string;
  icon: string;
  concepts: string[];
  formulas: { name: string; latex: string }[];
  algorithms: string[];
  vizDescription: string;
  keyInsight: string;
  resources: { title: string; url: string; type: string }[];
}

export const modules: Module[] = [
  {
    id: "bandits",
    chapter: "Ch. 2",
    title: "Multi-Armed Bandits",
    subtitle: "The Exploration-Exploitation Dilemma",
    blurb: "With no state to track, the only question left is how much of the budget to spend testing.",
    colorAccent: ACCENT,
    icon: "🎰",
    concepts: [
      "k-armed Bandit Problem",
      "Action-Value Methods",
      "Exploration vs. Exploitation",
      "ε-Greedy Strategies",
      "Upper Confidence Bound (UCB)",
      "Gradient Bandit Algorithms",
      "Optimistic Initial Values",
      "Non-stationary Problems"
    ],
    formulas: [
      { name: "Action Value", latex: "q_*(a) = \\mathbb{E}[R_t | A_t = a]" },
      { name: "Sample Average", latex: "Q_t(a) = \\frac{\\sum_{i=1}^{t-1} R_i \\cdot \\mathbb{1}_{A_i=a}}{\\sum_{i=1}^{t-1} \\mathbb{1}_{A_i=a}}" },
      { name: "Incremental Update", latex: "Q_{n+1} = Q_n + \\alpha [R_n - Q_n]" },
      { name: "UCB Action Selection", latex: "A_t = \\arg\\max_a \\left[ Q_t(a) + c\\sqrt{\\frac{\\ln t}{N_t(a)}} \\right]" }
    ],
    algorithms: ["ε-Greedy", "UCB1", "Gradient Bandit", "Thompson Sampling"],
    vizDescription: "Interactive slot machine simulator with live reward distributions, regret curves, and strategy comparison dashboard",
    keyInsight: "The fundamental tension in RL: should you exploit what you know or explore what you don't?",
    resources: [
      { title: "Bandits Tutorial — Lilian Weng", url: "https://lilianweng.github.io/posts/2018-01-23-multi-armed-bandit/", type: "blog" },
      { title: "David Silver Lecture 9", url: "https://www.youtube.com/watch?v=sGuiWX07sKw", type: "video" }
    ]
  },
  {
    id: "mdps",
    chapter: "Ch. 3",
    title: "Markov Decision Processes",
    subtitle: "The Mathematical Framework of RL",
    blurb: "States, actions, rewards and a transition kernel — the smallest structure in which planning ahead means anything.",
    colorAccent: ACCENT,
    icon: "🔗",
    concepts: [
      "Agent-Environment Interface",
      "Markov Property",
      "State Transition Probabilities",
      "Reward Signals & Returns",
      "Discount Factor γ",
      "State-Value Function v_π",
      "Action-Value Function q_π",
      "Bellman Equations"
    ],
    formulas: [
      { name: "Expected Return", latex: "G_t = \\sum_{k=0}^{\\infty} \\gamma^k R_{t+k+1}" },
      { name: "Bellman for v_π", latex: "v_\\pi(s) = \\sum_a \\pi(a|s) \\sum_{s',r} p(s',r|s,a)[r + \\gamma v_\\pi(s')]" },
      { name: "Bellman Optimality (v*)", latex: "v_*(s) = \\max_a \\sum_{s',r} p(s',r|s,a)[r + \\gamma v_*(s')]" },
      { name: "Bellman Optimality (q*)", latex: "q_*(s,a) = \\sum_{s',r} p(s',r|s,a)[r + \\gamma \\max_{a'} q_*(s',a')]" }
    ],
    algorithms: ["Bellman Expectation Equation", "Bellman Optimality Equation"],
    vizDescription: "Node-graph MDP builder with animated transitions, reward flows, and interactive Bellman equation solver",
    keyInsight: "MDPs formalize sequential decision-making: the future depends only on the present state, not the history.",
    resources: [
      { title: "David Silver Lecture 2 — MDPs", url: "https://www.youtube.com/watch?v=lfHX2hHRMVQ", type: "video" },
      { title: "Gymnasium Documentation", url: "https://gymnasium.farama.org/", type: "docs" }
    ]
  },
  {
    id: "dp",
    chapter: "Ch. 4",
    title: "Dynamic Programming",
    subtitle: "Planning with Perfect Knowledge",
    blurb: "Knowing the dynamics turns learning into arithmetic: sweep the states, back the values up, repeat until nothing moves.",
    colorAccent: ACCENT,
    icon: "📐",
    concepts: [
      "Policy Evaluation (Prediction)",
      "Policy Improvement",
      "Policy Iteration",
      "Value Iteration",
      "Generalized Policy Iteration (GPI)",
      "Asynchronous DP",
      "Convergence Guarantees"
    ],
    formulas: [
      { name: "Policy Evaluation", latex: "v_{k+1}(s) = \\sum_a \\pi(a|s) \\sum_{s',r} p(s',r|s,a)[r + \\gamma v_k(s')]" },
      { name: "Policy Improvement", latex: "\\pi'(s) = \\arg\\max_a \\sum_{s',r} p(s',r|s,a)[r + \\gamma v_\\pi(s')]" },
      { name: "Value Iteration", latex: "v_{k+1}(s) = \\max_a \\sum_{s',r} p(s',r|s,a)[r + \\gamma v_k(s')]" }
    ],
    algorithms: ["Policy Evaluation", "Policy Improvement", "Policy Iteration", "Value Iteration"],
    vizDescription: "Animated gridworld with step-by-step value iteration, policy arrows updating in real-time, and convergence heatmaps",
    keyInsight: "GPI — the dance between evaluation and improvement — is the central idea underlying almost all RL methods.",
    resources: [
      { title: "David Silver Lecture 3 — DP", url: "https://www.youtube.com/watch?v=Nd1-UUMVfz4", type: "video" },
      { title: "Gridworld Playground", url: "https://cs.stanford.edu/people/karpathy/reinforcejs/gridworld_dp.html", type: "interactive" }
    ]
  },
  {
    id: "mc",
    chapter: "Ch. 5",
    title: "Monte Carlo Methods",
    subtitle: "Learning from Complete Episodes",
    blurb: "Wait for the episode to end and average what actually happened. No model, no bootstrapping, no bias.",
    colorAccent: ACCENT,
    icon: "🎲",
    concepts: [
      "First-Visit MC Prediction",
      "Every-Visit MC Prediction",
      "MC Estimation of Action Values",
      "MC Control with Exploring Starts",
      "On-Policy MC Control (ε-soft)",
      "Off-Policy MC via Importance Sampling",
      "Weighted Importance Sampling"
    ],
    formulas: [
      { name: "MC Value Estimate", latex: "V(s) \\approx \\frac{1}{N(s)} \\sum_{i=1}^{N(s)} G_i(s)" },
      { name: "Importance Sampling Ratio", latex: "\\rho_{t:T-1} = \\prod_{k=t}^{T-1} \\frac{\\pi(A_k|S_k)}{b(A_k|S_k)}" },
      { name: "Weighted IS", latex: "V(s) = \\frac{\\sum_{t \\in \\mathcal{T}(s)} \\rho_{t:T(t)-1} G_t}{\\sum_{t \\in \\mathcal{T}(s)} \\rho_{t:T(t)-1}}" }
    ],
    algorithms: ["First-Visit MC", "Every-Visit MC", "MC with Exploring Starts", "Off-Policy MC"],
    vizDescription: "Blackjack environment with episode replay, running averages visualization, and importance sampling weight display",
    keyInsight: "MC methods learn directly from experience — no model of the environment needed, just complete episode returns.",
    resources: [
      { title: "David Silver Lecture 4 — MC", url: "https://www.youtube.com/watch?v=PnHCvfgC_ZA", type: "video" },
      { title: "MC Blackjack Example", url: "https://gymnasium.farama.org/environments/toy_text/blackjack/", type: "docs" }
    ]
  },
  {
    id: "td",
    chapter: "Ch. 6–7",
    title: "Temporal-Difference Learning",
    subtitle: "Bootstrapping: The Best of Both Worlds",
    blurb: "Update from the next estimate instead of the final return, and you can learn before the episode is over.",
    colorAccent: ACCENT,
    icon: "⚡",
    concepts: [
      "TD(0) Prediction",
      "TD Error (δ)",
      "SARSA (On-Policy TD Control)",
      "Q-Learning (Off-Policy TD Control)",
      "Expected SARSA",
      "n-step TD Methods",
      "TD(λ) and Eligibility Traces",
      "Forward & Backward Views"
    ],
    formulas: [
      { name: "TD(0) Update", latex: "V(S_t) \\leftarrow V(S_t) + \\alpha [R_{t+1} + \\gamma V(S_{t+1}) - V(S_t)]" },
      { name: "TD Error", latex: "\\delta_t = R_{t+1} + \\gamma V(S_{t+1}) - V(S_t)" },
      { name: "SARSA", latex: "Q(S_t,A_t) \\leftarrow Q(S_t,A_t) + \\alpha [R_{t+1} + \\gamma Q(S_{t+1},A_{t+1}) - Q(S_t,A_t)]" },
      { name: "Q-Learning", latex: "Q(S_t,A_t) \\leftarrow Q(S_t,A_t) + \\alpha [R_{t+1} + \\gamma \\max_a Q(S_{t+1},a) - Q(S_t,A_t)]" }
    ],
    algorithms: ["TD(0)", "SARSA", "Q-Learning", "Expected SARSA", "n-step SARSA", "TD(λ)"],
    vizDescription: "Cliff Walking environment comparing SARSA vs Q-Learning with live Q-value heatmaps and agent paths",
    keyInsight: "TD combines MC's model-free learning with DP's bootstrapping — updating estimates from estimates.",
    resources: [
      { title: "David Silver Lecture 5 — TD", url: "https://www.youtube.com/watch?v=0g4j2k_Ggc4", type: "video" },
      { title: "CliffWalking Env", url: "https://gymnasium.farama.org/environments/toy_text/cliff_walking/", type: "docs" }
    ]
  },
  {
    id: "planning",
    chapter: "Ch. 8",
    title: "Planning & Learning",
    subtitle: "Models, Simulated Experience, and Dyna",
    blurb: "A learned model lets one step of real experience pay for a hundred imagined ones.",
    colorAccent: ACCENT,
    icon: "🗺️",
    concepts: [
      "Models & Simulated Experience",
      "Sample vs. Distribution Models",
      "Direct RL vs. Planning",
      "The Dyna Architecture",
      "Tabular Dyna-Q",
      "Planning Steps & Sample Efficiency",
      "When the Model Is Wrong",
      "Dyna-Q+ & the Exploration Bonus"
    ],
    formulas: [
      { name: "Learned Model (deterministic)", latex: "\\text{Model}(S_t, A_t) \\leftarrow (R_{t+1}, S_{t+1})" },
      { name: "Planning Backup (simulated experience)", latex: "Q(S,A) \\leftarrow Q(S,A) + \\alpha\\left[R + \\gamma \\max_a Q(S',a) - Q(S,A)\\right]" },
      { name: "Dyna-Q+ Exploration Bonus", latex: "R + \\kappa\\sqrt{\\tau(S,A)}" },
      { name: "Optimal Return (Dyna Maze)", latex: "G_0 = \\gamma^{13} \\approx 0.51 \\quad (14 \\text{ steps},\\ \\gamma = 0.95)" }
    ],
    algorithms: ["Dyna-Q", "Dyna-Q+", "Tabular Q-planning", "Random-sample one-step planning"],
    vizDescription: "Live Dyna maze showing the learned model filling in and planning backups firing, with the steps-per-episode curves for n=0, 5 and 50 averaged over runs",
    keyInsight: "Experience is expensive; a model lets you rehearse. Every planning step is a free backup on remembered experience — until the world changes and your memory is wrong.",
    resources: [
      { title: "Sutton & Barto — Chapter 8", url: "http://incompleteideas.net/book/the-book-2nd.html", type: "book" }
    ]
  },
  {
    id: "fa",
    chapter: "Ch. 9–10",
    title: "Function Approximation",
    subtitle: "Scaling to Infinite State Spaces",
    blurb: "Too many states to tabulate, so the value function takes features as input and starts to generalise.",
    colorAccent: ACCENT,
    icon: "🧠",
    concepts: [
      "Value Function Approximation",
      "Linear Methods & Feature Vectors",
      "Stochastic Gradient Descent (SGD)",
      "Semi-Gradient Methods",
      "Linear TD(0)",
      "Tile Coding & Radial Basis Functions",
      "Neural Network Approximation (DQN preview)",
      "The Deadly Triad"
    ],
    formulas: [
      { name: "Approximate Value", latex: "\\hat{v}(s, \\mathbf{w}) \\approx v_\\pi(s)" },
      { name: "SGD Weight Update", latex: "\\mathbf{w}_{t+1} = \\mathbf{w}_t + \\alpha [U_t - \\hat{v}(S_t,\\mathbf{w}_t)] \\nabla \\hat{v}(S_t,\\mathbf{w}_t)" },
      { name: "Semi-Gradient TD(0)", latex: "\\mathbf{w} \\leftarrow \\mathbf{w} + \\alpha \\delta_t \\nabla \\hat{v}(S_t,\\mathbf{w})" },
      { name: "Linear Approx", latex: "\\hat{v}(s,\\mathbf{w}) = \\mathbf{w}^\\top \\mathbf{x}(s)" }
    ],
    algorithms: ["Semi-Gradient TD(0)", "Semi-Gradient SARSA", "Linear Q-Learning", "Gradient MC"],
    vizDescription: "Interactive surface plot showing value function approximation with adjustable feature basis, weight visualization, and gradient descent animation",
    keyInsight: "We can't visit every state — function approximation lets us generalize from limited experience to vast state spaces.",
    resources: [
      { title: "David Silver Lecture 6 — FA", url: "https://www.youtube.com/watch?v=UoPei5o4fps", type: "video" },
      { title: "DQN Paper (Mnih 2015)", url: "https://www.nature.com/articles/nature14236", type: "paper" }
    ]
  },
  {
    id: "triad",
    chapter: "Ch. 11",
    title: "The Deadly Triad",
    subtitle: "When Off-Policy Learning Comes Apart",
    blurb: "Bootstrapping, off-policy sampling and function approximation are each safe alone. Together they can diverge.",
    colorAccent: ACCENT,
    icon: "💥",
    concepts: [
      "The Deadly Triad",
      "Baird's Counterexample",
      "Off-Policy Divergence",
      "Importance Sampling Ratios",
      "Aliased Features",
      "Semi-Gradient Instability",
      "Why Any Two Are Safe",
      "Managing the Triad in Practice"
    ],
    formulas: [
      { name: "Off-Policy Semi-Gradient TD(0)", latex: "\\mathbf{w} \\leftarrow \\mathbf{w} + \\alpha\\, \\rho_t\\, \\delta_t\\, \\nabla \\hat{v}(S_t,\\mathbf{w})" },
      { name: "Importance Sampling Ratio", latex: "\\rho_t = \\frac{\\pi(A_t \\mid S_t)}{b(A_t \\mid S_t)}" },
      { name: "TD Error", latex: "\\delta_t = R_{t+1} + \\gamma \\hat{v}(S_{t+1},\\mathbf{w}) - \\hat{v}(S_t,\\mathbf{w})" },
      { name: "The Representable Answer", latex: "v_\\pi(s) = 0 \\ \\ \\forall s, \\quad \\text{attained at } \\mathbf{w} = \\mathbf{0}" }
    ],
    algorithms: ["Off-Policy Semi-Gradient TD(0)", "Tabular TD(0)", "On-Policy TD(0)"],
    vizDescription: "Baird's seven-state counterexample with a switch for each leg of the triad, plotting every weight on a log axis as it diverges — or does not",
    keyInsight: "The answer is zero, the approximator can express it exactly, and the weights leave anyway — until you remove any one of the three ingredients.",
    resources: [
      { title: "Sutton & Barto, Chapter 11", url: "http://incompleteideas.net/book/the-book-2nd.html", type: "book" }
    ]
  },
  {
    id: "traces",
    chapter: "Ch. 12",
    title: "Eligibility Traces",
    subtitle: "Averaging Over Every Horizon at Once",
    blurb: "A decaying memory of recently visited states, so one reward can update everything that led to it.",
    colorAccent: ACCENT,
    icon: "🕸️",
    concepts: [
      "The λ-Return",
      "Forward vs. Backward View",
      "Eligibility Traces",
      "Accumulating Traces",
      "TD(λ)",
      "SARSA(λ)",
      "Credit Assignment Over Distance",
      "λ as an Interpolation Parameter"
    ],
    formulas: [
      { name: "λ-Return", latex: "G_t^\\lambda = (1-\\lambda)\\sum_{n=1}^{\\infty} \\lambda^{n-1} G_t^{(n)}" },
      { name: "Accumulating Trace", latex: "e_t(s) = \\gamma\\lambda\\, e_{t-1}(s) + \\mathbb{1}[S_t = s]" },
      { name: "TD(λ) Update", latex: "V(s) \\leftarrow V(s) + \\alpha\\, \\delta_t\\, e_t(s)" },
      { name: "SARSA(λ) Update", latex: "Q(s,a) \\leftarrow Q(s,a) + \\alpha\\, \\delta_t\\, e_t(s,a)" }
    ],
    algorithms: ["TD(λ)", "n-step TD", "SARSA(λ)"],
    vizDescription: "A six-state chain showing every state's trace as a height while the values converge, and SARSA(λ) on Cliff Walking at three trace lengths",
    keyInsight: "One decaying number per state turns a rule that needs the future into one you can run online — exactly equivalent if the updates wait for the episode's end, a close approximation if they don't.",
    resources: [
      { title: "Sutton & Barto, Chapter 12", url: "http://incompleteideas.net/book/the-book-2nd.html", type: "book" }
    ]
  },
  {
    id: "pg",
    chapter: "Ch. 13",
    title: "Policy Gradient Methods",
    subtitle: "Directly Optimizing the Policy",
    blurb: "Adjust the policy directly along the gradient of expected return, without ever consulting a value table.",
    colorAccent: ACCENT,
    icon: "🎯",
    concepts: [
      "Policy Parameterization",
      "The Policy Gradient Theorem",
      "REINFORCE Algorithm",
      "Baselines & Variance Reduction",
      "Actor-Critic Architecture",
      "Advantage Function A(s,a)",
      "A2C, A3C",
      "PPO & TRPO (modern extensions)"
    ],
    formulas: [
      { name: "Policy Gradient Theorem", latex: "\\nabla J(\\theta) = \\mathbb{E}_\\pi \\left[ \\sum_a q_\\pi(s,a) \\nabla \\pi(a|s,\\theta) \\right]" },
      { name: "REINFORCE Update", latex: "\\theta_{t+1} = \\theta_t + \\alpha G_t \\frac{\\nabla \\pi(A_t|S_t,\\theta)}{\\pi(A_t|S_t,\\theta)}" },
      { name: "With Baseline", latex: "\\theta_{t+1} = \\theta_t + \\alpha (G_t - b(S_t)) \\nabla \\ln \\pi(A_t|S_t,\\theta)" },
      { name: "Advantage", latex: "A_\\pi(s,a) = q_\\pi(s,a) - v_\\pi(s)" }
    ],
    algorithms: ["REINFORCE", "REINFORCE with Baseline", "Actor-Critic", "A2C", "PPO"],
    vizDescription: "Policy parameter space visualization with gradient vectors, loss landscape contour plots, and actor-critic architecture diagram",
    keyInsight: "Instead of learning values and deriving a policy, directly parameterize and optimize the policy itself.",
    resources: [
      { title: "David Silver Lecture 7 — PG", url: "https://www.youtube.com/watch?v=KHZVXao4qXs", type: "video" },
      { title: "PPO Paper (Schulman 2017)", url: "https://arxiv.org/abs/1707.06347", type: "paper" },
      { title: "Spinning Up — Policy Gradients", url: "https://spinningup.openai.com/en/latest/spinningup/rl_intro3.html", type: "docs" }
    ]
  }
];

export const resources = [
  {
    category: "📚 Core Textbooks & Courses",
    items: [
      { title: "Sutton & Barto — RL: An Introduction (2nd Ed.)", url: "http://incompleteideas.net/book/the-book-2nd.html", desc: "The definitive textbook. Free PDF available." },
      { title: "David Silver's RL Course (UCL)", url: "https://www.davidsilver.uk/teaching/", desc: "10 legendary lectures covering the entire book + more." },
      { title: "Stanford CS234: RL", url: "https://web.stanford.edu/class/cs234/", desc: "Emma Brunskill's excellent Stanford course." },
      { title: "UC Berkeley CS285: Deep RL", url: "https://rail.eecs.berkeley.edu/deeprlcourse/", desc: "Sergey Levine's deep RL course — the advanced frontier." }
    ]
  },
  {
    category: "🛠️ Libraries & Frameworks",
    items: [
      { title: "Gymnasium (OpenAI Gym successor)", url: "https://gymnasium.farama.org/", desc: "The standard toolkit for developing and comparing RL algorithms." },
      { title: "Stable-Baselines3", url: "https://stable-baselines3.readthedocs.io/", desc: "Reliable PyTorch implementations of RL algorithms." },
      { title: "CleanRL", url: "https://docs.cleanrl.dev/", desc: "Single-file, high-quality RL implementations for research." },
      { title: "RLlib (Ray)", url: "https://docs.ray.io/en/latest/rllib/", desc: "Scalable RL library for production and research." }
    ]
  },
  {
    category: "📝 Blogs & References",
    items: [
      { title: "Lilian Weng's RL Blog", url: "https://lilianweng.github.io/", desc: "Beautifully written, comprehensive RL summaries." },
      { title: "OpenAI Spinning Up", url: "https://spinningup.openai.com/", desc: "Practical deep RL introduction from OpenAI." },
      { title: "Andrej Karpathy's REINFORCEjs", url: "https://cs.stanford.edu/people/karpathy/reinforcejs/", desc: "Classic browser-based RL demos." },
      { title: "Distill.pub", url: "https://distill.pub/", desc: "Crystal-clear interactive ML research articles." }
    ]
  },
  {
    category: "🔬 Landmark Papers",
    items: [
      { title: "DQN — Mnih et al. 2015", url: "https://www.nature.com/articles/nature14236", desc: "Deep Q-Networks: RL conquers Atari." },
      { title: "A3C — Mnih et al. 2016", url: "https://arxiv.org/abs/1602.01783", desc: "Asynchronous advantage actor-critic." },
      { title: "PPO — Schulman et al. 2017", url: "https://arxiv.org/abs/1707.06347", desc: "Proximal policy optimization — the workhorse of modern RL." },
      { title: "AlphaGo — Silver et al. 2016", url: "https://www.nature.com/articles/nature16961", desc: "The breakthrough that captivated the world." }
    ]
  }
];


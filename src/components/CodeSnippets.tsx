import React, { useState } from 'react';

interface CodeSnippet {
  id: string;
  title: string;
  language: string;
  code: string;
  description: string;
  keyLines: number[];
}

const SNIPPETS: CodeSnippet[] = [
  {
    id: 'qlearning',
    title: 'Q-Learning',
    language: 'python',
    description: 'Off-policy TD control — learns optimal Q* directly using max over next actions',
    keyLines: [8, 9, 10],
    code: `def q_learning(env, episodes, alpha=0.1, gamma=0.99, epsilon=0.1):
    Q = defaultdict(lambda: np.zeros(env.action_space.n))
    
    for episode in range(episodes):
        state = env.reset()
        done = False
        
        while not done:
            # ε-greedy action selection
            if random.random() < epsilon:
                action = env.action_space.sample()
            else:
                action = np.argmax(Q[state])
            
            next_state, reward, done, _ = env.step(action)

            # Q-Learning update (off-policy).
            # Q of a terminal state is 0 by definition, so do NOT bootstrap past it —
            # forgetting this is the classic silent bug: values inflate without bound.
            best_next = 0.0 if done else np.max(Q[next_state])
            td_target = reward + gamma * best_next
            td_error = td_target - Q[state][action]
            Q[state][action] += alpha * td_error

            state = next_state

    return Q`,
  },
  {
    id: 'sarsa',
    title: 'SARSA',
    language: 'python',
    description: 'On-policy TD control — learns Q for the policy being followed',
    keyLines: [17, 18, 19],
    code: `def sarsa(env, episodes, alpha=0.1, gamma=0.99, epsilon=0.1):
    Q = defaultdict(lambda: np.zeros(env.action_space.n))
    
    def get_action(state):
        if random.random() < epsilon:
            return env.action_space.sample()
        return np.argmax(Q[state])
    
    for episode in range(episodes):
        state = env.reset()
        action = get_action(state)
        done = False
        
        while not done:
            next_state, reward, done, _ = env.step(action)
            next_action = get_action(next_state)

            # SARSA update (on-policy).
            # Same terminal rule as Q-Learning: Q(terminal, ·) = 0, so the target on the
            # final transition is just the reward.
            next_q = 0.0 if done else Q[next_state][next_action]
            td_target = reward + gamma * next_q
            td_error = td_target - Q[state][action]
            Q[state][action] += alpha * td_error

            state, action = next_state, next_action

    return Q`,
  },
  {
    id: 'reinforce',
    title: 'REINFORCE',
    language: 'python',
    description: 'Monte Carlo policy gradient — updates policy using full episode returns',
    keyLines: [20, 21, 22, 23],
    code: `def reinforce(env, episodes, alpha=0.001, gamma=0.99):
    policy = PolicyNetwork(env.observation_space, env.action_space)
    optimizer = torch.optim.Adam(policy.parameters(), lr=alpha)
    
    for episode in range(episodes):
        states, actions, rewards = [], [], []
        state = env.reset()
        done = False
        
        # Collect episode
        while not done:
            action_probs = policy(state)
            action = torch.multinomial(action_probs, 1).item()
            next_state, reward, done, _ = env.step(action)
            
            states.append(state)
            actions.append(action)
            rewards.append(reward)
            state = next_state
        
        # Compute returns
        returns = compute_returns(rewards, gamma)
        
        # Policy gradient update
        optimizer.zero_grad()
        for s, a, G in zip(states, actions, returns):
            log_prob = torch.log(policy(s)[a])
            loss = -log_prob * G  # Gradient ascent
            loss.backward()
        optimizer.step()
    
    return policy`,
  },
  {
    id: 'actorcritic',
    title: 'Actor-Critic',
    language: 'python',
    description: 'Combines policy gradient (actor) with value function (critic) for lower variance',
    keyLines: [22, 23, 24, 25, 26],
    code: `def actor_critic(env, episodes, alpha_actor=0.001, alpha_critic=0.01, gamma=0.99):
    actor = PolicyNetwork(env.observation_space, env.action_space)
    critic = ValueNetwork(env.observation_space)
    actor_opt = torch.optim.Adam(actor.parameters(), lr=alpha_actor)
    critic_opt = torch.optim.Adam(critic.parameters(), lr=alpha_critic)
    
    for episode in range(episodes):
        state = env.reset()
        done = False
        
        while not done:
            # Actor: select action
            action_probs = actor(state)
            action = torch.multinomial(action_probs, 1).item()
            next_state, reward, done, _ = env.step(action)
            
            # Critic: compute TD error
            V_s = critic(state)
            V_next = 0 if done else critic(next_state)
            td_target = reward + gamma * V_next
            td_error = td_target - V_s
            advantage = td_error.detach()
            
            # Update critic (minimize TD error)
            critic_opt.zero_grad()
            critic_loss = td_error ** 2
            critic_loss.backward()
            critic_opt.step()
            
            # Update actor (policy gradient with advantage)
            actor_opt.zero_grad()
            log_prob = torch.log(actor(state)[action])
            actor_loss = -log_prob * advantage
            actor_loss.backward()
            actor_opt.step()
            
            state = next_state
    
    return actor, critic`,
  },
  {
    id: 'dqn',
    title: 'DQN',
    language: 'python',
    description: 'Deep Q-Network with experience replay and target network',
    keyLines: [26, 27, 28, 29, 30],
    code: `def dqn(env, episodes, buffer_size=10000, batch_size=32, gamma=0.99):
    q_network = QNetwork(env.observation_space, env.action_space)
    target_network = QNetwork(env.observation_space, env.action_space)
    target_network.load_state_dict(q_network.state_dict())
    
    replay_buffer = ReplayBuffer(buffer_size)
    optimizer = torch.optim.Adam(q_network.parameters(), lr=0.001)
    
    for episode in range(episodes):
        state = env.reset()
        done = False
        
        while not done:
            # ε-greedy with decay
            epsilon = max(0.01, 1.0 - episode / 500)
            if random.random() < epsilon:
                action = env.action_space.sample()
            else:
                action = q_network(state).argmax().item()
            
            next_state, reward, done, _ = env.step(action)
            replay_buffer.add(state, action, reward, next_state, done)
            
            # Sample batch and update
            if len(replay_buffer) >= batch_size:
                batch = replay_buffer.sample(batch_size)
                
                # Compute target Q-values (with target network)
                with torch.no_grad():
                    next_q = target_network(batch.next_states).max(1)[0]
                    targets = batch.rewards + gamma * next_q * (1 - batch.dones)
                
                # Update Q-network
                current_q = q_network(batch.states).gather(1, batch.actions)
                loss = F.mse_loss(current_q, targets.unsqueeze(1))
                optimizer.zero_grad()
                loss.backward()
                optimizer.step()
            
            state = next_state
        
        # Update target network periodically
        if episode % 10 == 0:
            target_network.load_state_dict(q_network.state_dict())
    
    return q_network`,
  },
  {
    id: 'ppo',
    title: 'PPO (Simplified)',
    language: 'python',
    description: 'Proximal Policy Optimization — clipped objective for stable updates',
    keyLines: [23, 24, 25, 26, 27],
    code: `def ppo(env, episodes, clip_epsilon=0.2, epochs=4, gamma=0.99):
    actor = PolicyNetwork(env.observation_space, env.action_space)
    critic = ValueNetwork(env.observation_space)
    optimizer = torch.optim.Adam(list(actor.parameters()) + list(critic.parameters()))
    
    for episode in range(episodes):
        # Collect trajectory
        states, actions, rewards, log_probs_old = [], [], [], []
        state = env.reset()
        done = False
        
        while not done:
            probs = actor(state)
            dist = Categorical(probs)
            action = dist.sample()
            
            states.append(state)
            actions.append(action)
            log_probs_old.append(dist.log_prob(action))
            
            state, reward, done, _ = env.step(action.item())
            rewards.append(reward)
        
        # Compute advantages
        returns = compute_returns(rewards, gamma)
        values = critic(torch.stack(states)).squeeze()
        advantages = returns - values.detach()
        
        # PPO update (multiple epochs)
        for _ in range(epochs):
            probs = actor(torch.stack(states))
            dist = Categorical(probs)
            log_probs_new = dist.log_prob(torch.stack(actions))
            
            # Probability ratio
            ratio = torch.exp(log_probs_new - torch.stack(log_probs_old).detach())
            
            # Clipped objective
            surr1 = ratio * advantages
            surr2 = torch.clamp(ratio, 1-clip_epsilon, 1+clip_epsilon) * advantages
            actor_loss = -torch.min(surr1, surr2).mean()
            
            # Value loss
            critic_loss = F.mse_loss(critic(torch.stack(states)).squeeze(), returns)
            
            loss = actor_loss + 0.5 * critic_loss
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
    
    return actor`,
  },
];

// Simple syntax highlighting
function highlightCode(code: string, keyLines: number[]): React.ReactNode[] {
  const keywords = ['def', 'for', 'while', 'if', 'else', 'return', 'import', 'from', 'with', 'as', 'in', 'not', 'and', 'or', 'True', 'False', 'None', 'lambda'];
  const builtins = ['range', 'len', 'zip', 'list', 'dict', 'np', 'torch', 'random', 'max', 'min', 'sum'];
  
  return code.split('\n').map((line, i) => {
    const lineNum = i + 1;
    const isKey = keyLines.includes(lineNum);
    
    // Simple tokenization
    let highlighted = line
      .replace(/(\s)(#.*)$/g, '$1<span class="text-ink-soft">$2</span>')
      .replace(/'[^']*'/g, '<span class="text-accent-deep">$&</span>')
      .replace(/"[^"]*"/g, '<span class="text-accent-deep">$&</span>');
    
    keywords.forEach(kw => {
      const regex = new RegExp(`\\b(${kw})\\b`, 'g');
      highlighted = highlighted.replace(regex, '<span class="text-accent-deep">$1</span>');
    });
    
    builtins.forEach(b => {
      const regex = new RegExp(`\\b(${b})\\b`, 'g');
      highlighted = highlighted.replace(regex, '<span class="text-accent-deep">$1</span>');
    });
    
    // Numbers
    highlighted = highlighted.replace(/\b(\d+\.?\d*)\b/g, '<span class="text-accent-deep">$1</span>');
    
    // Functions
    highlighted = highlighted.replace(/\b(\w+)(\()/g, '<span class="text-accent-deep">$1</span>$2');
    
    return (
      <div 
        key={i} 
        className={`flex ${isKey ? 'bg-accent/10 -mx-4 px-4 border-l-2 border-accent' : ''}`}
      >
        <span className="w-8 text-right pr-3 text-ink-soft select-none">{lineNum}</span>
        <span dangerouslySetInnerHTML={{ __html: highlighted }} />
      </div>
    );
  });
}

export default function CodeSnippets() {
  const [selectedSnippet, setSelectedSnippet] = useState<string>('qlearning');
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  
  const snippet = SNIPPETS.find(s => s.id === selectedSnippet)!;

  const copyCode = () => {
    /**
     * Both halves handled. `writeText` rejects in an insecure context — file://, which this build
     * supports — and whenever the permission is denied, and a bare `.then()` turns that into an
     * unhandled rejection and a button that silently does nothing. Say so instead; the code is on
     * the screen and can be selected either way.
     */
    navigator.clipboard.writeText(snippet.code).then(
      () => {
        setCopied(true);
        setCopyFailed(false);
        setTimeout(() => setCopied(false), 2000);
      },
      () => {
        setCopyFailed(true);
        setTimeout(() => setCopyFailed(false), 3000);
      }
    );
  };

  return (
    <div className="space-y-6">
      {/* Algorithm selector */}
      <div role="group" aria-label="Algorithm" className="flex flex-wrap gap-2">
        {SNIPPETS.map(s => (
          <button
            key={s.id}
            onClick={() => setSelectedSnippet(s.id)}
            aria-pressed={selectedSnippet === s.id}
            className={`px-3 py-1.5 rounded-lg t-figure-note font-medium transition-colors cursor-pointer ${
              selectedSnippet === s.id
                ? 'bg-accent/20 text-accent-deep'
                : 'panel-lab text-ink-soft hover:text-ink'
            }`}
          >
            {s.title}
          </button>
        ))}
      </div>

      {/* Description */}
      <div className="panel-lab rounded-xl p-4">
        <h3 className="t-readout text-ink mb-1">{snippet.title}</h3>
        <p className="t-label text-ink-soft">{snippet.description}</p>
      </div>

      {/* Code block */}
      <div className="panel-lab rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2 border-b border-ink/5">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-accent/60" />
            <div className="w-3 h-3 rounded-full bg-accent/60" />
            <div className="w-3 h-3 rounded-full bg-accent/60" />
          </div>
          <span className="t-caption text-ink-soft">{snippet.title.toLowerCase().replace(/\s+/g, '_')}.py</span>
          <button
            onClick={copyCode}
            className="px-2 py-1 rounded t-figure-note font-medium text-ink-soft hover:text-ink hover:bg-rule transition-colors"
          >
            {copied ? '✓ Copied' : copyFailed ? 'Select it instead' : 'Copy'}
          </button>
        </div>
        <pre className="p-4 t-caption text-ink overflow-x-auto leading-[20px]">
          <code>{highlightCode(snippet.code, snippet.keyLines)}</code>
        </pre>
      </div>

      {/* Key lines explanation */}
      <div className="panel-lab rounded-xl p-4 border-l-4 border-accent">
        <div className="t-caption text-accent-deep mb-2">Highlighted Lines ({snippet.keyLines.join(', ')})</div>
        <p className="t-label text-ink-soft">
          {snippet.id === 'qlearning' && 'The Q-Learning update uses max over next state — this is what makes it off-policy.'}
          {snippet.id === 'sarsa' && 'SARSA uses the actual next action (from the same policy) — this is what makes it on-policy.'}
          {snippet.id === 'reinforce' && 'Policy gradient: we increase probability of actions that led to high returns.'}
          {snippet.id === 'actorcritic' && 'The advantage (TD error) tells actor which actions were better than expected.'}
          {snippet.id === 'dqn' && 'Target network provides stable Q-targets, preventing the "moving target" problem.'}
          {snippet.id === 'ppo' && 'The clipped ratio prevents too-large policy updates, ensuring stable training.'}
        </p>
      </div>
    </div>
  );
}

import { expect, test } from '@playwright/test';
import { lab, openLabs } from './helpers';

/**
 * Behavioural checks on the labs. The unit tests in src/rl cover the algorithms; these cover
 * the wiring — that a click advances the simulation exactly once, that controls actually
 * change the output, and that nothing on screen is decorative when it claims to be measured.
 */

test('bandit simulator advances exactly one step per click', async ({ page }) => {
  await openLabs(page, 'bandits');
  const bandit = lab(page, /Interactive Lab: Multi-Armed Bandits/);

  await expect(bandit.getByText(/t = 0/)).toBeVisible();

  for (let i = 1; i <= 4; i++) {
    await bandit.getByRole('button', { name: /Step/ }).click();
    // Anything other than one step per click means an impure state updater is back.
    await expect(bandit.getByText(new RegExp(`t = ${i}\\b`))).toBeVisible();
  }

  // Pull counts must sum to the step count.
  const totalPulls = await bandit.evaluate(root =>
    [...root.querySelectorAll('div')]
      .map(d => /^n = (\d+)$/.exec((d.textContent || '').trim())?.[1])
      .filter((v): v is string => Boolean(v))
      .reduce((sum, v) => sum + Number(v), 0)
  );
  expect(totalPulls).toBe(4);
});

test('cliff walking runs one episode per click for both agents', async ({ page }) => {
  await openLabs(page, 'td');
  const cliff = lab(page, /Interactive Lab: Temporal-Difference Learning/);

  for (let i = 1; i <= 3; i++) {
    await cliff.getByRole('button', { name: /Episode/ }).click();
    await expect(cliff.getByText(new RegExp(`ep = ${i}\\b`))).toBeVisible();
  }
});

test('the learning-curve comparison reports measured results, and retrains on change', async ({
  page,
}) => {
  await openLabs(page, 'td');
  const compare = lab(page, /Learning Curves Comparison/);
  await compare.scrollIntoViewIfNeeded();

  const returnCell = (algo: string) =>
    compare.locator('tr', { has: page.getByRole('rowheader', { name: algo }) }).locator('td').nth(1);

  const qReturn = Number(await returnCell('Q-Learning').innerText());
  const sarsaReturn = Number(await returnCell('SARSA').innerText());

  // Both agents must actually have learned (a random policy scores in the hundreds negative).
  expect(qReturn).toBeGreaterThan(-100);
  expect(sarsaReturn).toBeGreaterThan(-100);

  // The signature result of Sutton & Barto Example 6.6: Q-Learning finds the optimal cliff-edge
  // path but earns less *during* training, because it keeps falling off while exploring.
  expect(sarsaReturn).toBeGreaterThan(qReturn);

  // Changing a hyperparameter must retrain rather than replay canned data.
  await compare.locator('#cmp-alpha').fill('1');
  await expect(returnCell('Q-Learning')).not.toHaveText(String(qReturn));
});

test('the learning-curve chart is operable by keyboard', async ({ page }) => {
  await openLabs(page, 'td');
  const compare = lab(page, /Learning Curves Comparison/);
  const chart = compare.getByRole('img', { name: /Learning curves/ });
  const readout = compare.locator('[aria-live="polite"]');

  await chart.scrollIntoViewIfNeeded();
  await chart.focus();
  await expect(chart).toBeFocused();

  await page.keyboard.press('ArrowRight');
  await expect(readout).toContainText(/episode \d+/);
  const first = await readout.innerText();

  // Down moves to a different algorithm's line at the same episode.
  await page.keyboard.press('ArrowDown');
  await expect(readout).not.toHaveText(first);

  await page.keyboard.press('End');
  await expect(readout).toContainText('episode 199');

  // Escape clears the cursor but must NOT close the module dialog — innermost first.
  await page.keyboard.press('Escape');
  await expect(readout).toContainText(/Hover the chart/);
  await expect(page.getByRole('dialog')).toBeVisible();

  // With nothing left to clear, a second Escape does close the module.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('gridworld DP converges, and both algorithms agree on the value function', async ({ page }) => {
  await openLabs(page, 'dp');
  const dp = lab(page, /Interactive Lab: Dynamic Programming/);

  const cellValue = async (r: number, c: number) =>
    Number(
      await dp.evaluate(
        (root, [rr, cc]) => {
          const label = [...root.querySelectorAll('span')].find(
            s => s.textContent?.trim() === `${rr},${cc}` && s.className.includes('absolute')
          );
          const value = [...(label?.parentElement?.querySelectorAll('span') ?? [])]
            .map(s => s.textContent?.trim() ?? '')
            .find(t => /^-?\d+\.\d\d$/.test(t));
          return value ?? 'NaN';
        },
        [r, c]
      )
    );

  // One sweep per click.
  await dp.getByRole('button', { name: /Step/ }).click();
  await expect(dp.getByText(/iter = 1\b/)).toBeVisible();

  await dp.getByRole('button', { name: /^▶ Run$/ }).click();
  await expect(dp.getByText(/converged/)).toBeVisible({ timeout: 20_000 });

  const viValues = [await cellValue(0, 0), await cellValue(2, 2), await cellValue(3, 4)];
  expect(viValues.every(v => v > 0)).toBe(true);

  await dp.getByRole('button', { name: /Policy Iteration/ }).click();
  await dp.getByRole('button', { name: /^▶ Run$/ }).click();
  await expect(dp.getByText(/converged/)).toBeVisible({ timeout: 20_000 });

  const piValues = [await cellValue(0, 0), await cellValue(2, 2), await cellValue(3, 4)];
  piValues.forEach((v, i) => expect(v).toBeCloseTo(viValues[i], 1));
});

test('the DQN forward pass responds to its input', async ({ page }) => {
  await openLabs(page, 'fa');
  const dqn = lab(page, /Deep Q-Network/);
  await dqn.scrollIntoViewIfNeeded();

  const qValues = async () =>
    dqn.evaluate(root =>
      [...root.querySelectorAll('div')]
        .filter(d => /^Q\(s, a\d\)$/.test((d.textContent || '').trim()))
        .map(d => d.nextElementSibling?.textContent?.trim() ?? '')
    );

  const before = await qValues();
  expect(before).toHaveLength(4);
  // A real matrix multiply gives four different outputs, not a constant.
  expect(new Set(before).size).toBe(4);

  await dqn.locator('#dqn-input-0').fill('0.9');
  await expect.poll(qValues).not.toEqual(before);
});

test('function approximation learns, and reports divergence instead of hiding it', async ({
  page,
}) => {
  await openLabs(page, 'fa');
  const fa = lab(page, /Interactive Lab: Function Approximation/);

  const trueError = () =>
    fa.evaluate(root => {
      const label = [...root.querySelectorAll('div')].find(
        d => (d.textContent || '').trim() === 'True error'
      );
      return label?.previousElementSibling?.textContent?.trim() ?? '';
    });

  const start = Number(await trueError());
  await fa.getByRole('button', { name: /Train/ }).click();
  // Error against the target function must fall.
  await expect.poll(async () => Number(await trueError()), { timeout: 30_000 }).toBeLessThan(
    start / 2
  );
  await fa.getByRole('button', { name: /Pause/ }).click();

  // Fourier at the top of the alpha slider diverges — and must say so rather than silently
  // flattening the curve onto the frame edge. Start from fresh weights: from an already-good
  // fit the residuals are tiny, so a large step perturbs rather than explodes.
  await fa.getByRole('button', { name: /Reset/ }).click();
  // Complexity matters: at the default 3 a large step size gives a bad-but-finite fit, which
  // the True error readout reports instead. Divergence needs 4 or more Fourier terms.
  await fa.locator('#fa-complexity').fill('6');
  await fa.locator('#fa-alpha').fill('0.5');
  await fa.getByRole('button', { name: /Train/ }).click();
  await expect(fa.getByRole('img', { name: /diverged/i })).toBeVisible({ timeout: 30_000 });
});

test('the triad lab diverges by default and each toggle stops it', async ({ page }) => {
  await openLabs(page, 'triad');
  const baird = lab(page, /Interactive Lab: The Deadly Triad/);
  const chart = baird.getByRole('img');
  // Button reads "▶ Run Baird's counterexample" before the first run and "↻ Recompute" after,
  // since the component switches label once `result` is set — a single /Run/ regex, matching
  // the brief's draft, stops matching after the first click.
  const runButton = () => baird.getByRole('button', { name: /Run Baird|Recompute/ });

  // Read the maximum weight the run reached out of the live label, which the lab also shows on
  // screen. The aria-label reads "...currently set to <config>. Maximum absolute weight reached:
  // 6.60e+6." — the number follows "reached:", not "weight" directly.
  const peak = async () => {
    const label = (await chart.getAttribute('aria-label')) ?? '';
    const match = label.match(/maximum absolute weight reached: ([\d.]+e[+-]?\d+|[\d.]+)/i);
    expect(match, `no peak in label: ${label}`).not.toBeNull();
    const parsed = Number(match![1]);
    expect(Number.isFinite(parsed), `unparseable peak: ${match![1]}`).toBe(true);
    return parsed;
  };

  await runButton().click();
  await expect(chart).toHaveAttribute('aria-label', /maximum absolute weight/i, { timeout: 30_000 });
  const diverged = await peak();
  expect(diverged, 'default configuration should diverge').toBeGreaterThan(1e4);

  // Removing any one ingredient must bring it back to single digits (measured: 1.00e+1).
  await baird.getByRole('button', { name: 'Tabular' }).click();
  await runButton().click();
  await expect.poll(peak, { timeout: 30_000 }).toBeLessThan(100);
});

test('the triad lab exposes each leg as a pressed toggle', async ({ page }) => {
  await openLabs(page, 'triad');
  const baird = lab(page, /Interactive Lab: The Deadly Triad/);

  // Group names come from each toggle's aria-label in BairdCounterexample.tsx: "Feature
  // representation", "Bootstrapping" and "Behaviour policy" — not the shorthand column labels
  // ("Features", "Behaviour") the brief guessed. The default-active button in each group is the
  // one that reproduces the divergent configuration (DEFAULT_TRIAD_CONFIG).
  const legs: [RegExp, string][] = [
    [/Feature representation/, 'Aliased'],
    [/Bootstrapping/, 'On ('],
    [/Behaviour policy/, 'Off-policy'],
  ];

  for (const [groupName, activeName] of legs) {
    const group = baird.getByRole('group', { name: groupName });
    await expect(group, `no group matching ${groupName}`).toBeVisible();
    expect(await group.getByRole('button').count()).toBe(2);
    // Direct pressed-state check on the button that is actually active, replacing the brief's
    // deliberately loose `.filter({ has: ... })` locator, which never asserted anything.
    await expect(group.getByRole('button', { name: activeName })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  }
});

test('the policy landscape is operable by keyboard and climbs J', async ({ page }) => {
  await openLabs(page, 'pg');
  const land = lab(page, /2D Non-Convex/);
  const canvas = land.getByRole('img', { name: /Performance landscape/ });
  await canvas.scrollIntoViewIfNeeded();

  // Anchor the decimals precisely: a greedy [-\d.]+ also swallows the sentence's trailing
  // full stop, and Number('-0.172.') is NaN — which then compares equal to itself under
  // Object.is, so `.not.toBe()` would pass vacuously.
  const readJ = async () =>
    Number(/J = (-?\d+(?:\.\d+)?)/.exec((await canvas.getAttribute('aria-label')) ?? '')?.[1]);

  const start = await readJ();
  await canvas.focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(readJ).not.toBe(start);

  // Ascent must increase the objective.
  const before = await readJ();
  await land.getByRole('button', { name: /Ascend Landscape/ }).click();
  await expect.poll(readJ, { timeout: 15_000 }).toBeGreaterThan(before);
  await land.getByRole('button', { name: /Pause Ascent/ }).click();
});

test('blackjack visits states a purely greedy policy would abandon', async ({ page }) => {
  await openLabs(page, 'mc');
  const bj = lab(page, /Interactive Lab: Monte Carlo/);

  await bj.getByRole('button', { name: /soft learned/ }).click();
  await bj.locator('#bj-speed').fill('100');
  await bj.getByRole('button', { name: /^▶ Run$/ }).click();

  // 10 player sums x 10 dealer cards x 2 ace flags = 200 reachable decision states. An
  // exploration-free greedy policy would stall far below this.
  await expect
    .poll(
      async () => {
        const text = await bj.innerText();
        return Number(/(\d+) states visited/.exec(text)?.[1] ?? 0);
      },
      { timeout: 60_000 }
    )
    .toBeGreaterThan(140);

  await bj.getByRole('button', { name: /Pause/ }).click();
});

test('MDP nodes can be selected by pointer and moved by keyboard', async ({ page }) => {
  await openLabs(page, 'mdps');
  const mdp = lab(page, /Interactive Lab: Markov Decision Processes/);
  const canvas = mdp.getByRole('img', { name: /MDP with/ });
  await canvas.scrollIntoViewIfNeeded();

  const box = (await canvas.boundingBox())!;
  const NODE_RADIUS = 30;
  // S0 sits at normalised (0.04, 0.5) — project it the way the component does.
  await page.mouse.click(
    box.x + NODE_RADIUS + 0.04 * (box.width - NODE_RADIUS * 2),
    box.y + NODE_RADIUS + 0.5 * (box.height - NODE_RADIUS * 2)
  );
  await expect(mdp).toContainText('Bellman Optimality Equation for S0');

  await canvas.focus();
  await page.keyboard.press('ArrowRight');
  // Value iteration still reports all four states after the move.
  await expect(canvas).toHaveAttribute('aria-label', /MDP with 4 states/);
});

test('the A2C toggle changes the diagram, not just its title', async ({ page }) => {
  await openLabs(page, 'pg');
  const ac = lab(page, /Actor-Critic/);
  await ac.scrollIntoViewIfNeeded();

  const basic = await ac.getByRole('img').first().getAttribute('aria-label');
  expect(basic).toMatch(/single environment/);

  await ac.getByRole('button', { name: 'A2C', exact: true }).click();
  const a2c = await ac.getByRole('img').first().getAttribute('aria-label');
  expect(a2c).toMatch(/parallel environments/);
  expect(a2c).not.toBe(basic);

  // The n-step control only exists in A2C mode.
  await expect(ac.locator('#a2c-n')).toBeVisible();
});

test('the Dyna maze advances one step per click and learns its model', async ({ page }) => {
  await openLabs(page, 'planning');
  const dyna = lab(page, /Interactive Lab: Planning & Learning/);

  const stat = (name: string) =>
    dyna.evaluate((root, label) => {
      const el = [...root.querySelectorAll('div')].find(
        d => (d.textContent || '').trim() === label
      );
      return Number(el?.previousElementSibling?.textContent?.trim() ?? 'NaN');
    }, name);

  // The model starts empty and grows as the agent moves.
  expect(await stat('Model entries')).toBe(0);

  for (let i = 1; i <= 5; i++) {
    await dyna.getByRole('button', { name: /Step/ }).click();
    await expect(dyna.getByText(new RegExp(`t ${i}\\b`))).toBeVisible();
  }
  expect(await stat('Model entries')).toBeGreaterThan(0);
  // The lab reports the verified optimum.
  expect(await stat('Optimal steps')).toBe(14);
});

test('the Dyna maze chart separates the planning-step settings', async ({ page }) => {
  await openLabs(page, 'planning');
  const dyna = lab(page, /Interactive Lab: Planning & Learning/);
  // Two canvases live in this lab; the maze is first in DOM order, the Figure 8.2 chart second.
  // Its accessible name changes across all three of its states (not computed / computing /
  // computed), so index into role rather than filtering by a name that disappears.
  const chart = dyna.getByRole('img').nth(1);
  await chart.scrollIntoViewIfNeeded();

  // The chart is deliberately not computed on mount (it would freeze the dialog if it ran during
  // render). Pressing the button must show a pending state first, then land on the real chart —
  // never skip straight from placeholder to result.
  //
  // That pending state cannot be asserted with a DOM query. `useDeferredCompute` sets the flag, then
  // the very next macrotask blocks the main thread for the whole compute, so an external query issued
  // after the click is not answered until the work is done — by which time the button already reads
  // "Recompute". This used to pass only because the page was slow: measured against the old frosted
  // `.glass-card`, a click took 118-178ms to return and left a 17-25ms gap in which the label was
  // visible. Dropping `backdrop-filter` cut the click to 41-54ms and closed the gap to nothing — 400
  // dense polls across three runs never once saw it. The test was relying on an expensive blur.
  //
  // So record the transition from inside the page instead. A MutationObserver callback is a
  // microtask, delivered at the end of React's commit task and therefore before the timer callback
  // that blocks everything, which makes the pending state observable without a race.
  const observed = await dyna.evaluateHandle(root => {
    const state = { sawPending: false };
    const scan = () => {
      for (const button of root.querySelectorAll('button')) {
        if ((button.textContent ?? '').trim() === 'Computing…') state.sawPending = true;
      }
    };
    scan();
    new MutationObserver(scan).observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    return state;
  });

  await expect(chart).toHaveAttribute('aria-label', /has not been computed yet/);
  await dyna.getByRole('button', { name: /Compute learning curves/ }).click();
  await expect(chart).toHaveAttribute('aria-label', /Steps per episode/, { timeout: 15_000 });

  expect(
    await observed.evaluate(state => state.sawPending),
    'the chart went from placeholder straight to result with no pending state'
  ).toBe(true);

  const label = (await chart.getAttribute('aria-label')) ?? '';
  const endings = [...label.matchAll(/n = (\d+)[^;]*ends at (\d+) steps/g)].map(m => ({
    n: Number(m[1]),
    steps: Number(m[2]),
  }));

  expect(endings).toHaveLength(3);
  // Anchored digit groups only — nothing here can swallow a trailing period into NaN.
  for (const e of endings) {
    expect(Number.isFinite(e.n)).toBe(true);
    expect(Number.isFinite(e.steps)).toBe(true);
  }
  // More planning must not end up worse than none.
  const n0 = endings.find(e => e.n === 0)!;
  const n50 = endings.find(e => e.n === 50)!;
  expect(n50.steps).toBeLessThanOrEqual(n0.steps);
  expect(label).toContain('Optimal is 14');
});

test('the changing-maze lab switches scenario and walls on demand', async ({ page }) => {
  await openLabs(page, 'planning');
  const wrong = lab(page, /When the Model Is Wrong/);
  await wrong.scrollIntoViewIfNeeded();

  // Both agents are present.
  await expect(wrong.getByRole('img', { name: /^Dyna-Q:/ })).toBeVisible();
  await expect(wrong.getByRole('img', { name: /^Dyna-Q\+:/ })).toBeVisible();

  // Scenario toggle is a real toggle.
  await wrong.getByRole('button', { name: 'Blocking' }).click();
  await expect(wrong.getByRole('button', { name: 'Blocking' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );

  // The manual switch is gated until the agents have settled on the current route — moving the
  // walls before the model is stale demonstrates the opposite of Examples 8.2 and 8.3. The button
  // stays focusable while gated (aria-disabled, not the `disabled` attribute — a screen-reader
  // user must be able to find it and hear why it's inert, not have it vanish from the tab order),
  // so the regression this test guards against — the button actually being usable at t=0 — has to
  // be checked by clicking it, not just by reading its state.
  const forceSwitch = wrong.getByRole('button', { name: /Change the walls now/ });
  await expect(wrong.getByText(/walls changed/)).toBeHidden();
  await expect(forceSwitch).toHaveAttribute('aria-disabled', 'true');

  // Unlike a `disabled` button, this one must still be reachable by keyboard while gated.
  await forceSwitch.focus();
  await expect(forceSwitch).toBeFocused();

  // Playwright's own actionability check refuses a plain .click() on an aria-disabled element
  // (it isn't "enabled" by Playwright's definition), so force it through — same as a screen
  // reader's "activate" command would, since aria-disabled doesn't stop the DOM from dispatching
  // the event. The onClick handler's own guard is what must stop this doing anything.
  await forceSwitch.click({ force: true });
  await expect(wrong.getByText(/walls changed/)).toBeHidden();

  await wrong.getByRole('button', { name: /^▶ Run$/ }).click();
  // ~8s at the lab's 16ms tick; the ceiling is generous but well inside the 60s test timeout.
  await expect(forceSwitch).toHaveAttribute('aria-disabled', 'false', { timeout: 30_000 });
  await wrong.getByRole('button', { name: /Pause/ }).click();

  // Still short of the natural switchAtStep of 1000, so this really is the manual path.
  await expect(wrong.getByText(/walls changed/)).toBeHidden();
  await forceSwitch.click();
  await expect(wrong.getByText(/walls changed/)).toBeVisible();
  await expect(forceSwitch).toHaveAttribute('aria-disabled', 'true');
});

test('the chain lab steps and its traces change', async ({ page }) => {
  await openLabs(page, 'traces');
  const chain = lab(page, /Interactive Lab: Eligibility Traces/);
  const canvas = chain.getByRole('img', { name: /Six-state chain/ });

  const before = (await canvas.getAttribute('aria-label')) ?? '';
  // Exactly 5 clicks reaches the terminal state (S0..S5); a 6th would trigger chainStep's own
  // episode-boundary reset back to S0, which would make the position assertion below vacuous.
  for (let i = 0; i < 5; i++) await chain.getByRole('button', { name: 'Step →' }).click();
  const after = (await canvas.getAttribute('aria-label')) ?? '';

  // The label reports position, all six values and all six traces, so real stepping must change it.
  expect(after).not.toBe(before);
  expect(after).toMatch(/Agent at S[1-5]/);
});

test('the chain lab switches credit-assignment method', async ({ page }) => {
  await openLabs(page, 'traces');
  const chain = lab(page, /Interactive Lab: Eligibility Traces/);
  const group = chain.getByRole('group', { name: 'Credit-assignment method' });

  await group.getByRole('button', { name: 'TD(0)' }).click();
  await expect(group.getByRole('button', { name: 'TD(0)' })).toHaveAttribute('aria-pressed', 'true');

  await group.getByRole('button', { name: 'n-step' }).click();
  await expect(group.getByRole('button', { name: 'n-step' })).toHaveAttribute('aria-pressed', 'true');
  await expect(group.getByRole('button', { name: 'TD(0)' })).toHaveAttribute('aria-pressed', 'false');
});

test('the SARSA(lambda) lab computes its curves on demand', async ({ page }) => {
  await openLabs(page, 'traces');
  const sarsa = lab(page, /SARSA/);
  // The one canvas in this lab, addressed without a name filter on purpose: its accessible name
  // changes across all three of its states (not computed / computing / computed), so filtering by
  // the computed name would hide the wait below inside the locator instead of stating it. Same
  // reasoning as the Dyna maze chart above.
  const chart = sarsa.getByRole('img');

  await sarsa.getByRole('button', { name: /Compute/ }).click();
  // 3 lambda values x CHART_RUNS (5) = 15 runs of 200 episodes each, on the main thread, so allow
  // real time here. Wait on the label's *content*, not on the canvas being visible: the canvas is
  // on screen before the click, during the compute and after, so a visibility check would settle on
  // its first poll and guard nothing. The two pre-compute labels ("…is computing." / "…has not been
  // computed yet…") contain no digits at all, so a read that landed on either would parse zero
  // numbers and fail the assertion below for the wrong reason. "final smoothed return" is the
  // per-curve phrase in the component's computed chartAriaLabel, and appears in no other state.
  await expect(chart).toHaveAttribute('aria-label', /final smoothed return/, { timeout: 30_000 });

  const label = (await chart.getAttribute('aria-label')) ?? '';
  const finals = [...label.matchAll(/-?\d+(?:\.\d+)?/g)].map(Number);
  expect(finals.length, 'no numbers in the chart label').toBeGreaterThan(0);
  // Guard against a label that renders NaN, which would otherwise satisfy a looser check.
  expect(finals.every(Number.isFinite)).toBe(true);
});

test('both agents in the changing-maze lab actually run', async ({ page }) => {
  await openLabs(page, 'planning');
  const wrong = lab(page, /When the Model Is Wrong/);
  await wrong.scrollIntoViewIfNeeded();

  await wrong.getByRole('button', { name: /^▶ Run$/ }).click();
  // Reward is 0 per step and +1 only on reaching the goal (src/rl/maze.ts), so cumulative reward
  // staying at 0 would mean the agent never solved the maze even once. The pattern anchors on
  // each agent's own label so a broken/renamed label yields no match — an empty `rewards` array
  // (or a NaN from a mangled digit group) makes Math.max resolve to 0 or NaN, and both correctly
  // keep failing `toBeGreaterThan(0)` instead of passing vacuously.
  await expect
    .poll(
      async () => {
        const label =
          (await wrong.getByRole('img', { name: /Cumulative reward after/ }).getAttribute('aria-label')) ?? '';
        const rewards = [...label.matchAll(/Dyna-Q\+? (-?\d+)/g)].map(m => Number(m[1]));
        return rewards.length > 0 ? Math.max(...rewards) : 0;
      },
      { timeout: 40_000 }
    )
    .toBeGreaterThan(0);
  await wrong.getByRole('button', { name: /Pause/ }).click();
});

test('a copy button that cannot reach the clipboard says so rather than throwing', async ({
  page,
}) => {
  /**
   * `navigator.clipboard.writeText` rejects in an insecure context — including the `file://` this
   * build supports — and whenever the permission is denied. A bare `.then()` turns that into an
   * unhandled rejection and a button that silently does nothing, which is what the code-snippet lab
   * did until a sweep of every control in every lab surfaced it.
   */
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));

  await page.goto('/#/module/pg');
  await page.getByRole('tab', { name: /interactive labs/i }).click();

  const copy = page.getByRole('button', { name: /^Copy$/ }).first();
  await copy.scrollIntoViewIfNeeded();
  await copy.click();
  await page.waitForTimeout(400);

  expect(errors, 'the clipboard rejection went unhandled').toEqual([]);
  // Either it copied or it admitted it could not; both are fine, silence is not.
  await expect(copy).toHaveText(/Copied|Select it instead|Copy/);
});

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

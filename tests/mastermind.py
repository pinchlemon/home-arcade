"""Mastermind: plays each mode through to the end with random guesses and checks the rules hold.
Classic and Two-Trait: every row's pins match the code. Liar's Board: exactly the lying row is wrong.
Shifting Code: the final code agrees with every row's pins. Pictures in tests/out/mastermind/.

    python3 tests/mastermind.py
"""
import sys
from playwright.sync_api import sync_playwright
import kit

OUT = kit.OUT / 'mastermind'

PLAY = """(rule) => {
  opts.mode = rule; opts.holes = 4; opts.rows = 10; opts.repeat = true; newGame();
  const al = alphabet();
  while (!g.over) {
    for (let s = 0; s < M.holes; s++) row().guess[s] = al[Math.floor(Math.random() * al.length)];
    check();
  }
  const bad = [];
  g.rows.forEach((r, i) => {
    if (!r.fb) return;
    const t = scoreFor(r.guess, g.code), same = t.e === r.fb.e && t.n === r.fb.n && (t.p || 0) === (r.fb.p || 0);
    if (!same) bad.push(i);
  });
  return { rule, won: g.won, rows: g.rows.filter(r => r.fb).length, bad, liar: g.liar, lie: g.rows.findIndex(r => r.lie) };
}"""


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    fails = 0
    with kit.serve() as url, sync_playwright() as p:
        br = kit.launch(p)
        pg = kit.open_page(br, url + 'mastermind/', pad=None)
        pg.wait_for_timeout(800)
        for rule in ['classic', 'trait', 'liar', 'shift']:
            for _ in range(15):
                r = pg.evaluate(PLAY, rule)
                ok = (not r['bad']) if rule != 'liar' else (r['bad'] == ([r['lie']] if r['lie'] >= 0 else []))
                if not ok:
                    fails += 1; print('FAIL', r)
            pg.wait_for_timeout(1500)
            pg.screenshot(path=str(OUT / f'{rule}.png'))
            print('ok  ', rule)
        if pg.errors:
            fails += 1; print('errors', pg.errors)
    sys.exit(1 if fails else 0)


if __name__ == '__main__':
    main()

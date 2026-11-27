# Working on Utsav Rent

These rules follow section 12.4 of the spec. The commit history and pull requests are part of the CS1237 assessment.

## Git rules

1. **Never push straight to `main`.** All work goes through a feature branch and a pull request.
2. **One branch per feature,** named after what it does:

   | Prefix | Use for | Example |
   |---|---|---|
   | `feat/` | New features | `feat/booking-checkout` |
   | `fix/` | Bug fixes | `fix/cart-money-in-paise` |
   | `chore/` | Tooling, CI, dependencies | `chore/pr-workflow` |
   | `docs/` | README, slides, diagrams | `docs/er-diagram` |

3. **Every pull request is reviewed and approved by another team member** before it is merged.
4. **CI must be green** before merging: the `Server lint, tests and coverage` and `Client build` checks.
5. **Commit from your own GitHub account.** Each member commits in both `client/` and `server/` for their own modules.
6. **`.env` files are never committed.** Only `.env.example` files are. A key that is ever pushed gets rotated straight away.

## Day-to-day flow

```bash
git checkout main
git pull origin main
git checkout -b feat/my-feature

# make changes, then check them
cd server && npm run lint && npm run format:check && npm test
cd ../client && npm run build

git add <files>
git commit -m "Add the thing in plain words"
git push -u origin feat/my-feature
```

Then open a pull request on GitHub from `feat/my-feature` into `main`, fill in the template, and request a review from your teammate. Once it is approved and CI is green, merge it with **Squash and merge** or **Merge commit**, and delete the branch.

To bring in your teammate's merged work:

```bash
git checkout main
git pull origin main
git checkout feat/my-feature
git merge main
```

## Reviewing a pull request

- Pull the branch and run it: `git fetch origin && git checkout <branch>`.
- Check that the change does what the description says and that the CI checks pass.
- Leave comments on anything unclear, then **Approve** or **Request changes**.

## Commit messages

- Start with a verb in the present tense: "Add", "Fix", "Move", "Remove".
- Keep the first line under about 70 characters; add a blank line and a short paragraph if the change needs explaining.

## Protecting `main` (repository owner, one time)

On GitHub: **Settings → Branches → Add branch ruleset** (or **Add rule**) for `main`:

- Require a pull request before merging, with **1 approval**.
- Dismiss stale approvals when new commits are pushed.
- Require status checks to pass: `Server lint, tests and coverage` and `Client build`.
- Require branches to be up to date before merging.
- Block force pushes.

# Prove it, then fix it

For each Must-fix finding about behaviour that survived the check against the code. Naming, design and other findings that no test can show are skipped. The session that started the review does this, never the reviewers.

1. Make a throwaway copy in the session's temporary directory: a local clone at the reviewed commit, plus the uncommitted changes and new files under review. Never edit, stage, stash or switch anything in the user's working tree.
2. Give the copy its own dependencies: copy or install them. A linked dependency folder can load the code from the user's working tree instead.
3. Write the smallest test that fails because of the bug, and run only that test. Check that it fails for the reason in the finding.
4. Apply the suggested fix, then run that test and the nearest existing tests.
5. Mark the finding:
   - **Proven, fix tested:** failed before the fix, passes after it, and the nearest tests pass.
   - **Proven, fix not tested:** the test fails as described, but no fix has passed yet.
   - **Not proven:** the tests could not run here. Say why in one line. The finding stays.
   - The test passes without the fix: the finding is probably wrong. Read the code again, then drop or downgrade it.
6. Show the fix and the test in the report as a suggestion, then delete the copy. Apply them only when the user asks.

Mark it "Not proven" instead of running when the test needs secrets, a shared or production service, or a container that mounts the user's working tree. Ask before running code from an author the user has not said they trust, such as an outside contributor's PR.

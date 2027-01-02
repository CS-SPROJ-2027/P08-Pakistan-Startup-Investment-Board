# Sprint-1 security evidence (screenshots)

Taken on the official repository (CS-SPROJ-2027/P08-Pakistan-Startup-Investment-Board) and its SonarQube projects. Listed in the order they make sense in the video and report.

| # | File | What it shows |
|---|---|---|
| 1 | 01_sonarqube-local_before_… | Local SonarQube (Community Build) before the fixes: 1 security, 50 reliability, 77 maintainability issues |
| 2 | 02_sonarqube-local_after_0-issues | Local SonarQube after the fixes: 0 / 0 / 0 |
| 3 | 03_sonarqube-cloud_first-analysis_… | SonarQube Cloud (run by GitHub Actions) first analysis: 11 security, 35 reliability, 1 maintainability |
| 4 | 04_sonarqube-cloud_after-fixes_… | After the fixes: 0 / 0 / 0, gate failed only because there was no test coverage yet |
| 5 | 05_sonarqube-cloud_after-tests_… | After adding the automated tests: 70.8% coverage, gate passed (5 reliability issues still open) |
| 6 | 06_sonarqube-cloud_final_… | Final: 0 / 0 / 0, 100% hotspots reviewed, 74.1% coverage, gate passed |
| 7 | 07_github-actions_codeql-run-success | CodeQL workflow run succeeded |
| 8 | 08_github-actions_codeql-log_… | CodeQL scanned 78 of 78 TypeScript files |
| 9 | 09_github_code-scanning_0-alerts… | Code scanning: 0 alerts, all tools working |
| 10 | 10_github_dependabot_0-open-30-closed | Dependabot: 0 open alerts, 30 closed |
| 11 | 11_github_secret-scanning_no-secrets-found | Secret scanning: no secrets found |
| 12 | 12_github-settings_dependency-graph… | Settings: dependency graph, Dependabot alerts and security updates on |
| 13 | 13_github-settings_secret-protection… | Settings: secret protection and push protection on; Copilot Autofix off (no AI access) |

Still to add (take them on the official repository):

- 14 – GitHub → Actions → **Build** → latest green run (summary page).
- 15 – The same run → **Server tests** step, bottom lines: `Tests 125 passed (125)`.
- 16 – The same run → **Client tests** step, bottom lines: `Tests 76 passed (76)`.
- 17 – SonarQube Cloud → **Issues** tab showing no open issues.

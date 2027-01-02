# Testing

The Sprint-1 test cases are automated and live next to the code:

- `Development/Sprint-1/server/tests` – 125 API tests: the 115 test cases of the Sprint-1 test report (same IDs, e.g. TC-007-03) and 9 security tests (SEC-01 to SEC-09).
- `Development/Sprint-1/client/tests` – 76 page tests (each page is opened with a fake API and its buttons are clicked).

How to run them: see "Tests" in `Development/Sprint-1/README.md`.

They also run automatically on every push in the **Build** workflow (GitHub → Actions), which sends the coverage report to SonarQube Cloud.

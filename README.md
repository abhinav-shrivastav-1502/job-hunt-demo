# Job hunt dashboard: public demo

A demo of a private job-hunt dashboard. Every job, company and person in it is made up.

**Try it:** open the live page, then click around. Your clicks are saved in your own browser only, so a refresh keeps them. Click **Start over** to reset.

## What you can try

- **Today:** a scored job card with fit, concerns and what the company does. Apply or Skip, with Undo.
- **Action required:** answer a new form question, or "sign in" on a practice page and click "I've done this, continue".
- **Add a job:** paste one of the sample posts. A LinkedIn link on its own is refused, and a job that's already listed is caught as a duplicate.
- **LinkedIn and Email:** after a job is applied, find sample people, look them up, then copy notes, edit and "send" emails, or archive them. One sample address bounces on purpose, which pauses the other emails for that company.
- **Tracker:** every job, with notes, emails and the next follow-up date.

## How it works

This is a static site: `index.html`, `engine.js`, `data.js` and `practice.html`. There is no server and no network code. `engine.js` stands in for the real tool's server and only changes sample data in your browser's local storage. Nothing is applied, sent or looked up anywhere.

To run it locally, open `index.html` in a browser, or run `python -m http.server` in this folder and open http://localhost:8000.

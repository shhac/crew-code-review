# Unreleased

New since v0.62.0.

**If you reach the dashboard through a proxy of your own**, set its address, or
the dashboard now refuses the request:

    crew-code-review config set dashboard.public_url https://reviews.example.com

Then restart the daemon. Nothing changes for `localhost`, IP addresses, this
machine's own name or Tailscale.

- The dashboard refuses requests for public names it does not know as its own.
  A website could otherwise point its own name at your machine (DNS rebinding)
  and then read the queue and logs, queue PRs, or steer reviews as you.
- A review that outlasts its claim on a PR (two hours by default) no longer
  interferes with the worker that has since taken the PR over. It used to
  remove the PR from the queue or free it for a third review; now it records
  its own outcome and leaves the rest alone.
- `config set dashboard.public_url` works; it could only be set by editing the
  file.
- In Chrome and Safari on a Mac, scrolling past the end of a page no longer
  slides it out from under the seasonal theme. The page stops at its end
  instead of bouncing while a theme is on; swiping back still works.

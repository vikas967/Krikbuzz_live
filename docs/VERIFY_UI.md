# Browser smoke checklist

Build and run the website, then use Chrome or Edge incognito; test at 390×844 and desktop.

- [ ] Score appears; "Live" connection indicator and recent deliveries update every 2 seconds.
- [ ] Wide / no-ball does not increase legal-ball count; use admin test requests if needed.
- [ ] Signup as a fan, sign out, log in; reload retains the session.
- [ ] Pick the next over, submit and see confirmation; repeat and see the duplicate rejection. Check points after six legal deliveries.
- [ ] In two tabs, sign in and send a chat message; see it arrive in both. Test 5/10-second rate limit and local moderation.
- [ ] Ask current score and top scorer; unknown attendance question is refused.
- [ ] Toggle browser network offline, wait several deliveries, reconnect; verify sequence increments and missed deliveries appear in order.
- [ ] On mobile, no page-wide horizontal scroll (tabs can scroll), controls not clipped, text readable.
- [ ] Keyboard tab order, focus visibility, field labels, and screen-reader announcements. Improve dialog focus trapping and Escape handling if needed.
- [ ] Incognito production URL works without local server after deployment.

Browser automation could not run in the creation environment because the available Chromium executable was missing. This checklist is not a passed test report.

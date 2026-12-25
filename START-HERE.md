# DemoVeil 2.1 beta  |  Setup

DemoVeil shows a client your website without giving them the website. The client enters a one-time code and clicks through watermarked pictures of your pages. The pictures come from your server. In this mode, your HTML, CSS, JavaScript and original images are never sent, so cloning plugins, dev tools and "save page" have nothing to copy.

It works with any website and needs only ordinary PHP hosting.

**It cannot stop someone from looking.** A person or an AI tool can still take screenshots and rebuild a similar design from them. DemoVeil makes that slower, shows you robotic browsing, and puts the reviewer's name on every picture.

**Before anything else, take down the public copy of the demo.** If the site is still open at a normal web address, anyone can copy it there and DemoVeil cannot help. Remove old zips and cached copies too.

**DemoVeil's code can be public. Your keys and pictures cannot.** Every installation makes its own keys. Never commit `new-keys`, `owner.sha256`, `pair.key`, `stream-url.txt`, a database, or a client's website or pictures to GitHub. The included `.gitignore` leaves them out.

This is a beta. It was tested on local computers and has run on only one shared hosting account.

## Values you need

Fill in this list first. `ACCOUNT` is your hosting username.

| # | Value | Example | Where it goes |
| --- | --- | --- | --- |
| 1 | Login address | `https://demo.yourdomain.com` | Create it as a subdomain. A folder such as `https://yourdomain.com/review/` also works, but is less separate. See the note under step 3. This is the link you give clients. |
| 2 | Private folder path | `/home/ACCOUNT/demoveil/guard-private` | The `$private` line in the public `index.php`, only if you use a different layout from step 3. |
| 3 | Owner key | Made in step 2 | Your password manager. Its hash, `owner.sha256`, goes in `guard-private/`. |
| 4 | PHP version | 8.2 or newer | Your hosting panel, for the login subdomain. |

## 1. Check your hosting

For clickable pictures, your hosting needs:

- PHP 8.2 or newer with the PDO SQLite and GD extensions, and WebP support in GD.
- A subdomain with HTTPS, or a folder of a website that has HTTPS.
- A folder outside `public_html` that PHP can write to.
- Apache or LiteSpeed with `.htaccess` rewriting.

You can see most of this in your hosting panel. If you are unsure, send HOSTING-CHECK.txt to your hosting support.

## 2. Make your keys

The package contains no keys, and every installation must have its own. You make them, on your own computer.

1. Extract the zip on your computer. Install Python 3 if you don't have it.
2. Open a terminal in the `demoveil-2.1/maintenance` folder and run `python keygen.py`. On a Mac, use `python3 keygen.py`.
3. A new folder, `new-keys`, appears. Save the text in `OWNER-KEY-2.txt` in your password manager. You sign in with it.

Never upload `OWNER-KEY-2.txt`, and never send any file from `new-keys` to a client.

## 3. Set up the login site

These steps use cPanel names. Other panels have the same settings under similar names.

1. In File Manager, create a folder called `demoveil` in your home folder, beside `public_html` and not inside it.
2. Upload `upload/01-login-private.zip` into `demoveil` and extract it. You now have `demoveil/guard-private`.
3. Create a folder `demoveil/public`. Upload `upload/02-login-public.zip` into it and extract it. It holds only `index.php` and `.htaccess`. To see `.htaccess`, open Settings in File Manager and select Show Hidden Files.
4. Create the login subdomain (value 1) and set its document root to `demoveil/public`. If your host only allows folders inside `public_html`, put the two public files there and set the `$private` line in `index.php` to value 2. Keep `guard-private` outside `public_html`.
5. Upload `owner.sha256` from `new-keys/login-host` into `guard-private`.
6. Set the subdomain to PHP 8.2 or newer. Turn on the PDO SQLite and GD extensions.
7. Turn on HTTPS and force it. Turn off page caching and any CDN for this subdomain.
8. Set `guard-private` to permission 700 and the files inside it to 600. If the login page then stops working, ask support which permissions PHP needs. Never use 777.
9. Delete the uploaded zip files from the server.
10. Edit `guard-private/timezone.txt` to your time zone, such as `Europe/Paris`. Times show in UTC otherwise.
11. Open your login address with `/manage/` on the end, such as `https://demo.yourdomain.com/manage/`. Sign in with your owner key.

**No subdomain?** You can use a folder of an existing website instead. Put the two files from `02-login-public.zip` in a folder such as `public_html/review`, set the `$private` line in its `index.php` to value 2, and skip step 4. Your address is then `https://yourdomain.com/review/`, and the dashboard is at `https://yourdomain.com/review/manage/`. Turn off caching for that folder. A subdomain is safer, because other pages on the same address, such as a WordPress site, share its browser permissions. If that website is hacked, it could act in your dashboard. The interactive stream has not been tested in a folder.

## 4. Make pictures of your website

You do this on your own computer, once for each website and again after each change. You need Google Chrome and Node.js 22 or newer.

1. Open a terminal in the `demoveil-2.1/stream` folder and run `npm install --omit=dev`. You do this only once.
2. Go up to the `demoveil-2.1` folder and run one of these:

```
node maintenance/capture.cjs --site "PATH/TO/THE/WEBSITE/FOLDER" --id client-two --name "Client Two" --out pictures
node maintenance/capture.cjs --site http://localhost:8080/ --id client-two --name "Client Two" --out pictures
```

The first takes a folder with an `index.html`. The second takes an address, so it also works for WordPress and other sites that need a server. Use a private or local address, not a public one.

The tool follows the links from the first page and photographs each page for desktop and phone. Sections that animate while you scroll become a series of pictures. A page with heavy 3D can take a few minutes. At the end it lists files it could not find.

3. Look through the pictures in `pictures/client-two`.
4. Zip the `client-two` folder, upload it into `guard-private/proofs` (create that folder if needed) and extract it there. You should have `guard-private/proofs/client-two/site.json`. Delete the zip.
5. The website now appears in the dashboard under **Website**.

| Option | Use |
| --- | --- |
| `--max 60` | Photograph more than 30 pages. |
| `--online` | Let a website folder load fonts and files from the internet. |

A `demo.json` file in the website folder is optional. It can hold `"ready"`, the name of a global that the first page sets when its 3D scene is ready, and `"mocks"`, fixed sample answers for server addresses. See `stream/projects/sample/demo.json`.

## Optional: show the real website on one approved device

Pictures have no animations. If the website has to look and move exactly like the original, you can send the real files to one approved device instead.

**The approved person receives the real code.** They can save the pages, scripts, styles and images with ordinary browser tools and rebuild the look. This mode limits who gets that chance, for how long, and leaves a record. It does not make the code uncopyable. Use it for someone you trust, and use pictures for everyone else.

1. Put the website in `guard-private/sites/client-two/files/`, with its `index.html` directly inside.
2. Beside `files`, create `site.json` with `{"name":"Client Two"}`.
3. In the dashboard, choose **Real website, approved device only**. It needs the PHP OpenSSL extension.

- Every page, file and server call needs a valid invitation, your approval and the approved device. Direct addresses give error 403. Without approval, nothing is sent.
- The device makes a key that cannot be exported and signs a new challenge every 10 seconds. A session copied to another device can only work in the same kind of browser and for up to 90 seconds after the last signature.
- Revoke and expiry stop every request at once. An open page closes at its next check, normally within 10 seconds.
- The review pauses when a script in the page collects files, when another device tries the invitation, or when pages are opened too fast (`site` in `limits.json`: 8 pages in 20 seconds, 15 in a minute or 60 in 10 minutes).
- Each page also gets a layer over the whole screen, too faint to see, that differs for each invitation. It lets the dashboard trace a screenshot. It does not catch clicks.
- Files work with relative addresses. In a folder, addresses that start with `/` are corrected in HTML and CSS, but not inside scripts.
- `site.json` can also hold `"allow"`, a list of outside addresses such as `["https://fonts.googleapis.com"]`, and `"fetch"`, a list of file paths that the website's own scripts load, such as `["assets/models/"]`.
- Code that must stay secret has to run on the server. An optional `hooks.php` beside `files` returns `['api'=>['api/plan.php'=>function(array $visitor){...}]]`. A `'file'` function there can change HTML, CSS and scripts for each invitation, using `$visitor['mark']`. The invitation log shows each `mark`.

## 5. Try it before inviting your client

1. In the dashboard, enter your name, choose the website and create a 30-minute code.
2. Open the login address in another browser and enter the code. The page says it is waiting for approval.
3. Click **Approve** in the dashboard. The pictures open by themselves.
4. Click through the pages on a computer and on a phone. Check that your name is on every picture.
5. Click **Revoke** and check that the pictures stop loading.
6. For the client, create a new code. Send the address and the code separately, and approve only after you have checked who entered it.

## Limits on robotic browsing

A review pauses when browsing looks robotic. The dashboard shows an alert, and the reviewer sees a paused page until you click **Approve** again. Clickable pictures need only PHP for this.

| Signal | Clickable pictures | Interactive stream | Can an informed agent avoid it? |
| --- | --- | --- | --- |
| Pages opened too fast | Counted by PHP | Counted by the renderer | Only by slowing down |
| Too many page images | Counted by PHP | Not used | Only by slowing down, up to the total you allow per approval |
| Images requested without opening the page | Checked by PHP | Not possible | Yes, by opening the page first |
| Clicks that jump without mouse movement | Reported by the browser | Checked by the renderer, using movement reported by the browser | Yes |
| Browser says it is an automation tool | User agent and browser report | User agent and browser report | Yes |

- **Change the limits:** edit private `guard-private/limits.json`. Each rule is `[count, seconds]`, and reaching the count within that time pauses the review. The defaults are 5 pages in 20 seconds, 7 in a minute or 30 in 10 minutes, and 90 images in a minute or 400 in a day. Counting restarts after each approval. The defaults are public, so choose your own. For a small site, a lower daily image total has the most effect. Every page is split into several images, and a reviewer may also open the phone layout, so leave room for a normal review.
- **Email alerts:** put one address in private `guard-private/alert-email.txt`. The host must support PHP mail. The dashboard says if a message was refused, but cannot confirm delivery.
- **Mistakes:** some remote desktops and accessibility tools move the pointer in jumps, which can pause a real reviewer. Approve them again.
- **What this cannot stop:** anyone who can see the pages can still rebuild the look. A patient agent that browses at a person's pace will not be noticed, and a small demo can be captured before a limit is reached. Approve only people you have checked, keep invitations short and show only the pages the reviewer needs.

## Tracing a leaked image

For a screenshot of the **real website** mode, open **Trace a leaked picture**, choose **Screenshot of a real website demo** if you are asked, and choose the file. No website, page or original is needed. In tests in Chromium it still named the right person after JPEG at quality 35, shrinking to 40%, a crop of 400 by 300 pixels and a turn of 1 degree. It cannot read a photo taken of a screen, a redrawn picture, or a page whose layer was removed. A menu or dialog that fills the screen can hide the mark.

The rest of this section is about clickable pictures. Every picture carries two marks: the reviewer's name and ID, printed across it, and a hidden pattern of slightly lighter and darker cells.

1. Read the name or the 10-character ID. Any one mark is enough. In the dashboard, open **Invitation log** and search for it. Ended, revoked and expired invitations stay there.
2. If the name was painted over or cropped out, open **Trace a leaked picture** in the dashboard. Choose the picture and the website, and the page if you know it. It names the invitation, or says that it cannot tell. It takes a few seconds for one page, and longer for every page.
3. If it finds nothing, choose the page yourself, crop away anything that is not the demo, crop to a part with no paint on it, or use a sharper copy.
4. Give each person their own invitation. A result shows whose invitation the picture came from, not who passed it on.

The log and the key for both marks live in `demo-v2.sqlite` in the private folder. Back it up, keep it when updating, and never publish it. Without it, no picture can be traced. Also keep the picture folder that you used for a demo. The hidden mark is read by comparing with those exact pictures, so taking new ones means old leaks can no longer be traced this way. Invitations deleted by version 2.0 cannot be recovered.

In tests on the sample site, the hidden mark still named the right reviewer after the printed names were erased perfectly, and after JPEG at quality 40, shrinking to a fifth, a blur of 4 pixels, changed colours, and a crop of 600 by 500 pixels. When two reviewers' pictures were averaged together, it named both. Unmarked pictures named nobody.

What the marks do not stop, including for someone who has read this source code:

- Rebuilding the design from what they see, or having an AI tool redraw the whole picture. Nothing from the original picture is left to trace.
- Heavy damage: large blocks of paint, strong added noise, or turning the picture by more than about a degree. These defeat the reader but also show on the picture.
- Small pieces. Crops under about 300 by 200 pixels, or of a plain area with no text or images, often cannot be placed.
- Photos of a screen taken at an angle.
- Flattening plain backgrounds to a single colour removes the hidden mark there. It stays in photos and detailed areas.
- The interactive stream has the printed names only, not the hidden mark.
- In the interactive stream, comparing frames where content moves separately from the page, such as animations and carousels.


## Good to know

- The timer starts when you create a code, not when the client signs in or when you approve. The first browser to use a code claims it.
- Revoking or expiry stops new pictures at once. Pictures already on the reviewer's screen or saved by them stay with them.
- The login database keeps a permanent log of every invitation: name, ID, type, project, and when it was created, used, last seen and ended. It also stores this installation's random watermark key, expiration times, session and code hashes, activity timestamps, an approval flag, and temporary hashed IP counters. The renderer receives the reviewer name, ID and user input. The name is printed on every image, so tell reviewers. Use fictitious data in the demo. Hosting logs and any third-party analytics configured by the host require separate review. It also records page and picture request times until the invitation ends, and alerts for 30 days.
- To replace keys, follow MAINTENANCE.md.

## Optional: interactive stream

The stream lets the client use the working site through a remote browser instead of still pictures. It needs a second host that runs Node.js 22 and Chromium with its sandbox on. Most shared plans are unlikely to allow that. Leave `stream-url.txt` out and the dashboard hides this option.

You need four more values:

| # | Value | Example | Where it goes |
| --- | --- | --- | --- |
| 5 | Streaming address | `https://stream.yourdomain.com` | Create it as a subdomain. Put it in `guard-private/stream-url.txt`. |
| 6 | Pairing key | Made in step 2 | `pair.key` in `guard-private/` and the same file in `dg2-stream/`. |
| 7 | Node.js version | 22 or 24 | Your hosting panel, for the streaming app. |
| 8 | Chromium path | Given by the host | Environment variable `CHROME_BIN` on the streaming app. Leave it out if you install Chromium in step 5. |

For the stream, the host normally sets `PORT`. Two more variables are optional: `GUARD_REDUCE_MOTION=1` uses the site's reduced-motion mode, and `GUARD_FULL_3D=1` turns off the lighter 3D settings.

1. On the streaming host, extract `upload/03-stream-private.zip` into a private folder outside every website folder. You now have `dg2-stream`.
2. Upload `pair.key` from `new-keys/stream-host` into `dg2-stream`, beside `app.js`. Upload `pair.key` from `new-keys/login-host` into `guard-private` on the login site.
3. Create an empty folder `dg2-stream/public`. Create the streaming subdomain (value 5) and use this empty folder as its document root.
4. In the panel's Node.js section, create an app. Set the application root to `dg2-stream`, the startup file to `app.js`, the address to the root of the streaming subdomain and the Node.js version to 22 or 24. Run one process only.
5. Install the dependencies with the panel's install button, or run `npm install --omit=dev` in `dg2-stream`.
6. Set `CHROME_BIN` to value 8. If the host allows you to install Chromium yourself, run `npx playwright-core install --only-shell chromium` instead. Never turn off the Chromium sandbox to get past an error.
7. Turn on HTTPS and force it. Turn off caching, page optimisation and request body logging. The host must allow POST requests to `/control` and `/frame` and keep the `Origin` and CORS headers.
8. If you have a terminal, run `npm run check`. It should show `ok: true`.
9. Start the app. In a browser, open the streaming address, then the same address with `/pair.key`, `/app.js` and `/projects/sample/index.html` on the end. Each must give error 403 or 404. If any file opens, stop the app, fix the folders and make new keys.
10. On the login site, turn on the cURL extension and set the PHP time limit to at least 45 seconds. Create `guard-private/stream-url.txt` so that it holds only value 5. Start with `https://` and add no path, port or spaces.
11. In the dashboard, click **Check host**. Interactive codes stay off until this passes.

- Add a website by putting its folder in `dg2-stream/projects/client-two/` with an `index.html`, then run **Check host** again. Outside addresses and server code do not run there. Include no secrets or source maps.
- The worker supports one interactive review at a time. The dashboard can manage multiple pending codes. The timer starts at issue, including any waiting time. A code is claimed by the first browser to redeem it. An unused forwarded code or copied session credential is a risk. Approval is on by default for both review types. Leave it on: it is the strongest protection against a forwarded code or an AI agent. One active tab lease is used per invitation.
- This is a sequence of watermarked JPEG frames over HTTPS. It is interactive, with an active target of roughly six frames per second before rendering and network delays. It has no audio or native device integrations. High latency, bandwidth limits, slow CPUs and software WebGL can make 3D motion choppy. A website can list lighter 3D settings under "lite" in its demo.json. Set GUARD_FULL_3D=1 to ignore them. GUARD_REDUCE_MOTION=1 uses the website's reduced-motion behavior.
- The remote browser is destroyed on termination or after about 35 seconds without frame requests. Backgrounding a tab may lose current page state. A different tab may need to wait about 40 seconds. Five minutes without input or reaching the invitation deadline ends normal viewing. **End** permanently closes that invitation.
- Revoke ends access at once, keeps the invitation in the log and requests immediate termination. If the termination call fails, previously signed grants remain usable for up to 16 seconds. The viewer checks authorization about every 5.5 seconds. The dashboard's connection status reflects recent grant requests, not proof of a displayed image. Suspended tabs or recordings can retain old pixels. There is no reliable way to prevent screenshots, AI reconstruction or filming.

### If something fails

| Message | What to do |
| --- | --- |
| Preview not configured | The `$private` path in `index.php` is wrong, or `guard-private` is inside the document root. |
| Setup is not finished | `owner.sha256` is missing from `guard-private`. |
| Add pair.key | The pairing key is missing. Repeat step 2 of the stream section. |
| Open this preview over HTTPS | HTTPS is off, or the host does not tell PHP about it. Ask support to set the PHP `HTTPS` variable. |
| Check the two pairing keys and server clocks | The two `pair.key` files differ, or one server's clock is wrong. |
| Cannot reach the stream hostname | The Node.js app is stopped, HTTPS is not working, or the login host blocks outgoing connections. |
| Ask the host about Chromium | The host does not allow Chromium, or its system libraries are missing. |

## Hosting references

The provider controls access to the [cPanel Application Manager](https://docs.cpanel.net/cpanel/software/application-manager/). The [Playwright installation guide](https://playwright.dev/docs/intro#system-requirements) covers operating systems and runtime support. The [browser installation guide](https://playwright.dev/docs/browsers) covers the headless shell and browser dependencies.

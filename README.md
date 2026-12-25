# DemoVeil 2.1 beta

Show a client a website without giving them the website.

The client enters a one-time code and clicks through watermarked pictures of your pages, served by your own PHP hosting. In this mode, your HTML, CSS, JavaScript and original images are never sent, so site-cloning browser plugins, dev tools and "save page" have nothing to copy.

If the client has to see every animation, a second mode sends the real website to one device that you approve. That person receives the real code and can save it, so use it only for someone you trust.

## What it does

- Turns any website, from a folder or an address, into clickable pictures for desktop and phone.
- Gives each reviewer a one-time code that expires, which you approve and can revoke.
- Prints the reviewer's name and invitation ID on every picture, and keeps a permanent invitation log.
- Adds a second, hidden mark, different for each reviewer. If someone paints over or crops out the name, the dashboard can read it from the leaked picture. Screenshots of the real website carry one too.
- Optional: shows the real website, with all its animations, on one approved device. Every file needs a valid code, your approval and that device's key. Revoking stops all requests at once.
- Pauses the review and alerts you when browsing looks robotic.
- Runs on shared hosting: PHP 8.2+, SQLite and GD. No outside service.
- Optional: an interactive stream of the working site, if you have a host that can run Chromium.

## What it cannot do

- Stop an approved person from saving the code in real website mode. Someone who edits the page can also remove its hidden mark.
- Stop screenshots, or stop a person or AI tool from rebuilding a similar design from what they see.
- Notice an automated tool that browses slowly, like a person.
- Protect a website that is also open at a public address.
- Guarantee that a leaked picture can be traced. The hidden mark survived erased names, recompression, shrinking and moderate cropping in our tests, but not heavy repainting, tiny crops, angled photos of a screen, or a redraw by an AI tool. The optional stream has no hidden mark.

## Start

Follow [START-HERE.md](START-HERE.md). Tests and key replacement are in [MAINTENANCE.md](MAINTENANCE.md).

This source code is meant to be read by anyone, including people who write cloning tools. Security rests on server checks and on keys that each installation makes for itself. Never publish `owner.sha256`, `pair.key`, `new-keys`, the database, or a client's website or pictures.

**Beta:** it has been tested on local computers and has run on only one shared hosting account. Try it with a test website before you rely on it.

## Contributions

Bug reports are welcome. Outside code contributions are not accepted for now, so please do not open pull requests.

## Licence

DemoVeil is source available under the [PolyForm Shield License 1.0.0](LICENSE.md). You may read it, change it and use it, including for paid work for your own clients. You may not use it to offer a product or service that competes with DemoVeil, free or paid. This is a summary. The licence text decides.

The optional stream bundles Playwright Core under the Apache 2.0 licence. Its licence and notices are inside `stream/vendor/playwright-core-1.62.1.tgz`.

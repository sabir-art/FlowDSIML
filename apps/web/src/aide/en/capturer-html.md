---
title: Capture in HTML
section: Demos
summary: HTML demo and Sandbox, page security
---

An HTML capture copies the structure of your software’s pages instead of a simple image. Text and data stay editable, and the page stays sharp on every screen. It is used for the **HTML demo** and **Sandbox** types.

> Only capture software you are allowed to reproduce. Some organisations forbid HTML copies of their screens: use screenshots instead.

## Capture

1. In **New demo**, choose **HTML demo** or **Sandbox**, then the **Capture with the extension** source.
2. In the extension, choose **HTML capture**, go through the pages, then check the capture before sending.

## What is removed from each page

An **HTML demo** shows a fixed copy of each page. Scripts, embedded frames, click actions and form submission addresses are removed: nothing from the captured page runs in it.

A **Sandbox** keeps the page’s scripts, so that it reacts as in your software. It is isolated: it has no access to the viewer’s TutoClick account and requests nothing from the original site. If it does not work, or if its code still contains hidden data that you did not choose to keep, the viewer sees the fixed copy of the page.

In both cases, detected personal data is replaced and blurred.

## Workspace setting

In **Settings › Security › HTML captures**, an admin can allow HTML captures everywhere, only on some domains, or turn them off. The app, the extension and the server all apply the setting. HTML demos and Sandboxes already created stay readable.

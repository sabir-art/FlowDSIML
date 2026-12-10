# EN-01 : harmonisation de l'anglais de l'app

Source : `../audit/audit-en-json-2026-12-10.md`. Décisions du chef du 10/12 :
- la Console reste en français (P3, hors lot) ;
- la règle des contractions relève de l'arbitrage UX ;
- le lot passe après les tests core et ATT-01.

**Périmètre** : `apps/web/src/locales/en.json`, uniquement des valeurs anglaises. Aucune clé n'est ajoutée ni retirée, et `fr.json` ne change pas. Hors lot : `console.*` (décision du chef) et `legal.*` (textes juridiques relus à part).

## 1. Règle (ajoutée à `microcopy.md` §2.2)

- **Contractions** dans les messages, aides, états, toasts et boutons : couldn’t, can’t, don’t, doesn’t, isn’t, aren’t, wasn’t, won’t, hasn’t, haven’t, didn’t. L'apostrophe est typographique (’).
- **Forme pleine** seulement pour insister sur l'irréversible : « This cannot be undone. », « I understand this cannot be undone. ».
- **Pas de « please »**, « sorry » ni « oops » : on dit l'action, directement.

## 2. Corrections ponctuelles

| Clé | Avant | Après |
|---|---|---|
| `editor.form.behavior` | Behavior | Behaviour |
| `profile.passwordConfirm` | Confirmation | Confirm password |
| `errors.emailNotConfirmed` | Please confirm your email address first. | Confirm your email address first. |
| `ai.mention` | AI-generated, please review | AI-generated · check before publishing |
| `ai.mentionModel` | AI-generated · {{model}}, please review | AI-generated · {{model}} · check before publishing |

## 3. Contractions (173 valeurs)

Formes pleines gardées, pour insister sur l'irréversible (5 valeurs, inchangées) :
- `myData.confirmBody` : Your profile and preferences are deleted. Your comments stay in the demos, signed “Former member”. The demos you created stay in their workspace. This cannot be undone.
- `myData.sure` : I understand this cannot be undone.
- `workspace.deleteBodyCounts` : This cannot be undone: {{demos}}, their analytics and {{leads}} will be deleted.
- `integrations.deleteBody` : Deliveries stop and the log is deleted. This cannot be undone.
- `accessKeys.revokeBody` : The tool using this key will lose access right away. This cannot be undone.

| Clé | Avant | Après |
|---|---|---|
| `dropzone.failed` | This file was not imported | This file wasn’t imported |
| `auth.passwordMismatch` | Passwords do not match. | Passwords don’t match. |
| `myData.exportBody` | A .zip file with your personal data: profile, workspaces and roles, comments, notifications, preferences and publication confirmations. Demos belong to the workspace: they are not included. | A .zip file with your personal data: profile, workspaces and roles, comments, notifications, preferences and publication confirmations. Demos belong to the workspace: they aren’t included. |
| `myData.readme` | Export of your TutoClick personal data ({{date}}).  profil.json: your account (email address, name, language, creation date). espaces-et-roles.json: the workspaces you belong to, your role and when you joined. commentaires.json: the comments you wrote in demos. notifications.json: your notifications (type, demo, date, read). preferences.json: your notification preferences and muted demos. confirmations-de-publication.json: your confirmations before public publications.  Demos belong to their workspace and are not included.  | Export of your TutoClick personal data ({{date}}).  profil.json: your account (email address, name, language, creation date). espaces-et-roles.json: the workspaces you belong to, your role and when you joined. commentaires.json: the comments you wrote in demos. notifications.json: your notifications (type, demo, date, read). preferences.json: your notification preferences and muted demos. confirmations-de-publication.json: your confirmations before public publications.  Demos belong to their workspace and aren’t included.  |
| `myData.errEmail` | The address does not match your account. | The address doesn’t match your account. |
| `myData.done` | File downloaded. It is not kept on our servers. | File downloaded. It isn’t kept on our servers. |
| `myData.exportFailed` | The file could not be prepared. Try again. | The file couldn’t be prepared. Try again. |
| `profile.photo.badType` | This file is not a JPG, PNG or WebP image. | This file isn’t a JPG, PNG or WebP image. |
| `profile.photo.failed` | The photo could not be saved. Try again. | The photo couldn’t be saved. Try again. |
| `profile.passwordMismatch` | The two passwords do not match. | The two passwords don’t match. |
| `members.emailFailed` | The email could not be sent. Copy the link and send it yourself. | The email couldn’t be sent. Copy the link and send it yourself. |
| `members.removeNoDemos` | The workspace demos are not changed. | The workspace demos aren’t changed. |
| `members.sentBody_one` | {{count}} invitation sent. If the email does not arrive, share the link yourself. | {{count}} invitation sent. If the email doesn’t arrive, share the link yourself. |
| `members.sentBody_other` | {{count}} invitations sent. If the email does not arrive, share the link yourself. | {{count}} invitations sent. If the email doesn’t arrive, share the link yourself. |
| `members.resendFailed` | The invitation could not be sent. Try again later. | The invitation couldn’t be sent. Try again later. |
| `members.inv.long.unavailable` | The email service was unavailable: the invitation was not sent. | The email service was unavailable: the invitation wasn’t sent. |
| `errors.network` | Cannot reach the server. Check your connection. | Can’t reach the server. Check your connection. |
| `errors.notConfigured` | Missing configuration: VITE_SUPABASE_ANON_KEY is not set (see README). | Missing configuration: VITE_SUPABASE_ANON_KEY isn’t set (see README). |
| `errors.confirmMismatch` | The text does not match. Nothing was deleted. | The text doesn’t match. Nothing was deleted. |
| `errors.beforeAfterIncomplete` | A Before / After step does not have both captures. | A Before / After step doesn’t have both captures. |
| `password.mismatch` | The two passwords do not match. | The two passwords don’t match. |
| `editor.previewTimeout` | The player is not responding. Check that VITE_PLAYER_URL points to the deployed player. | The player isn’t responding. Check that VITE_PLAYER_URL points to the deployed player. |
| `editor.comments.errorSend` | The message could not be sent. | The message couldn’t be sent. |
| `editor.gdpr.disabledBody` | This workspace does not allow public links: the demo cannot be published with public access. An administrator can allow them in Settings. | This workspace doesn’t allow public links: the demo can’t be published with public access. An administrator can allow them in Settings. |
| `editor.design.logoError` | The logo could not be uploaded. Try again. | The logo couldn’t be uploaded. Try again. |
| `editor.form.notPlaced` | The form is not placed before any step. | The form isn’t placed before any step. |
| `editor.captureMore.htmlDomain` | HTML unavailable: {{domain}} is not in your workspace’s allowed domains. | HTML unavailable: {{domain}} isn’t in your workspace’s allowed domains. |
| `editor.captureMore.extAbsent` | It is not installed in this browser. | It isn’t installed in this browser. |
| `editor.captureMore.errDemo` | The extension cannot edit this demo with the account signed in there. | The extension can’t edit this demo with the account signed in there. |
| `editor.captureMore.errUnavailable` | The extension is not responding. Check that it is installed and enabled. | The extension isn’t responding. Check that it is installed and enabled. |
| `editor.applyStyle.info_one` | {{count}} step with a bubble will change. The form and end screen are not affected. Bubble texts do not change. | {{count}} step with a bubble will change. The form and end screen aren’t affected. Bubble texts don’t change. |
| `editor.applyStyle.info_other` | {{count}} steps with a bubble will change. The form and end screen are not affected. Bubble texts do not change. | {{count}} steps with a bubble will change. The form and end screen aren’t affected. Bubble texts don’t change. |
| `editor.ba.pickHelp` | The capture is copied with its blurs: editing the step later does not change the Before / After. | The capture is copied with its blurs: editing the step later doesn’t change the Before / After. |
| `editor.ba.incomplete` | Step {{n}} Before / After does not have both captures. | Step {{n}} Before / After doesn’t have both captures. |
| `editor.video.vttInvalid` | This file is not a valid WebVTT caption file. | This file isn’t a valid WebVTT caption file. |
| `editor.html.canvasHelp` | Chart cannot be edited: replace the image | Chart can’t be edited: replace the image |
| `editor.sandbox.descOrphan` | {{page}} is not linked from any page | {{page}} isn’t linked from any page |
| `editor.sandbox.orphanAlert` | “{{page}}” is not linked from any page: visitors cannot reach it. | “{{page}}” isn’t linked from any page: visitors can’t reach it. |
| `editor.sandbox.deadHelp.toast` | These links lead to pages you have not captured. On click, the visitor sees “No link here” and the page’s clickable areas. | These links lead to pages you haven’t captured. On click, the visitor sees “No link here” and the page’s clickable areas. |
| `editor.sandbox.deadHelp.none` | These links lead to pages you have not captured. On click, nothing happens for the visitor. | These links lead to pages you haven’t captured. On click, nothing happens for the visitor. |
| `editor.sandbox.deadHelp.highlight` | These links lead to pages you have not captured. On click, the visitor sees the clickable areas highlighted. | These links lead to pages you haven’t captured. On click, the visitor sees the clickable areas highlighted. |
| `editor.sandbox.capUnavailable` | The TutoClick extension is not available in this browser. | The TutoClick extension isn’t available in this browser. |
| `editor.sandbox.capUnavailableSoon` | The TutoClick extension is not available in this browser. It will be available soon. | The TutoClick extension isn’t available in this browser. It will be available soon. |
| `editor.sandbox.capError` | The capture could not start. Try again. | The capture couldn’t start. Try again. |
| `editor.sandbox.guideNotInGuide` | This bubble is not in the guide. | This bubble isn’t in the guide. |
| `editor.importUnverified` | This image is not checked automatically: blur personal data before publishing. | This image isn’t checked automatically: blur personal data before publishing. |
| `editor.crop.allHelp_one` | {{count}} capture of another size will not change. | {{count}} capture of another size won’t change. |
| `editor.crop.allHelp_other` | {{count}} captures of another size will not change. | {{count}} captures of another size won’t change. |
| `editor.crop.othersUnchanged_one` | {{count}} capture of another size was not cropped. | {{count}} capture of another size wasn’t cropped. |
| `editor.crop.othersUnchanged_other` | {{count}} captures of another size were not cropped. | {{count}} captures of another size weren’t cropped. |
| `editor.rules.op_isNot` | is not | isn’t |
| `editor.dataset.noBind` | Do not link (not published) | Don’t link (not published) |
| `editor.dataset.saveError` | The dataset could not be saved. Check that it contains no personal data. | The dataset couldn’t be saved. Check that it contains no personal data. |
| `editor.dataset.err_notCsv` | “{{name}}” is not a CSV file. Choose a .csv file or generate sample data. | “{{name}}” isn’t a CSV file. Choose a .csv file or generate sample data. |
| `editor.format.scope` | Applies to captures (image steps). HTML and video steps do not change. | Applies to captures (image steps). HTML and video steps don’t change. |
| `editor.voice.uploadError` | The voice-over could not be saved. Try again. | The voice-over couldn’t be saved. Try again. |
| `editor.voice.keepsVoice` | The current voice is not touched until you choose. | The current voice isn’t touched until you choose. |
| `editor.todo.help` | You can still publish: these points do not block publication. | You can still publish: these points don’t block publication. |
| `editor.image.quota` | Storage is full: the image was not added. | Storage is full: the image wasn’t added. |
| `editor.saveFailed` | Your latest changes are not saved. Trying again every 30 seconds. | Your latest changes aren’t saved. Trying again every 30 seconds. |
| `editor.publishDiff.error` | The comparison could not be made. You can still publish. | The comparison couldn’t be made. You can still publish. |
| `distribute.modifiedNote` | Some changes are not published yet: distribution uses version {{n}}. | Some changes aren’t published yet: distribution uses version {{n}}. |
| `distribute.np.text` | The SCORM package, the intranet code and the email link use the published version. This demo has not been published yet. | The SCORM package, the intranet code and the email link use the published version. This demo hasn’t been published yet. |
| `distribute.scorm.errTitle` | The package could not be generated. | The package couldn’t be generated. |
| `distribute.scorm.errImage` | The screenshot of step {{n}} cannot be read. Replace it in the editor, then generate again. | The screenshot of step {{n}} can’t be read. Replace it in the editor, then generate again. |
| `distribute.intranet.notAllowed` | is not in the allowed websites: the demo will not show there. | isn’t in the allowed websites: the demo won’t show there. |
| `distribute.intranet.addFailed` | Could not add this website. | Couldn’t add this website. |
| `distribute.where.note` | A SCORM package is a copy: after each publication, generate it again and replace it in the LMS. Emails are not tracked here: they leave from your email app. | A SCORM package is a copy: after each publication, generate it again and replace it in the LMS. Emails aren’t tracked here: they leave from your email app. |
| `distribute.where.empty` | This demo is not shared anywhere yet. Choose a channel in the SCORM, Intranet or Email tabs. | This demo isn’t shared anywhere yet. Choose a channel in the SCORM, Intranet or Email tabs. |
| `distribute.offline.limit3` | The archive does not update itself: generate it again after republishing. | The archive doesn’t update itself: generate it again after republishing. |
| `distribute.offline.errTitle` | The archive could not be created. | The archive couldn’t be created. |
| `distribute.offline.errAsset` | A file of step {{n}} cannot be read. Republish the demo, then try again. | A file of step {{n}} can’t be read. Republish the demo, then try again. |
| `distribute.offline.errUnpublished` | The demo is not published. | The demo isn’t published. |
| `distribute.offline.noRight` | Your role does not allow distributing this demo. | Your role doesn’t allow distributing this demo. |
| `share.notPublished` | This demo is not published. Publish it from the editor to get a public link. | This demo isn’t published. Publish it from the editor to get a public link. |
| `share.allowedOriginsHint` | Applied on next publish. Checked by the player: it deters but does not replace private access. | Applied on next publish. Checked by the player: it deters but doesn’t replace private access. |
| `share.neverPublished` | “{{title}}” is not published yet | “{{title}}” isn’t published yet |
| `share.notPublishedNote` | The demo is not published: publish it to enable the public link. | The demo isn’t published: publish it to enable the public link. |
| `share.address.retry` | The address could not be created. Try again. | The address couldn’t be created. Try again. |
| `share.import.errors_one` | {{count}} row with an error will not be imported. | {{count}} row with an error won’t be imported. |
| `share.import.errors_other` | {{count}} rows with an error will not be imported. | {{count}} rows with an error won’t be imported. |
| `share.import.notCsv` | “{{name}}” is not a CSV file. Choose a .csv file or start from the template. | “{{name}}” isn’t a CSV file. Choose a .csv file or start from the template. |
| `share.training.none` | This demo is not part of any course. | This demo isn’t part of any course. |
| `share.exportHelp` | The file is not protected by the access setting. | The file isn’t protected by the access setting. |
| `share.publicPageWhy.restricted` | Restricted access: the demo cannot be on the public page | Restricted access: the demo can’t be on the public page |
| `share.invite.messageUnavailable` | A message cannot be added for now: custom email sending is not set up for this workspace. The invitation will still be sent. | A message can’t be added for now: custom email sending isn’t set up for this workspace. The invitation will still be sent. |
| `analytics.adv.seg.op_is_not` | is not | isn’t |
| `analytics.adv.seg.op_not_contains` | does not contain | doesn’t contain |
| `analytics.ret.playerNote` | The player shows “Do not measure my visits” in its information and respects this choice, like the browser's Global Privacy Control signal. When embedded on another site, the browser partitions storage: the same visitor is counted once per site. | The player shows “Don’t measure my visits” in its information and respects this choice, like the browser’s Global Privacy Control signal. When embedded on another site, the browser partitions storage: the same visitor is counted once per site. |
| `leads.deleteBody` | Right to erasure (GDPR): the data is deleted and cannot be recovered. | Right to erasure (GDPR): the data is deleted and can’t be recovered. |
| `brand.logoFormat` | This format is not accepted. Choose a PNG, JPEG, WebP or SVG file. | This format isn’t accepted. Choose a PNG, JPEG, WebP or SVG file. |
| `brand.colorsHelp` | Training centre, public pages and header logo. Does not change demo styles. | Training centre, public pages and header logo. Doesn’t change demo styles. |
| `brand.logoFromMediaHelp` | A logo chosen from the media library is copied here: changing or deleting it in the media library does not change this logo. | A logo chosen from the media library is copied here: changing or deleting it in the media library doesn’t change this logo. |
| `brand.logoFromMediaError` | This file is not suitable as a logo: PNG, JPEG, WebP or SVG, 2 MB at most. | This file isn’t suitable as a logo: PNG, JPEG, WebP or SVG, 2 MB at most. |
| `vars.deleteUnused` | It is not used in any demo. | It isn’t used in any demo. |
| `access.inv.invalid` | “{{email}}” is not a valid email address. | “{{email}}” isn’t a valid email address. |
| `access.inv.failedCount_one` | {{count}} could not be sent. | {{count}} couldn’t be sent. |
| `access.inv.failedCount_other` | {{count}} could not be sent. | {{count}} couldn’t be sent. |
| `access.dom.public` | Public email providers (gmail.com, outlook.com…) are not accepted. | Public email providers (gmail.com, outlook.com…) aren’t accepted. |
| `access.dom.help` | Any address from these domains gets a link to confirm it. Public email providers are not accepted. | Any address from these domains gets a link to confirm it. Public email providers aren’t accepted. |
| `tags.deleteBody_one` | It will be removed from {{count}} demo. The demos are not deleted. | It will be removed from {{count}} demo. The demos aren’t deleted. |
| `tags.deleteBody_other` | It will be removed from {{count}} demos. The demos are not deleted. | It will be removed from {{count}} demos. The demos aren’t deleted. |
| `learners.loadError` | Could not load learner tracking | Couldn’t load learner tracking |
| `learners.remind.body` | Hello,  You have not finished your course yet. You can resume where you left off from your personal link.  Have a nice day | Hello,  You haven’t finished your course yet. You can resume where you left off from your personal link.  Have a nice day |
| `learners.fo.moduleOpen` | See learners who have not validated module {{title}} | See learners who haven’t validated module {{title}} |
| `learners.fo.clickHint` | Click a module to list learners who have not validated it. | Click a module to list learners who haven’t validated it. |
| `learners.paths.confirmDeleteBody` | Demos are not deleted. Learners keep their history, but the course no longer appears in tracking. | Demos aren’t deleted. Learners keep their history, but the course no longer appears in tracking. |
| `learners.paths.domainInvalid` | “{{domain}}” is not a valid domain (example: mission-locale.example). | “{{domain}}” isn’t a valid domain (example: mission-locale.example). |
| `learners.paths.domainPublic` | Public mail providers such as {{domain}} are not accepted as a domain. | Public mail providers such as {{domain}} aren’t accepted as a domain. |
| `learners.paths.publicHelp` | Public mail providers are not accepted as a domain. A learner with no known domain stays “No structure” until attached from their profile. | Public mail providers aren’t accepted as a domain. A learner with no known domain stays “No structure” until attached from their profile. |
| `center.logoSvg` | This SVG file cannot be read. | This SVG file can’t be read. |
| `center.visibleHelp` | A hidden course does not appear on the page but stays reachable through personal links. Draft demos are never shown. | A hidden course doesn’t appear on the page but stays reachable through personal links. Draft demos are never shown. |
| `center.accessHelp` | Page access does not replace demo access: a protected module keeps its own password. | Page access doesn’t replace demo access: a protected module keeps its own password. |
| `center.logoFromMediaError` | This file is not suitable as the centre logo: PNG, SVG or WebP, 512 KB at most. | This file isn’t suitable as the centre logo: PNG, SVG or WebP, 512 KB at most. |
| `export.notKept` | The download also starts on its own. The file is not kept: export again to get it back. | The download also starts on its own. The file isn’t kept: export again to get it back. |
| `export.errImage` | The screenshot of step {{n}} could not be loaded. Check your connection and try again, or export without screenshots. | The screenshot of step {{n}} couldn’t be loaded. Check your connection and try again, or export without screenshots. |
| `export.errImageGif` | The screenshot of step {{n}} could not be loaded. Check your connection and try again. | The screenshot of step {{n}} couldn’t be loaded. Check your connection and try again. |
| `export.errGeneric` | The file could not be created in the browser. Try again; if it persists, reduce the number of steps or the size. | The file couldn’t be created in the browser. Try again; if it persists, reduce the number of steps or the size. |
| `export.errLoad` | The published demo could not be loaded. Check your connection and try again. | The published demo couldn’t be loaded. Check your connection and try again. |
| `export.mp4Unsupported` | Your browser cannot create a video. Use a recent version of Chrome, Edge or Firefox. | Your browser can’t create a video. Use a recent version of Chrome, Edge or Firefox. |
| `export.subtitlesHelp` | A video without sound or subtitles is not accessible: keep the .vtt file or burn the subtitles in. | A video without sound or subtitles isn’t accessible: keep the .vtt file or burn the subtitles in. |
| `help.fb.privacy` | Optional. Do not include any personal data: no name, email, number or information about a service user. Your answer is read by the TutoClick team to improve help, without your name. | Optional. Don’t include any personal data: no name, email, number or information about a service user. Your answer is read by the TutoClick team to improve help, without your name. |
| `help.fb.error` | Your comment could not be sent. | Your comment couldn’t be sent. |
| `present.remoteError` | The remote could not start. Try again. | The remote couldn’t start. Try again. |
| `present.measured` | Measured during the presentation. A presentation is not counted as a demo view. | Measured during the presentation. A presentation isn’t counted as a demo view. |
| `integrations.noAccess` | You do not have access to this page | You don’t have access to this page |
| `integrations.notFound` | This webhook does not exist or was deleted | This webhook doesn’t exist or was deleted |
| `integrations.slack.connectKo` | Slack did not accept the test message. Check the address. | Slack didn’t accept the test message. Check the address. |
| `integrations.advice_notFound` | The address does not respond. Check that it is correct and reachable from the Internet, then retry. | The address doesn’t respond. Check that it is correct and reachable from the Internet, then retry. |
| `integrations.pausedAdvice` | Later events were not sent. Fix the address or your tool, then re-enable: you can replay failed deliveries. | Later events weren’t sent. Fix the address or your tool, then re-enable: you can replay failed deliveries. |
| `glossary.importBadType` | “{{name}}” is not a CSV file. Choose a .csv file or start from the template. | “{{name}}” isn’t a CSV file. Choose a .csv file or start from the template. |
| `media.wrongKind.font` | This file is not a font: choose a WOFF2 file. | This file isn’t a font: choose a WOFF2 file. |
| `rules.conflictsTitle_one` | {{count}} link does not follow these rules | {{count}} link doesn’t follow these rules |
| `rules.conflictsTitle_other` | {{count}} links do not follow these rules | {{count}} links don’t follow these rules |
| `rules.lockedWarn` | These demos will not be accessible until a password is set. | These demos won’t be accessible until a password is set. |
| `snippets.limit_confluence` | The macro height does not adjust automatically. On Confluence Data Center, an administrator must enable the Iframe or HTML macro. Pop-up mode is not available. | The macro height doesn’t adjust automatically. On Confluence Data Center, an administrator must enable the Iframe or HTML macro. Pop-up mode isn’t available. |
| `ai.settings.notice` | When AI Assist is on, the texts needed for each request (titles, bubbles, outline) are sent to TutoClick’s AI provider (Anthropic) to produce a proposal. Blurred areas, images, internal comments and learner data are never sent. Requests are not used to train models. Nothing is applied without your approval. | When AI Assist is on, the texts needed for each request (titles, bubbles, outline) are sent to TutoClick’s AI provider (Anthropic) to produce a proposal. Blurred areas, images, internal comments and learner data are never sent. Requests aren’t used to train models. Nothing is applied without your approval. |
| `ai.settings.loadError` | The setting could not be loaded. Reload the page. | The setting couldn’t be loaded. Reload the page. |
| `ai.settings.saveError` | The setting could not be saved. Try again. | The setting couldn’t be saved. Try again. |
| `ai.error` | The proposal could not be generated. Try again. | The proposal couldn’t be generated. Try again. |
| `ai.translate.copyHelp` | A translated copy is created as a draft. The original demo does not change. | A translated copy is created as a draft. The original demo doesn’t change. |
| `ai.translate.createError` | The copy could not be created. Try again. | The copy couldn’t be created. Try again. |
| `ai.translate.glossaryWarn_one` | 1 row does not keep a glossary term. | 1 row doesn’t keep a glossary term. |
| `ai.translate.glossaryWarn_other` | {{count}} rows do not keep a glossary term. | {{count}} rows don’t keep a glossary term. |
| `ai.suggest.limited` | Analysis limited to the first {{max}} texts out of {{total}}: the following texts, from step {{n}} on, are not analysed. | Analysis limited to the first {{max}} texts out of {{total}}: the following texts, from step {{n}} on, aren’t analysed. |
| `ai.generate.createError` | The demo could not be created. Try again. | The demo couldn’t be created. Try again. |
| `ai.audio.providerPlan` | The voice service account plan does not allow this request. Try another voice or tell an administrator. | The voice service account plan doesn’t allow this request. Try another voice or tell an administrator. |
| `ai.audio.providerVoice` | This voice is not available on the voice service. Pick another one or tell an administrator. | This voice isn’t available on the voice service. Pick another one or tell an administrator. |
| `loading.errorBody` | Check your connection, then try again. Your saved changes are not lost. | Check your connection, then try again. Your saved changes aren’t lost. |
| `usage.membersNote` | Learners do not count. | Learners don’t count. |
| `usage.publishedNote` | Drafts do not count. | Drafts don’t count. |
| `htmlCapture.domainHelp` | Exact match. For subdomains, use *. (e.g. *.acme.example), which does not cover the bare domain. | Exact match. For subdomains, use *. (e.g. *.acme.example), which doesn’t cover the bare domain. |
| `htmlCapture.blockedDomain` | This site is not in your workspace’s list of allowed domains (Security > HTML captures). | This site isn’t in your workspace’s list of allowed domains (Security > HTML captures). |
| `videoImport.stopBody` | The video will not be imported. | The video won’t be imported. |
| `videoImport.badType.title` | “{{name}}” is not accepted. | “{{name}}” isn’t accepted. |
| `videoImport.unreadable.title` | “{{name}}” cannot be read. | “{{name}}” can’t be read. |
| `videoImport.failed.title` | “{{name}}” was not imported. | “{{name}}” wasn’t imported. |
| `notifSettings.emailHelp` | The summary groups your unread notifications. Unsubscribe link in every email. A notification turned off in the app is not sent by email. | The summary groups your unread notifications. Unsubscribe link in every email. A notification turned off in the app isn’t sent by email. |
| `publicPage.viewOff` | The page is not online. | The page isn’t online. |
| `publicPage.enabledHelp` | Visible to anyone who has the address. When turned off, the address shows “This page is not available”. | Visible to anyone who has the address. When turned off, the address shows “This page isn’t available”. |
| `publicPage.refusal.links` | Cannot be turned on: public links are turned off for the workspace. | Can’t be turned on: public links are turned off for the workspace. |
| `publicPage.refusal.demos` | Cannot be turned on: no demo is published with open access (“Anyone with the link”). | Can’t be turned on: no demo is published with open access (“Anyone with the link”). |
| `publicPage.savedOff` | Public page saved. It is not visible. | Public page saved. It isn’t visible. |
| `publicPage.leaveBody` | Your changes to the public page are not saved. | Your changes to the public page aren’t saved. |
| `invitePage.requestError` | The request could not be sent. Try again in a moment. | The request couldn’t be sent. Try again in a moment. |
| `invitePage.invalid.title` | This link is not valid | This link isn’t valid |
| `agent.act.error.OUT_OF_PLAN` | Outside the running plan: it was not done. | Outside the running plan: it wasn’t done. |
| `agent.act.error.BAD_INPUT` | The proposed change is not valid. | The proposed change isn’t valid. |
| `agent.note.flagged.title` | An instruction found in the content of step {{n}} was not followed. | An instruction found in the content of step {{n}} wasn’t followed. |
| `agent.note.flaggedNoStep.title` | An instruction found in the demo content was not followed. | An instruction found in the demo content wasn’t followed. |
| `agent.confirm.set_password.body` | Access will change to “With a password”. Type it yourself: the assistant cannot see it and does not keep it. | Access will change to “With a password”. Type it yourself: the assistant can’t see it and doesn’t keep it. |
| `history.intro` | Changes made with the assistant in this demo. Conversations are not kept. | Changes made with the assistant in this demo. Conversations aren’t kept. |
| `history.errorTitle` | The history could not be loaded | The history couldn’t be loaded |

## 4. Check-list de recette

- [ ] `i18n-check` vert : 7 004 clés des deux côtés, aucun gabarit `{{…}}` perdu.
- [ ] Les 173 valeurs du §3 et les 5 du §2 sont exactement celles de la spec (comparaison automatique entre `en.json` et ce tableau).
- [ ] Les 5 formes pleines gardées sont inchangées.
- [ ] Plus aucun « could not », « does not »… hors `console.*`, `legal.*` et les 5 exceptions.
- [ ] Plus aucun « please » dans `en.json` (hors `console.*`).
- [ ] Apostrophe typographique ’ partout dans les valeurs modifiées, et aucune apostrophe droite ' ajoutée.
- [ ] Interface en anglais, par échantillon à 1 440 et 390 px : Inscription (« Confirm password »), Éditeur › Formulaire (« Behaviour »), aperçu de l'IA (« AI-generated · check before publishing »), un message d'erreur de Partager. Aucun libellé tronqué (les formes contractées sont plus courtes).
- [ ] `fr.json` est inchangé.

/**
 * Textes anglais de apps/extension/lib/verifyStrings.ts, mis de côté le 16/12/2026 (D22) : copie figée, inutilisée.
 * Mêmes clés que le français `fr` de ce fichier. Pour les reprendre : archive/extension/README.md.
 */
export const en: typeof fr = {
  title: 'Check before sending',
  intro:
    'Your demo is a fixed copy of the pages, and navigation is replayed from your clicks. Here is what TutoClick did not copy or has protected. You have nothing to do, unless you want to keep an item.',
  name: 'Demo title',
  nameDefault: 'Capture of {{date}}',
  nameMissing: 'Give the demo a title.',
  type: 'Type',
  guided: 'Guided demo',
  sandbox: 'Sandbox',
  append: 'Pages added to the Sandbox “{{name}}”',
  appendUnnamed: 'Pages added to the Sandbox you started the capture from',
  sumPages: 'Pages copied',
  sumScripts: 'Scripts not copied',
  sumProtected: 'Protected',
  sumKept: 'Kept by you',
  note_one:
    '1 script is not copied ({{page}} from the page, {{track}} tracking): the demo does not need it, navigation is replayed from your clicks.',
  note_other:
    '{{n}} scripts are not copied ({{page}} from the page, {{track}} tracking): the demo does not need them, navigation is replayed from your clicks.',
  noteMix:
    '{{scripts}} and {{elements}} are not copied ({{page}} from the page, {{track}} tracking): the demo does not need them, navigation is replayed from your clicks.',
  noteScripts_one: '1 script',
  noteScripts_other: '{{n}} scripts',
  noteElements_one: '1 element added by a script',
  noteElements_other: '{{n}} elements added by a script',
  live: {
    replayed: 'Replayed',
    responses: 'Site responses',
    responsesN_one: '1 response read by the page, personal data replaced',
    responsesN_other: '{{n}} responses read by the page, personal data replaced',
    responsesWhy:
      'The data the page read during the capture is replayed in the demo, with the same fictional values as the copy. Nothing is sent to the original site: a write receives a fictional success.',
    // D16 (spec sandbox-vivant-verification, introLive) : démo guidée et Sandbox
    intro:
      'Your demo replays the pages with their scripts and the data they read: menus, tabs and forms respond as they do on the site. Anything the page sends to the site stays here and gets a simulated success. Here is what TutoClick protected. There is nothing to do unless you want to keep a value.',
    sumPlayed: 'Scripts replayed',
    sumReplaced: 'Data replaced',
    responsesState: 'Replayed in the demo, with fictional values',
    responsesRead_one: '1 response read by the page',
    responsesRead_other: '{{n}} responses read by the page',
    dataReplaced_one: '1 data item replaced',
    dataReplaced_other: '{{n}} data items replaced',
    noData: 'no personal data',
    piiState: 'In the pages and the site responses',
    formsState: 'Simulated sending: fictional success, nothing goes to the site',
    simulated: 'Simulated',
    whyForms:
      'Forms respond as on the site, but nothing leaves: the page receives a fictional success, and no data typed in the demo is sent to the original site.',
    whyPii:
      'TutoClick found this data in the pages and in the responses the page read, and replaced it with fictional values. “Keep” restores the original text in the demo.',
    framesState_one: '1 neutralised',
    framesState_other: '{{n}} neutralised',
    frameStatus: 'Neutralised',
    whyFrames:
      'An embedded frame loads another page inside yours. It is neutralised in the demo: it would load an outside page, beyond what you captured.',
    inResponses: 'Site responses',
  },
  group: {
    pages: 'Pages copied',
    pageScripts: 'Page scripts',
    widgets: 'Elements added by a script',
    trackingScripts: 'Tracking scripts',
    frames: 'Embedded frames',
    forms: 'Forms',
    pii: 'Personal data replaced',
    externalLinks: 'External links',
  },
  state: {
    pageScripts: 'Not copied: the demo does not need them',
    widgets: 'Removed: they would not respond to clicks',
    trackingScripts: 'Not copied: they measure the site’s audience',
    forms: 'Displayed, never submitted',
    pii: 'Replaced with fictional values',
    externalLinks: 'Disabled',
  },
  pagesReady: 'Ready to send',
  pagesHeavy_one: '1 page too heavy',
  pagesHeavy_other: '{{n}} pages too heavy',
  framesRemoved_one: '1 removed',
  framesRemoved_other: '{{n}} removed',
  keptCount_one: '1 kept',
  keptCount_other: '{{n}} kept',
  why: 'Why?',
  whyOf: 'Why? {{name}}',
  show: 'Show',
  hide: 'Hide',
  showOf: 'Show: {{name}}',
  hideOf: 'Hide: {{name}}',
  keep: 'Keep',
  keepOf: 'Keep: {{name}}',
  remove: 'Remove',
  removeOf: 'Remove: {{name}}',
  more: 'Show 20 more',
  shown: '{{shown}} of {{total}}',
  filter: 'Filter by name or source',
  filterOf: 'Filter: {{group}}',
  noMatch: 'No item matches.',
  status: {
    notCopied: 'Not copied',
    removed: 'Removed',
    replaced: 'Replaced',
    disabled: 'Disabled',
    kept: 'Kept',
    ready: 'Ready',
    heavy: 'Too heavy',
  },
  inPage: 'in the page',
  fallback: {
    scriptInline: 'Script written in the page',
    widget: 'Element added by a script',
    script: 'Script',
    frame: 'Embedded frame',
    frameVideo: 'Embedded video',
    frameMap: 'Embedded map',
    form: 'Form',
    link: 'Link',
    pii: 'Data item',
  },
  groupWhy: {
    live: 'In a Sandbox, the page is replayed with its scripts and the data it read: menus, tabs and forms respond as on the site. Everything happens in a box with no network access, and nothing is saved.',
    pageScripts:
      'The demo is a fixed copy of the page. Navigation is replayed from your clicks, without running the site’s code. Outside the original site, these scripts would not work anyway.',
    widgets:
      'A script from another site (chat, cookies, help) added these elements to the page. In the demo they would not respond to clicks, so they are removed. “Keep” leaves them visible, with no effect.',
    trackingScripts:
      'These scripts measure the original site’s audience. In a demo, they would send data about your visitors to third parties: they are never copied.',
    frames:
      'An embedded frame loads another page inside yours. It is removed, because it would run outside code in the demo.',
    forms:
      'Forms stay displayed, but they send nothing: no data typed in the demo goes to the original site.',
    pii: 'TutoClick spotted this data on the page and replaced it with fictional values before copying it. “Keep” restores the original text in the demo.',
    externalLinks:
      'A link to another site is disabled so the visitor stays in the demo. “Keep” turns it back on: the visitor will first see “You are leaving the demo”.',
  },
  reasonWhy: {
    scriptInline:
      'Code written in the page. The demo is a fixed copy: navigation is replayed from your clicks, without running this code.',
    scriptSameSite:
      'Script from the site. The demo is a fixed copy: navigation is replayed from your clicks, without running this script.',
    scriptThirdParty:
      'Script loaded from another site. Outside the original site it would not work, and the demo does not need it.',
    widgetThirdParty:
      'Added to the page by a script from another site (chat, cookies, help). In the demo it would not respond to clicks, so it is removed. “Keep” leaves it visible, with no effect.',
    scriptTracking:
      'Audience tracking script. In a demo, it would send data about your visitors to a third party.',
    frameVideo:
      'Embedded video from a known provider. Embedded videos are not carried into the demo yet: the frame is removed.',
    frameMap:
      'Embedded map from a known provider. Embedded maps are not carried into the demo yet: the frame is removed.',
    frameThirdParty:
      'Frame that loads another page inside yours. It would run outside code in the demo: it is removed.',
    form: 'The form stays displayed, but it sends nothing: no data typed in the demo goes to the original site.',
    pii: 'Personal data spotted on the page, replaced with a fictional value. “Keep” restores the original text in the demo.',
    piiKept:
      'You are keeping this item: the original text will be visible in the demo. “Remove” replaces it again.',
    linkExternal:
      'Link to another site, disabled so the visitor stays in the demo. “Keep” turns it back on: the visitor will first see “You are leaving the demo”.',
    linkKept:
      'You are keeping this link: in the demo, the visitor will first see “You are leaving the demo” and choose whether to continue.',
    linkLocked:
      'Link to another site, disabled. It cannot be kept: its address is not secure (http). Only https links can be.',
  },
  pageWhyReady: 'The page is copied in full. It weighs {{size}}, under the limit of {{max}} per page.',
  pageWhyHeavy:
    '“{{title}}” weighs {{size}}, over the {{max}} allowed per page: it will not be sent. Remove it, or capture it again with less content displayed.',
  size: '{{n}}\u00a0MB',
  sizeKb: '{{n}}\u00a0KB',
  pageN: '{{n}}. {{title}}',
  server: 'The server applies the same rules when sending.',
  delete: 'Delete the capture',
  send: 'Send',
  sending: 'Sending… {{done}} of {{total}}',
  sent: 'Sent. Opening the editor…',
  sendError: 'Sending failed. Try again.',
  nothing: 'No page to check.',
  noPageLeft: 'There is no page left to send.',
  cancel: 'Cancel',
  keepLinkTitle: 'Keep this external link?',
  keepLinkBody:
    '“{{label}}” leads to {{host}}. In the demo, the visitor will first see “You are leaving the demo” and choose whether to continue.',
  keepLinkOk: 'Keep the link',
  deleteTitle: 'Delete the capture?',
  deleteBody: 'The pages will be erased from this browser. Nothing has been sent.',
  deleteOk: 'Delete the capture',
  pageRemoved: '“{{title}}” is removed from the demo.',
  undo: 'Undo',
  srv_one: 'Demo sent. 1 kept item was removed by the server.',
  srv_other: 'Demo sent. {{n}} kept items were removed by the server.',
  srvLink: 'Link “{{label}}” ({{host}}): address reported as dangerous.',
  openDemo: 'Open the demo',
};

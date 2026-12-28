# Chrome Web Store privacy fields

```text
[privacy]
single_purpose:
Control the pace of video or audio the user is listening to, including a short replay at a slower speed and automatic return to the original pace.

permission.activeTab:
A toolbar click or assigned shortcut grants temporary access to the selected tab. Second Listen checks the tab address for a supported page, finds the requested player and reads its playback state. There is no permanent access to sites, browsing history log or automatic page injection.

permission.scripting:
Run bundled code on the active page after a user command. It finds compatible video and audio elements, reads position and speed, sets playback rate and seek position, and temporarily shows native captions if requested. Replay listeners are removed on completion or interruption. The popup targets the original document ID.

permission.storage:
Save and verify seven preferences in chrome.storage.local for this profile. These are replay length, replay speed limit, temporary captions, shortcut feedback, speed step and the two time budgets. The extension stores no browsing or media history.

remote_code:
no

privacy_policy_url:
https://github.com/molodchyk/SecondListen/blob/main/PRIVACY.md

data_usage.personally_identifiable_information:
no

data_usage.health_information:
no

data_usage.financial_payment_information:
no

data_usage.authentication_information:
no

data_usage.personal_communications:
no

data_usage.location:
no

data_usage.web_history:
yes

data_usage.user_activity:
yes

data_usage.website_content:
yes

certification.no_sell_or_transfer:
yes

certification.no_unrelated_use:
yes

certification.no_creditworthiness:
yes
```

The three data categories cover temporary access to the active tab address, explicit player commands and local processing of media elements, playback properties and native caption tracks. The separate optional website accepts feedback only if the visitor chooses to send it. The extension never reads a reply address or a feedback response. See the [privacy policy](../PRIVACY.md).

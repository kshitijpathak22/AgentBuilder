# VASA-2 avatar test

A standalone page for trying the Azure Voice Live photo avatar (VASA-2) before it is built into the app. It doesn't touch the app, its database or `.env`.

## What you need
- An Azure AI Foundry (AI Services) resource in **Central India, Southeast Asia, Sweden Central or West US 2**. These are the only regions with VASA-2.
- Its endpoint and key: Foundry portal → your resource → Keys and Endpoint.
- Edge or Chrome, and a microphone.

## Run it
From the project folder:

```bash
venv/bin/python scripts/vasa2_test/vasa2_test.py
```

The script asks for the endpoint (for example `https://<resource>.services.ai.azure.com`) and the key. The key is hidden while you type, and the script keeps it to itself; it never reaches the browser.

To skip the prompts, set `VOICELIVE_ENDPOINT` and `VOICELIVE_API_KEY` first. Then open http://localhost:8765, click **Connect**, and either:
- click **Send test line** to hear a reply without speaking, or
- click **Start mic** to talk.

## What to check
| Check | Where you see it |
|---|---|
| The avatar appears, and its resolution and time to the first frame | The line under the video |
| Lip sync and how natural it looks | Watch the video |
| Delay between your last word and the reply | Log line "Reply started … ms after you stopped speaking" |
| Hindi | Speech language Hindi, voice `hi-IN-SwaraNeural` or `hi-IN-MadhurNeural` |
| Interrupting the avatar while it talks | Start speaking over it |
| Office network | Run it on the office network or VPN as well. "ICE: failed" means the firewall blocks `relay.communication.microsoft.com` (UDP 3478 / TCP 443) |
| Persona behaviour | Paste a persona prompt into Instructions |

## If it fails
| Message | What to try |
|---|---|
| `Could not connect to Azure (401)` | Wrong key, or the endpoint belongs to another resource. |
| `Could not connect to Azure (404)` or an error about the API version | Change **API version** to `2026-07-15` or `2025-10-01`. |
| An Azure error about the avatar model or character | The exact VASA-2 character names aren't published, so `leonie`, `george` and `marcel` are guesses. Try **vasa-1** with `anika` to check the rest works, then try other spellings for VASA-2. |
| An Azure error about modalities | Untick **Add "avatar" to modalities**. |
| An error about the model | Try `gpt-4o` or `gpt-4.1`; not every model may be deployed in your region. |

Every event is listed in the log under the video. Errors are shown in red.

Cost: the avatar is billed per second while it is connected, silence included. Click **Disconnect** when you're done.

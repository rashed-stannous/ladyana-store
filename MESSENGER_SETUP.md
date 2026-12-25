# Ladyana Messenger support (no Make.com or paid AI API)

Status: staged, not sending messages. Existing storefront, product stock, prices,
checkout, and orders remain unchanged. Uses the existing Supabase project and
the current public products/store_settings tables. No paid image-model API is
used. The fingerprint matcher compares pixel layouts and exact hashes; it is
not general-purpose AI recognition and won't reliably identify a new camera
angle or arbitrary screenshot. Ambiguous images require the customer to confirm
a product code. Catalogue fingerprints contain only public product images.

## Secure activation (owner)
1. Meta for Developers: configure an app with Messenger for the Ladyana Facebook
   Page. Request the necessary Page messaging permissions and review/Live access
   for real customer conversations. Use an account with Page administration.
2. In the existing Supabase project, set Edge Function secrets (not in chat or
   GitHub): META_APP_SECRET, META_PAGE_ACCESS_TOKEN, META_PAGE_ID,
   META_VERIFY_TOKEN (random private value), META_GRAPH_VERSION (supported Graph
   API version shown in the app settings). Leave MESSENGER_ENABLED=false.
3. The callback is
   https://hzvysxorvicovdtnmiak.supabase.co/functions/v1/ladyana-messenger .
   For Meta's verification and signed messages to reach it, approve making this
   specific route publicly reachable, then deploy with verify_jwt=false.
   The handler verifies the private challenge token for GET and the raw request
   HMAC signature for POST, restricts the configured Page, and refuses other
   requests. The index-photo operation separately verifies the user's Supabase
   session and admin membership. Do not change other endpoints' auth.
4. Subscribe the Page to messaging webhooks and test with a Meta app tester in
   development mode. Enable MESSENGER_ENABLED=true only after this setup.
   Test text by exact SKU, exact and recompressed images, ambiguous images,
   out-of-stock sizes, untracked stock, a follow-up size question, and duplicate
   deliveries. No test should create an order or alter stock.
5. Only after test success and Meta approval expose to normal customers.
   Use MESSENGER_ENABLED=false as the kill switch. Revoke the page token if needed.

## Catalogue refresh
The initial index is generated using public product photographs; new or changed
photo URLs must be indexed (price or stock changes do not require indexing).
An existing authenticated Ladyana administrator can POST to
/functions/v1/ladyana-messenger/index-photo with their access token in the
Authorization bearer header and JSON {"product_id":123,"photo_index":0}.
Index positions are cover photo followed by unique gallery photos.
Refresh each changed image and check success; missing photos cause a
confirmation response rather than an automatic price match. Do not replace
photos in place under an unchanged URL; use a new URL.

## Data and limitations
- Replies use the current selling price and compare price and active products.
  They never place orders, reserve products, or confirm a shared-stock option.
- The image fingerprint is a deterministic near-duplicate matcher, not a
  generative AI. Current multilingual keyword recognition is limited; replies
  are in Bangla. Unknown cases remain visible in Messenger Inbox for a person.
- The bot stores HMAC-pseudonymized IDs and product/size/colour context only.
  It does not retain messages or customer photographs. Context expires after 24h;
  event and context rows older than 7 days are purged on incoming events.
- An explicit human-support request pauses automated responses in that chat for
  24h. Delivery charge is read from live store settings. Current official
  returns policy is not inferred; those questions are handed off.
- Replies are restricted to recent inbound messages and ignore bot echoes.
  An uncertain failure after claiming a delivery is not blindly retried (avoids
  duplicate replies); monitor Edge Function logs and the Page Inbox.
- Free-tier resource quotas and Meta app review/permissions apply. No new
  subscription was purchased. Review usage in the existing Supabase account
  before live deployment and keep spending limits enabled if applicable.

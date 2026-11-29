---
dimensional: 0.5
layers:
  - name: Overview
    holds: what OpenID Connect does for an app and the people signing in to it, in plain words
  - name: Protocol
    holds: the requests, parameters, tokens and claims someone building a client or provider sends, receives and checks
  - name: Attacks
    holds: what goes wrong without each piece, the attacks it was added to stop, and the ones it doesn't
---

# OpenID Connect

Example · Layers: overview · protocol · attacks

When an app offers "Sign in with Google" or "Sign in with Microsoft", it usually runs on OpenID Connect, or OIDC. You sign in at the company that already holds your account, the provider[^provider]. The provider then gives the app a signed note saying who you are. The app checks the signature itself, so it can trust the note without ever seeing your password. The sections below follow one sign-in from start to finish, then what comes after.

## OAuth hands out access, and OIDC adds who signed in

OIDC is built on an older standard, OAuth 2.0. OAuth lets an app do something for you elsewhere, such as read your calendar. The app gets an access token[^access], a pass saying what it may do. It doesn't say who you are, and apps that guessed could be tricked into signing in the wrong person. OIDC adds an ID token[^idtoken], a signed note from the provider to one app saying who you are and when you signed in.

<details>
<summary>Protocol</summary>

> <br>
>
> The specification names three parties. The OpenID Provider is the service that signs the user in and issues tokens; the relying party is the app, also called the client; and the end-user is the person. A request becomes OpenID Connect when its `scope` includes `openid`. Without it, the same endpoints run plain OAuth and return no ID token.
>
> OIDC reuses OAuth's two endpoints. The authorization endpoint is where the browser goes so the user can sign in, and the token endpoint is where the app's server collects tokens. It adds a third, UserInfo, where an access token buys more claims about the user (§7). The ID token arrives beside the access token in the token endpoint's response:
>
> ```json
> {
>   "access_token": "SlAV32hkKG",
>   "token_type": "Bearer",
>   "expires_in": 3600,
>   "id_token": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCIsImtpZCI6IjIwMjYtMTEifQ.eyJpc3Mi…"
> }
> ```
>
> Core 1.0, published in February 2014, is the main specification; Discovery and Dynamic Client Registration let a client find a provider's settings and register itself (§6); three logout specifications came later (§10). Core was corrected by errata in 2014 and 2023, and the corrected texts of it and eight companions were published by ISO in 2024 as ISO/IEC 26131 and the standards numbered after it.
>
> The name is older than the protocol. OpenID 1.0, from 2005, and OpenID 2.0, from 2007, let a user sign in by typing a URL that identified them, and used their own message format. OpenID Connect shares neither, only the foundation that publishes it.
>
> <br>

</details>

<details>
<summary>Attacks</summary>

> <br>
>
> Before OIDC, many apps signed users in with plain OAuth: get an access token, call the provider's "who am I" API with it, and trust the answer. An access token says only that whoever holds it may call the API; it doesn't say which app it was issued to. So an attacker who runs any app the victim has ever used, a quiz or a game, has the victim's access token for that app, and can present it to a different app's sign-in and be let in as the victim. John Bradley described this token substitution in January 2012, against apps using OAuth's implicit grant to sign people in, and Facebook and others changed how their sign-in worked.
>
> The ID token's audience closes it: a token issued for the quiz says `aud: quiz` and the other app rejects it (§5). The same reasoning is why an ID token should never be sent to an API as if it were an access token. It is addressed to the app, not the API.
>
> <br>

</details>

## The browser visits the provider and returns with a code

The app sends your browser to the provider's sign-in page, saying what it's asking for. You sign in there and agree. The provider sends your browser back to the app carrying a code[^code], a single-use ticket that expires within minutes. The app's server then trades the code for tokens by talking to the provider directly. Web addresses end up in history and logs, so the tokens never pass through the browser.

<!-- dd:figure oidc-flow -->
*One sign-in from a phone app, a message at a time, using the example values from the PKCE standard. A phone app can't keep a password of its own, so PKCE is what protects it. Let an attacker steal the code on its way back, or slip their own code into your browser, and see which check stops them.*
<!-- /dd:figure -->

<details>
<summary>Protocol</summary>

> <br>
>
> The app starts by redirecting the browser to the provider's authorization endpoint:
>
> ```text
> GET /authorize?response_type=code
>   &client_id=shop-web
>   &redirect_uri=https%3A%2F%2Fshop.example.net%2Fcallback
>   &scope=openid%20profile%20email
>   &state=af0ifjsldkj
>   &nonce=n-0S6_WzA2Mj
>   &code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM
>   &code_challenge_method=S256
> Host: id.example.com
> ```
>
> `state` and `nonce` are random values the app stores in the user's session before redirecting. `state` comes back on the callback and `nonce` comes back inside the ID token. `redirect_uri` must match one the app registered with the provider. Optional parameters tune the sign-in: `prompt=login` forces a fresh one, `prompt=none` forbids any page (§9), `max_age` sets how old a sign-in may be, and `login_hint` fills in the username.
>
> After the user signs in, the provider redirects back:
>
> ```text
> HTTP/1.1 302 Found
> Location: https://shop.example.net/callback?code=SplxlOBeZQQYbYS6WxSbIA&state=af0ifjsldkj
> ```
>
> The app checks `state` against its session, then its server posts the code to the token endpoint, authenticating itself as the client:
>
> ```text
> POST /token
> Host: id.example.com
> Content-Type: application/x-www-form-urlencoded
> Authorization: Basic c2hvcC13ZWI6c2VjcmV0
>
> grant_type=authorization_code&code=SplxlOBeZQQYbYS6WxSbIA
> &redirect_uri=https%3A%2F%2Fshop.example.net%2Fcallback
> &code_verifier=dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk
> ```
>
> `client_secret_basic`, above, sends a shared secret; `private_key_jwt` signs a short JWT with the client's own key instead, so no secret is stored at the provider. Mobile and browser apps can't keep a secret at all and are public clients, which is what PKCE (§3) is for.
>
> OIDC also defines an implicit flow, `response_type=id_token token`, which returns tokens straight in the redirect, and hybrid flows such as `code id_token` that return some of each. Both predate PKCE; new clients use the code flow.
>
> <br>

</details>

<details>
<summary>Attacks</summary>

> <br>
>
> The front channel, the redirects through the browser, is the exposed half. Anything in a URL can end up in browser history, server logs and analytics, and a browser can be made to load any URL by any page it visits. The flow is built so that what crosses it is useless to whoever sees it.
>
> `state` stops login cross-site request forgery. Without it, an attacker signs in to the app with their own account, stops before the callback, and gets the victim's browser to load the callback with the attacker's code. The victim is now signed in as the attacker, and whatever they save, a card number or a document, lands in the attacker's account. With `state`, the callback carries a value the victim's session never issued, and the app refuses it.
>
> `redirect_uri` decides where the code goes, so providers must compare it exactly to a registered value. Providers that allowed patterns, any path under a domain or any subdomain, have leaked codes through open redirectors and pages an attacker could put on the allowed host. RFC 9700, the OAuth security best practice from January 2025, requires exact string matching.
>
> The implicit flow puts tokens themselves in the URL fragment, where any script on the page and some browser extensions can read them. RFC 9700 says clients should not use it.
>
> <br>

</details>

## PKCE makes a stolen code useless to the thief

Before sending you off, the app makes up a random secret and keeps it. It sends the provider only the secret's hash[^hash], a scrambled form that can't be turned back into the secret. To trade the code for tokens, the app must show the secret itself. Someone who steals the code doesn't have the secret, so the provider refuses them. PKCE, Proof Key for Code Exchange, was written for phone apps in 2015 and is now recommended for every app.

<details>
<summary>Protocol</summary>

> <br>
>
> The verifier is 43 to 128 characters of letters, digits and `-._~`, from a cryptographic random source. The challenge sent on the authorization request is the base64url of its SHA-256, with `code_challenge_method=S256`:
>
> ```text
> code_verifier  = dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk
> code_challenge = BASE64URL(SHA256(code_verifier))
>                = E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM
> ```
>
> Those are the example values from RFC 7636; the miniature below reproduces them. The provider stores the challenge with the code it issues, and the token endpoint recomputes it from the verifier. The `plain` method, where the challenge is the verifier itself, exists for clients that can't hash and protects only against an attacker who sees the response but not the request.
>
> RFC 9700 says public clients must use PKCE and confidential ones should, and providers must support it. It lets a confidential client that checks the OIDC `nonce` rely on that instead, but PKCE costs one hash, works the same with or without OIDC, and is checked by the provider rather than left to each client. The OAuth 2.1 draft makes it the rule for the code flow.
>
> <br>

</details>

<details>
<summary>Attacks</summary>

> <br>
>
> On a phone, an app gets its callback through a custom URL scheme such as `com.example.shop:/callback`, and any other app can register the same scheme. A malicious app that does receives the code. Without PKCE it can redeem the code itself, because a public client has no secret to prove it is the real app. With PKCE the malicious app has the code but not the verifier, which never left the real app.
>
> PKCE also stops code injection, the reverse attack. An attacker who has stolen a victim's code pastes it into a callback in their own browser, hoping the app will redeem it and sign them in as the victim. The app redeems it with the verifier from the attacker's session, which doesn't match the victim's challenge.
>
> An attacker who can change the authorization request can also try to remove the challenge from it, so that the code is issued without one, and then send any verifier at all. RFC 9700 calls this a PKCE downgrade, and providers stop it by refusing a `code_verifier` for a code that was issued with no challenge. The miniature above does.
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> <!-- dd:code demo/oidc.ts#redeemCode -->
> ```ts
> /**
>  * The token endpoint's checks on an authorization code. A code is good once,
>  * for the client and redirect it was issued to, and if it was issued with a
>  * PKCE challenge, only together with the verifier that hashes to it. A
>  * verifier sent for a code that had no challenge is refused too, so an
>  * attacker can't strip the challenge from the request and skip the check.
>  */
> export function redeemCode(issued: IssuedCode | undefined, req: TokenRequest): { ok: true } | { ok: false; error: string; why: string } {
>   if (!issued || issued.code !== req.code) return { ok: false, error: "invalid_grant", why: "no such code" };
>   if (issued.used) return { ok: false, error: "invalid_grant", why: "code already used" };
>   if (issued.clientId !== req.clientId) return { ok: false, error: "invalid_grant", why: "code was issued to another client" };
>   if (issued.redirectUri !== req.redirectUri) return { ok: false, error: "invalid_grant", why: "redirect_uri differs from the request" };
>   if (issued.challenge) {
>     if (!req.verifier) return { ok: false, error: "invalid_grant", why: "code_verifier missing" };
>     if (pkceChallenge(req.verifier) !== issued.challenge) return { ok: false, error: "invalid_grant", why: "code_verifier doesn't match the challenge" };
>   } else if (req.verifier) {
>     return { ok: false, error: "invalid_grant", why: "code_verifier sent for a code issued without a challenge" };
>   }
>   issued.used = true;
>   return { ok: true };
> }
> ```
> <!-- /dd:code -->
>
> <br>

</details>

## The ID token is a signed note anyone can read

The ID token is a JSON Web Token[^jwt], a common format for signed data. It has three parts joined by dots: a header, the claims[^claim] and a signature. The claims are plain facts: who issued the token, which user it's about, which app it's for, and when it expires. Anyone holding the token can read them, so it isn't secret. But only the provider holds the private key[^keys] it was signed with, so nobody else can make one that passes.

<details>
<summary>Protocol</summary>

> <br>
>
> This one was signed by the miniature with a toy key; its three parts are separated by dots:
>
> ```text
> eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCIsImtpZCI6IjIwMjYtMTEifQ
> .eyJpc3MiOiJodHRwczovL2lkLmV4YW1wbGUuY29tIiwic3ViIjoiMjQ4Mjg5NzYxMDAxIiwiYXVkIjoic2hvcC13ZWIiLCJleHAiOjE3OTUwMDAzMDAsImlhdCI6MTc5NTAwMDAwMCwiYXV0aF90aW1lIjoxNzk0OTk5OTk2LCJub25jZSI6Im4tMFM2X1d6QTJNaiIsImFtciI6WyJwd2QiLCJvdHAiXSwiYXRfaGFzaCI6InJYSDdRV1ZUWm5YWUNvdV82VmRwZmcifQ
> .i-k8aCnqikY
> ```
>
> Decoded, the header is `{"alg":"RS256","typ":"JWT","kid":"2026-11"}` and the claims are:
>
> ```json
> {
>   "iss": "https://id.example.com",
>   "sub": "248289761001",
>   "aud": "shop-web",
>   "exp": 1795000300,
>   "iat": 1795000000,
>   "auth_time": 1794999996,
>   "nonce": "n-0S6_WzA2Mj",
>   "amr": ["pwd", "otp"],
>   "at_hash": "rXH7QWVTZnXYCou_6Vdpfg"
> }
> ```
>
> `iss`, `sub`, `aud`, `exp` and `iat` are required; `nonce` is required whenever the request sent one. `aud` is the client ID, or an array of them, and with more than one `azp` names the client the token was issued to. `auth_time` is when the user actually signed in, which may be long before `iat` if the provider reused a session. `amr` lists the methods used, with values from RFC 8176, and `acr` names an assurance level the two sides agreed on. `at_hash` is the left half of the access token's SHA-256, base64url, so a client can tell the access token came with this ID token. `sid` names the provider's session, which logout uses (§10).
>
> RS256, RSA with SHA-256, is the default and the one every provider supports; ES256 and EdDSA give much smaller signatures. A real RS256 signature is 256 bytes or more; this one is 8, because the toy key is 64 bits. Times are seconds since 1970, and these fall on 18 November 2026.
>
> <br>

</details>

<details>
<summary>Attacks</summary>

> <br>
>
> The signature covers the exact bytes of the first two parts, so changing one character of a claim, even to the same JSON written differently, breaks it. That's the whole of a JWT's protection, and the attacks on JWTs are ways of getting a library to skip it.
>
> In March 2015 Tim McLean showed that several JWT libraries trusted the token's own `alg` header. A token with `"alg":"none"` and an empty signature passed as valid. Worse, a library that verified with "the key" and let the header choose the algorithm could be handed a token marked HS256, an HMAC with a shared secret, and would use the provider's RSA public key, which anyone can download, as the HMAC secret. The attacker signs with the public key and the library agrees. The fix is that the client, not the token, decides which algorithms it accepts (§5). OIDC Core allows `none` only for tokens fetched straight from the token endpoint by a client that registered for it, and no common provider issues them.
>
> Signed is not secret. The claims are base64url, not encrypted, so anything in an ID token can be read by anyone it passes through: the browser, logs, a support ticket it was pasted into. OIDC can encrypt ID tokens with JWE, but providers rarely do, and the usual answer is to put little in the token and fetch the rest from UserInfo.
>
> <br>

</details>

## Apps check the signature and five claims before trusting it

Before trusting a token, the app checks the signature against the provider's public key. Then it checks five claims: the token comes from the provider it expected, it was made for this app, it hasn't expired, it was issued recently, and it carries the nonce[^nonce] this browser was sent off with. Each check stops a different trick. A token that fails any of them is thrown away, whatever it says.

<!-- dd:figure oidc-validate -->
*A real ID token, made by the small working OIDC behind this page and checked in the order the standard lists. Tamper with it, or have the provider switch to a new key, and watch which check catches each change.*
<!-- /dd:figure -->

<details>
<summary>Protocol</summary>

> <br>
>
> OIDC Core lists the checks in §3.1.3.7. In the order the miniature runs them:
>
> | Check | Passes when |
> |---|---|
> | `alg` | the header's algorithm is one the client chose to accept, by default RS256 |
> | `kid` | the provider's JWKS has a key with the header's key ID (§6) |
> | signature | the signature verifies with that key |
> | `iss` | exactly the issuer the client expected, scheme and all |
> | `aud` | contains the client's own ID; with several audiences, `azp` is the client's ID |
> | `exp` | is in the future, allowing a minute or two of clock skew |
> | `iat` | isn't in the future, and isn't older than the client is willing to accept |
> | `nonce` | equals the value stored in the session that started this sign-in |
>
> A client that asked for `max_age` also checks `auth_time`, and one that asked for an `acr` checks the one it got. The order matters for one reason: claims read before the signature holds are claims anyone could have written.
>
> The client registers the algorithm it expects as `id_token_signed_response_alg`, and a library should take its allowed list from configuration, never from the token. Core lets a client that got its token straight from the token endpoint over TLS rely on TLS for the issuer instead of the signature, and libraries differ on whether they take that allowance. Writing these checks by hand is rarely worth it; the OpenID Foundation certifies client libraries that implement them.
>
> <br>

</details>

<details>
<summary>Attacks</summary>

> <br>
>
> Each check answers a particular forgery. The signature check stops a token someone made up, or a real one with a claim edited. The `alg` allow-list stops the `none` and key-confusion tricks from §4. The `kid` lookup must go only to the provider's own JWKS. A token's header can also carry `jku` or `x5u`, URLs of keys to verify it with, and a client that fetches them lets the attacker choose the key.
>
> `aud` stops the token substitution from §1, a real token issued to some other app. `iss` stops a real token from some other provider. That matters most for multi-tenant providers such as Microsoft Entra ID, where every tenant's tokens are signed by the same keys and the issuer URL carries the tenant's ID. An app meant for one company that checks only the signature accepts tokens from every Entra tenant there is.
>
> `nonce` stops replay and injection of ID tokens. A token stolen from one sign-in carries that sign-in's nonce, and fails in any other session. `exp` limits how long a stolen token is good for, though the app's own session usually outlives it (§9).
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> <!-- dd:code demo/oidc.ts#validateIdToken -->
> ```ts
> /**
>  * The checks OIDC Core §3.1.3.7 asks of a client before it trusts an ID
>  * token, in order, stopping at the first that fails. The algorithm comes from
>  * the client's own list, the key from the provider's JWKS by `kid`, and only
>  * after the signature holds are the claims worth reading.
>  */
> export function validateIdToken(token: string, x: Expect): Check[] {
>   const out: Check[] = [];
>   const pass = (name: CheckName, ok: boolean, detail: string) => (out.push({ name, ok, detail }), ok);
>   const jwt = decodeJwt(token);
>   if (!pass("format", !!jwt, jwt ? "three base64url parts, JSON inside" : "not a JWS compact serialisation")) return out;
>   const { header, claims } = jwt!;
>   if (!pass("alg", x.algs.includes(header.alg), `header says ${header.alg}; client accepts ${x.algs.join(", ")}`)) return out;
>   const jwk = x.jwks.find((k) => k.kid === header.kid);
>   if (!pass("kid", !!jwk, jwk ? `key ${header.kid} is in the JWKS` : `no key ${header.kid ?? "(none)"} in the JWKS`)) return out;
>   if (!pass("signature", verifyRs256(jwt!, jwk!), "checked against the JWKS public key")) return out;
>   if (!pass("iss", claims.iss === x.issuer, `iss ${claims.iss}`)) return out;
>   const aud = Array.isArray(claims.aud) ? claims.aud : [String(claims.aud)];
>   if (!pass("aud", aud.includes(x.clientId), `aud ${aud.join(", ")}`)) return out;
>   if (aud.length > 1 && !pass("azp", claims.azp === x.clientId, `azp ${claims.azp ?? "missing"}`)) return out;
>   const skew = x.skew ?? 60;
>   const exp = Number(claims.exp);
>   if (!pass("exp", exp + skew > x.now, exp + skew > x.now ? `expires in ${exp - x.now}s` : `expired ${x.now - exp}s ago`)) return out;
>   if (!pass("iat", Number(claims.iat) <= x.now + skew, `issued ${x.now - Number(claims.iat)}s ago`)) return out;
>   pass("nonce", claims.nonce === x.nonce, claims.nonce === x.nonce ? "matches the one this browser sent" : `nonce ${claims.nonce ?? "missing"}`);
>   return out;
> }
> ```
> <!-- /dd:code -->
>
> <br>

</details>

## Providers publish their settings and keys for apps to fetch

Every provider publishes a settings file at a standard web address. It lists where to send users and fetch tokens, what it supports, and where its public keys are. Given only the provider's address, an app can set itself up. Each key has an ID, and every token names the key that signed it. When a provider replaces a key, it publishes the new one first, so an app that meets an unfamiliar ID fetches the list again.

<details>
<summary>Protocol</summary>

> <br>
>
> The discovery document lives at the issuer plus `/.well-known/openid-configuration`, and its `issuer` must equal the URL it was fetched under:
>
> ```json
> {
>   "issuer": "https://id.example.com",
>   "authorization_endpoint": "https://id.example.com/authorize",
>   "token_endpoint": "https://id.example.com/token",
>   "userinfo_endpoint": "https://id.example.com/userinfo",
>   "jwks_uri": "https://id.example.com/jwks",
>   "end_session_endpoint": "https://id.example.com/logout",
>   "response_types_supported": ["code"],
>   "subject_types_supported": ["public"],
>   "id_token_signing_alg_values_supported": ["RS256"],
>   "code_challenge_methods_supported": ["S256"],
>   "scopes_supported": ["openid", "profile", "email", "offline_access"]
> }
> ```
>
> `jwks_uri` serves a JSON Web Key Set[^jwks]. The miniature's provider key, published the same way, is `{"kty":"RSA","kid":"2026-11","use":"sig","alg":"RS256","n":"____6gAAAFU","e":"AQAB"}`: `n` is the modulus and `e` the exponent, both base64url. A real `n` is several hundred characters.
>
> Clients cache the set, following its HTTP cache headers, and refetch when a token names a `kid` they don't have, at most every few minutes. Providers add the next key to the set days or weeks before they start signing with it and keep the old one there until tokens signed with it have expired.
>
> Dynamic Client Registration, and the OAuth version in RFC 7591, let a client register itself by posting its metadata to a `registration_endpoint`. Most providers have registration turned off and register clients through a console.
>
> <br>

</details>

<details>
<summary>Attacks</summary>

> <br>
>
> A client that signs users in through more than one provider can be caught by a mix-up attack. An attacker runs a provider of their own, or has taken over a weak one, that the client also supports. When a user picks it, the attacker sends the browser on to the honest provider's sign-in, and the honest provider's code comes back to a callback the client can't tell apart. The client then sends that code, and sometimes its client secret, to the attacker's token endpoint. The defences are a separate `redirect_uri` per provider, so the client knows which provider it is hearing from, or the `iss` parameter on the authorization response, added by RFC 9207 in March 2022, which the client checks against the provider it started with.
>
> Fetching keys on demand has its own risk: a token with a random `kid` makes the client fetch the JWKS each time. Rate-limiting refetches stops a flood of such tokens from turning the client into a load on the provider.
>
> <br>

</details>

## Scopes decide what the app learns about the user

The app asks for scopes[^scope], named bundles of details such as `profile` (your name and picture), `email` and `phone`, and the provider shows you the list before you agree. The details arrive in the ID token, from a separate UserInfo address, or both. They're only as true as the provider makes them. An email address comes with a flag saying whether the provider confirmed it, and some providers let users type in any address.

<details>
<summary>Protocol</summary>

> <br>
>
> Each scope stands for a set of standard claims:
>
> | Scope | Claims |
> |---|---|
> | `profile` | `name`, `given_name`, `family_name`, `nickname`, `preferred_username`, `picture`, `locale`, `zoneinfo`, `updated_at` and a few more |
> | `email` | `email`, `email_verified` |
> | `address` | `address`, a JSON object |
> | `phone` | `phone_number`, `phone_number_verified` |
> | `offline_access` | none; asks for a refresh token (§9) |
>
> UserInfo is an OAuth-protected API. The client calls it with the access token, `GET /userinfo` with `Authorization: Bearer SlAV32hkKG`, and gets the claims as JSON. Its `sub` must equal the ID token's before the client uses anything else in it. A client that wants particular claims, or wants them in the ID token rather than from UserInfo, can ask with the `claims` request parameter, marking some `essential`; support for it varies.
>
> Providers add claims of their own. Google sends `hd` for a Workspace domain, and Microsoft Entra ID sends `tid` and `oid` for the tenant and the user.
>
> <br>

</details>

<details>
<summary>Attacks</summary>

> <br>
>
> `email_verified: true` means the provider checked at some point that the user could receive mail at the address. It doesn't mean the address still belongs to them, and `false` or a missing flag means nobody checked. An app that treats any `email` as proof of who someone is lets anyone who can type a victim's address into a provider's profile page sign in as the victim, at any app that matches accounts by email (§8).
>
> The consent screen is a defence that attackers also use. In a consent phishing attack, the attacker registers a real app, gives it a convincing name, and sends victims a link to sign in to it with their work account. Every page they see belongs to the real provider, so nothing looks wrong, and the app asks for scopes that read mail or files. Providers answer with publisher verification and admin consent policies, which stop users from granting broad scopes to apps their organisation hasn't approved.
>
> <br>

</details>

## Recognise users by provider and ID, never by email

Every ID token carries `sub`, the subject: the user's permanent ID at that provider. It stays the same when they change their name or email, and it's never given to anyone else. Together with `iss`, the issuer, which says which provider it came from, it names one person. Email addresses don't: people change them, companies reuse them, and the wrong person can sometimes claim one. An app that finds accounts by email can hand one person's account to another.

<!-- dd:figure oidc-identity -->
*Three people sign in to one app through two providers. Change an email, let an attacker claim someone else's address, and compare an app that keys accounts on email with one that keys them on issuer and subject.*
<!-- /dd:figure -->

<details>
<summary>Protocol</summary>

> <br>
>
> A `sub` is at most 255 ASCII characters and compared exactly, case and all. It is unique only within its issuer, so the key is the pair: `https://id.example.com` with `248289761001`. The email belongs in the account as a contact address, updated from each sign-in, not as the key.
>
> Providers give out one of two kinds of subject, listed in `subject_types_supported`. A public `sub` is the same for every app. A pairwise `sub` is different for each app, or for each group of apps that share a `sector_identifier_uri`, so two unrelated apps can't match up their users by comparing IDs. Microsoft Entra ID's `sub` is pairwise per app, and it also sends `oid`, the same for one user across every app in the tenant.
>
> To let one person sign in with two providers, link the second while they're signed in with the first: the app sends them through the second provider and adds that issuer and subject to the account they're already in. Matching the two by email, without the user there to confirm it, is the step to avoid.
>
> <br>

</details>

<details>
<summary>Attacks</summary>

> <br>
>
> In June 2023 Descope disclosed nOAuth. In Microsoft Entra ID, which was still called Azure AD, the `email` claim came from a profile field that a tenant's administrator could set to any address, without checking it. An attacker made a tenant, set their own email to the victim's, and used "Sign in with Microsoft" at apps that matched accounts by email. Those apps signed them in as the victim. Microsoft added the `xms_edov` claim, which says whether the email's domain is verified, and started leaving unverified emails out of tokens. Its guidance had long been to key on `oid` or `sub`.
>
> The same mistake fails more slowly when a domain changes hands. In January 2025 Truffle Security showed that buying the domain of a failed startup let them recreate its employees' Google Workspace addresses and sign in to the startup's old accounts at Slack, Notion, Zoom and HR systems, at apps that matched on the email or its domain. The recreated accounts had new `sub` values, so apps that keyed on the subject were safe. Truffle reported the `sub` itself changing for a small share of Google sign-ins, which Google disputed. Even so, an app is safer recovering such an account by hand than matching on email.
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> <!-- dd:code demo/oidc.ts#linkAccount -->
> ```ts
> /**
>  * Finds or creates the local account for a sign-in. Keyed by `sub`, the
>  * account is the one this issuer's subject signed in to before. Keyed by
>  * email, it's whichever account has that address, whoever the provider says
>  * the person is.
>  */
> export function linkAccount(accounts: Account[], claims: { iss: string; sub: string; email: string; name: string }, keyBy: KeyBy): { account: Account; created: boolean } {
>   const login = `${claims.iss}#${claims.sub}`;
>   const found = keyBy === "sub" ? accounts.find((a) => a.logins.includes(login)) : accounts.find((a) => a.email === claims.email);
>   if (found) {
>     if (!found.logins.includes(login)) found.logins.push(login);
>     found.email = claims.email;
>     return { account: found, created: false };
>   }
>   const account = { id: accounts.length + 1, name: claims.name, logins: [login], email: claims.email };
>   accounts.push(account);
>   return { account, created: true };
> }
> ```
> <!-- /dd:code -->
>
> <br>

</details>

## Tokens expire, and refresh tokens renew them without a login

ID tokens and access tokens last minutes to hours. To keep you signed in longer, the app can send you back to the provider, which usually still remembers you and sends you straight back. Or it can use a refresh token[^refresh] to get new tokens directly. The app also keeps its own session, like any website's login. The ID token starts it, but the app decides how long it lasts.

<details>
<summary>Protocol</summary>

> <br>
>
> A refresh token comes back from the token endpoint beside the others, if the provider issues one. Many issue one only for the `offline_access` scope, and with it the user is shown that the app will keep access while they're away. The client trades it in for fresh tokens:
>
> ```text
> POST /token
> grant_type=refresh_token&refresh_token=8xLOxBtZp8&client_id=shop-web
> ```
>
> The response may include a new ID token, whose `sub` and `iss` must match the old one's; its `auth_time` still shows the original sign-in. Under rotation, the usual policy for public clients, every refresh returns a new refresh token and the old one stops working.
>
> The other way back in is a new authorization request with `prompt=none`. The provider must not show any page: if its session is still good it redirects straight back with a code, and if not it returns `error=login_required`, and the app sends the user to sign in properly. `max_age=0` or `prompt=login` does the opposite, forcing the user to sign in again, for instance before they change a password.
>
> Browser apps increasingly keep tokens off the browser altogether. A backend-for-frontend, a small server beside the app, runs the code flow, holds the tokens, and gives the browser an ordinary session cookie.
>
> <br>

</details>

<details>
<summary>Attacks</summary>

> <br>
>
> A refresh token can last for months, which makes it the most valuable thing an attacker can take from a client. Rotation turns a theft into an alarm: when the thief and the real app both use the same refresh token, the second use is of a token already replaced, and the provider revokes the whole family of tokens. RFC 9700 asks that refresh tokens for public clients be either rotated or bound to a key.
>
> DPoP, RFC 9449 from September 2023, does the binding. The client makes a key pair, and every token request and API call carries a short JWT signed with it; the provider records the key's thumbprint in the tokens it issues, and a token used without a proof from that key is refused. A stolen DPoP token is useless without the private key, which a browser can hold as non-extractable.
>
> Single-page apps used to renew tokens by loading the provider's page in a hidden iframe with `prompt=none`. That needs the provider's cookie inside a frame on another site, a third-party cookie. Safari blocked those outright in 2020 and Firefox partitions them by site, so iframe renewal fails quietly, and apps that relied on it moved to rotated refresh tokens or a backend-for-frontend.
>
> <br>

</details>

## Logout came later, and none of it is reliable

Signing out of the app doesn't sign you out of the provider. Signing out of the provider doesn't sign you out of the apps that use it. Three standards, finished in 2022, try to close the gap. An app can send you to the provider to sign out there, and the provider can then tell the other apps, through your browser or by calling their servers directly. Browsers now block much of the first route; only the second is dependable.

<details>
<summary>Protocol</summary>

> <br>
>
> RP-Initiated Logout sends the browser to the provider's `end_session_endpoint`:
>
> ```text
> GET /logout?id_token_hint=eyJhbGciOi…&post_logout_redirect_uri=https%3A%2F%2Fshop.example.net%2Fbye&state=x1
> ```
>
> `id_token_hint` tells the provider which session and which app; `post_logout_redirect_uri` must be one the app registered.
>
> Front-Channel Logout has the provider's sign-out page load each app's `frontchannel_logout_uri` in a hidden iframe, with `iss` and `sid` in the query, so each app can clear its session cookie. Back-Channel Logout has the provider post a logout token, a JWT, straight to each app's `backchannel_logout_uri`:
>
> ```json
> {
>   "iss": "https://id.example.com",
>   "aud": "shop-web",
>   "iat": 1795003600,
>   "jti": "bWJq",
>   "sid": "08a5019c-17e1-4977-8f42-65a12843ea02",
>   "events": { "http://schemas.openid.net/event/backchannel-logout": {} }
> }
> ```
>
> The app validates it like an ID token, then ends every session it holds for that `sid`, or for that `sub` if the token names a user instead. Session Management, final at the same time, has the app poll a provider iframe to notice when the provider's session ends.
>
> <br>

</details>

<details>
<summary>Attacks</summary>

> <br>
>
> Every one of these leaks something or fails somewhere. Front-channel logout and session management both need the provider's cookie inside an iframe on another site, so they fail when browsers block third-party cookies; the user sees the provider say they're signed out while the app keeps them in. Back-channel logout doesn't need the browser but needs the app to keep a table from `sid` to its own sessions, and it can't reach an app that keeps its session only in the browser.
>
> A logout token must not be mistaken for an ID token, or a captured one could sign someone in. That's why it has to carry the `events` claim and must not carry a `nonce`, and why `jti` lets an app refuse one it has seen before. `post_logout_redirect_uri` is checked against registered values for the same reason `redirect_uri` is: an unchecked one is an open redirector on the provider's own domain, which is a gift to phishing.
>
> <br>

</details>

## Passkeys and SAML work beside it rather than replacing it

SAML, an older standard from 2005, does the same job with signed XML and still runs much of the sign-in inside large companies. Most new web and phone apps use OIDC, which sends JSON over ordinary web requests. Passkeys aren't a rival to either: they change how you prove who you are to the provider, and OIDC still carries the answer to the app. Banks and governments use stricter versions of OIDC, such as FAPI 2.0, final since February 2025.

<details>
<summary>Protocol</summary>

> <br>
>
> A provider reports how the user signed in through `amr`, with RFC 8176 values such as `pwd`, `otp`, `mfa` and `hwk`, and through `acr`. An app that needs a strong sign-in for one action, such as a payment, asks for it with `acr_values` or `max_age` and checks the claims in the token it gets back.
>
> Machines use OIDC tokens too. A GitHub Actions job, a Kubernetes service account or a cloud VM can get an ID token from its platform's provider and trade it for cloud credentials, so no long-lived secret has to be stored. The cloud checks the token as §5 describes and maps its `sub`, such as `repo:example/shop:ref:refs/heads/main`, to a role.
>
> FAPI 2.0 is the OpenID Foundation's profile for high-value APIs. It requires the code flow with PKCE, pushed authorization requests, so the request goes to the provider server to server rather than in a URL, and tokens bound to the client with DPoP or mutual TLS. Open banking schemes in several countries build on FAPI profiles.
>
> <br>

</details>

<details>
<summary>Attacks</summary>

> <br>
>
> OIDC doesn't stop phishing of the provider itself. A fake sign-in page on a lookalike domain collects the password and the one-time code and replays them to the real provider at once. Passkeys stop that, because the browser will only use a passkey on the domain it was made for, and a provider that requires them makes every app that signs in through it as resistant.
>
> The protocol also concentrates risk. Whoever takes over the provider, or a user's account at it, takes every app the user signs in to, and a provider's signing key is a key to all of its clients. That's the trade single sign-on makes, one place to defend instead of hundreds, and why the checks in §5 matter: they are the only thing between a forged token and every account behind it.
>
> <br>

</details>

---

Start here:

- [OpenID Connect Core 1.0](https://openid.net/specs/openid-connect-core-1_0.html), OpenID Foundation: the flows, the ID token, the validation rules and the standard claims.
- [OpenID Connect Discovery 1.0](https://openid.net/specs/openid-connect-discovery-1_0.html), OpenID Foundation: the configuration document and its fields.
- [RFC 9700: Best Current Practice for OAuth 2.0 Security](https://www.rfc-editor.org/rfc/rfc9700), IETF, January 2025: PKCE, exact redirect matching, mix-up defences and the case against the implicit flow.
- [RFC 7636: Proof Key for Code Exchange](https://www.rfc-editor.org/rfc/rfc7636), IETF, September 2015.

Logout:

- [OpenID Connect RP-Initiated Logout 1.0](https://openid.net/specs/openid-connect-rpinitiated-1_0.html), [Front-Channel Logout 1.0](https://openid.net/specs/openid-connect-frontchannel-1_0.html) and [Back-Channel Logout 1.0](https://openid.net/specs/openid-connect-backchannel-1_0.html), OpenID Foundation, final September 2022.

Related standards:

- [RFC 7519: JSON Web Token](https://www.rfc-editor.org/rfc/rfc7519), [RFC 9207: Authorization Server Issuer Identification](https://www.rfc-editor.org/rfc/rfc9207) and [RFC 9449: DPoP](https://www.rfc-editor.org/rfc/rfc9449), IETF.
- [FAPI 2.0 Security Profile](https://openid.net/specs/fapi-security-profile-2_0-final.html), OpenID Foundation, February 2025.
- [10 Years On: OpenID Connect Published as an ISO/IEC Spec](https://openid.net/10-years-on-openidconnect-published-as-iso-spec/), OpenID Foundation, October 2024.

Attacks:

- [The problem with OAuth for Authentication](http://www.thread-safe.com/2012/01/problem-with-oauth-for-authentication.html), John Bradley, January 2012.
- [Critical vulnerabilities in JSON Web Token libraries](https://auth0.com/blog/critical-vulnerabilities-in-json-web-token-libraries/), Tim McLean, March 2015.
- [nOAuth: How Microsoft OAuth Misconfiguration Can Lead to Full Account Takeover](https://www.descope.com/blog/post/noauth), Descope, June 2023.
- [Millions of Accounts Vulnerable due to Google's OAuth Flaw](https://trufflesecurity.com/blog/millions-at-risk-due-to-google-s-oauth-flaw), Truffle Security, January 2025.

[^provider]: The service that holds your account and signs you in, such as Google, Microsoft or your employer. The spec calls it the OpenID Provider, and calls the app the relying party.
[^access]: A string an app sends with each request to an API, showing it was allowed to act for you. Whoever holds it can use it.
[^idtoken]: A signed note, in JWT form, in which the provider tells one app who signed in, when and how.
[^code]: The authorization code: a random, single-use string the provider hands back through the browser, worth nothing until the app's server trades it for tokens.
[^hash]: A one-way scramble such as SHA-256. The same input always gives the same output, but the output can't be worked back to the input.
[^jwt]: JSON Web Token: claims in JSON, encoded in base64url and signed, defined in RFC 7519.
[^claim]: One fact in a token, written as a name and a value, such as `"sub": "248289761001"`.
[^keys]: Signing uses a pair of keys. The provider signs with the private one, which it keeps secret, and anyone can check the signature with the public one, which it publishes.
[^nonce]: A random value the app makes up for one sign-in and sends to the provider, which copies it into the ID token. It ties the token to that one sign-in.
[^scope]: A named permission the app asks for, such as `email`. The user sees the list and agrees to it.
[^refresh]: A longer-lived token the app trades at the provider for fresh ID and access tokens, without sending the user to sign in again.
[^jwks]: JSON Web Key Set: a JSON document listing a provider's public keys, each with an ID.

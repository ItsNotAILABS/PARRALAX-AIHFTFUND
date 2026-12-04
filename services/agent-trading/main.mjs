/**
 * Private pretrade service entrypoint. Requires a separately authenticated,
 * HMAC-signed market/portfolio/policy evidence service.
 */
import {createPretradeServer} from "./server.mjs";
import {createEvidenceLoader} from "./trusted-evidence.mjs";
const loader=createEvidenceLoader({
 origin:process.env.PARRALAX_EVIDENCE_ORIGIN,
 serviceToken:process.env.PARRALAX_EVIDENCE_SERVICE_TOKEN,
 signingSecret:process.env.PARRALAX_EVIDENCE_HMAC_KEY,
 issuer:process.env.PARRALAX_EVIDENCE_ISSUER
});
const server=createPretradeServer({
 serviceToken:process.env.PARRALAX_PRETRADE_SERVICE_TOKEN,
 loadTrustedContext:loader,
 audit:async event=>process.stdout.write(JSON.stringify({kind:"agent-pretrade-audit",...event})+"\n")
});
server.listen(Number(process.env.PORT||8793),process.env.HOST||"127.0.0.1");

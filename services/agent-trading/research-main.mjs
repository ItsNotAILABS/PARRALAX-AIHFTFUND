import {createEvidenceLoader} from "./trusted-evidence.mjs";
import {createLiveResearchWorkers} from "./live-workers.mjs";
import {createResearchServer} from "./research-server.mjs";
const loader=createEvidenceLoader({
 origin:process.env.PARRALAX_EVIDENCE_ORIGIN,
 serviceToken:process.env.PARRALAX_EVIDENCE_SERVICE_TOKEN,
 signingSecret:process.env.PARRALAX_EVIDENCE_HMAC_KEY,
 issuer:process.env.PARRALAX_EVIDENCE_ISSUER
});
const workers=createLiveResearchWorkers({
 jupiterApiKey:process.env.SENDA_JUPITER_API_KEY,
 loadTrustedContext:loader
});
const server=createResearchServer({
 serviceToken:process.env.PARRALAX_RESEARCH_SERVICE_TOKEN,
 workers,
 audit:row=>process.stdout.write(JSON.stringify({kind:"agent-research-audit",...row})+"\n")
});
server.listen(Number(process.env.PORT||8794),process.env.HOST||"127.0.0.1");

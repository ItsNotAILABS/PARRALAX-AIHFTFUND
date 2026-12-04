/**
 * Strict PARRALAX evidence acquisition from a private, signed context service.
 * The agent/user is never trusted to supply policy, balances or market facts.
 */
import {createHmac,timingSafeEqual} from "node:crypto";
const id=x=>typeof x==="string"&&/^[A-Za-z0-9._:-]{1,128}$/.test(x);
const number=x=>typeof x==="number"&&Number.isFinite(x);
export function createEvidenceLoader({origin,serviceToken,signingSecret,issuer,fetchImpl=globalThis.fetch,now=Date.now}={}){
 if(typeof origin!=="string"||typeof serviceToken!=="string"||serviceToken.length<32||
    typeof signingSecret!=="string"||signingSecret.length<32||!id(issuer))
  throw Error("PRIVATE_EVIDENCE_PROVIDER_CONFIGURATION_REQUIRED");
 const root=new URL(origin);
 if(root.protocol!=="https:"&&!(root.protocol==="http:"&&["localhost","127.0.0.1"].includes(root.hostname)))
  throw Error("PRIVATE_EVIDENCE_PROVIDER_REQUIRES_HTTPS");
 if(root.username||root.password||root.search||root.hash)throw Error("UNSAFE_EVIDENCE_ORIGIN");
 return async function loadTrustedContext(input){
  if(!input||!id(input.tenantId)||!id(input.agentId)||!id(input.quoteId)||!id(input.requestId)||
   !id(input.principal)||input.principal!==input.tenantId||!id(input.venue)||
   !/^(?:[1-9A-HJ-NP-Za-km-z]{32,44}|[A-Z][A-Z0-9._:-]{1,31})$/.test(input.mint))
   throw Error("INVALID_EVIDENCE_SUBJECT");
  const target=new URL("/api/trading/trusted-context",root);
  const response=await fetchImpl(target,{
   method:"POST",headers:{"authorization":"Bearer "+serviceToken,"content-type":"application/json"},
   body:JSON.stringify({schema:"senda.trusted-context.request.v1",tenantId:input.tenantId,
    agentId:input.agentId,quoteId:input.quoteId,requestId:input.requestId,
    venue:input.venue,mint:input.mint}),
   signal:AbortSignal.timeout(5500),redirect:"error"
  });
  if(!response.ok)throw Error("TRUSTED_CONTEXT_UNAVAILABLE");
  const record=await response.json();
  if(record?.schema!=="senda.signed-context.v1"||record?.issuer!==issuer||
   record?.tenantId!==input.tenantId||record?.agentId!==input.agentId||
   record?.quoteId!==input.quoteId||record?.requestId!==input.requestId||record?.venue!==input.venue||
   record?.mint!==input.mint||!Number.isSafeInteger(record?.issuedAt)||
   record.issuedAt>now()+2000||now()-record.issuedAt>4000||
   typeof record.signature!=="string"||!/^[a-f0-9]{64}$/.test(record.signature)||
   !record.portfolio||!record.limits||!record.market||!record.evidence)
   throw Error("INVALID_SIGNED_EVIDENCE");
  const {signature,...body}=record;
  const expected=createHmac("sha256",signingSecret).update(JSON.stringify(body)).digest("hex");
  if(!timingSafeEqual(Buffer.from(signature,"hex"),Buffer.from(expected,"hex")))
   throw Error("EVIDENCE_SIGNATURE_INVALID");
  if(record.evidence.quoteId!==input.quoteId||record.evidence.issuerId!==issuer||
    record.evidence.issuerPolicyVersion!=="parralax.pretrade.v1")
   throw Error("EVIDENCE_POLICY_OR_QUOTE_MISMATCH");
  // Set trust only after HMAC and context binding passed. Never inherit user flags.
  return {portfolio:record.portfolio,limits:record.limits,market:record.market,
   evidence:{...record.evidence,trustedIngestion:true,principalEligible:true}};
 };
}

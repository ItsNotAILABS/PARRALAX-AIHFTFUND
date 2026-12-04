import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {createEvidenceLoader} from "./trusted-evidence.mjs";
const time=1800000000000;
const secret="private-signing-key-".repeat(3),token="private-service-token-".repeat(3);
const mint="So11111111111111111111111111111111111111112";
const input={requestId:"req1",tenantId:"tenant1",agentId:"agent1",quoteId:"quote1",venue:"jupiter",mint,principal:"tenant1"};
const body={schema:"senda.signed-context.v1",issuer:"senda-ingestor",tenantId:"tenant1",
 agentId:"agent1",quoteId:"quote1",requestId:"req1",venue:"jupiter",mint,issuedAt:time,
 portfolio:{equityUsd:100,dayStartEquityUsd:100,peakEquityUsd:100,exposureUsd:0,dailyTurnoverUsd:0,reservedUsd:0,openOrders:0},
 limits:{allowedVenues:["jupiter"],allowedMints:[mint],allowedSides:["buy"],maxOrderUsd:20,
 maxGrossUsd:40,maxTurnoverUsd:100,maxDailyLossPct:0.03,maxDrawdownPct:0.1,maxLeverage:1,
 maxImpactBps:50,maxSpreadBps:100,maxQuoteAgeMs:2500,maxOracleAgeMs:2500,maxOpenOrders:2,minLiquidityUsd:1000},
 market:{oracleHealthy:true,halted:false,liquidityUsd:10000,spreadBps:4,oracleObservedAtMs:time-500},
 evidence:{quoteId:"quote1",issuerId:"senda-ingestor",issuerPolicyVersion:"parralax.pretrade.v1",observedAtMs:time-500}
};
const signed=(record=body)=>({...record,signature:createHmac("sha256",secret).update(JSON.stringify(record)).digest("hex")});
const make=(record=signed())=>createEvidenceLoader({origin:"https://ingestor.example",serviceToken:token,
 signingSecret:secret,issuer:"senda-ingestor",now:()=>time,
 fetchImpl:async()=>({ok:true,json:async()=>record})});
test("HMAC-bound evidence is accepted and reasserts trust",async()=>{
 const row=await make()(input);
 assert.equal(row.evidence.trustedIngestion,true);
 assert.equal(row.limits.maxOrderUsd,20);
});
test("tenant mismatch is denied before provider request",async()=>{
 await assert.rejects(()=>make()({...input,principal:"wrong-tenant"}));
});
test("wrong HMAC and stale timestamps fail closed",async()=>{
 await assert.rejects(()=>make({...signed(),signature:"a".repeat(64)})(input));
 await assert.rejects(()=>make(signed({...body,issuedAt:time-10000}))(input));
});
test("response cannot retarget mint or quote id",async()=>{
 await assert.rejects(()=>make(signed({...body,quoteId:"otherquote"}))(input));
 await assert.rejects(()=>make(signed({...body,mint:"EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"}))(input));
});
test("missing configuration never creates a permissive loader",()=>{
 assert.throws(()=>createEvidenceLoader({origin:"http://public.example",serviceToken:token,signingSecret:secret,issuer:"senda-ingestor"}));
 assert.throws(()=>createEvidenceLoader({origin:"https://ingestor.example",serviceToken:"weak",signingSecret:secret,issuer:"senda-ingestor"}));
});

test("risk request ID is part of the signed evidence context",async()=>{
 await assert.rejects(()=>make(signed({...body,requestId:"otherrequest"}))(input));
});

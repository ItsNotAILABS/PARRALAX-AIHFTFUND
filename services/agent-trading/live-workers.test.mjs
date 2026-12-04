import test from "node:test";
import assert from "node:assert/strict";
import {createLiveResearchWorkers} from "./live-workers.mjs";
import {runResearchSwarm} from "./research-swarm.mjs";
const mint="So11111111111111111111111111111111111111112";
const input={requestId:"req1",tenantId:"tenant1",symbol:"SOL",context:{
 instrumentMint:mint,inputAmountRaw:"10000000",agentId:"agent1",quoteId:"quote1"}};
function make({verified=true,healthy=true,equity=100}={}){
 const calls=[];
 const workers=createLiveResearchWorkers({jupiterApiKey:"jup-test-key-12345",now:()=>1800000000000,
  fetchImpl:async url=>{
   calls.push(String(url));
   if(String(url).includes("/tokens/v2/search"))
    return {ok:true,json:async()=>[{id:mint,symbol:"SOL",isVerified:verified,organicScore:99}]};
   return {ok:true,json:async()=>({inAmount:"10000000",outAmount:"30000000",router:"metis",transaction:null})};
  },
  loadTrustedContext:async()=>({portfolio:{equityUsd:equity,dayStartEquityUsd:100},
   market:{halted:false,oracleHealthy:healthy},limits:{maxDailyLossPct:0.03},
   evidence:{quoteId:"quote1"}})});
 return {workers,calls};
}
test("three real-source researchers agree only with signed account evidence",async()=>{
 const {workers,calls}=make();
 const result=await runResearchSwarm({...input,workers,timeoutMs:1000});
 assert.equal(result.status,"REVIEW");assert.equal(result.executionAuthorized,false);
 assert.equal(result.receipts.length,3);assert.equal(calls.length,2);
 assert.ok(calls.every(x=>x.startsWith("https://api.jup.ag/")));
});
test("unverified tokens and risk stop both hold",async()=>{
 const a=await runResearchSwarm({...input,workers:make({verified:false}).workers,timeoutMs:1000});
 assert.equal(a.status,"HOLD");
 const b=await runResearchSwarm({...input,workers:make({equity:90}).workers,timeoutMs:1000});
 assert.equal(b.status,"HOLD");assert.deepEqual(b.veto,["portfolio-risk"]);
});
test("provider errors cannot promote an execution",async()=>{
 const a=createLiveResearchWorkers({jupiterApiKey:"jup-test-key-12345",
  loadTrustedContext:async()=>{throw Error("Missing evidence")},
  fetchImpl:async()=>{throw Error("Jupiter outage")}});
 const r=await runResearchSwarm({...input,workers:a,timeoutMs:1000});
 assert.equal(r.status,"HOLD");assert.equal(r.executionAuthorized,false);
});

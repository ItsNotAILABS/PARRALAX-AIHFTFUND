/**
 * Live read-only Jupiter research workers for PARRALAX.
 * No trades, signatures, private keys, simulated fills or invented scores.
 */
import {createHash} from "node:crypto";
const USDC="EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const solMint=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const integer=/^[1-9][0-9]{0,17}$/;
function receipt(data){return createHash("sha256").update(JSON.stringify(data)).digest("hex");}
export function createLiveResearchWorkers({jupiterApiKey,loadTrustedContext,
 fetchImpl=globalThis.fetch,now=Date.now}={}){
 if(typeof jupiterApiKey!=="string"||jupiterApiKey.length<8||
   typeof loadTrustedContext!=="function")throw Error("LIVE_RESEARCH_PROVIDERS_REQUIRED");
 async function jupiter(path,params,signal){
  const url=new URL("https://api.jup.ag"+path);
  for(const [key,value] of Object.entries(params))url.searchParams.set(key,value);
  const response=await fetchImpl(url,{
   headers:{"accept":"application/json","x-api-key":jupiterApiKey},
   signal,redirect:"error"
  });
  if(!response.ok)throw Error("JUPITER_UNAVAILABLE");
  return response.json();
 }
 function details(snapshot){
  const c=snapshot?.context;
  if(!c||!solMint.test(c.instrumentMint||"")||!integer.test(c.inputAmountRaw||"")||
   c.instrumentMint===USDC||typeof c.quoteId!=="string"||
   !/^[A-Za-z0-9._:-]{1,128}$/.test(c.quoteId)||
   typeof c.agentId!=="string"||!c.agentId||
   !snapshot.tenantId)return null;
  return c;
 }
 return Object.freeze({
  "market-data-qa":async(snapshot,{signal})=>{
   const c=details(snapshot);if(!c)return {state:"UNKNOWN",summary:"Unsupported market request"};
   const raw=await jupiter("/tokens/v2/search",{query:c.instrumentMint},signal);
   if(!Array.isArray(raw))return {state:"UNKNOWN",summary:"Token provider returned invalid list"};
   const asset=raw.find(x=>x?.id===c.instrumentMint);
   if(!asset||typeof asset.symbol!=="string"||!asset.symbol.trim())
    return {state:"UNKNOWN",summary:"Token metadata unavailable"};
   const safeName=asset.symbol.replace(/[^A-Za-z0-9._-]/g,"").slice(0,24);
   const tokenInfo={id:c.instrumentMint,symbol:safeName,isVerified:asset.isVerified===true,
    organicScore:Number.isFinite(asset.organicScore)?asset.organicScore:null};
   return {state:asset.isVerified===true?"PASS":"UNKNOWN",
    summary:"Jupiter Tokens V2: "+safeName+"; verification="+String(asset.isVerified===true),
    sourceId:receipt(tokenInfo)};
  },
  "liquidity-scout":async(snapshot,{signal})=>{
   const c=details(snapshot);if(!c)return {state:"UNKNOWN",summary:"Unsupported market request"};
   const raw=await jupiter("/swap/v2/order",{inputMint:USDC,outputMint:c.instrumentMint,amount:c.inputAmountRaw},signal);
   if(!raw||raw.inAmount!==c.inputAmountRaw||typeof raw.outAmount!=="string"||
    !integer.test(raw.outAmount)||typeof raw.router!=="string"||!raw.router||
    raw.errorCode!=null||raw.transaction!=null)
    return {state:"UNKNOWN",summary:"Jupiter indicative route invalid or unavailable"};
   const observation={router:raw.router,amount:c.inputAmountRaw,outAmount:raw.outAmount,
    inputMint:USDC,outputMint:c.instrumentMint,observedAt:now()};
   return {state:"PASS",summary:"Jupiter V2 indicative source "+raw.router+"; no execution",
    sourceId:receipt(observation)};
  },
  "portfolio-risk":async(snapshot)=>{
   const c=details(snapshot);if(!c)return {state:"UNKNOWN",summary:"Unsupported account request"};
   const context=await loadTrustedContext({
    tenantId:snapshot.tenantId,principal:snapshot.tenantId,
    agentId:c.agentId,requestId:snapshot.requestId,
    quoteId:c.quoteId,venue:"jupiter",mint:c.instrumentMint
   });
   if(!context?.portfolio||!context.market||!context.evidence)
    return {state:"UNKNOWN",summary:"Signed account evidence unavailable"};
   const equity=context.portfolio.equityUsd,dayStart=context.portfolio.dayStartEquityUsd;
   if(!Number.isFinite(equity)||!Number.isFinite(dayStart)||dayStart<=0)
    return {state:"UNKNOWN",summary:"Invalid reconciled account evidence"};
   const drawdown=Math.max(0,(dayStart-equity)/dayStart);
   const limit=context.limits?.maxDailyLossPct;
   if(context.market.halted||context.market.oracleHealthy!==true||
    !Number.isFinite(limit)||drawdown>limit)
    return {state:"VETO",summary:"Verified account/market risk stop",
      sourceId:context.evidence.quoteId};
   return {state:"PASS",summary:"Verified portfolio and oracle source checked",
    sourceId:context.evidence.quoteId};
  }
 });
}

import http from "node:http";
import {createHash,timingSafeEqual} from "node:crypto";
import {runResearchSwarm} from "./research-swarm.mjs";
function authorized(header,token){
 if(typeof token!=="string"||token.length<32||typeof header!=="string"||!header.startsWith("Bearer "))return false;
 return timingSafeEqual(createHash("sha256").update(header.slice(7)).digest(),
  createHash("sha256").update(token).digest());
}
function reply(res,status,body){
 res.writeHead(status,{"content-type":"application/json","cache-control":"no-store","x-content-type-options":"nosniff"});
 res.end(JSON.stringify(body));
}
export function createResearchServer({serviceToken,workers,audit=()=>{}}={}){
 if(!serviceToken||serviceToken.length<32||!workers)throw Error("PRIVATE_RESEARCH_CONFIG_REQUIRED");
 return http.createServer(async(req,res)=>{
  if(!authorized(req.headers.authorization,serviceToken))
   return reply(res,401,{decision:"DENY",reason:"UNAUTHORIZED"});
  if(req.method==="GET"&&req.url==="/healthz")
   return reply(res,200,{service:"parralax-research",state:"up",executionEnabled:false});
  if(req.method!=="POST"||req.url!=="/v1/agents/research")
   return reply(res,404,{reason:"NOT_FOUND"});
  let raw="";try{
   for await(const chunk of req){raw+=chunk;if(raw.length>12000)return reply(res,413,{reason:"PAYLOAD_TOO_LARGE"});}
   const input=JSON.parse(raw);
   const principal=req.headers["x-service-principal"];
   if(input.schema!=="senda.research.request.v1"||input.tenantId!==principal)
    return reply(res,403,{reason:"PRINCIPAL_MISMATCH"});
   const result=await runResearchSwarm({
    requestId:input.requestId,tenantId:input.tenantId,symbol:input.symbol,
    context:{instrumentMint:input.instrumentMint,inputAmountRaw:input.inputAmountRaw,
     agentId:input.agentId,quoteId:input.quoteId},
    workers,timeoutMs:5000
   });
   await audit({requestId:input.requestId,tenantId:input.tenantId,status:result.status,at:Date.now()});
   return reply(res,200,{...result,executionEnabled:false});
  }catch{return reply(res,503,{reason:"RESEARCH_EVIDENCE_UNAVAILABLE",executionEnabled:false});}
 });
}
